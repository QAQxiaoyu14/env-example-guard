import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { parseEnvFile, resolveEnvFile, readEnvFile, DEFAULT_ENV_FILE_NAMES } from '../src/envFile';

test('parses comments, export prefix, quoted values, empty values and inline comments', () => {
  const content = [
    '# a full-line comment',
    '',
    'PLAIN=value',
    'export EXPORTED=1',
    'DOUBLE="quoted value"',
    "SINGLE='single quoted'",
    'EMPTY=',
    'BARE',
    'INLINE=value # trailing comment',
    'QUOTED_INLINE="a b" # trailing comment',
    '   INDENTED = spaced   ',
    '#IGNORED=nope',
    'garbage line without equals',
  ].join('\n');
  const parsed = parseEnvFile(content, '.env.example');
  assert.equal(parsed.path, '.env.example');
  const byKey = new Map(parsed.declarations.map((d) => [d.key, d]));
  assert.deepEqual([...byKey.keys()], ['PLAIN', 'EXPORTED', 'DOUBLE', 'SINGLE', 'EMPTY', 'BARE', 'INLINE', 'QUOTED_INLINE', 'INDENTED']);
  assert.equal(byKey.get('PLAIN')?.value, 'value');
  assert.equal(byKey.get('EXPORTED')?.value, '1');
  assert.equal(byKey.get('DOUBLE')?.value, 'quoted value');
  assert.equal(byKey.get('SINGLE')?.value, 'single quoted');
  assert.equal(byKey.get('EMPTY')?.value, '');
  assert.equal(byKey.get('BARE')?.value, '');
  assert.equal(byKey.get('INLINE')?.value, 'value');
  assert.equal(byKey.get('QUOTED_INLINE')?.value, 'a b');
  assert.equal(byKey.get('INDENTED')?.value, 'spaced');
  assert.equal(byKey.get('PLAIN')?.line, 3);
  assert.equal(byKey.get('EXPORTED')?.line, 4);
});

test('keeps duplicate declarations with their line numbers', () => {
  const parsed = parseEnvFile('A=1\nB=2\nA=3\n', '.env.example');
  assert.deepEqual(parsed.declarations.filter((d) => d.key === 'A').map((d) => d.line), [1, 3]);
});

test('handles CRLF line endings', () => {
  const parsed = parseEnvFile('# c\r\nA=1\r\nB=2\r\n', '.env.example');
  assert.deepEqual(parsed.declarations.map((d) => [d.key, d.line]), [['A', 2], ['B', 3]]);
});

test('resolveEnvFile auto-detects .env.example before .env.sample', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eeg-env-'));
  try {
    assert.equal(resolveEnvFile(tmp), null);
    fs.writeFileSync(path.join(tmp, '.env.sample'), 'FROM_SAMPLE=1\n');
    assert.equal(resolveEnvFile(tmp)?.display, '.env.sample');
    fs.writeFileSync(path.join(tmp, '.env.example'), 'FROM_EXAMPLE=1\n');
    assert.equal(resolveEnvFile(tmp)?.display, '.env.example');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  assert.deepEqual(DEFAULT_ENV_FILE_NAMES, ['.env.example', '.env.sample']);
  assert.equal(resolveEnvFile('/definitely/not/here'), null);
});

test('resolveEnvFile honours --env-file relative and absolute paths', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eeg-env-'));
  try {
    fs.mkdirSync(path.join(tmp, 'config'));
    fs.writeFileSync(path.join(tmp, 'config', 'custom.env'), 'CUSTOM=1\n');
    const relative = resolveEnvFile(tmp, 'config/custom.env');
    assert.equal(relative?.display, 'config/custom.env');
    assert.deepEqual(readEnvFile(relative!).declarations.map((d) => d.key), ['CUSTOM']);
    const absolute = resolveEnvFile(tmp, path.join(tmp, 'config', 'custom.env'));
    assert.equal(absolute?.display, 'config/custom.env');
    assert.equal(resolveEnvFile(tmp, 'nope.env'), null);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
