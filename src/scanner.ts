import type { Reference } from './types';

interface Extractor {
  language: string;
  regex: RegExp;
  /** Index of the capture group holding the variable name. */
  group: number;
}

const NAME = '([A-Za-z_][A-Za-z0-9_]*)';
const QUOTE = "(['\"`])";
const WS = '\\s*';

const EXTRACTORS: readonly Extractor[] = [
  // JavaScript / TypeScript: process.env.NAME and process.env['NAME']
  { language: 'node-dot', regex: new RegExp(`\\bprocess${WS}\\.${WS}env${WS}\\.${WS}${NAME}\\b`, 'g'), group: 1 },
  { language: 'node-bracket', regex: new RegExp(`\\bprocess${WS}\\.${WS}env${WS}\\[${WS}['"]${NAME}['"]${WS}\\]`, 'g'), group: 1 },
  // Vite / JS modules: import.meta.env.NAME
  { language: 'import-meta-dot', regex: new RegExp(`\\bimport${WS}\\.${WS}meta${WS}\\.${WS}env${WS}\\.${WS}${NAME}\\b`, 'g'), group: 1 },
  { language: 'import-meta-bracket', regex: new RegExp(`\\bimport${WS}\\.${WS}meta${WS}\\.${WS}env${WS}\\[${WS}['"]${NAME}['"]${WS}\\]`, 'g'), group: 1 },
  // Deno: Deno.env.get('NAME')
  { language: 'deno', regex: new RegExp(`\\bDeno${WS}\\.${WS}env${WS}\\.${WS}get${WS}\\(${WS}['"]${NAME}['"]`, 'g'), group: 1 },
  // Python: os.environ['NAME'], os.environ.get('NAME'), os.getenv('NAME')
  { language: 'python-environ', regex: new RegExp(`\\bos${WS}\\.${WS}environ${WS}\\[${WS}['"]${NAME}['"]${WS}\\]`, 'g'), group: 1 },
  { language: 'python-environ-get', regex: new RegExp(`\\bos${WS}\\.${WS}environ${WS}\\.${WS}get${WS}\\(${WS}['"]${NAME}['"]`, 'g'), group: 1 },
  { language: 'python-getenv', regex: new RegExp(`\\bos${WS}\\.${WS}getenv${WS}\\(${WS}['"]${NAME}['"]`, 'g'), group: 1 },
  // Go: os.Getenv("NAME"), os.LookupEnv("NAME")
  { language: 'go-getenv', regex: new RegExp(`\\bos${WS}\\.${WS}Getenv${WS}\\(${WS}${QUOTE}${NAME}\\1`, 'g'), group: 2 },
  { language: 'go-lookupenv', regex: new RegExp(`\\bos${WS}\\.${WS}LookupEnv${WS}\\(${WS}${QUOTE}${NAME}\\1`, 'g'), group: 2 },
];

/** Skip obvious comment lines so documentation snippets are not counted. */
function isCommentLine(line: string): boolean {
  const t = line.trimStart();
  return t.startsWith('//') || t.startsWith('#') || t.startsWith('*') || t.startsWith('/*') || t.startsWith('<!--');
}

/** Extract all environment variable references from one source file. */
export function scanSource(content: string, file: string): Reference[] {
  const found = new Map<string, Reference>();
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] as string;
    if (isCommentLine(line)) continue;
    const lineNumber = i + 1;
    for (const extractor of EXTRACTORS) {
      extractor.regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = extractor.regex.exec(line)) !== null) {
        const key = match[extractor.group];
        if (!key) continue;
        const id = `${key}:${file}:${lineNumber}:${extractor.language}`;
        if (!found.has(id)) found.set(id, { key, file, line: lineNumber, language: extractor.language });
        if (extractor.regex.lastIndex === match.index) extractor.regex.lastIndex += 1;
      }
    }
  }
  return [...found.values()];
}

/** Merge references into a key -> locations map (deduplicated). */
export function groupReferences(references: readonly Reference[]): Map<string, { file: string; line: number }[]> {
  const grouped = new Map<string, { file: string; line: number }[]>();
  const seen = new Set<string>();
  for (const ref of references) {
    const id = `${ref.key}:${ref.file}:${ref.line}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const list = grouped.get(ref.key) ?? [];
    list.push({ file: ref.file, line: ref.line });
    grouped.set(ref.key, list);
  }
  for (const list of grouped.values()) {
    list.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  }
  return grouped;
}
