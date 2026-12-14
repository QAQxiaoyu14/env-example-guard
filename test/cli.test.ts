import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { spawnSync } from 'node:child_process';

const CLI = path.resolve(__dirname, '../src/cli.js');
const ROOT = path.resolve(__dirname, '../..');
const GOOD = path.join(ROOT, 'examples', 'good');
const BAD = path.join(ROOT, 'examples', 'bad');
const SECRET_TOKEN = 'ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const SECRET_HEX = 'a7f3c9e1b2d4086fa9c3e5b7d19f0a2c4e6';

function run(args: readonly string[], env: Record<string, string> = {}) {
  // `--` ends Node's own option parsing (Node >= 20.6 claims --env-file).
  return spawnSync(process.execPath, ['--', CLI, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
}

function jsonOf(args: readonly string[]) {
  const res = run([...args, '--format', 'json']);
  return JSON.parse(res.stdout);
}

test('good example exits 0 with a clean text report', () => {
  const res = run([GOOD]);
  assert.equal(res.status, 0);
  assert.match(res.stdout, /No issues found/);
  assert.match(res.stdout, /env file: \.env\.example/);
});

test('bad example exits 1 by default and reports all four rule kinds', () => {
  const res = run([BAD]);
  assert.equal(res.status, 1);
  for (const key of ['DATABASE_URL', 'MISSING_PY', 'MISSING_GO', 'MISSING_DENO', 'VITE_API_URL', 'UNUSED_FLAG', 'PORT', 'API_TOKEN', 'SESSION_SECRET']) {
    assert.ok(res.stdout.includes(key), `expected ${key} in report`);
  }
  const parsed = jsonOf([BAD]);
  assert.deepEqual([...new Set(parsed.issues.map((i: { kind: string }) => i.kind))].sort(), [
    'duplicate-key', 'missing-in-example', 'suspected-secret', 'unused-in-code',
  ]);
  assert.equal(parsed.summary.errors, 7);
  assert.equal(parsed.summary.warnings, 3);
});

test('--fail-on maps to exit codes', () => {
  assert.equal(run([BAD, '--fail-on', 'error']).status, 1);
  assert.equal(run([BAD, '--fail-on', 'warning']).status, 1);
  assert.equal(run([BAD, '--fail-on', 'never']).status, 0);
  assert.equal(run([GOOD, '--fail-on', 'warning']).status, 0);
  assert.equal(run([GOOD, '--fail-on=never']).status, 0);
});

test('json format is valid and markdown format is a summary table', () => {
  const json = run([BAD, '--format', 'json']);
  assert.equal(json.status, 1);
  const parsed = JSON.parse(json.stdout);
  assert.equal(parsed.tool, 'env-example-guard');
  assert.equal(parsed.version, '0.1.0');
  assert.ok(Array.isArray(parsed.issues));
  const md = run([BAD, '--format', 'markdown']);
  assert.match(md.stdout, /^## env-example-guard v0\.1\.0/);
  assert.match(md.stdout, /\| Severity \| Rule \| Key \| Message \| Location \|/);
});

test('--env-file selects an explicit example file', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eeg-cli-'));
  try {
    fs.writeFileSync(path.join(tmp, 'custom.sample'), 'PORT=3000\n');
    fs.writeFileSync(path.join(tmp, 'app.ts'), 'process.env.PORT;\n');
    const res = run([tmp, '--env-file', 'custom.sample']);
    assert.equal(res.status, 0);
    assert.match(res.stdout, /env file: custom\.sample/);
    assert.equal(run([tmp, '--env-file', 'missing.env']).status, 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('--ignore appends extra ignore patterns', () => {
  const parsed = jsonOf([BAD, '--ignore', 'src/config.py,src/main.go', '--ignore', 'src/deno.ts']);
  const keys = parsed.issues.map((i: { key: string }) => i.key);
  assert.ok(!keys.includes('MISSING_PY'));
  assert.ok(!keys.includes('MISSING_GO'));
  assert.ok(!keys.includes('MISSING_DENO'));
  assert.ok(keys.includes('DATABASE_URL'));
});

test('GITHUB_STEP_SUMMARY receives a markdown report when --step-summary is set', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eeg-cli-'));
  try {
    const summary = path.join(tmp, 'summary.md');
    const res = run([BAD, '--format', 'text', '--step-summary'], { GITHUB_STEP_SUMMARY: summary });
    assert.equal(res.status, 1);
    assert.match(res.stdout, /env-example-guard v0\.1\.0/); // stdout keeps chosen format
    assert.ok(fs.existsSync(summary));
    const written = fs.readFileSync(summary, 'utf8');
    assert.match(written, /^## env-example-guard/);
    assert.match(written, /\| Severity \| Rule \| Key \| Message \| Location \|/);
    assert.ok(!written.includes(SECRET_TOKEN));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('usage errors and missing env files exit 2', () => {
  assert.equal(run(['--format', 'xml']).status, 2);
  assert.match(run(['--format', 'xml']).stderr, /invalid --format/);
  assert.equal(run(['--fail-on', 'sometimes']).status, 2);
  assert.equal(run(['--unknown-flag']).status, 2);
  assert.equal(run(['--env-file']).status, 2);
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'eeg-cli-'));
  try {
    assert.equal(run([empty]).status, 2);
    assert.match(run([empty]).stderr, /example env file not found/);
  } finally {
    fs.rmSync(empty, { recursive: true, force: true });
  }
});

test('--help and --version', () => {
  const help = run(['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /Usage:/);
  assert.match(help.stdout, /--fail-on/);
  assert.equal(run(['--version']).stdout.trim(), '0.1.0');
});

test('no output anywhere ever contains a real env value', () => {
  const outputs = [
    run([BAD]).stdout + run([BAD]).stderr,
    run([BAD, '--format', 'json']).stdout,
    run([BAD, '--format', 'markdown']).stdout,
  ];
  for (const out of outputs) {
    assert.ok(!out.includes(SECRET_TOKEN));
    assert.ok(!out.includes(SECRET_HEX));
    assert.ok(!out.includes('ghp_'));
    assert.ok(!out.includes('3001'));
  }
});

test('never executes scanned code (no side effects)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eeg-cli-'));
  try {
    const marker = path.join(tmp, 'PWNED');
    fs.writeFileSync(path.join(tmp, '.env.example'), 'EVIL=1\n');
    fs.writeFileSync(path.join(tmp, 'evil.ts'), `require('fs').writeFileSync(${JSON.stringify(marker)}, 'x');\nprocess.env.EVIL;\n`);
    assert.equal(run([tmp]).status, 0);
    assert.ok(!fs.existsSync(marker));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('scanner source contains no network calls', () => {
  const srcDir = path.join(ROOT, 'src');
  for (const file of fs.readdirSync(srcDir)) {
    const content = fs.readFileSync(path.join(srcDir, file), 'utf8');
    assert.ok(!/\b(fetch|axios|http\.request|https\.request|node:https|node:http|XMLHttpRequest)\s*\(/.test(content), `${file} must not make network calls`);
  }
});
