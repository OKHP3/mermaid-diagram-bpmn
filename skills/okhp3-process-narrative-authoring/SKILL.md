---
name: okhp3-process-narrative-authoring
description: "Author and validate a Process Narrative Specification (PNS) from a PIR and stakeholder register. Use this skill when you have a completed Process Intake Record from okhp3-process-intake-and-scope and need to produce a structured narrative document that anchors ISO 9001 §4.4.1 process-box semantics, BABOK Core Concept Model, RACI matrix, SIPOC table, business rules, decision points, KPIs, and controls. Do not use it when only a quick diagram is needed without governance structure — go directly to okhp3-visual-process-modeling for that. The PNS is the authoritative handoff input for okhp3-visual-process-modeling, okhp3-sop-work-instructions, okhp3-raci-governance-matrix, and okhp3-sipoc-generation."
license: "MIT"
compatibility: "Drafting and reviewing the narrative needs no special runtime. scripts/validate-pns.mjs and scripts/score-pns-quality.mjs need a JavaScript runtime that executes ES modules (Node.js); no minimum version is pinned in this repository. If they cannot run, check the V1–V7 rules and the weighted score by hand against references/pns-schema.md and say so in your output rather than presenting the PNS as machine-validated."
metadata:
  bp_skill_version: 0.4.0
  status: "core"
  version: "0.6.1"
  origin: "OKHP3/mermaid-diagram-bpmn"
  author-github: "https://github.com/OKHP3"
  in_scope: "Authoring a Process Narrative Specification from a completed intake and stakeholder register."
  out_of_scope: "Authoring without the required source evidence, unrelated document production, certification claims, or autonomous publication."
  author: "OverKill Hill P³"
  project: "BP-SKILL: Business Process Agent Skill Suite"
  category: "process-documentation"
  standards_refs: "ISO 9001:2015 §4.4.1 (Quality Management System and its processes); BABOK v3 §7 (Requirements Analysis and Design Definition); BABOK v3 Core Concept Model; BPM CBOK v4 §5 (Process Analysis)"
  produces: pns.yaml, pns.md
  consumes: pir.yaml, stakeholder-register.yaml
  depends_on: "okhp3-process-intake-and-scope; okhp3-stakeholder-and-role-mapping"
  tags: "process-narrative, pns, iso9001, babok, raci, sipoc, business-rules, kpis, process-documentation"
  triggers: "write the process narrative; author the PNS; process narrative specification; document the process formally; ISO 9001 process document; narrative from PIR; RACI matrix; SIPOC table"
  homepage: "https://github.com/OKHP3/mermaid-diagram-bpmn/tree/main/skills/okhp3-process-narrative-authoring"
  repository: "https://github.com/OKHP3/mermaid-diagram-bpmn"
---

# okhp3-process-narrative-authoring

**BP-SKILL: Business Process Agent Skill Suite** · part of [mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn) · OverKill Hill P³

---

## Purpose

Transform a validated PIR and stakeholder register into a Process Narrative Specification (PNS): the structured document that anchors process semantics for human review and downstream diagram generation.

The PNS is the single source of truth between process discovery and visual modeling. It documents what the process does, who does it, how it is governed, how it is measured, and what can go wrong.

---

## When to use this skill

- PIR has `completeness_score ≥ 70` and `ready_for_narrative: true`
- User needs a formal process document (ISO 9001 §4.4.1, BABOK §7)
- You need to produce SIPOC, RACI, or business rules as standalone artifacts
- Preparing input for `okhp3-visual-process-modeling`

## When NOT to use this skill

- PIR has not been validated: complete `okhp3-process-intake-and-scope` first
- User only needs a quick diagram without governance structure: go directly to `okhp3-visual-process-modeling`
- Process is exploratory and roles/rules are completely unknown: return to `okhp3-process-intake-and-scope`

---

## PNS Structure — 13 Required Sections

### 1. process_box (ISO 9001 §4.4.1)

`trigger`, `inputs[]` (each with `name`, `source`), `outputs[]` (each with `name`, `consumer`), `criteria`, `resources`, `responsibilities`, `risks`.

### 2. activity_sequence

Ordered activities. Each: `id`, `description` (single imperative per IEEE 29148), `actor_role_id`, `inputs[]`, `outputs[]`, `systems[]`, `preconditions`, `postconditions`, and optionally `next_activity` (see section 5).

Minimum 3 activities for full quality score.

### 3. roles_and_raci

**roles[]:** `{ role_id, role_name }`. **raci_matrix[]:** one per activity: `activity_id`, `responsible[]` (≥1), `accountable` (exactly 1), `consulted[]`, `informed[]`.

### 4. business_rules

`{ id, description, source, applies_to, rationale }`. `source` is mandatory. `applies_to` references an `activity_id` or `"all"`.

### 5. decision_points

`{ id, description, activity_id, criteria, outcomes[] }`. Each entry must have ≥2 outcomes. Each outcome: `{ label, next_activity }`, where `next_activity` is an activity id, or `end` when the outcome ends the process.

