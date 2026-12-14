import * as path from 'node:path';
import type { FailOn, GuardOptions, Issue, Reference, Report } from './types';
import { resolveEnvFile, readEnvFile } from './envFile';
import { walk, globToRegExp, readSource } from './walk';
import { scanSource } from './scanner';
import { compare } from './compare';
import { buildReport } from './report';

export class GuardError extends Error {}

export interface GuardResult {
  report: Report;
  issues: Issue[];
  exitCode: number;
  /** Number of source files actually read (useful for tests and diagnostics). */
  scannedFiles: number;
}

export function computeExitCode(issues: readonly Issue[], failOn: FailOn): number {
  if (failOn === 'never') return 0;
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  if (failOn === 'error') return errors > 0 ? 1 : 0;
  return errors > 0 || warnings > 0 ? 1 : 0;
}

/**
 * Run the full offline check.
 *
 * SECURITY CONTRACT: no network access, no execution of scanned code, and no
 * environment variable values in the returned report.
 */
export function runGuard(options: GuardOptions): GuardResult {
  const root = path.resolve(options.root);
  const resolved = resolveEnvFile(root, options.envFilePath);
  if (!resolved) {
    const target = options.envFilePath ?? '.env.example / .env.sample';
    throw new GuardError(`example env file not found: ${target}`);
  }
  const envFile = readEnvFile(resolved);
  const patterns = options.ignore.map(globToRegExp);
  const { files } = walk(root, patterns);
  const references: Reference[] = [];
  for (const file of files) {
    const content = readSource(root, file);
    if (content === null) continue;
    references.push(...scanSource(content, file));
  }
  const issues = compare(envFile.path, envFile.declarations, references);
  const report = buildReport(options.root, envFile.path, issues);
  return {
    report,
    issues,
    exitCode: computeExitCode(issues, options.failOn),
    scannedFiles: files.length,
  };
}

export { parseEnvFile, resolveEnvFile, DEFAULT_ENV_FILE_NAMES } from './envFile';
export { scanSource, groupReferences } from './scanner';
export { compare, formatLocations } from './compare';
export { detectSecrets, TOKEN_PREFIXES } from './secrets';
export { buildReport, render, renderText, renderJson, renderMarkdown, VERSION, TOOL_NAME } from './report';
export { walk, globToRegExp, matchesIgnore, DEFAULT_IGNORED_DIRS } from './walk';
export type * from './types';
