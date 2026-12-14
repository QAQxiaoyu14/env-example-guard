import * as fs from 'node:fs';
import * as path from 'node:path';

/** Directories always skipped, on top of user supplied --ignore patterns. */
export const DEFAULT_IGNORED_DIRS: readonly string[] = [
  'node_modules',
  'dist',
  'build',
  '.git',
  '.hg',
  '.svn',
  'coverage',
  '.next',
  '.nuxt',
  '.output',
  '.cache',
  '.venv',
  'venv',
  '__pycache__',
  '.mypy_cache',
  '.pytest_cache',
  'vendor',
  'target',
  'out',
  '.tox',
  '.idea',
  '.vscode',
];

/** Source extensions we are willing to read. */
export const SCANNABLE_EXTENSIONS: ReadonlySet<string> = new Set([
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.vue',
  '.svelte',
  '.astro',
  '.py',
  '.go',
]);

/** Never read files larger than this (2 MiB) to keep the tool fast and safe. */
const MAX_FILE_BYTES = 2 * 1024 * 1024;

function escapeRegex(input: string): string {
  return input.replace(/[|\\{}()[\]^$+?.]/g, '\\$&');
}

/**
 * Translate a small glob subset into a RegExp.
 * Supports `*`, `**`, `?` and character-free literals.
 */
export function globToRegExp(glob: string): RegExp {
  const normalised = glob.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
  let out = '^';
  for (let i = 0; i < normalised.length; i += 1) {
    const ch = normalised[i];
    if (ch === '*') {
      if (normalised[i + 1] === '*') {
        i += 1;
        if (normalised[i + 1] === '/') {
          i += 1;
          out += '(?:.*/)?';
        } else {
          out += '.*';
        }
      } else {
        out += '[^/]*';
      }
    } else if (ch === '?') {
      out += '[^/]';
    } else {
      out += escapeRegex(ch);
    }
  }
  return new RegExp(out + '$');
}

/**
 * An ignore pattern matches when it matches the relative POSIX path, any of
 * its parent directory paths, or the basename. A directory-only pattern
 * (ending in `/`) is treated as a prefix by callers via `isIgnoredDir`.
 */
export function matchesIgnore(relativePath: string, patterns: readonly RegExp[]): boolean {
  const p = relativePath.replace(/\\/g, '/');
  const base = path.posix.basename(p);
  for (const re of patterns) {
    if (re.test(p) || re.test(base)) return true;
  }
  // Also test each ancestor so `fixtures/` and `**/generated/**` work.
  const parts = p.split('/');
  for (let i = 1; i < parts.length; i += 1) {
    const ancestor = parts.slice(0, i).join('/');
    for (const re of patterns) {
      if (re.test(ancestor) || re.test(parts[i - 1] as string)) return true;
    }
  }
  return false;
}

export interface WalkResult {
  /** Relative POSIX paths of scannable files. */
  files: string[];
}

/**
 * Walk `root` recursively without following symlinks.
 * Returns relative POSIX paths, sorted for deterministic output.
 */
export function walk(root: string, ignorePatterns: readonly RegExp[]): WalkResult {
  const files: string[] = [];

  const visit = (dir: string, relativeDir: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return; // unreadable directory: skip quietly
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const name = entry.name;
      const relative = relativeDir ? `${relativeDir}/${name}` : name;
      if (DEFAULT_IGNORED_DIRS.includes(name)) continue;
      if (matchesIgnore(relative, ignorePatterns)) continue;
      const absolute = path.join(dir, name);
      if (entry.isSymbolicLink()) continue; // never follow symlinks
      if (entry.isDirectory()) {
        visit(absolute, relative);
      } else if (entry.isFile()) {
        if (!SCANNABLE_EXTENSIONS.has(path.extname(name).toLowerCase())) continue;
        try {
          if (fs.statSync(absolute).size > MAX_FILE_BYTES) continue;
        } catch {
          continue;
        }
        files.push(relative);
      }
    }
  };

  visit(root, '');
  return { files: files.sort() };
}

/** Read a file as UTF-8, returning null for binary/unreadable files. */
export function readSource(root: string, relativePath: string): string | null {
  try {
    const buffer = fs.readFileSync(path.join(root, relativePath));
    if (buffer.includes(0)) return null;
    return buffer.toString('utf8');
  } catch {
    return null;
  }
}
