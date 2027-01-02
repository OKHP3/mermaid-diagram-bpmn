---
name: okhp3-bpmn-to-process-narrative
description: "Reconstruct a traceable draft Process Narrative Specification from a textual process-map diagram. Use when a Mermaid BPMN source file exists and its narrative was lost or never authored, or when recovering activity sequence, decisions, and lane-derived ownership from diagram text. Preserve source IDs and mark unsupported fields such as KPIs, controls, rule rationale, and true RACI accountability as unrecoverable instead of inventing them. Do not use for rendered PNG/SVG or hand-drawn diagrams; route those to a vision-capable workflow. Route diagram-derived output to okhp3-bpmn-recoverability-audit before elicitation or publication."
license: "MIT"
compatibility: "Reading a bpmn-beta.mmd file and reconstructing the PNS sections by hand needs no special runtime. scripts/reverse-bpmn-beta.mjs needs a JavaScript runtime that executes ES modules (Node.js); no minimum version is pinned in this repository. If it cannot run, parse the diagram by hand against references/reversal-mapping.md and say so in your output rather than presenting an unrun reversal's results as machine-verified."
metadata:
  bp_skill_version: 0.3.0
  status: "recommended-extension"
  version: "0.2.13"
  origin: "OKHP3/mermaid-diagram-bpmn"
  author-github: "https://github.com/OKHP3"
  in_scope: "Drafting a Process Narrative Specification from an existing process-map diagram, with every gap marked."
  out_of_scope: "Filling gaps with invented facts, validating the process itself, or unauthorized publication."
  author: "OverKill Hill P³"
  project: "BP-SKILL: Business Process Agent Skill Suite"
  category: "process-diagramming"
  standards_refs: "BPMN 2.0.2 (OMG formal/2013-12-09), documented descriptive subset; Mermaid 13 DiagramPlugin contract; BPM CBOK v4 §6 (Process Modeling); BABOK v3 §7.1 (Specify and Model Requirements)"
  produces: pns.yaml, pns.md
  consumes: bpmn-beta.mmd
  tags: "bpmn, mermaid, process-map, reverse-modeling, process-narrative, pns, provenance, reconstruction, diagram-to-narrative"
  triggers: "reverse this BPMN diagram into a PNS; reconstruct the process narrative from this diagram; convert process-map back to pns.yaml; what process does this diagram encode; recover activities from this process-map file; diagram-derived PNS; turn this .mmd into a process document"
  homepage: "https://github.com/OKHP3/mermaid-diagram-bpmn/tree/main/skills/okhp3-bpmn-to-process-narrative"
  repository: "https://github.com/OKHP3/mermaid-diagram-bpmn"
---

# okhp3-bpmn-to-process-narrative

**BP-SKILL: Business Process Agent Skill Suite** · part of [mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn) · OverKill Hill P³

---

## Purpose

Reconstruct a Process Narrative Specification from an existing Mermaid-native `process-map` diagram. This is the exact structural mirror of `okhp3-visual-process-modeling` (which goes from a pns.yaml to a bpmn-beta.mmd), run in the opposite direction.

A `process-map` diagram encodes real structure — tasks, gateways, lanes, flows — but it does not encode why a business rule exists, what a KPI target is, who is truly accountable versus merely performing a task, or what controls govern the process. This skill recovers everything the diagram genuinely supports and marks everything it does not as explicit, never invented.

---

## When to use this skill

- A bpmn-beta.mmd diagram exists and its originating PNS is missing, lost, or was never authored
- The user wants to inspect, document, or recover the process narrative encoded in an existing diagram file
- Preparing a first-draft PNS skeleton to hand to a human SME for elicitation, rather than starting from a blank page

## When NOT to use this skill

- **The input is a rendered image (PNG/SVG), a screenshot, or a hand-drawn diagram — not this skill.** This skill parses the project's own `process-map` DSL TEXT/grammar only (the `.mmd` source file: pools, lanes, tasks, gateways, events, sequence/message flows). It does not do vision, image, or OCR parsing of a rendered diagram from outside this project. That is out of scope here and would need a distinct, vision-capable host — a possible future skill, not this one.
- The input is a BPMN 2.0 XML file (`.bpmn`) from another tool: open it as text first with `okhp3-visual-process-modeling`, section "Open and save BPMN 2.0 files". The report of that step also holds the descriptions in the file, which belong in the narrative.
- A validated PNS already exists for this process: there is nothing to reconstruct — use the existing pns.yaml directly
- The user wants a fresh diagram generated from a narrative (the forward direction): use `okhp3-visual-process-modeling` instead
- The user wants full elicitation-quality governance content (real RACI, KPI targets, control rationale): a diagram cannot provide this — route to `okhp3-elicitation-interviews` after this skill's first-draft output, not instead of it

---

## process-map → PNS Mapping

