import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReport, render, renderText, renderJson, renderMarkdown } from '../src/report';
import { compare } from '../src/compare';
import { parseEnvFile } from '../src/envFile';
import { scanSource } from '../src/scanner';

const decls = parseEnvFile('PORT=3000\nUNUSED=1\nPORT=3001\n', '.env.example').declarations;
const refs = scanSource('process.env.PORT; process.env.HOST;', 'src/app.ts');
const issues = compare('.env.example', decls, refs);

test('buildReport counts errors and warnings', () => {
  const report = buildReport('.', '.env.example', issues);
  assert.equal(report.tool, 'env-example-guard');
  assert.equal(report.version, '0.1.0');
  assert.equal(report.envFile, '.env.example');
  assert.equal(report.summary.total, issues.length);
  assert.equal(report.summary.errors, 1); // HOST missing
  assert.equal(report.summary.warnings, 2); // UNUSED + duplicate PORT
});

test('text format lists keys, locations and a summary', () => {
  const text = renderText(buildReport('.', '.env.example', issues));
  assert.match(text, /env-example-guard v0\.1\.0/);
  assert.match(text, /\[ERROR\] HOST/);
  assert.match(text, /src\/app\.ts:1/);
  assert.match(text, /\[WARNING\] PORT/);
  assert.match(text, /Summary: 1 error\(s\), 2 warning\(s\)/);
});

test('json format is parseable, structured and value-free', () => {
  const raw = renderJson(buildReport('.', '.env.example', issues));
  const parsed = JSON.parse(raw);
  assert.equal(parsed.envFile, '.env.example');
  assert.deepEqual(Object.keys(parsed).sort(), ['envFile', 'issues', 'root', 'summary', 'tool', 'version']);
  assert.deepEqual(Object.keys(parsed.issues[0]).sort(), ['key', 'kind', 'locations', 'message', 'severity']);
  assert.ok(!('value' in parsed.issues[0]));
  assert.equal(raw, JSON.stringify(parsed, null, 2));
  assert.ok(!raw.includes('3000'));
  assert.ok(!raw.includes('3001'));
});

test('markdown format is a GitHub Step Summary friendly table', () => {
  const md = renderMarkdown(buildReport('.', '.env.example', issues));
  assert.ok(md.startsWith('## env-example-guard v0.1.0'));
  assert.match(md, /\| Severity \| Rule \| Key \| Message \| Location \|/);
  assert.match(md, /`missing-in-example`/);
  assert.match(md, /`HOST`/);
  assert.match(md, /Values are never printed/);
});

test('all formats handle a clean report', () => {
  const report = buildReport('.', '.env.example', []);
  assert.match(renderText(report), /No issues found/);
  assert.match(renderMarkdown(report), /✅ No issues found/);
  assert.equal(JSON.parse(renderJson(report)).summary.total, 0);
  assert.equal(render(report, 'text'), renderText(report));
  assert.equal(render(report, 'json'), renderJson(report));
  assert.equal(render(report, 'markdown'), renderMarkdown(report));
});
