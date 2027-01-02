---
name: okhp3-process-validation-scoring
description: "Orchestrate the full V1–V9 validation suite across all BP-SKILL process artifacts and produce a 0-100 quality score with band classification. Use this skill when the user wants to validate a complete process documentation set before publication; when they ask \\\"is this ready to publish\\\", \\\"validate the process docs\\\", \\\"run the quality check\\\", or \\\"what is the quality score\\\". Also use it to check whether an agent skill still says what an approved process diagram says. Do not use it to validate a single artifact in isolation — run that artifact's own validate script directly instead. Produces a validation report with per-artifact scores, rule-level findings, band classification (A–D), and a publication gate verdict."
license: "MIT"
compatibility: "Interpreting the result needs no special runtime. scripts/run-validation-suite.mjs orchestrates five underlying .mjs validators and needs a JavaScript runtime that executes ES modules (Node.js); no minimum version is pinned in this repository. If it cannot run, run each artifact's own validate script individually and combine results by hand per references/validation-rules.md, and say so in your output rather than presenting a composite score as machine-computed."
metadata:
  bp_skill_version: 0.4.0
  status: "core"
  version: "0.8.3"
  origin: "OKHP3/mermaid-diagram-bpmn"
  author-github: "https://github.com/OKHP3"
  in_scope: "V1 to V9 validation and quality scoring across a complete process documentation set."
  out_of_scope: "Single-artifact validation, fabricated evidence, production certification, or publication without the required gate."
  author: "OverKill Hill P³"
  project: "BP-SKILL: Business Process Agent Skill Suite"
  category: "process-quality"
  standards_refs: "ISO 9001:2015 §9.1 (Monitoring, measurement, analysis and evaluation); BABOK v3 §7.6 (Analyse Potential Value and Recommend Solution); BPM CBOK v4 §8 (Process Performance Management)"
  produces: validation-report.yaml
  consumes: pns.yaml, pir.yaml
  depends_on: "okhp3-process-narrative-authoring"
  tags: "validation, quality-scoring, V1-V9, publication-gate, process-quality, ISO9001, BPM-CBOK"
  triggers: "validate the process; quality check; is this ready to publish; run the validation suite; quality score; publication gate; check the process docs; V1 through V9; does the skill match the diagram"
  homepage: "https://github.com/OKHP3/mermaid-diagram-bpmn/tree/main/skills/okhp3-process-validation-scoring"
  repository: "https://github.com/OKHP3/mermaid-diagram-bpmn"
---

# okhp3-process-validation-scoring

**BP-SKILL: Business Process Agent Skill Suite** · part of [mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn) · OverKill Hill P³

---

## Purpose

Orchestrate the full validation suite across all BP-SKILL process artifacts and return a composite 0–100 quality score. The suite runs V1–V9 validation rules and returns a band classification with a binary publication gate verdict.

---

## When to use this skill