| process-map element | PNS field | Recoverable? |
|---|---|---|
| First top-level `start` | The `trigger` field of `process_box` | Yes |
| Top-level `end` (not error, escalation or cancel) | `process_box.outputs[]` | Partial: `consumer` only when a message flow leaves the end event |
| `task`, `subprocess`, `call` | `activity_sequence.activities[]` | Partial: `id`, `description`, `actor_role_id`, `activity_type`, `part_of`; pre and postconditions no |
| Every event that is not on a boundary | `activity_sequence.events[]` | Yes: what it starts, waits for, emits or ends |
| `boundary` events; error, escalation and cancel ends | `exception_paths[]` | Partial: trigger, activity and the steps that follow |
| `xor`, `or`, `complex`, `event-gateway` | `decision_points[]` | Partial: outcomes yes; `criteria` (the actual rule) no |
| `and` and joining gateways | `activity_sequence.structural_gateways[]`, **not decision points** | Yes: type, and whether it splits or joins. Their flows are kept |
| Every flow, including messages and labels | `activity_sequence.flows[]` | Yes |
| `data`, `store` | `activity_sequence.data_objects[]`, activity `inputs`/`outputs`; stores also `systems_and_integrations[]` | Partial: only what the author drew |
| `note`, `group` | `activity_sequence.annotations[]`, `groups[]` | Yes |
| `lane`, `pool` | `roles_and_raci.roles[]`, `actor_role_id` | Who performs a task; a pool without contents is an external participant |
| `%% pns:<id>` trace comment | recovered PNS ID for that element | Yes, when present |

Full field-by-field table in `references/reversal-mapping.md`.

---

## Provenance tagging, not schema-breaking

This skill does **not** invent a new required PNS section or a new lifecycle status value — doing so would break the seven existing skills that already consume pns.yaml untouched (`okhp3-sop-work-instructions`, `okhp3-raci-governance-matrix`, `okhp3-sipoc-generation`, `okhp3-decision-model-authoring`, `okhp3-process-measures-controls`, `okhp3-publication-handoff-packaging`, and `okhp3-process-narrative-authoring` itself), which is the entire architectural point of reusing those skills for free instead of building seven parallel diagram-native versions of them.

Instead, this skill adds one **optional** field:

```yaml
narrative_provenance: "diagram-derived"
```

The implicit default for any PNS produced the normal way (intake → elicitation → `okhp3-process-narrative-authoring`) is `"elicitation-derived"` — that value is never written explicitly by the normal pipeline today, it is simply what the absence of this field has always meant. This skill is the first to write the field at all.

**This field addition is documented here, not silently patched into docs/pns-schema.md.** That file is shared infrastructure used by every skill in the suite; a single reversal skill editing it unilaterally would be its own kind of scope violation. `references/reversal-mapping.md` carries a maintainer note recommending that a future documented schema-note formally add `narrative_provenance` to the canonical schema reference — flagged once here, actioned by whoever owns that document next.

---

## Execution contract (hard rules for what this skill may and may not fill in)

Apply this contract on every run so the artifact is trustworthy and reusable:

1. State the input evidence, assumptions, and unresolved questions before drafting. Never invent missing process facts, owners, controls, dates, or approvals.
2. Preserve stable identifiers and source traceability. When transforming an upstream artifact, retain its IDs and cite the source field or section for each derived decision. When a `%% pns:<id>` trace comment is present on a diagram node, use that recovered ID; only fall back to the diagram's own element ID when no trace comment exists.
3. Produce the declared artifact exactly, including required fields and valid values. Keep unsupported, uncertain, or not-applicable items explicit instead of silently omitting them. Concretely: **every PNS section you cannot derive from the diagram (KPIs and their formula/data_source, controls-and-compliance detail, business-rule rationale, and a true multi-role RACI) must still be present in the output, marked `unrecoverable_from_diagram: true` or left explicitly null with an inline note — never silently omitted, and never fabricated to fill the gap.**
4. Validate the result with the bundled script or fixture when available. Report validation status, warnings, and any manual review still required.
5. Stop and request the missing input when a boundary, approval authority, or safety-critical rule cannot be inferred. A partial artifact with clearly marked open questions is safer than a confident fabrication.

The script writes nothing when the diagram has errors or no activities.

If `scripts/reverse-bpmn-beta.mjs` cannot run, walk the diagram by hand against `references/reversal-mapping.md` and state in the output that automated reversal was not run.

---

## Known limitations (expected, not bugs)

- **A diagram alone cannot establish intake readiness.** The `okhp3-process-validation-scoring` skill needs a real intake record in pir.yaml. For V8 it validates the PIR, recomputes its completeness score against the 70-point minimum and checks that the PIR and PNS identify the same process. A stored score or readiness flag cannot satisfy V8 on its own. If the diagram is your only source, use `okhp3-bpmn-recoverability-audit` to assess the reconstruction. Leave missing intake evidence open for elicitation.
- The normal narrative-authoring V1 and V3 checks will also fail against a fresh diagram-derived output when they require elicitation-backed concepts or confirmed accountability. This is disclosed here rather than worked around by inventing plausible-sounding narrative content.
- A line the reader cannot read is listed in `source_diagram.parse_errors` and `open_questions`; the draft is then incomplete. Run the validator and fix the diagram first.
- A diagram with no pool/lane structure (a flat process) yields a single placeholder role (`role-unassigned-lane`) for every activity — this is reported as a warning, not silently absorbed.
- When the diagram has several top-level starts, the first supplies the `trigger` field of `process_box`. Review the entry in `open_questions` with the process owner to determine whether the other starts are alternate triggers.

