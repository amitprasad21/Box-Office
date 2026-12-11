// Tests for scripts/generate-test-report.mjs (DEL-03, DEC-044, DEC-062).
// Run with: node --test "scripts/*.test.mjs"
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  summariseVitest,
  summarisePlaywright,
  summariseCoverage,
  renderReport,
  run,
} from './generate-test-report.mjs';

const ROOT = '/repo';

const vitestJson = {
  numTotalTests: 4,
  numPassedTests: 2,
  numFailedTests: 1,
  numPendingTests: 1,
  numTodoTests: 0,
  startTime: 1000,
  success: false,
  testResults: [
    {
      name: '/repo/backend/tests/bookings.test.ts',
      startTime: 1000,
      endTime: 3500,
      status: 'failed',
      assertionResults: [
        {
          ancestorTitles: ['POST /api/bookings'],
          title: 'TC-BK-01 books tickets',
          fullName: 'POST /api/bookings TC-BK-01 books tickets',
          status: 'passed',
          duration: 12,
          failureMessages: [],
        },
        {
          ancestorTitles: ['POST /api/bookings'],
          title: 'TC-BK-09 20 parallel bookings vs 5 seats',
          fullName: 'POST /api/bookings TC-BK-09 20 parallel bookings vs 5 seats',
          status: 'failed',
          duration: 40,
          failureMessages: ['AssertionError: expected 6 to be 5\n    at bookings.test.ts:10'],
        },
      ],
    },
    {
      name: '/repo/backend/tests/health.test.ts',
      startTime: 1100,
      endTime: 1200,
      status: 'passed',
      assertionResults: [
        {
          ancestorTitles: [],
          title: 'returns ok',
          fullName: 'returns ok',
          status: 'passed',
          duration: 3,
          failureMessages: [],
        },
        {
          ancestorTitles: [],
          title: 'pending | thing',
          fullName: 'pending | thing',
          status: 'skipped',
          duration: 0,
          failureMessages: [],
        },
      ],
    },
  ],
};

const playwrightJson = {
  suites: [
    {
      title: 'booking.spec.ts',
      file: 'booking.spec.ts',
      specs: [
        {
          title: 'register, book, cancel',
          tests: [{ status: 'expected', results: [{ status: 'passed', duration: 900 }] }],
        },
      ],
      suites: [
        {
          title: 'sold out',
          file: 'booking.spec.ts',
          specs: [
            {
              title: 'shows disabled Book',
              tests: [
                {
                  status: 'unexpected',
                  results: [{ status: 'failed', duration: 300, error: { message: 'locator not found' } }],
                },
              ],
            },
            {
              title: 'flaky one',
              tests: [{ status: 'flaky', results: [{ status: 'failed' }, { status: 'passed' }] }],
            },
            { title: 'skipped one', tests: [{ status: 'skipped', results: [] }] },
          ],
        },
      ],
    },
  ],
  stats: { startTime: '2026-12-11T10:00:00.000Z', duration: 4321.5, expected: 1, unexpected: 1, flaky: 1, skipped: 1 },
};

const metric = (total, covered) => ({ total, covered, skipped: 0, pct: total ? (covered / total) * 100 : 100 });
const coverageJson = {
  total: { lines: metric(200, 180), statements: metric(220, 190), functions: metric(40, 30), branches: metric(80, 60) },
  '/repo/backend/src/services/booking.service.ts': {
    lines: metric(100, 95), statements: metric(100, 95), functions: metric(10, 10), branches: metric(20, 18),
  },
  '/repo/backend/src/middleware/auth.ts': {
    lines: metric(50, 40), statements: metric(50, 40), functions: metric(5, 4), branches: metric(10, 8),
  },
  '/repo/backend/src/routes/events.ts': {
    lines: metric(50, 45), statements: metric(70, 55), functions: metric(25, 16), branches: metric(50, 34),
  },
};

describe('summariseVitest', () => {
  test('counts passed, failed and skipped and measures wall-clock duration', () => {
    const s = summariseVitest(vitestJson, ROOT);
    assert.equal(s.passed, 2);
    assert.equal(s.failed, 1);
    assert.equal(s.skipped, 1);
    assert.equal(s.total, 4);
    assert.equal(s.durationMs, 2500);
  });

  test('groups test names by repo-relative file with status', () => {
    const s = summariseVitest(vitestJson, ROOT);
    assert.deepEqual(s.files.map((f) => f.file), ['backend/tests/bookings.test.ts', 'backend/tests/health.test.ts']);
    assert.deepEqual(s.files[0].tests[1], {
      name: 'POST /api/bookings > TC-BK-09 20 parallel bookings vs 5 seats',
      status: 'failed',
    });
  });

  test('lists failures with the first line of their message', () => {
    const s = summariseVitest(vitestJson, ROOT);
    assert.deepEqual(s.failures, [
      {
        file: 'backend/tests/bookings.test.ts',
        name: 'POST /api/bookings > TC-BK-09 20 parallel bookings vs 5 seats',
        message: 'AssertionError: expected 6 to be 5',
      },
    ]);
  });
});

