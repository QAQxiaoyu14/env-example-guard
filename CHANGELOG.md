# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-14

### Added

- Initial release of `env-example-guard`, an offline checker for open source maintainers.
- CLI (`env-example-guard`) with `--env-file`, `--format text|json|markdown`,
  `--fail-on error|warning|never`, `--ignore`, `--step-summary`, `--help` and `--version`.
- Environment variable reference extraction for JavaScript/TypeScript
  (`process.env.NAME`, `process.env['NAME']`), Vite (`import.meta.env.NAME`),
  Deno (`Deno.env.get('NAME')`), Python (`os.environ['NAME']`,
  `os.environ.get('NAME')`, `os.getenv('NAME')`) and Go (`os.Getenv('NAME')`,
  `os.LookupEnv('NAME')`).
- Parsing of `.env.example` / `.env.sample` with comments, `export` prefixes,
  quoted values, inline comments and empty values.
- Four reported rules: `missing-in-example`, `unused-in-code`,
  `duplicate-key` and `suspected-secret`.
- Secret heuristics for common token prefixes and long random strings; only key
  names and locations are ever reported, never values.
- Default ignore list (`node_modules`, `dist`, `.git`, ...) plus `--ignore` globs.
- Composite GitHub Action (`action.yml`) with inputs mirroring the CLI and
  optional Markdown output in `GITHUB_STEP_SUMMARY`.
- `good` and `bad` examples with a smoke test, and 47 unit tests.
- CI workflow running typecheck, tests and the smoke test on Node 18, 20 and 22.
- MIT license, README, SECURITY.md and `.gitignore`.