---

## Handoff instruction

Pass the reconstructed pns.yaml to a human reviewer or to `okhp3-elicitation-interviews` to close the `open_questions` this skill raises, never straight to `okhp3-process-validation-scoring` (see Known limitations). Once genuinely elicited and validated (score ≥ 70/75 per the normal pipeline), the resulting pns.yaml can flow through the rest of the suite exactly as any other PNS would, including back through `okhp3-visual-process-modeling` for a clean, `%% pns:`-traced regeneration of the diagram.

---

## References

Load on demand:
- `references/reversal-mapping.md`: complete process-map-element → PNS-field mapping table (inverse of `okhp3-visual-process-modeling`'s forward table), including how the diagram is read and the recommended (not-built-here) follow-up for richer round-tripping

## Scripts

The commands here write `scripts/` for the folder inside this skill. Run them from the folder that holds your process files, and put this skill's full path before `scripts/`. Reports and documents then land beside your files and not in the skill.

- `scripts/bpmn-beta-reader.mjs`: the dependency-free reader, identical to the copy in `okhp3-visual-process-modeling`
- `scripts/reverse-bpmn-beta.mjs`: reads a `.mmd` file and builds the PNS; exports `parseBpmnBeta`, `reverseBpmnBeta`, `toYaml`, and `toMarkdown`. CLI usage: `node scripts/reverse-bpmn-beta.mjs <file.mmd> [--out-yaml pns.yaml] [--out-md PNS.md]`

## Assets

- [Worked PNS example](assets/fixtures/reversed-pns-example.yaml) contains the output from reversing the [purchase order diagram in the BPMN for Mermaid repository](https://github.com/OKHP3/mermaid-diagram-bpmn/blob/main/app/examples/08-purchase-order-approval.mmd). You can read the example offline.

## Evaluation and release status

The package includes normal, loss-boundary, and malformed-source cases in
`evals/evals.json`. `tests/validate-skill.test.mjs` checks frontmatter shape,
file presence, exported reversal behavior, and the diagram-derived fixture.
Evidence status is `live` for structural/test correctness and `not-run` for a
with-skill/without-skill uplift benchmark or protected release holdout.

Version 0.2.0 reads the current `process-map` language and adds events, exception paths, data, annotations and flows to the draft. Classified minor per the versioning table.

Version 0.2.1: the script writes nothing for a diagram with errors or without activities. Classified patch per the versioning table.

Version 0.2.4 says where a BPMN 2.0 XML file goes first. Classified patch per the versioning table.

Version 0.2.2: `standards_refs` no longer names a BPMN conformance class. Classified patch per the versioning table.

Version 0.2.7 keeps roles of the same name in two pools apart, says what a compensation event undoes, records the type of a call and the link of an element, and gives a trace ID to one element only. Classified patch per the versioning table.

Version 0.2.5 keeps labels such as `001`, `-` and `2026-12-30` as text in the YAML it writes. Classified patch per the versioning table.

Version 0.2.6 keeps the repeat marker of an activity (`loop`, `sequential`, `parallel`) as `repeats`, and the lane of a gateway as `owner_role_id` when the step before it is in another lane. Both were dropped without a warning. Classified patch per the versioning table.

Version 0.2.9 leaves a comment after `accTitle:` or `accDescr:` out of the name and description, and warns about a second `process-map LR` instead of refusing the diagram. Classified patch per the versioning table.

Version 0.2.10 makes the tests easier to read for people and for security scanners. They import the script at the top. The scripts are unchanged. Classified patch per the versioning table.

Version 0.2.11 says where to run the script commands from: your process folder, with this skill's full path before `scripts/`. The scripts are unchanged. Classified patch per the versioning table.

Version 0.2.13 warns about a lane inside a group, which is drawn outside it (`LANE_IN_GROUP`).

Version 0.2.12 names the sub-process around a decision, a joining gateway, data and a note with `part_of`, as activities and events already had. A record without sub-processes is unchanged. The reader no longer stops with an internal error at a group inside a block on a task, such as `task a "A" {`. It reports the line. Classified patch per the versioning table.

---

## About

Built by [Jamie Hill](https://overkillhill.com) · [OverKill Hill P³](https://overkillhill.com)
Published at [github.com/OKHP3/mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn)
Part of the [OKHP3/skillz](https://github.com/OKHP3/skillz) Agent Skill library.
MIT License -- free to use, fork, and adapt. A nod to the source is appreciated.
