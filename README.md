# env-example-guard

**Offline checker for open source maintainers.** It scans the environment
variables actually used in your repository's source code and compares them with
the variables declared in `.env.example` (or `.env.sample`), then reports where
the documentation has fallen behind.

No network access, no execution of scanned code, and **environment variable
values are never printed** — reports contain only key names and locations.

## Why

`.env.example` is the first thing a new contributor reads, and it silently rots:
a new `process.env.NEW_FLAG` lands in a PR, the example file is not updated, and
the next person gets a confusing runtime error. `env-example-guard` makes that
drift visible in CI.

## Requirements

- Node.js >= 18 (no runtime dependencies)
- TypeScript is only needed to build from source

## Install / build

```bash
npm ci
npm run build
node build/src/cli.js .            # or: npm exec env-example-guard -- .
```

When installed as a package, the `env-example-guard` bin points at
`build/src/cli.js`.

## Usage

```bash
# Scan the current directory, auto-detecting .env.example then .env.sample
env-example-guard

# Scan a specific directory with an explicit example file
env-example-guard ./my-project --env-file config/example.env

# Machine-readable output, ignore generated files, never fail the build
env-example-guard . --format json --fail-on never --ignore 'generated,**/*.gen.ts'

# Strict mode: warnings also fail
env-example-guard . --fail-on warning --format markdown
```

> **Node >= 20.6 note.** Node itself claims `--env-file` as a CLI option, even
> after the script name. The CLI recovers the value from `process.execArgv`, but
> if you invoke it directly with `node`, prefer ending Node's option parsing
> with `--`:
> `node -- build/src/cli.js . --env-file config/example.env`.

### Options

| Option | Values | Default | Description |
| --- | --- | --- | --- |
| `path` (positional) | directory | `.` | Root directory to scan |
| `--env-file` | path | auto-detect | Example env file, relative to the root or absolute |
| `--format` | `text`, `json`, `markdown` | `text` | Output format |
| `--fail-on` | `error`, `warning`, `never` | `error` | Issue level that produces exit code 1 |
| `--ignore` | glob | — | Extra ignore pattern; repeatable or comma-separated |
| `--step-summary` | flag | off | Append a Markdown report to `GITHUB_STEP_SUMMARY` |
| `-h`, `--help` | flag | — | Show help |
| `-v`, `--version` | flag | — | Show version |

`--ignore` supports `*`, `**` and `?`. A pattern matches the relative path, any
parent directory, or a basename. Example: `--ignore 'fixtures,**/*.gen.ts'`.

### Always ignored directories

`node_modules`, `dist`, `build`, `.git`, `.hg`, `.svn`, `coverage`, `.next`,
`.nuxt`, `.output`, `.cache`, `.venv`, `venv`, `__pycache__`, `.mypy_cache`,
`.pytest_cache`, `vendor`, `target`, `out`, `.tox`, `.idea`, `.vscode`.

Only source-like extensions are read (`.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`,
`.tsx`, `.mts`, `.cts`, `.vue`, `.svelte`, `.astro`, `.py`, `.go`). Symlinks
are never followed and files larger than 2 MiB are skipped.

## Rules

| Rule | Severity | Meaning |
| --- | --- | --- |
| `missing-in-example` | error | The variable is referenced in code but not declared in the example file. The main "docs fell behind" signal. |
| `suspected-secret` | error | A declared value looks like a real credential (known token prefix, long random string or hex digest). Reports **only the key and its line**, plus a generic reason — never the value. |
| `duplicate-key` | warning | The same key is declared more than once; locations point at the repeated lines. |
| `unused-in-code` | warning | The key is declared in the example file but no supported reference to it was found in code. |

Errors and warnings map to `--fail-on`. Secret detection is heuristic and
conservative: common placeholders (`replace-me`, `your-key-here`,
`<insert value>`, `localhost` URLs, short values, empties) are not flagged.

### Exit codes

| Code | Meaning |
| --- | --- |
| `0` | No issues at or above the chosen `--fail-on` level (or `--fail-on never`) |
| `1` | At least one issue at or above the chosen `--fail-on` level |
| `2` | Usage error, missing/unreadable example file, or unexpected error |

`--fail-on error` fails only on `missing-in-example` / `suspected-secret`;
`--fail-on warning` also fails on `duplicate-key` / `unused-in-code`.

## Supported reference syntaxes

| Language / runtime | Syntax |
| --- | --- |
| Node.js / JS / TS | `process.env.NAME`, `process.env['NAME']`, `process.env["NAME"]` |
| Vite / ESM | `import.meta.env.NAME`, `import.meta.env['NAME']` |
| Deno | `Deno.env.get('NAME')` |
| Python | `os.environ['NAME']`, `os.environ.get('NAME')`, `os.getenv('NAME')` |
| Go | `os.Getenv("NAME")`, `os.LookupEnv("NAME")` |

Obvious comment lines (`//`, `#`, `*`, `/*`, `<!--`) are skipped so
documentation snippets are not counted as references.

### Example env file parsing

Comments, blank lines, `export` prefixes, single/double quotes, inline comments,
empty values and bare keys are supported:

```dotenv
# comment
PORT=3000
export LOG_LEVEL=debug
API_URL="https://example.invalid" # inline comment
OPTIONAL_KEY=
```

## GitHub Action

This repository ships a composite action (`action.yml`). Inputs mirror the CLI.

```yaml
name: Env docs
on: [push, pull_request]

permissions:
  contents: read

jobs:
  env-example-guard:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4.4.0
      - uses: ./  # or: uses: owner/env-example-guard@v0.1.0
        with:
          path: '.'
          env-file: '.env.example'
          format: 'text'
          fail-on: 'error'
          ignore: 'generated,**/*.gen.ts'
          step-summary: 'true'
```

With `step-summary: 'true'` (the default) a Markdown version of the report is
appended to `$GITHUB_STEP_SUMMARY`, so findings show up on the job summary page
regardless of the chosen `format`. All inputs are passed to the shell via
environment variables, not string interpolation.

## Output formats

`text` — grouped, human-readable findings with `file:line` locations.

`json` — stable structure for scripts:

```json
{
  "tool": "env-example-guard",
  "version": "0.1.0",
  "root": ".",
  "envFile": ".env.example",
  "summary": { "errors": 1, "warnings": 0, "total": 1 },
  "issues": [
    {
      "kind": "missing-in-example",
      "severity": "error",
      "key": "NEW_FLAG",
      "message": "used in code but not declared in .env.example",
      "locations": [{ "file": "src/app.ts", "line": 12 }]
    }
  ]
}
```

`markdown` — a table suitable for `GITHUB_STEP_SUMMARY` or a PR comment.
No format contains a `value` field.

## Examples and development

`examples/good` is fully in sync (exit 0); `examples/bad` deliberately triggers
all four rules (exit 1).

```bash
npm run typecheck   # tsc --noEmit
npm run test        # build + 47 node:test unit tests
npm run smoke       # end-to-end CLI checks on examples/good and examples/bad
```

## Security

See [SECURITY.md](SECURITY.md). In short: offline, no execution of scanned code,
no value printing, no symlink following, least-privilege CI.

## License

[MIT](LICENSE)
