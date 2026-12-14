import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectSecrets, TOKEN_PREFIXES } from '../src/secrets';
import { parseEnvFile } from '../src/envFile';
import { compare } from '../src/compare';
import { renderText, renderJson, renderMarkdown, buildReport } from '../src/report';

function findings(content: string) {
  return detectSecrets(parseEnvFile(content, '.env.example').declarations);
}

test('detects well-known token prefixes', () => {
  const content = [
    'GH=ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
    'OPENAI=sk-liveABCDEFGHIJKLMNOPQRSTUVWXYZ',
    'AWS=AKIA3F7QWERTYUIOP9ZX2M',
    'SLACK=' + 'xoxb-' + '1234567890-ABCDEFGHIJKLMNOP',
    'JWT=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature',
  ].join('\n');
  assert.deepEqual(findings(content).map((f) => f.key), ['GH', 'OPENAI', 'AWS', 'SLACK', 'JWT']);
  assert.ok(findings(content).every((f) => f.reason.startsWith('value starts with')));
});

test('detects long random strings and hex digests', () => {
  const content = [
    'HEX=a7f3c9e1b2d4086fa9c3e5b7d19f0a2c4e6',
    'BLOB=Xy7pQ2mVn9Ks4Lt8Rz1Wc6Hb3Jd0Fg5Au2Eo',
  ].join('\n');
  assert.deepEqual(findings(content).map((f) => f.key), ['HEX', 'BLOB']);
});

test('does not flag placeholders, empty values, localhost or short values', () => {
  const content = [
    'PORT=3000',
    'EMPTY=',
    'API_KEY=replace-me',
    'TOKEN=your-token-here',
    'URL=postgresql://localhost:5432/app',
    'DESC="<insert your key>"',
    'MODE=debug',
    'QUOTED="changeme"',
  ].join('\n');
  assert.deepEqual(findings(content), []);
});

test('findings carry only key, line and a generic reason', () => {
  const f = findings('TOKEN=ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789')[0];
  assert.deepEqual(Object.keys(f ?? {}).sort(), ['key', 'line', 'reason']);
  assert.equal(f?.line, 1);
  assert.ok(!JSON.stringify(f).includes('ghp_'));
  assert.ok(TOKEN_PREFIXES.includes('ghp_'));
});

test('assert output of every renderer contains no real value', () => {
  const secret = 'ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const hex = 'a7f3c9e1b2d4086fa9c3e5b7d19f0a2c4e6';
  const decls = parseEnvFile(`API_TOKEN=${secret}\nSESSION=${hex}\n`, '.env.example').declarations;
  const issues = compare('.env.example', decls, []);
  assert.equal(issues.filter((i) => i.kind === 'suspected-secret').length, 2);
  const report = buildReport('.', '.env.example', issues);
  for (const output of [renderText(report), renderJson(report), renderMarkdown(report), JSON.stringify(issues)]) {
    assert.ok(!output.includes(secret), 'text/json/markdown must not contain the token value');
    assert.ok(!output.includes(hex), 'text/json/markdown must not contain the hex value');
    assert.ok(!output.includes('ghp_'), 'must not even contain the token prefix');
  }
  assert.ok(renderMarkdown(report).includes('API_TOKEN'));
  assert.ok(renderMarkdown(report).includes('redact it'));
});
