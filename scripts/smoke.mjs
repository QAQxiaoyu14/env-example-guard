#!/usr/bin/env node
/**
 * End-to-end smoke test: runs the built CLI against examples/good and
 * examples/bad and asserts real exit codes and output content.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(root, 'build', 'src', 'cli.js');
const good = path.join(root, 'examples', 'good');
const bad = path.join(root, 'examples', 'bad');
const secret = 'ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const hex = 'a7f3c9e1b2d4086fa9c3e5b7d19f0a2c4e6';
let checks = 0;

function run(...args) {
  // `--` ends Node's own option parsing (Node >= 20.6 claims --env-file).
  return spawnSync(process.execPath, ['--', cli, ...args], { encoding: 'utf8' });
}
function check(condition, label) {
  assert.ok(condition, `smoke failed: ${label}`);
  checks += 1;
  console.log(`  ok - ${label}`);
}

if (!fs.existsSync(cli)) {
  console.error('build/src/cli.js is missing; run `npm run build` first');
  process.exit(1);
}

console.log('smoke: examples/good');
const goodRun = run(good);
check(goodRun.status === 0, 'good example exits 0');
check(/No issues found/.test(goodRun.stdout), 'good example is clean');
check(!goodRun.stdout.includes('replace-me'), 'good example does not print values');

console.log('smoke: examples/bad (text)');
const badRun = run(bad);
check(badRun.status === 1, 'bad example exits 1 with default --fail-on error');
for (const key of ['DATABASE_URL', 'VITE_API_URL', 'MISSING_PY', 'MISSING_GO', 'MISSING_DENO', 'UNUSED_FLAG', 'PORT', 'API_TOKEN', 'SESSION_SECRET']) {
  check(badRun.stdout.includes(key), `bad example reports ${key}`);
}
check(/7 error\(s\), 3 warning\(s\)/.test(badRun.stdout), 'bad example summary counts');
check(!badRun.stdout.includes(secret) && !badRun.stdout.includes(hex), 'text output contains no secret values');

console.log('smoke: formats and fail-on');
const json = JSON.parse(run(bad, '--format', 'json').stdout);
const kinds = new Set(json.issues.map((i) => i.kind));
check(['missing-in-example', 'unused-in-code', 'duplicate-key', 'suspected-secret'].every((k) => kinds.has(k)), 'json output contains all four rules');
check(json.summary.errors === 7 && json.summary.warnings === 3, 'json summary counts');
check(!JSON.stringify(json).includes(secret) && !JSON.stringify(json).includes(hex), 'json output contains no secret values');
check(run(bad, '--format', 'markdown').stdout.startsWith('## env-example-guard'), 'markdown output is a step summary');
check(run(bad, '--fail-on', 'never').status === 0, '--fail-on never exits 0');
check(run(bad, '--fail-on', 'warning').status === 1, '--fail-on warning exits 1');
check(run(good, '--fail-on', 'warning').status === 0, 'good example passes strict mode');

console.log('smoke: options');
const ignored = JSON.parse(run(bad, '--format', 'json', '--ignore', 'src/config.py,src/main.go').stdout);
const ignoredKeys = ignored.issues.map((i) => i.key);
check(!ignoredKeys.includes('MISSING_PY') && !ignoredKeys.includes('MISSING_GO'), '--ignore removes files from the scan');
check(run(bad, '--env-file', '.env.example').status === 1, '--env-file accepts an explicit path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eeg-smoke-'));
try {
  const summary = path.join(tmp, 'summary.md');
  const res = spawnSync(process.execPath, ['--', cli, bad, '--format', 'text', '--step-summary'], {
    encoding: 'utf8', env: { ...process.env, GITHUB_STEP_SUMMARY: summary },
  });
  check(res.status === 1, '--step-summary run exits with findings');
  check(fs.existsSync(summary) && /\| Severity \| Rule \| Key \|/.test(fs.readFileSync(summary, 'utf8')), 'GITHUB_STEP_SUMMARY receives markdown');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(`\nsmoke: OK (${checks} checks passed)`);
