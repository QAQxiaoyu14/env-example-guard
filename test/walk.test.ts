import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { walk, globToRegExp, matchesIgnore, DEFAULT_IGNORED_DIRS, SCANNABLE_EXTENSIONS } from '../src/walk';

function withTmp(fn: (dir: string) => void): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eeg-walk-'));
  try { fn(dir); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('default ignored directories always include node_modules, dist and .git', () => {
  assert.ok(DEFAULT_IGNORED_DIRS.includes('node_modules'));
  assert.ok(DEFAULT_IGNORED_DIRS.includes('dist'));
  assert.ok(DEFAULT_IGNORED_DIRS.includes('.git'));
  assert.ok(SCANNABLE_EXTENSIONS.has('.py') && SCANNABLE_EXTENSIONS.has('.go') && SCANNABLE_EXTENSIONS.has('.ts'));
});

test('walk skips ignored directories and non-source extensions', () => {
  withTmp((dir) => {
    for (const sub of ['src', 'node_modules/pkg', 'dist', '.git', 'coverage']) fs.mkdirSync(path.join(dir, sub), { recursive: true });
    fs.writeFileSync(path.join(dir, 'src', 'a.ts'), 'process.env.A');
    fs.writeFileSync(path.join(dir, 'src', 'b.py'), 'os.getenv("B")');
    fs.writeFileSync(path.join(dir, 'src', 'notes.md'), 'process.env.NOT_SCANNED');
    fs.writeFileSync(path.join(dir, 'node_modules', 'pkg', 'x.js'), 'process.env.NOT_SCANNED');
    fs.writeFileSync(path.join(dir, 'dist', 'y.js'), 'process.env.NOT_SCANNED');
    fs.writeFileSync(path.join(dir, '.git', 'z.ts'), 'process.env.NOT_SCANNED');
    assert.deepEqual(walk(dir, []).files, ['src/a.ts', 'src/b.py']);
  });
});

test('--ignore patterns are appended and support globs', () => {
  withTmp((dir) => {
    for (const sub of ['src', 'generated', 'fixtures']) fs.mkdirSync(path.join(dir, sub), { recursive: true });
    fs.writeFileSync(path.join(dir, 'src', 'keep.ts'), 'process.env.KEEP');
    fs.writeFileSync(path.join(dir, 'src', 'auto.gen.ts'), 'process.env.GEN');
    fs.writeFileSync(path.join(dir, 'generated', 'g.ts'), 'process.env.G');
    fs.writeFileSync(path.join(dir, 'fixtures', 'f.ts'), 'process.env.F');
    const patterns = ['generated', '*.gen.ts', '**/fixtures/**'].map(globToRegExp);
    assert.deepEqual(walk(dir, patterns).files, ['src/keep.ts']);
  });
});

test('globToRegExp and matchesIgnore handle **, * and ?', () => {
  assert.ok(globToRegExp('*.gen.ts').test('src/auto.gen.ts') === false);
  assert.ok(matchesIgnore('src/auto.gen.ts', ['*.gen.ts'].map(globToRegExp)));
  assert.ok(matchesIgnore('a/b/fixtures/x.ts', ['**/fixtures/**'].map(globToRegExp)));
  assert.ok(matchesIgnore('docs/file1.md', ['file?.md'].map(globToRegExp)));
  assert.ok(!matchesIgnore('src/keep.ts', ['*.gen.ts'].map(globToRegExp)));
});

test('symlinks are never followed', () => {
  withTmp((dir) => {
    fs.mkdirSync(path.join(dir, 'src'));
    fs.writeFileSync(path.join(dir, 'src', 'a.ts'), 'process.env.A');
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'eeg-outside-'));
    try {
      fs.writeFileSync(path.join(outside, 'secret.ts'), 'process.env.OUTSIDE');
      fs.symlinkSync(outside, path.join(dir, 'linked'));
      assert.deepEqual(walk(dir, []).files, ['src/a.ts']);
    } finally {
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });
});
