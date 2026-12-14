# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 0.1.x | ✅ |

## Reporting a vulnerability

Please report security issues privately by opening a GitHub Security Advisory
("Report a vulnerability") on the repository, or by contacting the maintainers
through the repository's security contact. Do not open a public issue for an
exploitable vulnerability. Include a description, reproduction steps and the
affected version. We aim to acknowledge reports within 7 days.

## Security design of the tool

`env-example-guard` is designed to be safe to run on untrusted repositories:

- **Offline by design.** No network requests, no package downloads and no
  telemetry. The scanner only reads local files.
- **No code execution.** Scanned source files are read as text and matched with
  regular expressions. They are never imported, evaluated, compiled or spawned.
  Symlinks are not followed and files over 2 MiB are skipped.
- **Values are never printed.** Only variable *names*, file paths, line numbers
  and generic rule messages appear in text, JSON and Markdown reports. Parsed
  values stay in memory for the secret heuristics and are never serialized.
  The `suspected-secret` rule reports only the key name and its location plus a
  fixed generic reason.
- **Least privilege CI.** The CI workflow requests only `contents: read`, and
  all third-party actions are pinned to full commit SHAs with version comments.
- **Injection-safe Action inputs.** All Action inputs are passed to the shell
  through environment variables instead of being interpolated into the script.

## Note on `suspected-secret` findings

The secret detection is heuristic and conservative: it may miss unusual
credentials and may flag harmless long strings. A finding is a prompt to review
the example file, not proof of a leaked secret. Rotate any credential that was
ever committed, regardless of what this tool reports.
