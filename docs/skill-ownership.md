# Skill ownership

Each skill package has one repository where it is edited. Every other copy is
a mirror. This page records which is which for the skills that appear in this
repository, and how to check that a mirror still matches.

## Who owns what

| Skills | Edited in | Mirrored to | Notes |
|---|---|---|---|
| The 15 core BP-SKILL packages and `okhp3-recurring-task-capture` | This repository, `skills/` | `OKHP3/skillz`, `process-capture/` | The tests, validators and evaluation suites for these packages live here. |
| `okhp3-bpmn-recoverability-audit`, `okhp3-bpmn-to-process-narrative` | This repository, `skills/` | `OKHP3/skillz`, `process-capture/`, from the first copy after 2026-12-23 | Recommended reverse-direction extensions. |
| `okhp3-skill-promotion` | `OKHP3/skillz`, `universal/` | This repository, `skills/` | A supplemental package. Change it in `skillz`. |
| The Mermaid family (`okhp3-mermaid-*`), except governance | `OKHP3/mermaid-theme-builder`, `skills/` | `OKHP3/skillz`, `mermaid/` | Not part of this repository. Listed because the BPMN skill in that family draws a flowchart for hosts without this plugin. On 2026-12-23 the origin held version 0.3.0 and the mirror 0.2.0. |
| `okhp3-mermaid-governance` | `OKHP3/skillz`, `mermaid/` | `OKHP3/mermaid-theme-builder`, `skills/` | Same version in both on 2026-12-23. |
| Project-local support skills under `.agents/skills/` | Their upstream sources | This repository | Third-party entries are pinned in `skills-lock.json`. |

## How to tell which repository owns a skill

Read the `origin` field in the `metadata` block of the mirrored `SKILL.md`. It
names the owning repository. Compare versions on fresh checkouts of both
repositories; a stale local clone gives the wrong answer.

## Rules

1. Change a skill in the repository that owns it. Carry the change to the
   mirror afterward, with the source commit named in the mirror's commit
   message.
2. A mirror is an exact copy. What a catalog needs (`origin`, `author-github`,
   `in_scope`, `out_of_scope`, and project files named in plain text) is written
   here, at the source. See DEC-032 in the
   [decision log](../app/docs/decisions.md).
3. Store text with LF line endings in every repository. A mirror committed with
   CRLF has different file hashes and reads as changed when it is not.

## Checking a mirror

With a checkout of the mirror beside this repository:

```bash
pnpm run check:skill-mirror --mirror ../skillz
```

The report gives one status for each package in `skills/`:

| Status | Meaning |
|---|---|
| `in-sync` | Every file matches. |
| `skill-md-only` | Only `SKILL.md` differs. This was normal until 2026-12-23, when the mirror still added metadata of its own. |
| `drifted` | Another file differs, or a file exists on one side only. |
| `not-mirrored` | The mirror has no package of that name. |

Line endings are ignored in the comparison. Add `--strict` to exit with an
error when any package has drifted, `--family <dir>` to compare against a
different folder of the mirror, and `--json` for machine-readable output.

## State on 2026-12-23

Before this change, compared with `OKHP3/skillz` at `17e4a13`: 15 packages
differed in `SKILL.md` only, `okhp3-recurring-task-capture` lacked its assets,
references, test and evaluation file in the mirror, and the two reverse-direction
extensions had never been copied. The skills here have moved on since (version
0.3.0 and later), so every package counts as `drifted` until the mirror takes the
next copy.