A step without a decision is followed by the next one listed. Where that is not so, as at the end of a branch, give the activity `next_activity` (an activity id or `end`). The SOP states a condition on a step only where these fields make the step depend on a decision.

### 6. exception_paths

`{ id, description, trigger, handling, owner_role_id, escalation_path }`, and optionally `activity_id` for the step where it comes up. `handling` is mandatory and non-empty.

### 7. kpis

`{ id, name, formula, data_source, target, frequency }`. Both `formula` and `data_source` are mandatory.

### 8. systems_and_integrations

`{ system_name, role, integration_type, activities_supported[] }`.

### 9. controls_and_compliance

`{ id, type, description, standard_ref, activities_covered[], waiver }`. Empty triggers a V7 warning. `waiver` holds the reason why the control does not have to cover every activity; leave it blank or write `none` when there is no waiver.

### 10. open_questions

`{ id, question, owner_role_id, target_resolution_date }`. Record gaps: do not invent content. Add `must_resolve_before_publish: true` when the process cannot be published without the answer, and `resolved: true` with an `answer` that says what was decided and which role said so, once a named source has answered it.

### 11. babok_core_concepts

Minimum 4 of 6 fields populated (≥20 chars each): `change`, `need`, `solution`, `stakeholders`, `value`, `context`.

Leave a concept blank when nobody has stated it, and add an open question. Text such as "Not recorded in the notes" counts as blank in the validator and the score. In `process_box`, where every field needs text, such a placeholder is allowed: it gets a warning and earns no points.

### 12. revision_history

`{ version, date, author_role, summary }`. Required for document change traceability.

### 13. validation (computed)

`{ pns_quality_score, ready_for_publication, ready_for_bpmn_modeling }`. Leave it as `{}`. `run-validation-suite.mjs --mark-validated` in `okhp3-process-validation-scoring` writes it, with `status: validated`, once everything passes. score-pns-quality.mjs only prints a score. Do not author it manually.

### Optional: part_of

On an activity, the id of the larger step it belongs to. List the larger step first, then the steps inside it. Use it when readers need the process at different levels of detail, so that one record serves them all. Do not write a level number. See `references/pns-schema.md`.

### Optional: step_stories

`{ id, activity_id, story, told_by_role_id, told_on, permission }`: what someone told you about why a step is the way it is. `permission` is `quote` or `summary`. Record a story only from a named source role that agreed to share it, never from a guess. See `references/pns-schema.md`.

---

### File shape

One YAML document with every section as a top-level key, beside `pns_version`, `process_id`, `process_name`, `process_owner`, `department`, `version` and `status`. See `references/pns-schema.md` and `assets/fixtures/pns-example.yaml`. The bundled YAML reader reads block and inline lists and block text, and stops with a line number on YAML it cannot read. Quote a value that contains `: `.

---

## V1–V7 Validation Rules

| Rule | Severity | Description |
|---|---|---|
| V1 | error | Required top-level fields including `department`, valid status, ≥4 babok_core_concepts, 13 sections, all seven `process_box` fields populated, at least 3 activities with unique IDs and at least one role with a unique ID. An unresolved question marked `must_resolve_before_publish` is a warning here and blocks publication |
| V2 | error | Every activity has non-empty description + actor_role_id; every business rule has non-empty source; every step story names its step, role, date and permission; every `part_of` names another activity, and no step is part of itself |
| V3 | error | Every RACI entry has exactly one Accountable and at least one Responsible; every activity has one RACI entry; every activity and role that any section references exists |
| V4 | warning | Activity descriptions containing semicolons, >200 chars, or starting with subordinate conjunctions |
| V5 | error | Every KPI must have non-empty formula and data_source |
| V6 | error | Every decision_point must have ≥2 outcomes, each saying where it goes; a process with decision points has at least one exception_path; every exception_path must have non-empty handling |
| V7 | warning | controls_and_compliance is empty; activities not covered by any control. A `waiver` that gives a reason switches the second check off. `none` or a blank does not |

Run: `node scripts/validate-pns.mjs <pns.yaml>`

---

## Quality Score and Publication Gate

Weighted 0–100. Publication threshold: **≥75**.

| Section | Max pts |
|---|---|
| process_box | 15 |
| activity_sequence | 15 |
| roles_and_raci | 10 |
| business_rules | 10 |
| decision_points | 10 |
| exception_paths | 10 |
| kpis | 10 |
| systems_and_integrations | 5 |
| controls_and_compliance | 5 |
| babok_core_concepts | 5 |
| apqc_pcf_mapping | 5 |
| **Total** | **100** |

Run: `node scripts/score-pns-quality.mjs <pns.yaml>`

---

## Authoring Workflow

