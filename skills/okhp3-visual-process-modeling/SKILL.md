---
name: okhp3-visual-process-modeling
description: "Generate, validate, normalise, and explain Mermaid-native bpmn-beta diagrams from a Process Narrative Specification. Use this skill when the user wants to convert a PNS or process notes into a visual diagram; when they ask for BPMN, a process flow, a swimlane diagram, or a workflow diagram; when they want to validate or repair existing bpmn-beta code; when they mention pools, lanes, gateways, tasks, events, or BPMN 2.0; when they want a Mermaid-native process model they can commit to a repo; when the PNS has three or more gateway decision points and a DMN decision table is warranted. Do not use it for a non-BPMN diagram type (flowchart, sequence, ER) — use standard Mermaid syntax for those instead. Produces bpmn-beta.mmd and, optionally, a rendered process-model.svg."
license: "MIT"
compatibility: "Reading a PNS and drafting the diagram by hand needs no special runtime. scripts/validate-bpmn-beta.mjs, scripts/normalize-bpmn-beta.mjs, scripts/repair-bpmn-beta.mjs, and scripts/lint-process-model.mjs need a JavaScript runtime that executes ES modules (Node.js); no minimum version is pinned in this repository. If they cannot run, check the diagram by hand against references/bpmn-beta-syntax.md and say so in your output rather than presenting an unrun validator's checks as passed."
metadata:
  bp_skill_version: "0.3.0"
  status: "core"
  version: "0.3.0"
  author: "OverKill Hill P³"
  project: "BP-SKILL: Business Process Agent Skill Suite"
  category: "process-diagramming"
  standards_refs: "Readable subset of BPMN 2.0.2 (OMG formal/2013-12-09); Mermaid 13 plugin API; BPM CBOK v4 §6 (Process Modeling)"
  produces: "bpmn-beta.mmd, process-model.svg"
  consumes: "pns.yaml"
  depends_on: "okhp3-process-narrative-authoring"
  tags: "bpmn, mermaid, bpmn-beta, visual-modeling, process-flow, swimlane, gateways, pools, lanes, workflow"
  triggers: "create a BPMN diagram; draw a business process; convert process to mermaid; bpmn-beta; swimlane diagram; process flow with gateways; validate BPMN; pools and lanes; model this workflow"
  homepage: "https://github.com/OKHP3/mermaid-diagram-bpmn/tree/main/skills/okhp3-visual-process-modeling"
  repository: "https://github.com/OKHP3/mermaid-diagram-bpmn"
---

# okhp3-visual-process-modeling

**BP-SKILL: Business Process Agent Skill Suite** · part of [mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn) · OverKill Hill P³

---

## Purpose

Generate a Mermaid-native `bpmn-beta` diagram from a validated PNS. The language is a readable subset of BPMN 2.0: start, intermediate and end events, tasks, collapsed subprocesses, three gateways, pools, lanes, sequence, default and message flows, and notes.

It has no timer, message or error events, no events on the edge of a task, no data objects and no expanded subprocesses. When the process needs one, say so in a `note` and in your answer. Do not make up syntax for it.

---

## When to use this skill

- PNS has `validation.ready_for_bpmn_modeling: true`
- User wants a visual process diagram in Mermaid syntax
- User wants to validate or normalise existing `bpmn-beta` code
- PNS contains ≥3 decision_points → also trigger `okhp3-decision-model-authoring` for a DMN table

## When NOT to use this skill

- PNS has not been validated (score < 75): complete `okhp3-process-narrative-authoring` first
- User wants a non-BPMN diagram (flowchart, sequence diagram): use standard Mermaid syntax
- Do not claim conformance with BPMN 2.0 or with one of its conformance classes: this is a subset for diagrams that people read

---

## PNS → bpmn-beta Mapping

| PNS field | bpmn-beta statement |
|---|---|
| `process_box.trigger` | `start s1 "Request received"` |
| `activity_sequence.activities[]` | A task in the lane of its `actor_role_id`: `task:user` for a person, `task:service` for a system |
| `decision_points[]` | `xor g1 "Approved?"`, with a label on every path that leaves it |
| `exception_paths[]` | A labeled path from an `xor` after the step where it starts, to an end event of its own |
| `roles_and_raci.roles[]` | `lane mgr "Manager" { ... }` |
| `process_box.outputs[]` | `end e1 "Order issued"`, one for each distinct outcome |
| A party outside the process | Its own `pool`, joined with message flows |

## Representation trace convention

When this skill generates a diagram from a PNS, place a comment immediately
before each traceable task, event, or gateway node:

```text
%% pns:act-001
task:user t1 "Submit purchase request"
```

A comment starts with `%%`. The parser refuses a line that starts with `#`.

Use the stable PNS activity, event, or gateway identifier after `pns:`. These
comments support reverse observation and alignment checks; they are not proof
that the referenced business fact is still current, complete, or approved.
If no trusted PNS identifier exists, leave the mapping unresolved rather than
inventing one.

---

## DMN Trigger Rule

When the PNS has **≥3 decision_points**, hand off to `okhp3-decision-model-authoring` concurrently with diagram generation. The BPMN gateway labels must match the DMN rule IDs.

---

## Generation Workflow

