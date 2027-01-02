# PNS Schema Reference

## File shape

A PNS is one YAML document (`pns.yaml`). Every section is a top-level key, never nested under `sections:`. The blank template (`pns-template.yaml`), the validators, the generators and `okhp3-bpmn-to-process-narrative` all use this shape. Write one that passes like `assets/fixtures/pns-example.yaml`.

Two older spellings are still read by the bundled scripts: sections nested under `sections:`, and the field names of the 0.3.0 blank template (`pns_schema_version`, `process_title`, `step_id`, `action`, `rule_id`, `kpi_id`, `control_id`, `exceptions`, `controls`, `system_touchpoints`, `version_history`). Do not use them in new files.

## PNS Lifecycle: 9 States

| State | Set by |
|---|---|
| `draft-intake` | `okhp3-process-intake-and-scope` |
| `scoped` | `okhp3-stakeholder-and-role-mapping` |
| `elicited` | `okhp3-elicitation-interviews` |
| `documented-as-is` | `okhp3-as-is-process-capture` |
| `modeled` | `okhp3-process-narrative-authoring` |
| `analyzed` | `okhp3-process-gap-exception-analysis` |
| `validated` | `okhp3-process-validation-scoring` (`--mark-validated`) |
| `packaged` | `okhp3-publication-handoff-packaging` |
| `published` | `okhp3-publication-handoff-packaging`, after approval |

A status moves one step forward at a time, except that `--mark-validated` goes from `modeled` to `validated` for a process with no separate analysis step. `validate-pns.mjs` also accepts `deprecated` for a retired process.

## Required Top-Level Fields

```yaml
pns_version: "0.3.0"
process_id: ""
process_name: ""
process_owner: ""          # role, not person
department: ""
version: "0.1.0"
status: draft-intake       # one of the states above
created_date: ""           # ISO 8601
last_modified_date: ""     # ISO 8601
pir_ref: ""                # process_id from the source PIR
apqc_pcf_mapping: ""       # APQC PCF category code (e.g. "4.1.1")
```

## 13 Required Body Sections

| Section key | ISO/BABOK reference | Required fields |
|---|---|---|
| `process_box` | ISO 9001 §4.4.1 | trigger, inputs[], outputs[], criteria, resources, responsibilities, risks |
| `activity_sequence` | IEEE 29148 | activities[] (≥3, each with id, description, actor_role_id; `next_activity` and `part_of` optional) |
| `roles_and_raci` | PMI PMBOK | roles[], raci_matrix[] (each with accountable exactly once) |
| `business_rules` | BABOK §10.9 | id, description, source, applies_to (each entry) |
| `decision_points` | OMG DMN | id, description, activity_id, criteria, outcomes[] (≥2 per entry) |
| `exception_paths` | ISO 9001 §10.2 | id, description, trigger, handling (non-empty), owner_role_id |
| `kpis` | ISO 9001 §9.1 | id, name, formula (non-empty), data_source (non-empty), target, frequency |
| `systems_and_integrations` | BPM CBOK §4 | system_name, role, integration_type, activities_supported[] |
| `controls_and_compliance` | COSO | id, type, description, standard_ref, activities_covered[] |
| `open_questions` | BABOK §4 | id, question, owner_role_id, target_resolution_date; `must_resolve_before_publish`, `resolved` and `answer` optional |
| `babok_core_concepts` | BABOK v3 CCM | change, need, solution, stakeholders, value, context (≥4 populated, ≥20 chars each; a placeholder such as "Not recorded" counts as blank) |
| `revision_history` | ISO 9001 §7.5.3 | version, date, author_role, summary |
| `validation` | BP-SKILL computed, `{}` until validated | pns_quality_score, ready_for_publication, ready_for_bpmn_modeling |

V1 requires nonblank text for `trigger`, `criteria`, `resources`, `responsibilities` and `risks`. Both `inputs` and `outputs` must be nonempty lists. Give each input a `name` and `source` and each output a `name` and `consumer`. For compatibility, V1 also accepts a nonblank name alone, either as text or as a record with a `name` field. The quality score separately checks for sources and consumers.

## Optional: Levels of Detail

`part_of` names the larger step that a step belongs to, by its id. The larger step is an activity too, listed just before the steps inside it. One record then serves a reader who wants the stages and a reader who wants every step.

```yaml
activities:
  - id: act-002
    description: "Check the customer's credit"
    actor_role_id: role-credit-manager
  - id: act-003
    description: "Compare the order with the credit limit"
    actor_role_id: role-credit-clerk
    part_of: act-002
  - id: act-004
    description: "Decide on the order"
    actor_role_id: role-credit-manager
    part_of: act-002
  - id: act-005
    description: "Ship the order"
    actor_role_id: role-warehouse
```

`act-003` can have parts of its own, and so on down. Do not write a level number: the nesting already says the level, and a typed number goes stale. `validate-pns.mjs` reports a `part_of` that names an unknown step, or a step that ends up inside itself.

