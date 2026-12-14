#!/usr/bin/env node
import * as fs from 'node:fs';
import type { FailOn, Format, GuardOptions } from './types';
import { GuardError, runGuard } from './index';
import { render, renderMarkdown, VERSION, TOOL_NAME } from './report';

export class UsageError extends Error {}

export interface ParsedArgs extends GuardOptions {
  help: boolean;
  version: boolean;
}

export const HELP_TEXT = `${TOOL_NAME} v${VERSION} - offline check that code env vars match your example env file

Usage:
  env-example-guard [path] [options]

Arguments:
  path                    Root directory to scan (default: current directory)

Options:
  --env-file <path>       Path to .env.example / .env.sample (default: auto-detect)
  --format <text|json|markdown>   Output format (default: text)
  --fail-on <error|warning|never> When to exit non-zero (default: error)
  --ignore <pattern>      Extra ignore glob, repeatable or comma-separated
  --step-summary          Append a Markdown report to GITHUB_STEP_SUMMARY
  -h, --help              Show this help
  -v, --version           Show version

Exit codes:
  0  no issues at the chosen fail-on level (or --fail-on never)
  1  issues at or above the chosen fail-on level
  2  usage error, missing example file, or unreadable input

Security: no network access, no code execution, environment variable values are
never printed. Only key names and locations appear in reports.`;

const FORMATS: readonly Format[] = ['text', 'json', 'markdown'];
const FAIL_ON_VALUES: readonly FailOn[] = ['error', 'warning', 'never'];

function needValue(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (value === undefined || value.startsWith('--')) throw new UsageError(`missing value for ${flag}`);
  return value;
}

export function parseArgs(argv: readonly string[]): ParsedArgs {
  const parsed: ParsedArgs = {
    root: '.',
    format: 'text',
    failOn: 'error',
    ignore: [],
    stepSummary: false,
    help: false,
    version: false,
  };
  const args = [...argv];
  const positional: string[] = [];

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] as string;
    if (arg === '-h' || arg === '--help') { parsed.help = true; continue; }
    if (arg === '-v' || arg === '--version') { parsed.version = true; continue; }
    if (arg === '--step-summary') { parsed.stepSummary = true; continue; }
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      const flag = eq === -1 ? arg : arg.slice(0, eq);
      const inline = eq === -1 ? undefined : arg.slice(eq + 1);
      const take = (): string => {
        if (inline !== undefined) return inline;
        const v = needValue(args, i, flag);
        i += 1;
        return v;
      };
      switch (flag) {
        case '--env-file':
          parsed.envFilePath = take();
          break;
        case '--format': {
          const v = take();
          if (!FORMATS.includes(v as Format)) throw new UsageError(`invalid --format value: ${v}`);
          parsed.format = v as Format;
          break;
        }
        case '--fail-on': {
          const v = take();
          if (!FAIL_ON_VALUES.includes(v as FailOn)) throw new UsageError(`invalid --fail-on value: ${v}`);
          parsed.failOn = v as FailOn;
          break;
        }
        case '--ignore': {
          const v = take();
          parsed.ignore.push(...v.split(',').map((s) => s.trim()).filter(Boolean));
          break;
        }
        default:
          throw new UsageError(`unknown option: ${flag}`);
      }
      continue;
    }
    positional.push(arg);
  }
  if (positional.length > 1) throw new UsageError('only one positional path argument is allowed');
  if (positional.length === 1) parsed.root = positional[0] as string;
  return parsed;
}

/**
 * Node >= 20.6 claims `--env-file` as its own CLI option even when it appears
 * after the script name. Recover it from `process.execArgv` so that invoking
 * `node cli.js --env-file foo` still works. Callers may also use `node -- cli.js`
 * to end Node's option parsing entirely.
 */
export function recoverNodeEnvFileArg(argv: readonly string[]): string[] {
  const result = [...argv];
  if (result.some((a) => a === '--env-file' || a.startsWith('--env-file='))) return result;
  const exec = process.execArgv;
  const idx = exec.indexOf('--env-file');
  if (idx !== -1 && exec[idx + 1]) return [...result, '--env-file', exec[idx + 1] as string];
  const inline = exec.find((a) => a.startsWith('--env-file='));
  if (inline) return [...result, inline];
  return result;
}

/** CLI entry point. Returns the exit code instead of calling process.exit(). */
export function main(argv: readonly string[] = recoverNodeEnvFileArg(process.argv.slice(2))): number {
  let parsed: ParsedArgs;
  try {
    parsed = parseArgs(argv);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${TOOL_NAME}: ${message}\n${HELP_TEXT}\n`);
    return 2;
  }
  if (parsed.help) { process.stdout.write(`${HELP_TEXT}\n`); return 0; }
  if (parsed.version) { process.stdout.write(`${VERSION}\n`); return 0; }

  try {
    const result = runGuard(parsed);
    process.stdout.write(`${render(result.report, parsed.format)}\n`);
    if (parsed.stepSummary && process.env.GITHUB_STEP_SUMMARY) {
      try {
        fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${renderMarkdown(result.report)}\n`, 'utf8');
      } catch {
        process.stderr.write(`${TOOL_NAME}: warning: could not write GITHUB_STEP_SUMMARY\n`);
      }
    }
    return result.exitCode;
  } catch (error) {
    const message = error instanceof GuardError ? error.message : `unexpected error: ${error instanceof Error ? error.message : String(error)}`;
    process.stderr.write(`${TOOL_NAME}: ${message}\n`);
    return 2;
  }
}

if (require.main === module) {
  process.exitCode = main();
}
