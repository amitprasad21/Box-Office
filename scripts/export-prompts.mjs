#!/usr/bin/env node
// Copies the raw Claude Code session transcripts (.jsonl, main session plus subagents) into
// prompts/, as the assessment requires (DEL-06). Content is kept verbatim except for redaction of
// personal data and local secrets: e-mail addresses given to the script, any @gmail.com address,
// the local home-folder path, and values assigned to known secret variables.
//
// Usage (PowerShell or bash), after the session you want to export has ended:
//   node scripts/export-prompts.mjs <transcript-dir> [<transcript-dir> ...]
// where <transcript-dir> is a Claude Code project folder such as
//   ~/.claude/projects/<project>/   (all sessions in it)  or  a single <session-id>.jsonl file.
// Extra values to redact: PROMPTS_REDACT="value1,value2". `git config user.email` is always redacted.

import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';

const OUT = 'prompts';

function literal(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildRules() {
  const rules = [];
  const values = new Set((process.env.PROMPTS_REDACT ?? '').split(',').map((v) => v.trim()).filter(Boolean));
  try {
    const email = execSync('git config user.email', { encoding: 'utf8' }).trim();
    if (email) values.add(email);
  } catch {
    // no git identity configured
  }
  for (const value of [...values]) {
    // Also redact the part before the @, which can appear on its own.
    if (value.includes('@')) values.add(value.split('@')[0]);
  }
  for (const value of values) rules.push([new RegExp(literal(value), 'gi'), '[REDACTED]']);
  rules.push([/[A-Za-z0-9._%+-]+@gmail\.com/gi, '[REDACTED_EMAIL]']);

  // Home folder in every spelling a Windows path takes inside a transcript.
  const home = homedir(); // e.g. C:\Users\HP
  const parts = home.split(/[\\/]/).filter(Boolean); // ['C:', 'Users', 'HP']
  const drive = parts[0].replace(':', '');
  const rest = parts.slice(1);
  const spellings = [
    `${parts[0]}\\${rest.join('\\')}`, // C:\Users\HP
    `${parts[0]}/${rest.join('/')}`, // C:/Users/HP
    `/${drive.toLowerCase()}/${rest.join('/')}`, // /c/Users/HP
    `${drive}--${rest.join('-')}`, // C--Users-HP (project folder names)
    rest.join('\\'), // Users\HP inside relative paths such as ..\Users\HP
    rest.join('/'), // Users/HP
  ];
  for (const s of spellings) rules.push([new RegExp(literal(s), 'gi'), '[HOME]']);
  // Same path with any run of slashes or backslashes (escaped JSON inside tool output).
  rules.push([new RegExp(rest.map(literal).join('[\\\\/]+'), 'gi'), '[HOME]']);

  // Local secret values (the agents used throwaway local values, but they are still credentials).
  rules.push([
    /\b((?:E2E_)?(?:JWT_SECRET|ADMIN_PASSWORD|DATABASE_PASSWORD|POSTGRES_PASSWORD)\s*[=:]\s*["']?)([^\s"'`,;]+)/g,
    '$1[REDACTED]',
  ]);
  rules.push([/\b(gh[pousr]_[A-Za-z0-9]{20,}|sk-ant-[A-Za-z0-9_-]{20,}|github_pat_[A-Za-z0-9_]{20,})/g, '[REDACTED_TOKEN]']);
  return rules;
}

function redactString(text, rules) {
  let out = text;
  for (const [re, replacement] of rules) out = out.replace(re, replacement);
  return out;
}

function redactValue(value, rules) {
  if (typeof value === 'string') return redactString(value, rules);
  if (Array.isArray(value)) return value.map((v) => redactValue(v, rules));
  if (value && typeof value === 'object') {
    const copy = {};
    for (const [k, v] of Object.entries(value)) copy[redactString(k, rules)] = redactValue(v, rules);
    return copy;
  }
  return value;
}

function redactJsonl(text, rules) {
  return text
    .split('\n')
    .map((line) => {
      if (!line.trim()) return line;
      try {
        return JSON.stringify(redactValue(JSON.parse(line), rules));
      } catch {
        return redactString(line, rules); // keep unparsable lines, still redacted
      }
    })
    .join('\n');
}

function collect(path) {
  const st = statSync(path);
  if (st.isFile()) return path.endsWith('.jsonl') || path.endsWith('.meta.json') ? [path] : [];
  return readdirSync(path).flatMap((name) => collect(join(path, name)));
}

const sources = process.argv.slice(2);
if (sources.length === 0) {
  console.error('usage: node scripts/export-prompts.mjs <transcript-dir-or-file> [...]');
  process.exit(1);
}
const rules = buildRules();
let count = 0;
for (const source of sources) {
  const root = statSync(source).isFile() ? dirname(source) : source;
  for (const file of collect(source)) {
    if (file.split(sep).some((part) => part === 'memory' || part === 'tool-results')) continue;
    const target = join(OUT, redactString(relative(root, file), rules));
    mkdirSync(dirname(target), { recursive: true });
    const raw = readFileSync(file, 'utf8');
    writeFileSync(target, file.endsWith('.jsonl') ? redactJsonl(raw, rules) : redactString(raw, rules));
    count += 1;
  }
}
console.log(`exported ${count} file(s) to ${OUT}/`);
