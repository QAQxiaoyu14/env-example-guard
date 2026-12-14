import type { Format, Issue, Report } from './types';
import { formatLocations } from './compare';

export const VERSION = '0.1.0';
export const TOOL_NAME = 'env-example-guard';

const KIND_TITLES: Record<Issue['kind'], string> = {
  'missing-in-example': 'Used in code but missing from the example file',
  'unused-in-code': 'Declared but never used in code',
  'duplicate-key': 'Duplicate declarations',
  'suspected-secret': 'Possible real credentials (value redacted)',
};

export function buildReport(root: string, envFilePath: string, issues: readonly Issue[]): Report {
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  return {
    tool: TOOL_NAME,
    version: VERSION,
    root,
    envFile: envFilePath,
    summary: { errors, warnings, total: issues.length },
    issues: [...issues],
  };
}

export function renderText(report: Report): string {
  const lines: string[] = [];
  lines.push(`${TOOL_NAME} v${VERSION}`);
  lines.push(`root: ${report.root}`);
  lines.push(`env file: ${report.envFile}`);
  lines.push('');
  if (report.issues.length === 0) {
    lines.push('No issues found. The example file is in sync with the code.');
  } else {
    for (const kind of Object.keys(KIND_TITLES) as Issue['kind'][]) {
      const group = report.issues.filter((i) => i.kind === kind);
      if (group.length === 0) continue;
      lines.push(`${KIND_TITLES[kind]} (${group.length})`);
      lines.push('-'.repeat(KIND_TITLES[kind].length + 4));
      for (const issue of group) {
        lines.push(`  [${issue.severity.toUpperCase()}] ${issue.key}`);
        lines.push(`    ${issue.message}`);
        lines.push(`    at ${formatLocations(issue.locations)}`);
      }
      lines.push('');
    }
  }
  lines.push(
    `Summary: ${report.summary.errors} error(s), ${report.summary.warnings} warning(s), ${report.summary.total} issue(s) total.`,
  );
  return lines.join('\n');
}

export function renderJson(report: Report): string {
  return JSON.stringify(report, null, 2);
}

export function renderMarkdown(report: Report): string {
  const lines: string[] = [];
  lines.push(`## ${TOOL_NAME} v${VERSION}`);
  lines.push('');
  lines.push(`- **Root:** \`${report.root}\``);
  lines.push(`- **Example file:** \`${report.envFile}\``);
  lines.push(`- **Errors:** ${report.summary.errors} · **Warnings:** ${report.summary.warnings} · **Total:** ${report.summary.total}`);
  lines.push('');
  if (report.issues.length === 0) {
    lines.push('✅ No issues found. The example file is in sync with the code.');
    return lines.join('\n');
  }
  lines.push('| Severity | Rule | Key | Message | Location |');
  lines.push('| --- | --- | --- | --- | --- |');
  for (const issue of report.issues) {
    const loc = formatLocations(issue.locations).replace(/\|/g, '\\|');
    lines.push(
      `| ${issue.severity === 'error' ? '❌ error' : '⚠️ warning'} | \`${issue.kind}\` | \`${issue.key}\` | ${issue.message.replace(/\|/g, '\\|')} | ${loc} |`,
    );
  }
  lines.push('');
  lines.push('> Values are never printed. Only key names and locations are reported.');
  return lines.join('\n');
}

export function render(report: Report, format: Format): string {
  switch (format) {
    case 'json': return renderJson(report);
    case 'markdown': return renderMarkdown(report);
    default: return renderText(report);
  }
}
