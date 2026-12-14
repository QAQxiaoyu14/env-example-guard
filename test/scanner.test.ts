import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scanSource, groupReferences } from '../src/scanner';

function keys(content: string, file = 'src/app.ts'): string[] {
  return [...new Set(scanSource(content, file).map((r) => r.key))].sort();
}

test('extracts process.env.NAME and process.env["NAME"]', () => {
  const src = [
    "const port = process.env.PORT;",
    "const db = process.env['DATABASE_URL'];",
    'const cache = process.env["CACHE_HOST"];',
    'const opts = { a: process.env.A, b: process.env.B };',
  ].join('\n');
  assert.deepEqual(keys(src), ['A', 'B', 'CACHE_HOST', 'DATABASE_URL', 'PORT']);
  const refs = scanSource(src, 'src/app.ts');
  assert.equal(refs.find((r) => r.key === 'DATABASE_URL')?.language, 'node-bracket');
  assert.equal(refs.find((r) => r.key === 'PORT')?.language, 'node-dot');
  assert.equal(refs.find((r) => r.key === 'A')?.line, 4);
});

test('extracts import.meta.env.NAME and bracket form', () => {
  const src = [
    'const url = import.meta.env.VITE_API_URL;',
    "const mode = import.meta.env['VITE_MODE'];",
  ].join('\n');
  assert.deepEqual(keys(src), ['VITE_API_URL', 'VITE_MODE']);
  assert.equal(scanSource(src, 'a.ts')[0]?.language, 'import-meta-dot');
});

test('extracts Deno.env.get("NAME")', () => {
  assert.deepEqual(keys("const token = Deno.env.get('DENO_TOKEN');"), ['DENO_TOKEN']);
  assert.equal(scanSource("Deno.env.get('DENO_TOKEN')", 'a.ts')[0]?.language, 'deno');
});

test('extracts Python os.environ, os.environ.get and os.getenv', () => {
  const src = [
    "a = os.environ['PY_A']",
    'b = os.environ.get("PY_B")',
    "c = os.getenv('PY_C')",
  ].join('\n');
  assert.deepEqual(keys(src, 'app.py'), ['PY_A', 'PY_B', 'PY_C']);
  const langs = scanSource(src, 'app.py').map((r) => r.language).sort();
  assert.deepEqual(langs, ['python-environ', 'python-environ-get', 'python-getenv']);
});

test('extracts Go os.Getenv and os.LookupEnv', () => {
  const src = [
    'a := os.Getenv("GO_A")',
    'b, ok := os.LookupEnv("GO_B")',
  ].join('\n');
  assert.deepEqual(keys(src, 'main.go'), ['GO_A', 'GO_B']);
  assert.deepEqual(scanSource(src, 'main.go').map((r) => r.language).sort(), ['go-getenv', 'go-lookupenv']);
});

test('skips comment lines and ignores non-env text', () => {
  const src = [
    '// process.env.COMMENTED',
    '# os.getenv("PY_COMMENTED")',
    '/* os.Getenv("GO_COMMENTED") */',
    '* process.env.DOC_LINE',
    'const real = process.env.REAL_KEY;',
    'const notAnEnv = obj.env.NOT_ENV;',
  ].join('\n');
  assert.deepEqual(keys(src), ['REAL_KEY']);
});

test('deduplicates identical references and records file/line', () => {
  const src = ['process.env.A;', 'process.env.A;', "process.env['A'];"].join('\n');
  const refs = scanSource(src, 'x.ts');
  assert.equal(refs.length, 3); // two dot matches (different lines) + one bracket
  const grouped = groupReferences(refs);
  assert.equal(grouped.get('A')?.length, 3);
  assert.deepEqual(grouped.get('A'), [
    { file: 'x.ts', line: 1 },
    { file: 'x.ts', line: 2 },
    { file: 'x.ts', line: 3 },
  ]);
});

test('handles all languages in one mixed document', () => {
  const src = [
    'process.env.NODE_X',
    "process.env['NODE_Y']",
    'import.meta.env.VITE_Z',
    "Deno.env.get('DENO_W')",
    "os.environ['PY_V']",
    "os.getenv('PY_U')",
    'os.Getenv("GO_T")',
  ].join('\n');
  assert.deepEqual(keys(src), ['DENO_W', 'GO_T', 'NODE_X', 'NODE_Y', 'PY_U', 'PY_V', 'VITE_Z']);
});
