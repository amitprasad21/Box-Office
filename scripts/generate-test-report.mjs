#!/usr/bin/env node
// Generates docs/TEST-REPORT.md from real test-runner output (DEL-03, DEC-044, DEC-062).
// Inputs: Vitest JSON reporter output and coverage-summary.json for backend and frontend,
// and the Playwright JSON reporter output. Nothing in the report is typed by hand.
//
// Usage (from the repository root):
//   node scripts/generate-test-report.mjs [--backend-vitest <file>] [--backend-coverage <file>]
//     [--frontend-vitest <file>] [--frontend-coverage <file>] [--playwright <file>]
//     [--out <file>] [--commit <sha>] [--root <dir>] [--allow-missing]
// Defaults are the paths in TESTING-STRATEGY.md section 9. Without --allow-missing the script
// exits non-zero and writes nothing if any input is missing, so a partial run cannot look complete.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, relative, resolve, isAbsolute } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const COVERAGE_GUIDE_PCT = 90;
const METRICS = ['lines', 'statements', 'branches', 'functions'];

const toPosix = (p) => p.replace(/\\/g, '/');

function relativeFile(file, rootDir) {
  if (!file) return '(unknown file)';
  const posix = toPosix(file);
  if (!rootDir || !(isAbsolute(file) || posix.startsWith('/'))) return posix;
  const rel = toPosix(relative(rootDir, file));
  if (rel && !rel.startsWith('..') && !isAbsolute(rel)) return rel;
  const root = toPosix(rootDir).replace(/\/$/, '');
  return posix.startsWith(`${root}/`) ? posix.slice(root.length + 1) : posix;
}

const firstLine = (message) => String(message ?? '').split('\n').find((l) => l.trim() !== '')?.trim() ?? '';

// Vitest uses the Jest-compatible JSON reporter shape.
const VITEST_STATUS = { passed: 'passed', failed: 'failed', skipped: 'skipped', pending: 'skipped', todo: 'skipped', disabled: 'skipped' };

export function summariseVitest(json, rootDir) {
  const summary = { total: 0, passed: 0, failed: 0, skipped: 0, durationMs: 0, files: [], failures: [] };
  let start = Infinity;
  let end = -Infinity;
  for (const fileResult of json.testResults ?? []) {
    const file = relativeFile(fileResult.name, rootDir);
    const tests = [];
    for (const a of fileResult.assertionResults ?? []) {
      const status = VITEST_STATUS[a.status] ?? 'skipped';
      const name = [...(a.ancestorTitles ?? []), a.title].join(' > ');
      tests.push({ name, status });
      summary.total += 1;
      summary[status] += 1;
      if (status === 'failed') summary.failures.push({ file, name, message: firstLine(a.failureMessages?.[0]) });
    }
    // A file that failed to load has no assertions but must still count as a failure.
    if (tests.length === 0 && fileResult.status === 'failed') {
      tests.push({ name: '(file failed to run)', status: 'failed' });
      summary.total += 1;
      summary.failed += 1;
      summary.failures.push({ file, name: '(file failed to run)', message: firstLine(fileResult.message) });
    }
    if (Number.isFinite(fileResult.startTime)) start = Math.min(start, fileResult.startTime);
    if (Number.isFinite(fileResult.endTime)) end = Math.max(end, fileResult.endTime);
    summary.files.push({ file, tests });
  }
  if (Number.isFinite(json.startTime)) start = Math.min(start, json.startTime);
  summary.durationMs = end > start ? end - start : 0;
  return summary;
}

// Playwright JSON reporter: nested suites -> specs -> tests (one per project) -> results.
const PLAYWRIGHT_STATUS = { expected: 'passed', unexpected: 'failed', flaky: 'flaky', skipped: 'skipped' };

