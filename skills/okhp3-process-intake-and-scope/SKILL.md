---
name: okhp3-process-intake-and-scope
description: "Document a new business process from a conversation, notes, a photo or a sketch. Establish scope, steps, roles and rules in a Process Intake Record (PIR). For gaps in an existing PIR, use okhp3-elicitation-interviews."
license: "MIT"
compatibility: "An image-capable agent can inspect a photo or sketch. Other hosts need a human transcription. The bundled scripts require Node.js with ES modules. If unavailable, use references/pir-schema.md and the scoring table below. Identify manual checks and disclose which scripts did not run."
metadata:
  bp_skill_version: 0.4.0
  status: "core"
  version: "0.5.3"
  origin: "OKHP3/mermaid-diagram-bpmn"
  author-github: "https://github.com/OKHP3"
  in_scope: "First-pass process intake, boundary definition, business-rule capture, and Process Intake Record creation."
  out_of_scope: "Detailed current-state validation, future-state redesign, implementation, or invented process facts."
  author: "OverKill Hill P³"
  project: "BP-SKILL: Business Process Agent Skill Suite"
  category: "process-analysis"
  standards_refs: "BABOK v3 §4 (Elicitation and Collaboration); BABOK v3 §10.18 (Document Analysis); BABOK v3 §10.25 (Interviews); BPM CBOK v4 §4 (Process Modelling); ISO 9001:2015 §4.4 (Quality Management System and its processes)"
  consumes: request-brief.md, organization-profile.md, process-taxonomy.md (optional), photo or sketch or transcription (optional)
  produces: pir.yaml, scope-statement.md
  depends_on: ""
  tags: "process-intake, scope-definition, elicitation, BABOK, PIR, business-analysis, intake, process-boundary"
  triggers: "document this process; help me scope this workflow; capture the process steps; process intake; define process boundaries; what are the inputs and outputs; map this business process; process discovery; elicit requirements; read a whiteboard photo; capture a process sketch"
  homepage: "https://github.com/OKHP3/mermaid-diagram-bpmn/tree/main/skills/okhp3-process-intake-and-scope"
  repository: "https://github.com/OKHP3/mermaid-diagram-bpmn"
---

# okhp3-process-intake-and-scope

**BP-SKILL: Business Process Agent Skill Suite** · part of [mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn) · OverKill Hill P³

---

## Purpose

This skill guides structured process intake and scope definition using BABOK v3-aligned elicitation techniques. It produces:

1. **Process Intake Record (PIR)**: structured YAML with trigger, actors, inputs, outputs, steps, exceptions, business rules, systems, and controls
2. **Scope Statement**: concise prose defining process boundaries, exclusions, and success criteria

The PIR is the foundational input consumed by every downstream skill in the BP-SKILL suite.

---

## When to use this skill

- The user supplies a photo, sketch or transcription to start process discovery.
- User wants to document a process they describe in natural language, bullet points, or prose
- User says "help me scope this," "let's map this process," or "define the boundaries"
- You need a structured PIR before calling `okhp3-stakeholder-and-role-mapping` or `okhp3-process-narrative-authoring`
- User wants to capture business rules, exception paths, or system touchpoints for a workflow

## When NOT to use this skill

- A validated PIR with `ready_for_narrative: true` already exists: proceed to `okhp3-process-narrative-authoring`
- A PIR exists but has gaps to fill through targeted follow-up: use `okhp3-elicitation-interviews` instead of restarting intake
- User wants a diagram without prior discovery: use `okhp3-visual-process-modeling` with their description
- Do not invent process details the user has not provided: record gaps as `open_questions`

---

## Intake Workflow

For a photo or sketch, first follow [the visual intake procedure](references/visual-intake.md).
If permission is uncertain, pause image review. Offer a blank text example
with neutral source and region IDs such as `Sketch A / R2`. Ask only for a
redacted account the user can share. Keep the safe original reading, any
correction and the confirming role together in the scope evidence. Put unclear
labels, arrows and responsibilities in `open_questions`. Carry confirmed facts
into the stages below and ask only about gaps.

Execute the following stages in order. Conduct a natural conversation: do not present these as a checklist. Load `references/pir-schema.md` for full field reference.