- All process artifacts exist (pir.yaml + pns.yaml minimum) and user wants a publication readiness check
- You need a single quality score before passing artifacts to `okhp3-publication-handoff-packaging`
- User asks for a validation report or quality audit of a process documentation set
- User has an agent skill and a diagram of the same process, and wants to know if they still agree. This needs no PIR or PNS: see [Compare an agent skill with the diagram](#compare-an-agent-skill-with-the-diagram)

## When NOT to use this skill

- PNS has not been authored: run `okhp3-process-narrative-authoring` first
- User only wants to validate a single artifact: use the artifact's own validate script directly
- Do not suppress V1–V3 errors: these are hard gates that must be resolved before publication

---

## V1–V9 Validation Rules

| Rule | Severity | Artifact | Description |
|---|---|---|---|
| V1 | error | pns.yaml | Required top-level fields, valid status, ≥4 babok_core_concepts, 13 sections, all seven `process_box` fields populated and no unresolved question marked `must_resolve_before_publish` |
| V2 | error | pns.yaml | Every activity has non-empty description + actor_role_id; every business rule has non-empty source |
| V3 | error | pns.yaml | Every RACI entry has exactly one Accountable and ≥1 Responsible; every activity has a RACI entry |
| V4 | warning | pns.yaml | Activity descriptions containing semicolons, >200 chars, or starting with subordinate conjunctions |
| V5 | error | pns.yaml | Every KPI must have non-empty formula and data_source |
| V6 | error | pns.yaml | Every decision_point must have ≥2 outcomes, each saying where it goes; a process with decision points has at least one exception_path; every exception_path must have non-empty handling |
| V7 | warning | pns.yaml | controls_and_compliance is empty; activities not covered by any control, unless a control's `waiver` gives a reason |
| V8 | error | pir.yaml | The PIR passes validate-pir.mjs, its computed completeness score is ≥ 70, and its `process_id` is the PNS's. A score stored in the file is not read |
| V9 | error | bpmn-beta.mmd | A diagram is given, reads without errors and has elements and flows. No answer of a decision leads where the record sends another of its answers. Connection warnings, a missing pool or lane and an answer that leads to some other step are warnings |

---

## Quality Score Bands

| Band | Score range | Meaning |
|---|---|---|
| **A** | 90–100 | Meets the score threshold. Check for blocking errors. |
| **B** | 75–89 | Meets the score threshold. Check for blocking errors. |
| **C** | 50–74 | Below the publication threshold. Review the gaps. |
| **D** | 0–49 | Below the publication threshold. Revisit the source records. |

The suite sets `ready_for_publication: true` only when the score is at least 75 **and** V1, V2, V3, V5, V6, V8 and V9 have no errors **and** every decision was compared with the diagram. For example, a band B report with a failed V9 still blocks publication.

---

## Validation Report Schema

`--out validation-report.yaml` writes the report. Omit both `--out` and `--mark-validated` to review the score, verdict and findings without changing files. With `--mark-validated`, the command can update the PNS in place even when you omit `--out`. Get permission before updating the source. Check findings for sensitive activity names before sharing them.

validation-report.yaml contains:

- `input_hashes`: SHA-256 of the PIR, PNS and diagram that were checked, with line endings normalized
- `process_id`: from PIR
- `validation_date`, `validated_by_role`
- `rules_run[]`: each rule: `rule_id`, `severity`, `status` (pass|fail|warn), `findings[]`
- `artifact_scores{}`: per-artifact weighted scores: `pir`, `pns`, `bpmn`
- `answers_compared[]`: each decision in the PNS: `decision_id`, `compared` (true|false) and the `reason` for whatever was left out
- `decisions_to_compare[]`: decisions that still have to be compared by hand. The set is not ready while this list has entries
- `compared_by_hand[]`: decisions that a person confirmed with `--compared-by-hand`
- `composite_score`: 0–100 weighted composite
- `band`: A | B | C | D
- `ready_for_publication`: true | false
- `blocking_errors[]`: rule IDs that must be resolved before publication
- `recommendations[]`: actionable items for each warning

---

## Orchestration Workflow

Run the suite from the folder that holds your files, with this skill's full path before `scripts/`, and choose a new report path. This example leaves the PNS unchanged.

```sh
node scripts/run-validation-suite.mjs --pir pir.yaml --pns pns.yaml --bpmn bpmn-beta.mmd --out validation-report.yaml
```

Add `--by <role>` to record the reviewer role. The suite performs these checks.

1. Validate PIR: run validate-pir.mjs; record V8 pass/fail
2. Validate PNS: run validate-pns.mjs; record V1–V7 findings
3. Score PNS: run score-pns-quality.mjs; record weighted score
4. Score PIR: run score-intake-completeness.mjs; record completeness score
5. Check the diagram with `scripts/bpmn-beta-reader.mjs`; record V9 pass/fail. Without `--bpmn`, V9 fails
6. Compute composite score: weighted average across artifact scores
7. Classify band: assign A/B/C/D based on composite score
8. Set `ready_for_publication`: true only if band A or B and no V1/V2/V3/V5/V6/V8/V9 errors, and `decisions_to_compare` is empty

The suite compares PNS activity names with the task, sub-process and call labels in the diagram, setting aside case, punctuation and small words. It lists activities with no task of the same name as V9 warnings, and fails V9 when none has one.

The suite also follows each answer of a decision in the PNS through the diagram. A swapped yes and no fails V9 and names the line. To be compared, a decision needs at least two outcomes with a `label` and a `next_activity`, and its gateway needs the same answers as labels. The gateway is the one with a `%% pns:<decision id>` line above it, or else the one after the decision's activity with the same name. A swap is an error, or a warning if the gateway asks the question in other words, because "Approved?" and "Refused?" turn yes and no around. Steps are matched by a `%% pns:<activity id>` line above the shape, or else by name. The suite prints a NOTE for every decision, or part of one, that it could not compare. The set is not ready for publication until they are settled: add the `%% pns:` lines and run again, or read both files and confirm with `--compared-by-hand gw-001,gw-002`. A decision whose answers lead somewhere else than in the record also stays open, even if that is only a warning. Only confirm what you or the user really compared. The confirmation is not saved for the next run, so give it again each time. Each decision needs an id of its own to be confirmed. Check the order of the other flows by hand too.

Use `--mark-validated` only when authorized to record the verdict in the PNS. This option updates the `validation` block. A passing run sets `status: validated` unless the PNS is already packaged, published or deprecated. A failing run returns a validated PNS to `modeled`. Review the saved result before generating the SOP.

Review the diagram readiness checklist and type picker notes from
`okhp3-visual-process-modeling` when supplied. Compare the revision, omitted
claims and open question IDs with the actual diagram. A checklist decision
cannot satisfy V9 or grant approval. Report a held view separately, even
when the automated checks pass. Never substitute a sequence diagram or an
evidence table for the BPMN input.

The report holds `input_hashes` for the PIR, PNS and diagram. The publication bundle is refused if any of them changed afterward, so validate again after every edit.

---

## Compare an agent skill with the diagram

People approve the picture, and an agent follows the skill. When somebody changes only one of them, both still look right. This check needs no process record, so it also works on a skill and a diagram that came from elsewhere.

```sh
node scripts/compare-skill.mjs --skill SKILL.md --bpmn bpmn-beta.mmd
```

Both files have to carry the same ids. In the diagram that is a `%% pns:act-001` line above the shape. In the skill it is the end of a step's heading, as `okhp3-sop-work-instructions` writes it:

```markdown
### 2. Inspect the item (`act-002`)

- **Who:** Warehouse
- **Decide** (`gw-001`): Is the item as sold? Warehouse decides.
  - Yes: go to step 3, Refund the customer.
  - No: go to step 4, Mail the item back.
```

A shape without an id is matched by its name. A heading without an id is not read as a step and gets a note, so a skill written another way needs the ids first. Ask before you add them.

| Result | Meaning |
|---|---|
| ERROR | A step, a decision or an answer is on one side only, two answers were swapped, or the skill points to a step that it doesn't have |
| WARN | Another role, name, first step or next step, another kind of choice, an answer that leads somewhere else, or an arrow that goes around a decision |
| NOTE | It could not be compared, or only looks different. The note says why. Read both files there |

It exits 0 when nothing contradicts, 1 with an error or a warning, and 2 for a file that it can't compare. Report the notes along with the result. An exit code of 0 with notes is not agreement.

It compares steps, names, roles, order, decisions and their answers. A wait, a timer or another event in the diagram gets a note when the skill doesn't name it. It never looks at what starts the process, rules, checks, exceptions, messages, repeats, which answer is the default, how the process ends, or lists such as "Who does what". The last line of every report says so. It can't say which side is right. Ask the process owner, correct that side, and run it again.

---

## Handoff Instruction

When `ready_for_publication: true`, pass all artifacts to `okhp3-publication-handoff-packaging`.

When `ready_for_publication: false`, present `blocking_errors[]` to the user and return to the appropriate skill to resolve each error.

---

## Execution contract

Apply this contract on every run so the artifact is trustworthy and reusable:

1. State the input evidence, assumptions, and unresolved questions before drafting. Never invent missing process facts, owners, controls, dates, or approvals.
2. Preserve stable identifiers and source traceability. When transforming an upstream artifact, retain its IDs and cite the source field or section for each derived decision.
3. Produce the declared artifact exactly, including required fields and valid values. Keep unsupported, uncertain, or not-applicable items explicit instead of silently omitting them.
4. Validate the result with the bundled script or fixture when available. Report validation status, warnings, and any manual review still required.
5. Stop and request the missing input when a boundary, approval authority, or safety-critical rule cannot be inferred. A partial artifact with clearly marked open questions is safer than a confident fabrication.

If `scripts/run-validation-suite.mjs` cannot run, run each underlying artifact's own validate script individually and combine the results by hand using the weighting in `references/validation-rules.md`, and state in the output that the orchestrated run was not executed.

## References

Load on demand:
- `references/validation-rules.md`: V1–V9 severity descriptions, remediation guidance, and composite scoring weights

## Scripts

The commands here write `scripts/` for the folder inside this skill. Run them from the folder that holds your process files, and put this skill's full path before `scripts/`. Reports and documents then land beside your files and not in the skill.

- `scripts/run-validation-suite.mjs`: orchestrates V1–V9 checks and returns composite score, band, and publication gate verdict
- `scripts/bpmn-beta-reader.mjs`: the dependency-free diagram reader V9 uses
- `scripts/compare-answers.mjs`: the check of the answers in V9. Run it alone with `--pns pns.yaml --bpmn bpmn-beta.mmd` while you draw
- `scripts/compare-skill.mjs`: compares the steps, roles, order and decisions of an agent skill with a diagram

## Assets

- `assets/fixtures/validation-report-example.yaml`: canonical validation report for purchase-approval process set

## Evaluation and release status

The repository evaluation suites exercise the PIR and PNS validators. The bundled `tests/validate-skill.test.mjs` covers report structure, V4 and V9 findings, recalculated intake scores, publication blocking and command-line failures, `tests/compare-answers.test.mjs` covers the check of the answers, and `tests/compare-skill.test.mjs` covers the comparison with an agent skill. These tests do not establish task quality or skill uplift. Those evaluations remain `not-run`.

Version 0.2.0 (this pass) added the `compatibility` declaration, the orchestrator fallback instruction, and a sharper discovery-time boundary against single-artifact validation. Classified minor per the versioning table, not patch. No regression suite exists to run before this bump; that limitation is disclosed, not implied away.

Version 0.3.0 changes V9 to read the diagram with the same reader as `okhp3-visual-process-modeling`, so unreadable lines are reported. The suite runs the PIR and PNS checks itself, needs a diagram without errors before it says ready, and writes the report with `--out`. The report records which files were checked, V9 compares activity names with the diagram, and `--mark-validated` records the result in the PNS. Classified minor per the versioning table.

Version 0.5.0 makes V9 compare the answers of each decision with the PNS. A set that passed before can fail now, if an answer in its diagram leads where another one should. Classified minor per the versioning table.

Version 0.6.0 rates V9 as an error rule in every report, as the rule table does. `waiver: none` no longer counts as a waiver for V7, and a missing `elicitation_date` or `elicited_by` in the PIR is a warning. The example report is now what the script writes for the example records. Before, its scores did not add up. Text that only says a fact is missing no longer counts as a BABOK concept or earns points, and a question marked resolved without an answer gets a V1 warning. Classified minor per the versioning table.

Version 0.6.1 reads the diagram with two corrections. A second `process-map LR` gives a warning instead of a refusal, and a trace comment above a flow belongs to nothing, not to the next element. Classified patch per the versioning table.

Version 0.6.2 makes `compare-answers.mjs` easier to read for people and for security scanners. Helpers are called directly instead of being passed around or returned. What it reports is unchanged. Classified patch per the versioning table.

Version 0.7.0 holds back `ready_for_publication` while a decision is not fully compared with the diagram, or leads somewhere else there. `--compared-by-hand` records that a person compared it. A set that was ready before can be held back now. Classified minor per the versioning table.

Version 0.7.1 says where to run the script commands from: your process folder, with this skill's full path before `scripts/`. A question marked `resolved: true` needs an `answer`; without one it still blocks publication. Before, `--mark-validated` only warned. Classified patch per the versioning table.

Version 0.7.2 carries the corrected reader of process-map text. It no longer stops with an internal error at a group inside a block on a task, such as `task a "A" {`. It reports the line. Classified patch per the versioning table.

Version 0.8.0 adds `compare-skill.mjs`, which compares an agent skill with a diagram without the process record. The validation suite and its scores are unchanged. Classified minor per the versioning table.

Version 0.8.3 fixes `compare-skill.mjs`, which passed a decision when the role in the skill was longer and ended in the role on the diagram, such as "Senior Warehouse" and "Warehouse". Classified patch per the versioning table.

Version 0.8.2 warns about a lane inside a group, which is drawn outside it (`LANE_IN_GROUP`).

Version 0.8.1 closes gaps in `compare-skill.mjs` that a second review found. It now reports arrows that go around a decision, events without an id, steps without an id, next steps in other words, and names or answers that differ only in a small word or a sign. An answer or a decision that only the skill has is an error. Each report ends with what was not compared. Classified patch per the versioning table.

Version 0.8.2 makes `compare-skill.mjs` and its tests easier to read for security scanners. What it reports is unchanged. Classified patch per the versioning table.

---

## About

Part of the **BP-SKILL: Business Process Agent Skill Suite**, published in [overkillhill/mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn). MIT License.
