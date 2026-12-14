import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compare } from '../src/compare';
import { computeExitCode } from '../src/index';
import { parseEnvFile } from '../src/envFile';
import { scanSource } from '../src/scanner';
import type { Issue } from '../src/types';

function kinds(issues: readonly Issue[]): string[] {
  return issues.map((i) => `${i.kind}:${i.key}`);
}

test('reports a variable used in code but absent from the example file as an error', () => {
  const decls = parseEnvFile('PORT=3000\n', '.env.example').declarations;
  const refs = scanSource('process.env.PORT; process.env.HOST;', 'app.ts');
  const issues = compare('.env.example', decls, refs);
  const missing = issues.find((i) => i.kind === 'missing-in-example');
  assert.equal(missing?.key, 'HOST');
  assert.equal(missing?.severity, 'error');
  assert.deepEqual(missing?.locations, [{ file: 'app.ts', line: 1 }]);
  assert.ok(!kinds(issues).includes('missing-in-example:PORT'));
});

test('reports a declared but unused variable as a warning', () => {
  const decls = parseEnvFile('PORT=3000\nUNUSED=yes\n', '.env.example').declarations;
  const issues = compare('.env.example', decls, []);
  const unused = issues.find((i) => i.kind === 'unused-in-code' && i.key === 'UNUSED');
  assert.equal(unused?.key, 'UNUSED');
  assert.equal(unused?.severity, 'warning');
  assert.deepEqual(unused?.locations, [{ file: '.env.example', line: 2 }]);
});

test('reports duplicate keys once, pointing at repeated lines', () => {
  const decls = parseEnvFile('A=1\nA=2\nA=3\n', '.env.example').declarations;
  const issues = compare('.env.example', decls, [{ key: 'A', file: 'a.ts', line: 1, language: 'node-dot' }]);
  const dup = issues.filter((i) => i.kind === 'duplicate-key');
  assert.equal(dup.length, 1);
  assert.deepEqual(dup[0]?.locations, [{ file: '.env.example', line: 2 }, { file: '.env.example', line: 3 }]);
  assert.match(dup[0]?.message ?? '', /declared 3 times/);
});

test('clean example and matching code produce no issues', () => {
  const decls = parseEnvFile('A=1\nB=2\n', '.env.example').declarations;
  const refs = scanSource('process.env.A; process.env["B"];', 'app.ts');
  assert.deepEqual(compare('.env.example', decls, refs), []);
});

test('issues are sorted with errors first and deterministic key order', () => {
  const decls = parseEnvFile('Z=1\nA=1\n', '.env.example').declarations;
  const refs = scanSource('process.env.B; process.env.C;', 'a.ts');
  const issues = compare('.env.example', decls, refs);
  assert.deepEqual(issues.map((i) => i.severity), ['error', 'error', 'warning', 'warning']);
  assert.deepEqual(issues.map((i) => i.key), ['B', 'C', 'A', 'Z']);
});

test('computeExitCode follows the --fail-on level', () => {
  const decls = parseEnvFile('A=1\nUNUSED=1\n', '.env.example').declarations;
  const refs = scanSource('process.env.MISSING;', 'a.ts');
  const issues = compare('.env.example', decls, refs);
  assert.ok(issues.some((i) => i.severity === 'error'));
  assert.ok(issues.some((i) => i.severity === 'warning'));
  assert.equal(computeExitCode(issues, 'error'), 1);
  assert.equal(computeExitCode(issues, 'warning'), 1);
  assert.equal(computeExitCode(issues, 'never'), 0);
  assert.equal(computeExitCode([], 'error'), 0);
  assert.equal(computeExitCode([], 'warning'), 0);
  assert.equal(computeExitCode(issues.filter((i) => i.severity === 'warning'), 'error'), 0);
  assert.equal(computeExitCode(issues.filter((i) => i.severity === 'warning'), 'warning'), 1);
});

test('never leaks declaration values into any issue field', () => {
  const decls = parseEnvFile('SECRET=ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789\n', '.env.example').declarations;
  const issues = compare('.env.example', decls, []);
  const text = JSON.stringify(issues);
  assert.ok(!text.includes('ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'));
  assert.ok(text.includes('suspected-secret'));
});