### Stage 0: Orientation

Ask: *"Before we start, can you give me one sentence: what does this process produce or accomplish?"*

Record as `process_name`. If vague, probe: *"Who benefits when this process runs correctly? What do they get?"*

### Stage 1: Trigger

Ask: *"What causes this process to start: a person doing something, a scheduled date, an incoming message, or a system event?"*

Classify `trigger.event_type`:
- Person acts → `manual`
- Date/frequency → `scheduled`
- Message/request/email → `message`
- System condition → `system`

### Stage 2: Actors

Ask: *"Who is involved: who does work, makes decisions, or needs to know the outcome?"*

Classify each actor: `initiator | performer | approver | reviewer | notified | system`.

**Minimum:** at least one `initiator` and one `performer` or `approver`.

### Stage 3: Inputs and Outputs

Ask: *"What does this process need to begin?"* and *"What does it produce when complete?"*

Capture `name`, `source`/`consumer`, and `format` for each.

### Stage 4: Scope Boundaries

Ask: *"What is explicitly outside the scope of this process? Where does it hand off?"*

Write out-of-scope items and handoff boundaries in your project's scope-statement.md. In a Guided intake bundle, record exclusions as text in the `exclusions` field of `scope`. Keep this field outside the PIR.

### Stage 5: Steps (Happy Path)

Ask: *"Walk me through what happens, step by step."*

After the happy path, probe for: notification steps, logging steps, waiting/pause steps.

### Stage 6: Business Rules and Decision Points

For each decision: *"Who makes this? What are the outcomes? Is there a policy or rule that governs it?"*

Classify rule `source`: `policy | regulation | contract | practice`.

### Stage 7: Exception Paths

Ask: *"What can go wrong? What happens when it does?"*

### Stage 8: Systems and Controls

Ask: *"Which systems or tools are used?"* and *"Are there any checkpoints, approvals, or audits built in?"*

### Stage 9: Open Questions

Record each unresolved gap in `open_questions`. Keep existing IDs and mark
uncertain claims as unknown. In Guided intake, use one plain text question
per entry. With a PIR in hand, use the interview prompt and open questions
template in `okhp3-elicitation-interviews` to check one case with each role.
Keep the investigation notes separate. Carry only approved evidence into
the scope statement and revisit unresolved questions at handoff.

---

## PIR Completeness Scoring

`scripts/score-intake-completeness.mjs` returns a 0–100 weighted score.

| Section | Points |
|---|---|
| `process_name` | 5 |
| `elicitation_method` | 5 |
| `trigger` (both fields) | 10 |
| `actors` (≥2, initiator + performer/approver) | 15 |
| `inputs` (≥1 valid entry) | 10 |
| `outputs` (≥1 valid entry) | 10 |
| `steps` (≥3 valid entries) | 15 |
| `exceptions` (≥1 valid entry) | 10 |
| `business_rules` (≥1 valid entry) | 10 |
| `systems` (≥1 valid entry) | 5 |
| `controls` (≥1 valid entry) | 5 |
| **Total** | **100** |

**Handoff threshold.** The scorer prints `Ready` as YES only when the PIR passes validation and scores at least 70. Resolve validation errors even if the score is high.

---

## Output Format

1. Produce pir.yaml using `assets/fixtures/intake-purchase-approval.yaml` as the schema reference
2. Run `scripts/score-intake-completeness.mjs` to compute the score and readiness. It prints them and changes no file: copy them into `validation` as `completeness_score` and `ready_for_narrative`
3. Write scope-statement.md yourself (no script produces it), summarising process name, trigger, boundary, exclusions, and success criteria

---

## Handoff Instruction

When `ready_for_narrative: true`:
- Pass pir.yaml to `okhp3-stakeholder-and-role-mapping` to derive the stakeholder register
- Then pass pir.yaml + stakeholder-register.yaml to `okhp3-process-narrative-authoring`

When `ready_for_narrative: false`, report missing sections and ask targeted follow-up questions, or hand off to `okhp3-elicitation-interviews` for a structured question plan.

---

## Execution contract

Apply this contract on every run so the artifact is trustworthy and reusable:

1. State the input evidence, assumptions, and unresolved questions before drafting. Never invent missing process facts, owners, controls, dates, or approvals.
2. Preserve stable identifiers and source traceability. When transforming an upstream artifact, retain its IDs and cite the source field or section for each derived decision.
3. Produce the declared artifact exactly, including required fields and valid values. Keep unsupported, uncertain, or not-applicable items explicit instead of silently omitting them.
4. Validate the result with the bundled script or fixture when available. Report validation status, warnings, and any manual review still required.
5. Stop and request the missing input when a boundary, approval authority, or safety-critical rule cannot be inferred. A partial artifact with clearly marked open questions is safer than a confident fabrication.

If `scripts/generate-pir.mjs`, `scripts/validate-pir.mjs`, or `scripts/score-intake-completeness.mjs` cannot run, draft and hand-score the PIR against `references/pir-schema.md`'s field table and scoring weights, and state in the output that automated generation, validation, or scoring was not run.

## References

Load on demand:
- [Photo and sketch intake](references/visual-intake.md) includes a worked example with evidence and an unresolved branch.
- `references/pir-schema.md`: complete field reference for PIR YAML

## Scripts

Here `scripts/` means the folder inside this skill. Run them from the folder that holds your process files, and put this skill's full path before `scripts/`. Reports and documents then land beside your files and not in the skill.

- `scripts/generate-pir.mjs`: scaffolds a blank PIR YAML; `--out pir.yaml` writes it to a file and never overwrites one
- `scripts/validate-pir.mjs`: schema completeness and type validation
- `scripts/score-intake-completeness.mjs`: 0–100 weighted completeness score

## Assets

- [Fictional tool checkout](assets/fixtures/intake-tool-sketch.yaml) illustrates a draft from a transcribed sketch.
- `assets/fixtures/intake-purchase-approval.yaml`: canonical PIR fixture (purchase approval)

## Evaluation and release status

Maintainers can run `pnpm run eval:run` from the BPMN for Mermaid repository root. The [discovery quality suite](https://github.com/OKHP3/mermaid-diagram-bpmn/tree/main/evals/discovery-quality) exercises `validatePir()` with one valid purchase request and two incomplete records. One lacks a trigger and the other lacks scope. The fixtures and runner belong to the repository. The portable skill includes its own PIR validator.

The [visual intake cases](evals/evals.json) cover a transcription, an unavailable image, ambiguous evidence, uncertain permission and a corrected reading. These are development exercises. Live agent quality and skill uplift remain untested.

Version 0.5.1 says that a missing interest or influence stays missing, instead of naming a default. Classified patch per the versioning table.

Version 0.5.0 adds instructions and exercises for safe text alternatives and tracing corrections in the existing evidence field.

Version 0.4.0 adds optional photo and sketch intake using PIR 0.1 and the existing scope statement.

Version 0.2.0 (this pass) added the `compatibility` declaration, per-script fallback instructions, and a discovery-time boundary clarifying this is the first-pass intake skill (not the gap-filling one — see `okhp3-elicitation-interviews`). Classified minor per the versioning table, not patch. No live regression run backs this bump; that limitation is disclosed, not implied away.

Version 0.2.1 corrects the description of the root-level eval categories. Classified patch per the versioning table.

Version 0.3.0: the bundled YAML reader reads inline lists and block text and stops with a line number on YAML it cannot read. `generate-pir.mjs --out` writes the file, and the score explains which steps and fields earned no points. The scorer says why each point was lost and does not say ready while validate-pir.mjs fails; the schema lists input, output and control fields. Classified minor per the versioning table.

Version 0.5.2 makes the schema, the validator and the example agree. A missing `elicitation_date` or `elicited_by` is now a warning, the text says that the scorer prints its result and does not write it, the example holds the score that the scorer gives, and its rules leave no amount without an approver. Classified patch per the versioning table.

Version 0.5.3 says where to run the scripts from: your process folder, with this skill's full path before `scripts/`. The scripts are unchanged. Classified patch per the versioning table.

---

## About

Part of the **BP-SKILL: Business Process Agent Skill Suite**, published in [overkillhill/mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn). MIT License.