Execute in order:
1. Load PIR: read pir.yaml and stakeholder-register.yaml
2. Map inputs: PIR actors → roles, steps → activities, rules → business_rules
3. Complete `process_box` with the trigger, inputs, outputs, criteria, resources, responsibilities and risks.
4. Expand activities: enrich each step with preconditions, postconditions, system assignments
5. Build RACI: the PIR step names who performs it (R). The stakeholder register suggests who is consulted and informed. Ask who is accountable: an actor type does not say, so record an open question instead of guessing
6. Document rules and decisions: expand business_rules with source citations; derive decision points
7. Define KPIs: at least one KPI with formula and data_source per core process objective
8. Add controls: map applicable compliance standards to activities
9. Anchor CCM: populate all 6 babok_core_concepts fields
10. Record open questions: do not invent content. Mark the ones that must be answered before publication. Add the stories that people agreed to share to `step_stories`
11. Validate: run `scripts/validate-pns.mjs`; fix all errors before continuing
12. Score: run `scripts/score-pns-quality.mjs`; ensure score ≥75 before handoff

---

## Handoff Instruction

When validation passes and score ≥ 75, pass pns.yaml to:
- `okhp3-visual-process-modeling`: for BPMN diagram generation
- `okhp3-sop-work-instructions`: for SOP documents. Run `okhp3-process-validation-scoring` first, because an SOP needs `ready_for_publication: true` and only that skill writes it
- `okhp3-raci-governance-matrix`: for standalone RACI matrix
- `okhp3-sipoc-generation`: for SIPOC table

---

## Execution contract

Apply this contract on every run so the artifact is trustworthy and reusable:

1. State the input evidence, assumptions, and unresolved questions before drafting. Never invent missing process facts, owners, controls, dates, or approvals.
2. Preserve stable identifiers and source traceability. When transforming an upstream artifact, retain its IDs and cite the source field or section for each derived decision.
3. Produce the declared artifact exactly, including required fields and valid values. Keep unsupported, uncertain, or not-applicable items explicit instead of silently omitting them.
4. Validate the result with the bundled script or fixture when available. Report validation status, warnings, and any manual review still required.
5. Stop and request the missing input when a boundary, approval authority, or safety-critical rule cannot be inferred. A partial artifact with clearly marked open questions is safer than a confident fabrication.

If `scripts/validate-pns.mjs` or `scripts/score-pns-quality.mjs` cannot run, apply the V1–V7 table and the weighted-score table by hand using `references/pns-schema.md`, and state in the output that automated validation or scoring was not run.

## References

Load on demand:
- `references/pns-schema.md`: complete field-level documentation for all 13 sections, 9-state PNS lifecycle, and traceability rules

## Scripts

The commands here write `scripts/` for the folder inside this skill. Run them from the folder that holds your process files, and put this skill's full path before `scripts/`. Reports and documents then land beside your files and not in the skill.

- `scripts/validate-pns.mjs`: V1–V7 validation
- `scripts/score-pns-quality.mjs`: weighted quality score

## Assets

- `assets/fixtures/pns-example.yaml`: canonical PNS fixture for purchase-approval process

## Evaluation and release status

Three root-level `evals/` categories target `validatePns()`: `control-coverage`, `narrative-completeness` and `role-consistency`. All pass through `node scripts/run-eval-suite.mjs`.

This package has no evaluation file of its own. Evidence status: `not-run` for task quality and skill uplift.

Version 0.2.0 (this pass) added the `compatibility` declaration, per-script fallback instructions, and a sharper discovery-time boundary against `okhp3-visual-process-modeling` for quick-diagram requests. Classified minor per the versioning table, not patch. No live regression run backs this bump; that limitation is disclosed, not implied away.

Version 0.2.1 corrects the eval description and the example PNS, which did not pass validate-pns.mjs. Classified patch per the versioning table.

Version 0.3.0 reads one PNS shape, with sections as top-level keys (older spellings are still read); the bundled YAML reader reads inline lists and block text and stops with a line number on YAML it cannot read. validate-pns.mjs also requires 3 activities, a department and references that exist. Outcomes may end the process with `next_activity: end`, activities may name what follows, and the scorer does not say ready while validate-pns.mjs fails. Classified minor per the versioning table.

Version 0.4.0 adds the optional `step_stories` section and an optional `activity_id` on an exception path. validate-pns.mjs checks both. A record without them gives the same result as before. Classified minor per the versioning table.

Version 0.5.0 adds the optional `part_of` on an activity, the larger step it belongs to. validate-pns.mjs checks it. A record without it gives the same result as before. Classified minor per the versioning table.

Version 0.5.1 corrects the example PNS, in which the Requester was both Responsible and Accountable for the first step but did not own the process. Classified patch per the versioning table.

Version 0.6.0 makes the rules, the validator and the example agree. `waiver: none` no longer counts as a waiver, so V7 lists the activities that no control covers. The rule table names every V6 check, the RACI step says not to guess who is accountable, and in the example the Director decides on requests over the limit and a rejected request no longer leads to an order. Text that only says a fact is missing no longer counts as a BABOK concept or earns points, and a question marked resolved without an answer gets a warning. Classified minor per the versioning table.

Version 0.6.1 says where to run the script commands from: your process folder, with this skill's full path before `scripts/`. A question marked `resolved: true` needs an `answer`; without one it still blocks publication. Classified patch per the versioning table.

---

## About

Part of the **BP-SKILL: Business Process Agent Skill Suite**, published in [overkillhill/mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn). MIT License.
