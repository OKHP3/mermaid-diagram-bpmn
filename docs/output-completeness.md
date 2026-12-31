# How complete is a skill's output?

`pnpm run score:outputs <file or folder>` scores the files that the 15 core process skills write. It lists what is missing.

```bash
pnpm run score:outputs process/purchase-request
pnpm run score:outputs process/purchase-request/raci.md --min 90
```

Files are recognized by name. With `--min`, the command fails when a file scores lower. `--json` prints the result as data.

## What the score means

The score is the share of required fields that hold something, from 0 to 100. It is rounded down, so 100 means nothing is
missing. "Not recorded", "TBD", "n/a" and similar words count as missing, because the skills write them where a fact is
unknown.

**It measures completeness, not quality.** A wrong owner scores as well as the right one. A low score can also be honest:
a procedure nobody has approved yet should say so, and loses points for it.

## What each file needs

| File | Skill | Required |
|---|---|---|
| `pir.yaml` | `okhp3-process-intake-and-scope` | The skill's own weighted score, `score-intake-completeness.mjs` |
| `stakeholder-register.yaml` | `okhp3-stakeholder-and-role-mapping` | Process, date, at least two stakeholders. For each: id, name, department, role, interest, influence, engagement |
| `question-plan.yaml` | `okhp3-elicitation-interviews` | Process, source, at least one question. For each: id, section, type, question, probe, expected output |
| `as-is-process.yaml` | `okhp3-as-is-process-capture` | Process, baseline status, date, method, who captured it, at least three steps. For each: id, description, actor, entry and exit criteria, quality |
| `pns.yaml` | `okhp3-process-narrative-authoring` | The skill's own weighted score, `score-pns-quality.mjs` |
| `bpmn-beta.mmd` | `okhp3-visual-process-modeling` | No errors, a title, a description, a start and an end. Every step has a label and a connector |
| `gap-analysis.yaml` | `okhp3-process-gap-exception-analysis` | Process, source, summary, both lists. For each gap: type, severity, description, cause, impact, action. For each exception: trigger, handling, severity, action |
| `future-state.yaml` | `okhp3-future-state-change-strategy` | Process, date, designer, source, resolved gaps, new steps, and change items with type, effort, risk and owner |
| `decision-model.yaml` | `okhp3-decision-model-authoring` | Process, source, at least one decision with inputs, outputs, hit policy and rules. For each rule: conditions, output, note |
| `validation-report.yaml` | `okhp3-process-validation-scoring` | Process, date, reviewer, scores, band, publication result, nine rules with their status |
| `measures-register.yaml` | `okhp3-process-measures-controls` | Process, source, at least one KPI with formula, data source, target, frequency, owner and activities |
| `controls-register.yaml` | `okhp3-process-measures-controls` | Process, source, at least one control with type, activities, frequency, evidence and owner |
| `sop.md` | `okhp3-sop-work-instructions` | Document header, purpose, scope, definitions, responsibilities, steps with an actor |
| `raci.md` | `okhp3-raci-governance-matrix` | Every activity has someone responsible and exactly one accountable role |
| `sipoc.md` | `okhp3-sipoc-generation` | All five columns have an entry |
| `MANIFEST.yaml` | `okhp3-publication-handoff-packaging` | Process, date, version, quality band and score. The five required files are present, each with its sha256 |

The exact field names are in `SPECS` in [`scripts/score-output-completeness.mjs`](../scripts/score-output-completeness.mjs).

## Which check to use

| Question | Check |
|---|---|
| Is anything left out of this file? | This score |
| Is this file valid, and may it be published? | `run-validation-suite.mjs` of `okhp3-process-validation-scoring` |
| Do the skills' own scripts still work? | `pnpm run eval:run` |
