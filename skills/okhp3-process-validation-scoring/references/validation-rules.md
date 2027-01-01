# Validation Rules Reference — V1 through V9

## V1 — Required Structure (error)

**Artifact:** pns.yaml

**Checks:**
- All required top-level fields present: `pns_version`, `process_id`, `process_name`, `process_owner`, `department`, `version`, `status`
- `status` is one of the 10 valid lifecycle states
- All 13 section keys present in the YAML body
- `process_box` has nonblank text for `trigger`, `criteria`, `resources`, `responsibilities` and `risks`
- `process_box.inputs` and `process_box.outputs` are nonempty lists. Each entry is a nonblank name or a record with a nonblank `name`.
- `babok_core_concepts` has at least 4 fields populated with ≥20 characters each. A placeholder such as "Not recorded" counts as blank
- No entry in `open_questions` has `must_resolve_before_publish: true` without `resolved: true` and an `answer`. The suite reports this as an error. `validate-pns.mjs` alone reports it as a warning, so the record can still be drawn and compared.

**Remediation:** Add missing fields or populate sparse `babok_core_concepts` entries. Get an answer to each blocking question from its owner, write it into the section it changes, then set `resolved: true` and record it in `answer` with the role that gave it.

---

## V2 — Activity and Rule Quality (error)

**Artifact:** pns.yaml

**Checks:**
- Every `activity_sequence.activities[]` entry has a non-empty `description` and `actor_role_id`
- Every `part_of` names another activity, and no step is part of itself
- Every `business_rules[]` entry has a non-empty `source`

**Remediation:** Fill in missing descriptions or source citations.

---

## V3 — RACI Integrity (error)

**Artifact:** pns.yaml

**Checks:**
- Every `raci_matrix[]` entry has exactly one non-empty `accountable` value
- Every `raci_matrix[]` entry has at least one `responsible[]` value
- Every `activity_sequence.activities[].id` appears in at least one `raci_matrix[].activity_id`

**Remediation:** Add missing RACI entries; ensure each activity has exactly one Accountable.

---

## V4 — Activity Description Style (warning)

**Artifact:** pns.yaml

**Checks:**
- Activity descriptions containing semicolons (compound statements)
- Activity descriptions exceeding 200 characters
- Activity descriptions beginning with subordinate conjunctions (when, if, after, before, while)

**Remediation:** Split compound descriptions; shorten long ones; rewrite subordinate-clause openers as imperative statements.

---

## V5 — KPI Completeness (error)

**Artifact:** pns.yaml

**Checks:**
- Every `kpis[]` entry has a non-empty `formula`
- Every `kpis[]` entry has a non-empty `data_source`

**Remediation:** Add formula and data_source to each KPI.

---

## V6 — Decision and Exception Completeness (error)

**Artifact:** pns.yaml

**Checks:**
- Every `decision_points[]` entry has at least 2 entries in `outcomes[]`, and each says where it goes
- A process with `decision_points[]` has at least one `exception_paths[]` entry
- Every `exception_paths[]` entry has a non-empty `handling`

**Remediation:** Add missing outcomes to decision points; provide handling procedures for all exception paths.

---

## V7 — Controls Coverage (warning)

**Artifact:** pns.yaml

**Checks:**
- `controls_and_compliance` is non-empty
- All activities appear in at least one `activities_covered[]` array across the controls. A `waiver` that gives a reason switches this check off. A blank or `none` does not

**Remediation:** Add at least one control; ensure all activities are covered by a control.

---

## V8 — PIR Readiness (error)

**Artifact:** pir.yaml

**Checks:**
- `validate-pir.mjs` reports no errors
- The completeness score computed by `score-intake-completeness.mjs` is at least 70 (a score stored in the file is not read)
- The PIR and PNS have the same `process_id`

**Remediation:** Return to `okhp3-process-intake-and-scope` to complete the PIR.

---

## V9: BPMN Model (error)

**Artifact:** bpmn-beta.mmd

**Checks:**
- A diagram is given with `--bpmn` (error if not)
- Every line reads without errors, and the diagram has elements and flows (`validate-bpmn-beta.mjs` in `okhp3-visual-process-modeling` reports the same line errors)
- An answer that leads where the PNS sends another answer of the same decision is an error, if the gateway has the decision's name or none
- Connection warnings, a diagram with no pool or lane, and an answer that leads to some other step than in the PNS are warnings

**How answers are compared:** `compare-answers.mjs` takes the gateway with a `%% pns:<decision id>` line above it, or
else the nearest one between the step of the decision's `activity_id` and the next steps that has the decision's name.
A single choice on that stretch is used too, with or without a name. If the gateway asks the question in other words,
a swap is only a warning, because "Approved?" and "Refused?" turn yes and no around. From each answer the
script passes gateways, events, messages and the ends of a stage until it reaches the next step. An answer with no
label in the diagram is matched when it is the only one left.

A decision, or one of its answers, is left out with the reason when:
- its gateway, its answers or the step they lead to can't be told apart or found in the diagram
- the way leads to a step that the PNS doesn't have
- two answers come together before the next step, as they do when a stage has two ends and the next gateway asks again

**Remediation:** Run `okhp3-visual-process-modeling` to generate the diagram. For a swapped answer, ask the process
owner which side is right before you correct one.

---

## Composite Scoring Weights

| Artifact | Weight |
|---|---|
| PIR (V8) | 20% |
| PNS (V1–V7) | 60% |
| BPMN (V9) | 20% |

Composite = (PIR_score × 0.20) + (PNS_score × 0.60) + (BPMN_score × 0.20)

## Quality Bands

| Band | Score | Publication gate |
|---|---|---|
| A | 90–100 | Eligible only when no blocking rule fails |
| B | 75–89 | Eligible only when no blocking rule fails |
| C | 50–74 | `ready_for_publication: false` |
| D | 0–49 | `ready_for_publication: false` |

Errors in V1, V2, V3, V5, V6, V8 or V9 block publication at every score. Review `blocking_errors` alongside the band. For example, a missing diagram fails V9 even when the PIR and PNS earn enough points for band B. A decision in `decisions_to_compare` also holds back publication, until the suite can compare it or a person confirms it with `--compared-by-hand`.
