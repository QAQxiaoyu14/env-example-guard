import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Declaration, EnvFile } from './types';

/** Env example files looked up, in order, when --env-file is not given. */
export const DEFAULT_ENV_FILE_NAMES: readonly string[] = ['.env.example', '.env.sample'];

const KEY_PATTERN = /^([A-Za-z_][A-Za-z0-9_]*)\s*(?:=\s*(.*))?$/;

/**
 * Remove an inline `# comment` from an unquoted value and unwrap quotes.
 * The returned string is INTERNAL ONLY and must never be printed.
 */
function parseValue(raw: string): string {
  let rest = raw.trim();
  if (rest.startsWith('"') || rest.startsWith("'")) {
    const quote = rest[0] as string;
    let value = '';
    let closed = false;
    for (let i = 1; i < rest.length; i += 1) {
      const ch = rest[i] as string;
      if (ch === '\\' && quote === '"' && i + 1 < rest.length) {
        i += 1;
        value += rest[i] as string;
      } else if (ch === quote) {
        closed = true;
        rest = rest.slice(i + 1);
        break;
      } else {
        value += ch;
      }
    }
    // An unterminated quote is treated as a literal value; the rest is a comment.
    return closed ? value : value;
  }
  const comment = rest.search(/\s+#/);
  if (comment !== -1) rest = rest.slice(0, comment);
  return rest.trim();
}

/** Parse the contents of a dotenv-style example file. */
export function parseEnvFile(content: string, filePath: string): EnvFile {
  const declarations: Declaration[] = [];
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    let line = (lines[i] as string).trim();
    if (line === '' || line.startsWith('#')) continue;
    if (/^export\s+/.test(line)) line = line.replace(/^export\s+/, '');
    const match = KEY_PATTERN.exec(line);
    if (!match) continue; // malformed lines are ignored, never echoed
    const key = match[1] as string;
    const value = parseValue(match[2] ?? '');
    declarations.push({ key, line: lineNumber, value });
  }
  return { path: filePath, declarations };
}

export interface ResolvedEnvFile {
  /** Absolute path on disk. */
  absolute: string;
  /** Path shown in reports (relative to root whenever possible). */
  display: string;
}

/** Resolve the env example file, honouring --env-file and the default names. */
export function resolveEnvFile(root: string, explicit?: string): ResolvedEnvFile | null {
  if (explicit) {
    const absolute = path.isAbsolute(explicit) ? explicit : path.resolve(root, explicit);
    if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) return null;
    const relative = path.relative(root, absolute).replace(/\\/g, '/');
    return {
      absolute,
      display: relative.startsWith('..') ? absolute.replace(/\\/g, '/') : relative,
    };
  }
  for (const name of DEFAULT_ENV_FILE_NAMES) {
    const absolute = path.join(root, name);
    if (fs.existsSync(absolute) && fs.statSync(absolute).isFile()) {
      return { absolute, display: name };
    }
  }
  return null;
}

export function readEnvFile(resolved: ResolvedEnvFile): EnvFile {
  const content = fs.readFileSync(resolved.absolute, 'utf8');
  return parseEnvFile(content, resolved.display);
}