describe('summarisePlaywright', () => {
  test('counts expected and flaky as passed, unexpected as failed, uses stats duration', () => {
    const s = summarisePlaywright(playwrightJson);
    assert.equal(s.passed, 2);
    assert.equal(s.failed, 1);
    assert.equal(s.skipped, 1);
    assert.equal(s.total, 4);
    assert.equal(s.durationMs, 4321.5);
  });

  test('walks nested suites, names tests by describe path and lists failures', () => {
    const s = summarisePlaywright(playwrightJson);
    assert.deepEqual(s.files[0].file, 'booking.spec.ts');
    assert.deepEqual(s.files[0].tests.map((t) => t.name), [
      'register, book, cancel',
      'sold out > shows disabled Book',
      'sold out > flaky one',
      'sold out > skipped one',
    ]);
    assert.deepEqual(s.files[0].tests.map((t) => t.status), ['passed', 'failed', 'flaky', 'skipped']);
    assert.deepEqual(s.failures, [
      { file: 'booking.spec.ts', name: 'sold out > shows disabled Book', message: 'locator not found' },
    ]);
  });
});

describe('summariseCoverage', () => {
  test('takes the totals for the four metrics', () => {
    const c = summariseCoverage(coverageJson);
    assert.deepEqual(c.total.lines, { covered: 180, total: 200, pct: 90 });
    assert.deepEqual(c.total.branches, { covered: 60, total: 80, pct: 75 });
  });

  test('computes the services + middleware line subtotal from per-file entries', () => {
    const c = summariseCoverage(coverageJson);
    assert.deepEqual(c.servicesAndMiddleware.lines, { covered: 135, total: 150, pct: 90 });
  });

  test('has no subtotal when no services or middleware files are present', () => {
    const c = summariseCoverage({ total: coverageJson.total });
    assert.equal(c.servicesAndMiddleware, null);
  });
});

const fullInput = () => ({
  generatedAt: '2026-12-11T10:30:00.000Z',
  commit: 'abc1234',
  cleanTree: true,
  nodeVersion: 'v24.12.0',
  suites: [
    { name: 'Backend (Vitest)', result: summariseVitest(vitestJson, ROOT) },
    { name: 'Frontend (Vitest)', result: null },
    { name: 'E2E (Playwright)', result: summarisePlaywright(playwrightJson) },
  ],
  coverage: [
    { name: 'Backend', result: summariseCoverage(coverageJson) },
    { name: 'Frontend', result: null },
  ],
});

