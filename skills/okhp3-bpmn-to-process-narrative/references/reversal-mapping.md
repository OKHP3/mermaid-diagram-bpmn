# process-map → PNS Reversal Mapping

The inverse of the "PNS → process-map Mapping" table in
`../../okhp3-visual-process-modeling/SKILL.md`. Read that table first if you
have not already — this document assumes it.

---

## How the diagram is read

`scripts/bpmn-beta-reader.mjs` reads the canonical spelling taught by `../../okhp3-visual-process-modeling/references/bpmn-beta-syntax.md`: `keyword[:type] id "label"` declarations, braces for blocks and `%%` comments. The same file is carried by the sibling skills. A line it cannot read is reported in `source_diagram.parse_errors` and in `open_questions`.

---

## Element mapping table

| process-map element | PNS field | Recoverable? |
|---|---|---|
| `start` (first top-level one) | `process_box.trigger` | Yes. Other starts are listed in `activity_sequence.events[]` and `open_questions`. |
| `end` (top level, not error, escalation or cancel) | `process_box.outputs[]` | Name yes. `consumer` only when a message flow leaves the end event. |
| `end:error`, `end:escalation`, `end:cancel` | `exception_paths[]` | Partial: it is an exception; handling is not shown. |
| `boundary[:<trigger>] ... on <id>` | `exception_paths[]` with `trigger`, `attached_to`, `interrupting`, `handling` | `handling` lists the steps that follow, or what undoes the activity for a `compensation` event. `escalation_path` no. |
| `start`, `intermediate`, `throw`, `end` | `activity_sequence.events[]` with `behavior` `starts`, `waits_for`, `emits` or `ends` | Yes |
| `task[:<type>]` | `activity_sequence.activities[]` | `id`, `description`, `actor_role_id`, `task_type`. A task type is also carried into `systems` as a labeled hint, never as a system name. |
| `subprocess` | an activity with `activity_type: subprocess`; steps inside braces carry `part_of` | Collapsed sub-process steps are in another diagram and are not recovered. |
| `loop`, `sequential`, `parallel` on an activity | that activity's `repeats`, in words | Yes. What counts as one item is not shown. |
| `call` | an activity with `activity_type: call_activity` | `task_type` for a call such as `call:user`. A process defined elsewhere is not recovered. |
| `xor`, `or`, `complex`, `event-gateway` | `decision_points[]` | `outcomes[]` yes (`next_activity` names an activity; an outcome that leads to an event or another gateway has `next_activity: null` and a `next_step`; a default flow is marked `default: true`; event gateway outcomes are named by the events). `criteria` no. |
| `and`, and any joining gateway | not a decision point | A warning names each one; its flows are kept. |
| Every flow (`-->`, `==>`, `~~>`, `---`, `..>`) | `activity_sequence.flows[]` with `kind` and `label` | Yes. An association has `directed`: true for `..>`, false for `---`. |
| `data[:input\|output\|collection]`, `store` | `activity_sequence.data_objects[]`; `..>` fills activity `inputs`/`outputs`; `data:input`/`data:output` also appear in `process_box`; stores also in `systems_and_integrations[]` | Only what the author drew. |
| `note`, `group` | `activity_sequence.annotations[]`, `activity_sequence.groups[]` | Yes |
| `lane` | `roles_and_raci.roles[]`, `actor_role_id`, `raci_matrix[].responsible` | Who performs the task. Lanes with one name in two pools are two roles, such as "Manager (Shop)", and `participant` names the pool. |
| `pool` | a role when activities sit in it without a lane, or an external role when it has no contents | |
| (derived, not encoded) | `raci_matrix[].accountable` | **Inferred placeholder only**, flagged `accountable_confidence: "inferred_from_lane_placeholder"`. |
| `%% pns:<id>` trace comment | that element's PNS `id` | Recovered when present; otherwise the diagram's own id is used. When several elements have the same trace, the first activity takes it. The others keep their own ids, with a warning, and so does one whose trace is the id of another element, pool or group. A trace above a lane, a flow or a closing brace is left out, with a warning. |
| `compensation` marker | `compensation: true` on the activity | Yes |
| `click <id> href ...` | `link` with `href` and `about` on the element | Yes |