export function summarisePlaywright(json) {
  const summary = { total: 0, passed: 0, failed: 0, skipped: 0, durationMs: json.stats?.duration ?? 0, files: [], failures: [] };
  const byFile = new Map();
  const walk = (suite, path, isFileSuite) => {
    const file = suite.file ?? suite.title;
    const titlePath = isFileSuite ? path : [...path, suite.title];
    for (const spec of suite.specs ?? []) {
      const name = [...titlePath, spec.title].join(' > ');
      for (const t of spec.tests ?? []) {
        const status = PLAYWRIGHT_STATUS[t.status] ?? 'skipped';
        if (!byFile.has(file)) byFile.set(file, []);
        const project = (spec.tests.length > 1 && t.projectName) ? ` [${t.projectName}]` : '';
        byFile.get(file).push({ name: name + project, status });
        summary.total += 1;
        summary[status === 'flaky' ? 'passed' : status] += 1;
        if (status === 'failed') {
          const failed = [...(t.results ?? [])].reverse().find((r) => r.error || r.errors?.length);
          const message = failed?.error?.message ?? failed?.errors?.[0]?.message ?? '';
          summary.failures.push({ file, name: name + project, message: firstLine(message) });
        }
      }
    }
    for (const child of suite.suites ?? []) walk(child, titlePath, false);
  };
  for (const suite of json.suites ?? []) walk(suite, [], true);
  summary.files = [...byFile].map(([file, tests]) => ({ file, tests }));
  return summary;
}

const metricOf = (m) => ({ covered: m.covered, total: m.total, pct: m.total ? (m.covered / m.total) * 100 : 100 });

// The services + middleware subtotal is the DEC-044 guide; it applies to the backend only.
export function summariseCoverage(json, { servicesAndMiddleware: withSubtotal = true } = {}) {
  const total = Object.fromEntries(METRICS.map((k) => [k, metricOf(json.total[k])]));
  const files = withSubtotal
    ? Object.entries(json).filter(([key]) => key !== 'total' && /[\\/](services|middleware)[\\/]/.test(key))
    : [];
  let servicesAndMiddleware = null;
  if (files.length > 0) {
    const sum = (k) => files.reduce((acc, [, f]) => ({ covered: acc.covered + f[k].covered, total: acc.total + f[k].total }), { covered: 0, total: 0 });
    servicesAndMiddleware = Object.fromEntries(METRICS.map((k) => [k, metricOf(sum(k))]));
  }
  return { total, servicesAndMiddleware };
}

const cell = (text) => String(text).replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');
const pct = (m) => `${m.pct.toFixed(2)}% (${m.covered}/${m.total})`;
const seconds = (ms) => `${(ms / 1000).toFixed(2)} s`;

export function renderReport({ generatedAt, commit, cleanTree, nodeVersion, suites, coverage }) {
  const out = [];
  out.push('# Test Report', '');
  out.push('> This file is generated by `scripts/generate-test-report.mjs` from real test-runner output', '> (DEL-03, DEC-044). Do not edit by hand: re-run the tests and regenerate it.', '');
  out.push('## Run', '', '| Item | Value |', '|---|---|');
  out.push(`| Generated at | ${generatedAt} |`);
  out.push(`| Commit | \`${commit}\` |`);
  out.push(`| Working tree | ${cleanTree ? 'clean' : '**not clean**'} |`);
  out.push(`| Node | ${nodeVersion} |`, '');

  out.push('## Totals', '', '| Suite | Total | Passed | Failed | Skipped | Duration |', '|---|---|---|---|---|---|');
  for (const { name, result } of suites) {
    out.push(result
      ? `| ${name} | ${result.total} | ${result.passed} | ${result.failed} | ${result.skipped} | ${seconds(result.durationMs)} |`
      : `| ${name} | not run | - | - | - | - |`);
  }
  out.push('');

  out.push('## Coverage', '', '| App | Lines | Statements | Branches | Functions |', '|---|---|---|---|---|');
  for (const { name, result } of coverage) {
    out.push(result
      ? `| ${name} | ${METRICS.map((k) => pct(result.total[k])).join(' | ')} |`
      : `| ${name} | not run | - | - | - |`);
  }
  out.push('');
  for (const { name, result } of coverage) {
    const sm = result?.servicesAndMiddleware;
    if (!sm) continue;
    const verdict = sm.lines.pct >= COVERAGE_GUIDE_PCT ? `meets the ${COVERAGE_GUIDE_PCT}% guide` : `below the ${COVERAGE_GUIDE_PCT}% guide`;
    out.push(`${name} services + middleware lines: ${pct(sm.lines)}, ${verdict} (a guide, not a gate; DEC-044).`, '');
  }

  out.push('## Failed tests', '');
  const failures = suites.flatMap(({ name, result }) => (result?.failures ?? []).map((f) => ({ suite: name, ...f })));
  if (suites.every(({ result }) => !result)) {
    out.push('No suite was run.', '');
  } else if (failures.length === 0) {
    out.push('None.', '');
  } else {
    out.push('| Suite | File | Test | Message |', '|---|---|---|---|');
    for (const f of failures) out.push(`| ${cell(f.suite)} | ${cell(f.file)} | ${cell(f.name)} | ${cell(f.message)} |`);
    out.push('');
  }

  out.push('## Tests by file', '');
  for (const { name, result } of suites) {
    out.push(`### ${name}`, '');
    if (!result) {
      out.push('Not run.', '');
      continue;
    }
    for (const { file, tests } of result.files) {
      out.push(`#### \`${file}\``, '');
      for (const t of tests) out.push(`- ${t.status}: ${cell(t.name)}`);
      out.push('');
    }
  }
  return `${out.join('\n').trimEnd()}\n`;
}

