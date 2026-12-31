# Eval: skill outputs

## What it measures

Each of the 15 core skills has a script that checks its input or writes its output. This category runs that script twice:
once on a complete input and once on the same input with one thing wrong.

## Pass criteria

| Expected | What has to happen |
|---|---|
| pass | The script reports no error. Where the case names an output, that output reaches the `min` [completeness score](../../docs/output-completeness.md) |
| fail | The script reports an error or a warning with the words in `finding`. Another complaint does not count |

Some limits for `min` are below 100. The example has no recorded reviewer, date or approval, and a skill must say so
rather than fill the gap in.

## Fixtures

The inputs are the example files of the skills. `set` in [`manifest.json`](manifest.json) names the one field that a poor
case changes. This folder adds what those examples lack:

| File | Use |
|---|---|
| `diagram-purchase-request.bpmn-beta.mmd` | The example narrative as a diagram |
| `diagram-unknown-target.txt` | A flow to an element that does not exist. It is not a `.mmd` file, because the tests expect those to draw |
| `sop-purchase-request.md` | The procedure that the skill writes from the example narrative |

`pnpm run eval:test` fails when a core skill lacks a passing or a failing case.

## Score contribution

None. The weight of 100 counts only in the total that `pnpm run eval:run` prints. The validation score of a process uses
the five other categories.

## Limit

These cases run the scripts of the skills. They do not show what an agent writes when it follows a `SKILL.md`.