1. **Load PNS**: read activity_sequence, decision_points, roles, exception_paths
2. **Map to bpmn-beta**: assign each activity to a lane based on `actor_role_id`
3. **Declare**: write every event, task and gateway inside the lane that does the work, one on each line
4. **Trace**: put `%% pns:<id>` on the line before each of them
5. **Connect**: after the declarations, write one flow on each line. Message flows go last, outside every pool
6. **Validate**: run `scripts/validate-bpmn-beta.mjs`; fix all errors
7. **Normalise**: run `scripts/normalize-bpmn-beta.mjs` for consistent whitespace and ordering
8. **Lint**: run `scripts/lint-process-model.mjs` for naming conventions and pool structure

---

## bpmn-beta Quick Reference

```bpmn-beta
bpmn-beta
accTitle: Purchase order approval
accDescr: A requester submits a purchase order request. A finance manager releases it to the vendor or returns it with comments.

pool org "Acme Supplies" {
  lane req "Requester" {
    %% pns:act-001
    start s1 "Purchase needed"
    %% pns:act-001
    task:user t1 "Submit PO request"
    %% pns:act-004
    task:user t4 "Correct request"
  }
  lane fin "Finance Manager" {
    %% pns:act-002
    task:user t2 "Review PO request"
    %% pns:dp-001
    xor g1 "Approved?"
    %% pns:act-003
    task:service t3 "Release PO to vendor"
    %% pns:act-003
    end e1 "PO released"
  }
  s1 --> t1
  t1 --> t2
  t2 --> g1
  g1 --> t3: "Yes"
  g1 --> t4: "No, with comments"
  t4 --> t2
  t3 --> e1
}
```

Rules:
- `bpmn-beta` is the first line
- One statement on each line. `a --> b --> c` is refused: write `a --> b` and `b --> c`
- An element is `keyword id "Label"`. Flows use the id, never the label
- `pool id "Label" {` holds lanes or elements. `lane id "Label" {` holds elements and sits inside a pool
- `}` closes the block that was opened last
- Message flows `~~>` go at the top level, outside every pool and lane
- The parser stops at a line that it cannot read and names it. It never leaves a step out

## Validation and Repair

- `scripts/validate-bpmn-beta.mjs <file.mmd>`: schema and structural validation
- `scripts/repair-bpmn-beta.mjs <file.mmd>`: auto-fixes common structural errors
- `scripts/normalize-bpmn-beta.mjs <file.mmd>`: normalises whitespace, IDs, and ordering
- `scripts/lint-process-model.mjs <file.mmd>`: naming convention and pool structure lint

---

## Handoff Instruction

Pass `bpmn-beta.mmd` to `okhp3-publication-handoff-packaging` for bundle assembly. If ≥3 gateways, also pass `pns.yaml` to `okhp3-decision-model-authoring`.

---

## Execution contract

Apply this contract on every run so the artifact is trustworthy and reusable:

1. State the input evidence, assumptions, and unresolved questions before drafting. Never invent missing process facts, owners, controls, dates, or approvals.
2. Preserve stable identifiers and source traceability. When transforming an upstream artifact, retain its IDs and cite the source field or section for each derived decision.
3. Produce the declared artifact exactly, including required fields and valid values. Keep unsupported, uncertain, or not-applicable items explicit instead of silently omitting them.
4. Validate the result with the bundled script or fixture when available. Report validation status, warnings, and any manual review still required.
5. Stop and request the missing input when a boundary, approval authority, or safety-critical rule cannot be inferred. A partial artifact with clearly marked open questions is safer than a confident fabrication.

If any of the four scripts cannot run, check the diagram by hand against `references/bpmn-beta-syntax.md`, and state in the output which of validation, normalisation, repair, or linting was not run.

## References

Load on demand:
- `references/bpmn-beta-syntax.md`: complete bpmn-beta DSL keyword reference, element types, and flow operator rules

## Scripts

- `scripts/validate-bpmn-beta.mjs`: structural and schema validation
- `scripts/normalize-bpmn-beta.mjs`: whitespace and ordering normalisation
- `scripts/repair-bpmn-beta.mjs`: auto-repair for common structural errors
- `scripts/lint-process-model.mjs`: naming and pool structure lint

## Assets

- `assets/fixtures/process-model-example.yaml`: metadata fixture for a purchase-approval bpmn-beta diagram

## Evaluation and release status

`evals/bpmn-traceability/` at the repository root checks that every element in a diagram has a `%% pns:<id>` comment on the line before it. `pnpm run eval:run` runs it against one diagram that passes and one that must fail, and CI runs it on every change.

`tests/validate-skill.test.mjs` runs every `bpmn-beta` example in this file and in `references/` through the validator. An application test does the same with the parser, so the two cannot teach different languages.

This package has no `evals/evals.json`. Nobody has measured yet how much the skill improves an agent's diagrams.

Version 0.3.0 teaches the syntax that the parser reads. Version 0.2.0 showed a bracket notation, such as `(( start )) --> [Submit PO Request]`, that the parser and the validator in this package do not accept.

---

## About

Part of the **BP-SKILL: Business Process Agent Skill Suite**, published in [overkillhill/mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn). MIT License.
