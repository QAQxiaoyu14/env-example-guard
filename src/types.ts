/** Severity of a reported issue. */
export type Severity = 'error' | 'warning';

/** The four problem categories reported by env-example-guard. */
export type IssueKind =
  | 'missing-in-example'
  | 'unused-in-code'
  | 'duplicate-key'
  | 'suspected-secret';

/** A source location. `file` is always relative to the scanned root. */
export interface Location {
  file: string;
  line: number;
}

/**
 * A single finding.
 *
 * SECURITY: an Issue never carries an environment variable *value*. Only key
 * names and locations are ever put into a report.
 */
export interface Issue {
  kind: IssueKind;
  severity: Severity;
  key: string;
  message: string;
  locations: Location[];
}

/** A key declared in an env example file. `value` is internal-only. */
export interface Declaration {
  key: string;
  line: number;
  /** @internal Never serialize or print this field. Used only for secret heuristics. */
  value: string;
}

/** Result of parsing an env example file (values are kept out of public output). */
export interface EnvFile {
  /** Path as provided by the caller (relative to root when possible). */
  path: string;
  declarations: Declaration[];
}

/** A reference to an environment variable found in source code. */
export interface Reference {
  key: string;
  file: string;
  line: number;
  /** Which extractor matched, useful for debugging and tests. */
  language: string;
}

/** A suspected real secret. Contains a generic reason, never the value. */
export interface SecretFinding {
  key: string;
  line: number;
  /** Generic, value-free description of why the value looks suspicious. */
  reason: string;
}

export type Format = 'text' | 'json' | 'markdown';
export type FailOn = 'error' | 'warning' | 'never';

export interface Summary {
  errors: number;
  warnings: number;
  total: number;
}

export interface Report {
  tool: string;
  version: string;
  root: string;
  envFile: string;
  summary: Summary;
  issues: Issue[];
}

export interface GuardOptions {
  root: string;
  envFilePath?: string;
  format: Format;
  failOn: FailOn;
  ignore: string[];
  stepSummary: boolean;
}
