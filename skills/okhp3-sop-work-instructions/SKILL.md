---
name: okhp3-sop-work-instructions
description: "Generate Standard Operating Procedures (SOPs) and work instructions from a validated PNS. Use this skill when the user needs to produce a human-readable procedure document from a process narrative; when they ask to write an SOP, create work instructions, generate a procedure, or produce an ISO 9001-compliant process document. The generated SOP follows ISO 9001 §4.4.2 documented information requirements and embeds its own RACI summary — use okhp3-raci-governance-matrix instead only when a standalone, wider-audience RACI document is needed. Produces sop.md and optional work-instructions.md for each role."
license: "MIT"
compatibility: "Drafting and reviewing the SOP needs no special runtime. scripts/generate-sop.mjs and scripts/generate-story-page.mjs need a JavaScript runtime that executes ES modules (Node.js); no minimum version is pinned in this repository. If it cannot run, assemble sop.md and work-instructions.md by hand from the PNS following the nine-section structure in references/sop-structure-rules.md and say so in your output rather than presenting the result as machine-generated."
metadata:
  bp_skill_version: 0.3.0
  status: "core"
  version: "0.6.0"
  origin: "OKHP3/mermaid-diagram-bpmn"
  author-github: "https://github.com/OKHP3"
  in_scope: "SOPs and role-specific work instructions derived from a validated process narrative."
  out_of_scope: "Unvalidated procedures, legal or regulatory certification, unrelated training content, or autonomous operational change."
  author: "OverKill Hill P³"
  project: "BP-SKILL: Business Process Agent Skill Suite"
  category: "process-documentation"
  standards_refs: "ISO 9001:2015 §4.4.2 (Documented information); ISO 9001:2015 §7.5 (Documented information); BABOK v3 §10.45 (Use Cases and Scenarios); BPM CBOK v4 §9 (Process Documentation)"
  produces: sop.md, work-instructions.md, process-story.md
  consumes: pns.yaml
  depends_on: "okhp3-process-narrative-authoring"
  tags: "SOP, work-instructions, documented-information, ISO9001, procedure, process-document, work-instruction"
  triggers: "write an SOP; create work instructions; generate a procedure; SOP document; standard operating procedure; documented procedure; work instruction; ISO 9001 document"
  homepage: "https://github.com/OKHP3/mermaid-diagram-bpmn/tree/main/skills/okhp3-sop-work-instructions"
  repository: "https://github.com/OKHP3/mermaid-diagram-bpmn"
---

# okhp3-sop-work-instructions

**BP-SKILL: Business Process Agent Skill Suite** · part of [mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn) · OverKill Hill P³

---

## Purpose

Generate a Standard Operating Procedure (SOP) and role-specific work instructions from a validated PNS. The SOP is the human-readable manifestation of the process, designed for practitioners who execute the process, not analysts who model it.

---

## When to use this skill

- PNS quality score ≥ 75 and `ready_for_publication: true`
- User needs a document that practitioners can follow step-by-step
- Organisation requires ISO 9001 §4.4.2 documented information
- User wants role-specific work instructions for each lane in the RACI
- User wants one page that says why each step is done the way it is, for people new to the process

## When NOT to use this skill

- PNS does not exist or is below quality threshold: complete `okhp3-process-narrative-authoring` first
- User only wants the BPMN diagram: use `okhp3-visual-process-modeling` directly
- Do not generate SOPs from incomplete or unvalidated process descriptions

---

## Level of detail