| Reader | Level | What uses it |
|---|---|---|
| Executive, process owner | The steps without `part_of` | The SIPOC lists only these |
| Supervisor, or the person who does the work | The steps inside one of them | The diagram draws them in a sub-process that can be folded |

A larger step needs a RACI entry like any other. Its accountable role answers for the whole stage. A record without `part_of` means what it always did.

## Optional: The Story Behind a Step

`step_stories` keeps what people told you about why a step is the way it is. A diagram cannot hold it, and a rule or its policy number does not say it.

```yaml
step_stories:
  - id: story-001
    activity_id: act-006
    story: "Two orders over the limit went out on a verbal yes, and later nobody could say who had agreed."
    told_by_role_id: role-finance-manager
    told_on: "2026-05-08"
    permission: quote
```

| Field | Meaning |
|---|---|
| `activity_id` | The step it belongs to. A step can have several stories, also ones that disagree. |
| `story` | What was said. Leave out names and details that identify a person. |
| `told_by_role_id` | The role of the teller, never the name. |
| `told_on` | The date it was told, as YYYY-MM-DD. |
| `permission` | `quote`: the teller agreed to have these words passed on. `summary`: the teller agreed to a summary, and `story` holds that summary, not their words. |

Every field is required. A story that its teller has not agreed to share stays in the interview notes, not in this record, because the record is passed on. A small team can tell who is meant from a role alone, so ask with that in mind.

The section is not one of the 13, adds no points to the score, and is never invented to fill a gap. `generate-story-page.mjs` in `okhp3-sop-work-instructions` writes the page that shows each step with its story.

## Questions That Block Publication

Set `must_resolve_before_publish: true` on an open question that has to be answered before anyone relies on the process:

```yaml
open_questions:
  - id: q-001
    question: "Who approves a request when the manager is away?"
    owner_role_id: role-process-owner
    target_resolution_date: "2027-01-15"
    must_resolve_before_publish: true
```

`ready_for_publication` stays `false` until the question has `resolved: true` or is removed. Write the answer into the section it changes before you mark it resolved, and put it in the question's `answer` field with the role that gave it. Without an `answer` the validator warns. Until then `validate-pns.mjs` lists the question as a V1 warning, and the validation suite reports a V1 error. The record can still be drawn and compared with other versions. A question without the mark never blocks publication.

## Order of Steps

Each decision outcome has `label` and `next_activity`. `next_activity` is an activity id, or `end` when the outcome ends the process. `end` cannot be used as an activity id.

A step that has a decision is followed by what its outcomes say. Any other step is followed by the next one listed, unless it has its own `next_activity` (an activity id or `end`). Set it on the last step of a branch that does not simply continue with the next line:

```yaml
activities:
  - id: act-004          # after approval
    next_activity: act-006
  - id: act-005          # after rejection
  - id: act-006          # both branches meet here
decision_points:
  - activity_id: act-003
    outcomes:
      - { label: "Approved", next_activity: act-004 }
      - { label: "Rejected", next_activity: act-005 }
```

The SOP and work instructions say "Only when" on a step that every path reaches through particular outcomes, and on no other step. `validate-pns.mjs` warns when the end of one branch is listed just before the start of another and has no `next_activity`.

## Traceability Requirements

Every `activity_sequence.activities[].id` (act-NNN) must appear in at least one `raci_matrix[].activity_id`.

Every `decision_points[].activity_id` must reference a valid `activity_sequence.activities[].id`.

Every `exception_paths[].owner_role_id` must reference a valid `roles_and_raci.roles[].role_id`.

Every `business_rules[].applies_to` must be `"all"` or reference a valid `activity_sequence.activities[].id`.

`exception_paths[].activity_id` is optional. It names the step where the exception comes up, and must reference a valid `activity_sequence.activities[].id`.

Every `step_stories[]` entry must reference a valid activity and a valid role.

## Quality Score Weights

| Section | Max pts | Passes when |
|---|---|---|
| process_box | 15 | trigger + inputs with source + outputs with consumer + criteria + responsibilities + risks |
| activity_sequence | 15 | ≥3 activities (10 pts); all have description + actor (5 pts) |
| roles_and_raci | 10 | ≥2 roles + matrix non-empty + all entries have accountable |
| business_rules | 10 | ≥1 rule with source |
| decision_points | 10 | ≥1 decision with ≥2 outcomes |
| exception_paths | 10 | ≥1 exception with handling |
| kpis | 10 | ≥1 KPI with formula + data_source |
| systems_and_integrations | 5 | ≥1 system |
| controls_and_compliance | 5 | ≥1 control |
| babok_core_concepts | 5 | 6→5 pts, 5→4 pts, 4→3 pts, <4→0 pts |
| apqc_pcf_mapping | 5 | field non-empty |
| **Total** | **100** | |

Publication threshold: **≥75**, no `validate-pns.mjs` error and no unresolved question marked `must_resolve_before_publish` → `ready_for_publication: true`
BPMN modeling threshold: **≥75** and no `validate-pns.mjs` error → `ready_for_bpmn_modeling: true`