The keys under `activity_sequence` other than `activities` are optional additions. No new required PNS section or lifecycle value is introduced.

## Sections with nothing to map (present, empty, explicitly flagged)

These `pns.yaml` sections are always emitted, always structurally valid
(empty array, or an object with `null` fields), and always paired with an
explicit `..._unrecoverable_from_diagram` marker — never silently omitted,
never filled with invented content:

- `business_rules` — a diagram shows *that* a gateway branches, never *why*.
- `kpis` — cycle time targets, formulas, and data sources are never encoded.
- `systems_and_integrations`: empty unless the diagram shows a data store. A
  `task:service` keyword is a hint, not a resolved system name; this skill does
  not promote hints to fabricated system records.
- `controls_and_compliance` — approval authority and compliance references
  are governance facts, not diagram facts.
- `babok_core_concepts` — change/need/solution/stakeholders/value/context are
  narrative judgments a diagram cannot carry.

`open_questions` is populated (not left empty) with one entry per gap above,
plus one entry per ambiguity actually found in the parsed diagram (e.g.
multiple start events). This is the intended use of that section per
`docs/pns-schema.md` Section 12 / the narrative-authoring skill's own
guidance to "record gaps: do not invent content."

## Which pns.yaml shape this skill targets

This repository has at least three descriptions of "the PNS schema" that
diverge from each other in field names and section count:

1. `docs/pns-schema.md` — a 10-state lifecycle, prose-section (H2 headings
   like "Process Identification", "Business Context") Markdown model.
2. `../../okhp3-process-narrative-authoring/references/pns-schema.md` — a
   shorter, 9-state-lifecycle variant.
3. The field names actually documented in
   `../../okhp3-process-narrative-authoring/SKILL.md` ("PNS Structure — 13
   Required Sections": `process_box`, `activity_sequence`, `roles_and_raci`,
   `business_rules`, `decision_points`, `exception_paths`, `kpis`,
   `systems_and_integrations`, `controls_and_compliance`, `open_questions`,
   `babok_core_concepts`, `revision_history`, `validation`) and used verbatim
   in its own `assets/fixtures/pns-example.yaml`, and in the field names every
   consuming skill's own fixtures already reference (`decision-model-authoring`,
   `raci-governance-matrix`, `process-measures-controls`, etc.).

This skill's reversal targets **(3)** — the shape the real fixtures and real
downstream skills already parse — because the task this skill exists for is
"produce something the other seven skills can consume today," not "produce
something that matches an aspirational prose document nothing else reads."
This divergence between (1)/(2) and (3) predates this skill and is not
something it attempts to fix; a future schema-reconciliation pass is a
project-level follow-up, not something to resolve unilaterally inside one
reversal skill.

## Recommended follow-up, not built here

`process_box` is the one PNS section this skill populates only partially
(`trigger`, `outputs[].name`) even though a diagram carries more implicit
process-boundary information than it currently expresses in text form — for
example, cross-pool message flows and pool names imply a scope statement.
Rather than inferring that scope statement (which would blur the line
between "encoded" and "guessed"), a cleaner fix is upstream: a future version
of `okhp3-visual-process-modeling` (the forward skill) could emit extra
non-visual PNS fields as Mermaid `%%{ ... }%%` init-block directives or `%%`
comments when it *generates* a diagram from a PNS — e.g. `process_box.risks`,
`kpis`, or `controls_and_compliance` entries encoded as machine-readable
comments the renderer ignores but a reversal parser could recover verbatim.
That would let a diagram round-trip far more completely than structural
inference alone ever can.

**This is out of scope for this skill.** It requires a change to
`okhp3-visual-process-modeling` (skill 06), not this skill (16), and is
recorded here only as a documented recommendation for whoever picks up that
work next.