An SOP follows the workflow, L3: who does which step, and what happens at each decision. Work instructions go inside one person's task, to its steps, L4, and single actions, L5. Write below L3 only where somebody will read it, because the deepest text goes stale first. Levels run from L0, the company's value chain, to L6, a system operation: see [One map, every reader](https://github.com/OKHP3/mermaid-diagram-bpmn/blob/main/docs/guide/levels.md).

---

## SOP Structure (ISO 9001 §7.5)

### 1. Header

- Document ID, version, date, owner role
- Process name and scope
- Effective date and review date
- Approved by (role, not person name)

### 2. Purpose and Scope

One paragraph each:
- **Purpose**: what this SOP achieves and why it exists (from `babok_core_concepts.need`, or `process_box.trigger` when there is none)
- **Scope**: the trigger, inputs, outputs and criteria as `pns.process_box` records them. The script does not read scope-statement.md; add exclusions from it by hand

### 3. Definitions

The script lists role names and system names. Add acronyms and business terms, with their meanings, by hand.

### 4. Responsibilities

RACI summary table: one row per activity, columns R/A/C/I. Derived from `pns.roles_and_raci.raci_matrix[]`.

### 5. Procedure Steps

Sequential numbered steps derived from `pns.activity_sequence.activities[]`. Each step:
- **Step number** and **title** (from `activity.description`), then the **step ID**, which stays the same when a step is added
- **Actor** (from `activity.actor_role_id`)
- **Input**: what the actor needs before starting
- **Output**: what the actor produces
- **System**: which system or tool is used
- **Decision** (if the activity has a `decision_points[]` entry): the question, each outcome and the step it leads to, or that the procedure ends
- **Only when**: only on a step that the PNS order makes depend on particular outcomes. A step where branches meet again has none
- **After this step**: when the activity has `next_activity`
- **Exception note** (if an exception path names the activity): when it applies and what to do

### 6. Exception Handling

Table of exceptions: `exception_id`, trigger condition, handling procedure, escalation path, owner role. Derived from `pns.exception_paths[]`.

### 7. Business Rules

List of governing rules. Each: rule ID, description, source citation. Derived from `pns.business_rules[]`.

### 8. Related Documents

Names PIR, PNS, BPMN diagram, RACI matrix and SIPOC table as files kept in the same folder. The script does not check that they exist.

### 9. Revision History

A section **10. Open Questions** follows when the PNS has `open_questions[]`.

Table of document changes. From `pns.revision_history[]`.

---

## Work Instructions (Role-Specific)

When work-instructions.md is requested, pass `--work-instructions work-instructions.md`. It opens with its parent procedure, as a link to `sop.md`, and the process ID. Then it has one section per role:
- Header: role name, activities they own
- Numbered steps scoped to that role only, with their inputs, outputs, systems and business rules
- Decision points where their judgement is required
- Exception paths they own

Each step names the step of the procedure that it details, such as `act-003`, and the SOP carries the same step ID. Keep those lines when you edit the file. They let a reader go from an instruction to its step in the SOP, and show which instructions to review when the procedure changes.

The script never replaces a work instructions file that differs from what it would write. It still writes the SOP, and exits with an error. When the PNS changes, generate to a new file name and bring the added steps over.

The generated file is a start. It holds what the PNS holds, which is L3. Ask each role how they do their steps, and write the single actions under the step. List what nobody could tell you as an open question.

After generating or editing, run `node scripts/check-work-instructions.mjs work-instructions.md pns.yaml`. It fails when:
- the link to the SOP, the process ID or a step's link is missing or wrong
- a step's number is not its place in the PNS any more
- a role is in the file without all the steps it performs, or a step stands under a role that does not perform it

A file for one role is fine: the steps of the other roles give a warning. Leave the level 2 headings to the role names, and use level 4 for parts of a step.

---

## The Story Page

An SOP says what to do. The story page says what lies behind each step, in one place: who does it, the decision, the rules, the checks, what can go wrong, and what people told about why it is done this way (`step_stories[]`).

`node scripts/generate-story-page.mjs pns.yaml --picture process.svg > process-story.md`

- The page opens with the drawing, if `--picture` names one, then the numbered steps. Each step links to its own section.
- The address of a section is the step's id, such as `#act-003`, and never its number. Links from a diagram, a ticket or another page still work after a step is added.
- A story is shown as a quote only with `permission: quote`. With `permission: summary` it carries no quotation marks. Any other story is left out with a warning.
- To reach the page from a diagram, add one line for each step: `click t1 href "process-story.md#act-001" "Why this step"`, with the id in the diagram and the step's id in the PNS. It needs plugin 0.3.0 or later.
- A step without a story says so. That is a question for the next interview, never a gap to fill in. Do not write a story that nobody told.
- A record that is not yet validated says so at the top of its page.

---

## Generation Workflow

Run the scripts from the folder that holds the process files, and give the full path to this skill's `scripts/` folder. The commands here shorten that path.

`node scripts/generate-sop.mjs pns.yaml --work-instructions work-instructions.md > sop.md` reads the PNS and:
1. Extracts header metadata from PNS frontmatter
2. Generates Purpose from `babok_core_concepts.need` + `process_box.trigger`
3. Generates Scope from `process_box.trigger`, `inputs[]`, `outputs[]` and `criteria`
4. Builds definitions from all `role_name` and `system_name` entries
5. Renders RACI table from `raci_matrix[]`
6. Renders procedure steps from `activity_sequence.activities[]` with decisions and exception notes
7. Renders exception table from `exception_paths[]`
8. Renders business rules list from `business_rules[]`
9. Generates revision history from `revision_history[]`

---

## Handoff Instruction

Pass sop.md, work-instructions.md and process-story.md, if there is one, to `okhp3-publication-handoff-packaging` for bundle assembly.

---

## Execution contract

Apply this contract on every run so the artifact is trustworthy and reusable:

1. State the input evidence, assumptions, and unresolved questions before drafting. Never invent missing process facts, owners, controls, dates, or approvals.
2. Preserve stable identifiers and source traceability. When transforming an upstream artifact, retain its IDs and cite the source field or section for each derived decision.
3. Produce the declared artifact exactly, including required fields and valid values. Keep unsupported, uncertain, or not-applicable items explicit instead of silently omitting them.
4. Validate the result with the bundled script or fixture when available. Report validation status, warnings, and any manual review still required.
5. Stop and request the missing input when a boundary, approval authority, or safety-critical rule cannot be inferred. A partial artifact with clearly marked open questions is safer than a confident fabrication.

If `scripts/generate-sop.mjs` cannot run, assemble both documents by hand using the nine-section structure in `references/sop-structure-rules.md`, and state in the output that automated generation was not run.

## References

Load on demand:
- `references/sop-structure-rules.md`: ISO 9001 §4.4.2 and §7.5 requirements, SOP heading conventions, and work instruction generation rules

## Scripts

- `scripts/generate-sop.mjs`: generates sop.md and work-instructions.md from PNS YAML
- `scripts/check-work-instructions.mjs`: checks that work-instructions.md leads back to the SOP and the PNS
- `scripts/generate-story-page.mjs`: generates process-story.md from PNS YAML

## Assets

- `assets/fixtures/sop-example.yaml`: canonical SOP metadata fixture for purchase-approval process
- `assets/fixtures/process-story-example.md`: the story page of the purchase-approval process, as the script writes it

## Evaluation and release status

This package has no evaluation file yet, and none of the five root-level `evals/` categories cover SOP output directly. The only current checks are the maintainer-facing files in `tests/`. Evidence status: `not-run` for task quality and skill uplift.

Version 0.2.0 (this pass) added the `compatibility` declaration, the script fallback instruction, and a discovery-time boundary clarifying the relationship between this skill's embedded RACI summary and the standalone `okhp3-raci-governance-matrix` document. Classified minor per the versioning table, not patch. No regression suite exists to run before this bump; that limitation is disclosed, not implied away.

Version 0.3.0 reads one PNS shape, with sections as top-level keys (older spellings are still read), and the command line now reads the whole file; the bundled YAML reader reads inline lists and block text and stops with a line number on YAML it cannot read. Decisions appear with their outcomes and where each leads, and `--work-instructions` writes the role-specific file. Definitions and Related Documents are written too. A step where branches meet again no longer carries a condition, outcomes can end the procedure, and open questions are listed. Classified minor per the versioning table.

Version 0.4.0 adds the story page (`generate-story-page.mjs`). `tests/story-page.test.mjs` checks it. The SOP and work instructions of an existing record do not change. Classified minor per the versioning table.

Version 0.4.1 says which level of detail an SOP and work instructions describe. The scripts are unchanged. Classified patch per the versioning table.

Version 0.6.0 links work instructions to their parent SOP, the process ID and the step they detail, and adds `check-work-instructions.mjs`. `tests/work-instructions.test.mjs` checks both. Work instructions also carry the inputs, outputs, systems and business rules of each step. The SOP shows each step's ID, says what to do in an exception at the step itself, and leaves out questions marked `resolved: true`. Documents made by an earlier version fail the check until both are generated again. Two lines on ISO 9001 §7.5 in the reference file are now in our own words. Classified minor per the versioning table.

---

## About

Part of the **BP-SKILL: Business Process Agent Skill Suite**, published in [overkillhill/mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn). MIT License.
