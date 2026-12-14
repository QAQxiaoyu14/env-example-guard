import type { Declaration, SecretFinding } from './types';

/**
 * Well-known credential/token prefixes. Only the *presence* of a prefix is
 * ever reported; the value itself is never included in a finding.
 */
export const TOKEN_PREFIXES: readonly string[] = [
  'ghp_', 'gho_', 'ghu_', 'ghs_', 'ghr_', 'github_pat_',
  'glpat-', 'gldt-', 'xoxb-', 'xoxa-', 'xoxp-', 'xoxr-', 'xoxs-',
  'sk-', 'sk_live_', 'sk_test_', 'rk_live_', 'pk_live_',
  'AKIA', 'ASIA', 'AIza', 'SG.', 'eyJ',
  'npm_', 'pypi-', 'dop_v1_', 'shpat_', 'shpca_', 'sq0atp-',
  '-----BEGIN', 'Bearer ', 'Basic ',
];

/** Lower-cased markers that identify placeholder/example values. */
const PLACEHOLDER_MARKERS: readonly string[] = [
  'your', 'example', 'changeme', 'change_me', 'change-me', 'placeholder',
  'replace', 'dummy', 'sample', 'todo', 'fixme', 'insert', 'xxx',
  'fake', 'mock', 'localhost', 'set-me', 'setme', 'here', 'optional',
  'description', 'the-value', 'my-', 'test-key', 'not-a-real', 'redacted',
  'paste', 'fill', 'value-here', 'key-here', 'abc123', 'foobar',
];

function looksLikePlaceholder(value: string): boolean {
  const lower = value.toLowerCase();
  if (lower.length === 0) return true;
  if (/[<>$(){}[\]]/.test(value)) return true; // <your-key>, ${KEY}, etc.
  if (/\s/.test(value)) return true; // human phrases, not secrets
  if (/^(none|null|undefined|true|false|default|value|key|secret|token|password|password_here|-+|_+|0+)$/i.test(lower)) return true;
  return PLACEHOLDER_MARKERS.some((marker) => lower.includes(marker));
}

function looksLikeLongRandom(value: string): boolean {
  if (value.length < 32 || value.length > 512) return false;
  if (!/^[A-Za-z0-9+/=_-]+$/.test(value)) return false;
  if (/^https?:\/\//i.test(value)) return false;
  const unique = new Set(value).size;
  const hasLower = /[a-z]/.test(value);
  const hasUpper = /[A-Z]/.test(value);
  const hasDigit = /[0-9]/.test(value);
  const varied = unique >= 12 && (hasLower || hasUpper) && (hasDigit || hasUpper);
  // Hex digests and base64-ish blobs are suspicious by construction.
  const hexBlob = /^[a-fA-F0-9]{40,}$/.test(value);
  return hexBlob || varied;
}

/**
 * Detect values that look like real credentials in an example file.
 *
 * SECURITY CONTRACT: findings only ever contain a key, a line number and a
 * fixed generic `reason`. No part of the value is returned, logged or printed.
 */
export function detectSecrets(declarations: readonly Declaration[]): SecretFinding[] {
  const findings: SecretFinding[] = [];
  for (const decl of declarations) {
    const value = decl.value;
    if (looksLikePlaceholder(value)) continue;
    if (TOKEN_PREFIXES.some((prefix) => value.startsWith(prefix))) {
      findings.push({ key: decl.key, line: decl.line, reason: 'value starts with a well-known token or credential prefix' });
      continue;
    }
    if (looksLikeLongRandom(value)) {
      findings.push({ key: decl.key, line: decl.line, reason: 'value looks like a long random string or digest' });
    }
  }
  return findings;
}