describe('renderReport', () => {
  test('states it is generated and shows date, commit, tree state and Node version', () => {
    const md = renderReport(fullInput());
    assert.match(md, /^# Test Report/);
    assert.match(md, /generated by `scripts\/generate-test-report\.mjs`/i);
    assert.match(md, /do not edit by hand/i);
    assert.match(md, /2026-12-11T10:30:00\.000Z/);
    assert.match(md, /`abc1234`/);
    assert.match(md, /Working tree \| clean/);
    assert.match(md, /v24\.12\.0/);
  });

  test('flags a dirty working tree', () => {
    const md = renderReport({ ...fullInput(), cleanTree: false });
    assert.match(md, /Working tree \| \*\*not clean\*\*/);
  });

  test('renders per-suite totals and marks a missing suite as not run', () => {
    const md = renderReport(fullInput());
    assert.match(md, /\| Backend \(Vitest\) \| 4 \| 2 \| 1 \| 1 \| 2\.50 s \|/);
    assert.match(md, /\| E2E \(Playwright\) \| 4 \| 2 \| 1 \| 1 \| 4\.32 s \|/);
    assert.match(md, /\| Frontend \(Vitest\) \| not run \| - \| - \| - \| - \|/);
  });

  test('renders the coverage table and marks missing coverage as not run', () => {
    const md = renderReport(fullInput());
    assert.match(md, /\| Backend \| 90\.00% \(180\/200\) \| 86\.36% \(190\/220\) \| 75\.00% \(60\/80\) \| 75\.00% \(30\/40\) \|/);
    assert.match(md, /\| Frontend \| not run \| - \| - \| - \|/);
  });

  test('compares backend services + middleware lines with the 90% guide', () => {
    const md = renderReport(fullInput());
    assert.match(md, /services \+ middleware.*90\.00% \(135\/150\).*meets the 90% guide/i);
    const below = fullInput();
    below.coverage[0].result.servicesAndMiddleware.lines = { covered: 80, total: 100, pct: 80 };
    assert.match(renderReport(below), /80\.00% \(80\/100\).*below the 90% guide/i);
  });

  test('lists failed tests by suite, file and name, escaping table pipes', () => {
    const md = renderReport(fullInput());
    assert.match(md, /## Failed tests/);
    assert.match(md, /\| Backend \(Vitest\) \| backend\/tests\/bookings\.test\.ts \| POST \/api\/bookings > TC-BK-09 20 parallel bookings vs 5 seats \| AssertionError: expected 6 to be 5 \|/);
    assert.match(md, /\| E2E \(Playwright\) \| booking\.spec\.ts \| sold out > shows disabled Book \| locator not found \|/);
    assert.match(md, /pending \\\| thing/);
  });

  test('says there are no failures when every run suite passed', () => {
    const input = fullInput();
    input.suites = [{ name: 'Backend (Vitest)', result: { ...input.suites[0].result, failed: 0, failures: [] } }];
    assert.match(renderReport(input), /## Failed tests\s+None\./);
  });

  test('lists test names grouped by file with status', () => {
    const md = renderReport(fullInput());
    assert.match(md, /### Backend \(Vitest\)/);
    assert.match(md, /#### `backend\/tests\/health\.test\.ts`/);
    assert.match(md, /- passed: returns ok/);
    assert.match(md, /- failed: POST \/api\/bookings > TC-BK-09 20 parallel bookings vs 5 seats/);
  });

  test('never invents numbers for a suite that was not run', () => {
    const input = fullInput();
    input.suites = input.suites.map((s) => ({ ...s, result: null }));
    input.coverage = input.coverage.map((c) => ({ ...c, result: null }));
    const md = renderReport(input);
    assert.doesNotMatch(md, /\d+\.\d\d%/);
    assert.doesNotMatch(md, /\d+\.\d\d s/);
    assert.doesNotMatch(md, /## Failed tests\s+None\./);
    assert.match(md, /## Failed tests\s+No suite was run\./);
  });
});

describe('run (CLI)', () => {
  const setup = () => {
    const dir = mkdtempSync(join(tmpdir(), 'report-'));
    const write = (name, data) => {
      const p = join(dir, name);
      writeFileSync(p, JSON.stringify(data));
      return p;
    };
    return {
      dir,
      args: [
        '--backend-vitest', write('bv.json', vitestJson),
        '--backend-coverage', write('bc.json', coverageJson),
        '--frontend-vitest', write('fv.json', { ...vitestJson, testResults: [] }),
        '--frontend-coverage', write('fc.json', coverageJson),
        '--playwright', write('pw.json', playwrightJson),
        '--out', join(dir, 'TEST-REPORT.md'),
        '--commit', 'feed123',
        '--root', ROOT,
      ],
    };
  };
  const quiet = { log: () => {}, error: () => {} };

  test('writes the report from the given input files', () => {
    const { dir, args } = setup();
    const code = run(args, { logger: quiet, cleanTree: () => true });
    assert.equal(code, 0);
    const md = readFileSync(join(dir, 'TEST-REPORT.md'), 'utf8');
    assert.match(md, /`feed123`/);
    assert.match(md, /\| Backend \(Vitest\) \| 4 \|/);
    assert.match(md, /Backend services \+ middleware lines/);
    assert.doesNotMatch(md, /Frontend services \+ middleware/);
  });

  test('refuses to write a report when an input file is missing', () => {
    const { dir, args } = setup();
    const i = args.indexOf('--playwright');
    args[i + 1] = join(dir, 'nope.json');
    const errors = [];
    const code = run(args, { logger: { log: () => {}, error: (m) => errors.push(m) }, cleanTree: () => true });
    assert.equal(code, 1);
    assert.equal(existsSync(join(dir, 'TEST-REPORT.md')), false);
    assert.match(errors.join('\n'), /nope\.json/);
  });

  test('with --allow-missing writes the report and marks missing inputs as not run', () => {
    const { dir, args } = setup();
    const i = args.indexOf('--playwright');
    args[i + 1] = join(dir, 'nope.json');
    const code = run([...args, '--allow-missing'], { logger: quiet, cleanTree: () => true });
    assert.equal(code, 0);
    const md = readFileSync(join(dir, 'TEST-REPORT.md'), 'utf8');
    assert.match(md, /\| E2E \(Playwright\) \| not run \|/);
  });

  test('rejects an unknown argument', () => {
    const { args } = setup();
    assert.equal(run([...args, '--bogus'], { logger: quiet, cleanTree: () => true }), 2);
  });
});
