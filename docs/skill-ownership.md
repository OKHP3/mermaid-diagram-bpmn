# Skill ownership

Each skill package has one repository where it is edited. Every other copy is
a mirror. This page records which is which for the skills that appear in this
repository, and how to check that a mirror still matches.

The [ReFolDec family map](https://github.com/OKHP3/refoldec/blob/main/ECOSYSTEM.md#the-family-map) shows how the writing and diagramming projects fit together.

## Who owns what

| Skills | Edited in | Mirrored to | Notes |
|---|---|---|---|
| The 15 core BP-SKILL packages | This repository, `skills/` | `OKHP3/skillz`, `process-capture/` | The tests, validators and evaluation suites for these packages live here. |
| `okhp3-recurring-task-capture` | `OKHP3/skillz` per registry | This repository, `skills/` | Both copies hold the same files. See the section below. |
| `okhp3-bpmn-recoverability-audit`, `okhp3-bpmn-to-process-narrative` | This repository, `skills/` | `OKHP3/skillz`, `process-capture/`, from the first copy after 2026-12-23 | Recommended reverse-direction extensions. |
| `okhp3-process-version-comparison` | This repository, `skills/` | No mirror is required for the initial review. | The comparison extension uses the shared PNS reader and validator. |
| `okhp3-skill-promotion` | `OKHP3/skillz`, `universal/` | This repository, `skills/` | A supplemental package. Change it in `skillz`. |
| The Mermaid family (`okhp3-mermaid-*`), except governance | `OKHP3/mermaid-theme-builder`, `skills/` | `OKHP3/skillz`, `mermaid/` | Not part of this repository. Listed because the BPMN skill in that family draws a flowchart for hosts without this plugin. On 2026-12-23 the origin held version 0.3.0 and the mirror 0.2.0. On 2026-12-30 these eight packages matched file for file. |
| `okhp3-mermaid-governance` | `OKHP3/skillz`, `mermaid/` | `OKHP3/mermaid-theme-builder`, `skills/` | Same version in both on 2026-12-23. |
| Project-local support skills under `.agents/skills/` | Their upstream sources | This repository | Third-party entries are pinned in `skills-lock.json`. |

## How to tell which repository owns a skill

Read the `origin` field in the `metadata` block of the mirrored `SKILL.md`. It
names the owning repository. Compare the full package on current checkouts
of both repositories. Matching version numbers can hide missing files.

### Recurring task capture

This guide previously assigned `okhp3-recurring-task-capture` to BPMN.
The [local package](../skills/okhp3-recurring-task-capture/SKILL.md),
the [Skillz package](https://github.com/OKHP3/skillz/blob/461fe764b8c9116d8c6c7ac6cf7037f5a8b0b144/process-capture/okhp3-recurring-task-capture/SKILL.md)
and the [Skillz registry](https://github.com/OKHP3/skillz/blob/461fe764b8c9116d8c6c7ac6cf7037f5a8b0b144/docs/skill-surfaces.baseline.json)
all identify Skillz as the owner. At that review only the BPMN copy included
assets, references, evaluations and a
[test](../skills/okhp3-recurring-task-capture/tests/validate-skill.test.mjs).

That is settled. On 2026-12-31 the two packages matched file for file at
version 1.1.0 (Skillz `bd50701`). Version 1.1.1 was written here, so Skillz
needs a copy of it. Until then `check:skill-mirror` reports the package as
`drifted`.

## Rules

1. Change a skill in the repository that owns it. Carry the change to the
   mirror afterward, with the source commit named in the mirror's commit
   message.
2. A mirror is an exact copy. What a catalog needs (`origin`, `author-github`,
   `in_scope`, `out_of_scope`, and project files named in plain text) is written
   in the owning repository. See DEC-032 in the
   [decision log](../app/docs/decisions.md).
3. Store text with LF line endings in every repository. A mirror committed with
   CRLF has different file hashes and reads as changed when it is not.
4. Skillz scans every package it receives with two security scanners. They read
   scripts and tests, and one of them stops halfway in a file that has a template
   string (`${...}`) and a call it cannot prove harmless. Write
   `text.match(/x/)`, not `/x/.exec(text)`. Call Node functions as
   `fs.readFileSync(...)` after `await import('node:fs')`. In tests, build
   messages with `+`, and run a script through `tests/run-cli.mjs`, which starts
   no program.

## Checking a mirror

With a checkout of the mirror beside this repository:

```bash
pnpm run check:skill-mirror --mirror ../skillz
```

The report gives one status for each package in `skills/`:

| Status | Meaning |
|---|---|
| `in-sync` | Every file matches. |
| `skill-md-only` | Only `SKILL.md` differs. Check the instructions and the metadata against the source. |
| `drifted` | Another file differs, or a file exists on one side only. |
| `not-mirrored` | The mirror has no package of that name. |

Use `--strict` before promoting an existing copy. Both `skill-md-only` and
`drifted` fail the check with exit code 1. A package absent from this family
remains visible as `not-mirrored` and does not require promotion. Check the
expected package list separately. Without `--strict`, differences are informational.

The comparison folds CRLF to LF in UTF-8 text. Files containing NUL bytes
or invalid UTF-8 are compared byte for byte. Use `--family <dir>` to select
another family and `--json` for machine-readable output.

## State on 2026-12-23

Before this change, compared with `OKHP3/skillz` at `17e4a13`: 15 packages
differed in `SKILL.md` only, `okhp3-recurring-task-capture` lacked its assets,
references, test and evaluation file in the mirror, and the two reverse-direction
extensions had never been copied. The skills here have moved on since (version
0.3.0 and later), so every package counts as `drifted` until the mirror takes the
next copy.