const OPTIONS = {
  '--backend-vitest': 'backendVitest',
  '--backend-coverage': 'backendCoverage',
  '--frontend-vitest': 'frontendVitest',
  '--frontend-coverage': 'frontendCoverage',
  '--playwright': 'playwright',
  '--out': 'out',
  '--commit': 'commit',
  '--root': 'root',
};

function parseArgs(argv, repoRoot) {
  const opts = {
    backendVitest: 'backend/reports/vitest.json',
    backendCoverage: 'backend/coverage/coverage-summary.json',
    frontendVitest: 'frontend/reports/vitest.json',
    frontendCoverage: 'frontend/coverage/coverage-summary.json',
    playwright: 'frontend/reports/playwright.json',
    out: 'docs/TEST-REPORT.md',
    commit: null,
    root: repoRoot,
    allowMissing: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--allow-missing') opts.allowMissing = true;
    else if (OPTIONS[arg] && i + 1 < argv.length) opts[OPTIONS[arg]] = argv[++i];
    else throw new Error(`Unknown or incomplete argument: ${arg}`);
  }
  return opts;
}

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

const defaultRepoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function run(argv, {
  logger = console,
  repoRoot = defaultRepoRoot,
  now = () => new Date(),
  commit = () => git(['rev-parse', '--short', 'HEAD'], repoRoot),
  cleanTree = () => git(['status', '--porcelain'], repoRoot) === '',
} = {}) {
  let opts;
  try {
    opts = parseArgs(argv, repoRoot);
  } catch (err) {
    logger.error(err.message);
    return 2;
  }
  const at = (p) => resolve(repoRoot, p);
  const inputs = {
    backendVitest: at(opts.backendVitest),
    backendCoverage: at(opts.backendCoverage),
    frontendVitest: at(opts.frontendVitest),
    frontendCoverage: at(opts.frontendCoverage),
    playwright: at(opts.playwright),
  };
  const missing = Object.values(inputs).filter((p) => !existsSync(p));
  if (missing.length > 0 && !opts.allowMissing) {
    logger.error(`Missing test output, no report written:\n${missing.map((p) => `  - ${p}`).join('\n')}\nRun every suite first, or pass --allow-missing to mark them "not run".`);
    return 1;
  }
  const load = (key, summarise) => (existsSync(inputs[key]) ? summarise(JSON.parse(readFileSync(inputs[key], 'utf8'))) : null);
  const rootDir = resolve(repoRoot, opts.root);

  const report = renderReport({
    generatedAt: now().toISOString(),
    commit: opts.commit ?? commit(),
    cleanTree: cleanTree(),
    nodeVersion: process.version,
    suites: [
      { name: 'Backend (Vitest)', result: load('backendVitest', (j) => summariseVitest(j, rootDir)) },
      { name: 'Frontend (Vitest)', result: load('frontendVitest', (j) => summariseVitest(j, rootDir)) },
      { name: 'E2E (Playwright)', result: load('playwright', summarisePlaywright) },
    ],
    coverage: [
      { name: 'Backend', result: load('backendCoverage', summariseCoverage) },
      { name: 'Frontend', result: load('frontendCoverage', (j) => summariseCoverage(j, { servicesAndMiddleware: false })) },
    ],
  });
  const outPath = at(opts.out);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, report);
  logger.log(`Wrote ${relativeFile(outPath, repoRoot)}`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = run(process.argv.slice(2));
}
