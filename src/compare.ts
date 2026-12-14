import type { Declaration, Issue, Location, Reference, SecretFinding } from './types';
import { groupReferences } from './scanner';
import { detectSecrets } from './secrets';

const KIND_ORDER: Record<Issue['kind'], number> = {
  'missing-in-example': 0,
  'suspected-secret': 1,
  'duplicate-key': 2,
  'unused-in-code': 3,
};

export function formatLocations(locations: readonly Location[]): string {
  return locations.map((l) => `${l.file}:${l.line}`).join(', ');
}

/**
 * Build the four categories of issues.
 *
 * SECURITY CONTRACT: only key names, line numbers and generic messages are
 * used. Declaration values stay inside this module.
 */
export function compare(
  envFilePath: string,
  declarations: readonly Declaration[],
  references: readonly Reference[],
  secretFindings?: readonly SecretFinding[],
): Issue[] {
  const issues: Issue[] = [];
  const grouped = groupReferences(references);
  const declaredLines = new Map<string, number[]>();
  for (const decl of declarations) {
    const lines = declaredLines.get(decl.key) ?? [];
    lines.push(decl.line);
    declaredLines.set(decl.key, lines);
  }

  // 1. Used in code but not declared in the example file (error).
  for (const [key, locations] of grouped) {
    if (declaredLines.has(key)) continue;
    issues.push({
      kind: 'missing-in-example',
      severity: 'error',
      key,
      message: `used in code but not declared in ${envFilePath}`,
      locations,
    });
  }

  // 2. Declared in the example file but never referenced in code (warning).
  for (const [key, lines] of declaredLines) {
    if (grouped.has(key)) continue;
    issues.push({
      kind: 'unused-in-code',
      severity: 'warning',
      key,
      message: 'declared in the example file but not referenced in code',
      locations: lines.map((line) => ({ file: envFilePath, line })),
    });
  }

  // 3. Duplicate declarations of the same key (warning).
  for (const [key, lines] of declaredLines) {
    if (lines.length < 2) continue;
    issues.push({
      kind: 'duplicate-key',
      severity: 'warning',
      key,
      message: `declared ${lines.length} times in ${envFilePath}`,
      locations: lines.slice(1).map((line) => ({ file: envFilePath, line })),
    });
  }

  // 4. Values that look like real secrets (error). Key and location only.
  const findings = secretFindings ?? detectSecrets(declarations);
  for (const finding of findings) {
    issues.push({
      kind: 'suspected-secret',
      severity: 'error',
      key: finding.key,
      message: `possible real credential in ${envFilePath} (${finding.reason}); redact it`,
      locations: [{ file: envFilePath, line: finding.line }],
    });
  }

  issues.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'error' ? -1 : 1;
    if (a.kind !== b.kind) return KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
    if (a.key !== b.key) return a.key.localeCompare(b.key);
    const la = a.locations[0]?.line ?? 0;
    const lb = b.locations[0]?.line ?? 0;
    return la - lb;
  });
  return issues;
}
