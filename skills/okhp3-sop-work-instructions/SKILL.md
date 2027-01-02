---
name: okhp3-sop-work-instructions
description: "Generate Standard Operating Procedures (SOPs) and work instructions from a validated PNS. Use this skill when the user needs to produce a human-readable procedure document from a process narrative; when they ask to write an SOP, create work instructions, generate a procedure, or produce an ISO 9001-compliant process document. Use it too when a finished process should become an agent skill. The generated SOP follows ISO 9001 §4.4.2 documented information requirements and embeds its own RACI summary — use okhp3-raci-governance-matrix instead only when a standalone, wider-audience RACI document is needed. Produces sop.md, optional work-instructions.md for each role, and an optional agent skill."
license: "MIT"
compatibility: "Drafting and reviewing the SOP needs no special runtime. scripts/generate-sop.mjs, scripts/generate-story-page.mjs, scripts/generate-agent-skill.mjs and scripts/check-agent-skill.mjs need Node.js; no minimum version is pinned. If it cannot run, assemble sop.md and work-instructions.md by hand from the PNS with the nine sections in references/sop-structure-rules.md, and say so in your output instead of presenting the result as machine-generated."
metadata:
  bp_skill_version: 0.4.0
  status: "core"
  version: "0.8.1"
  origin: "OKHP3/mermaid-diagram-bpmn"
  author-github: "https://github.com/OKHP3"
  in_scope: "SOPs and role-specific work instructions derived from a validated process narrative."
  out_of_scope: "Unvalidated procedures, legal or regulatory certification, unrelated training content, or autonomous operational change."
  author: "OverKill Hill P³"
  project: "BP-SKILL: Business Process Agent Skill Suite"
  category: "process-documentation"
  standards_refs: "ISO 9001:2015 §4.4.2 (Documented information); ISO 9001:2015 §7.5 (Documented information); BABOK v3 §10.47 (Use Cases and Scenarios); BPM CBOK v4 §9 (Process Documentation)"
  produces: sop.md, work-instructions.md, process-story.md, agent skill folder
  consumes: pns.yaml
  depends_on: "okhp3-process-narrative-authoring"
  tags: "SOP, work-instructions, documented-information, ISO9001, procedure, process-document, work-instruction"
  triggers: "write an SOP; create work instructions; generate a procedure; SOP document; standard operating procedure; documented procedure; work instruction; ISO 9001 document; turn this process into an agent skill"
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
- User wants an AI agent to help people carry out a process that is already confirmed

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

- Document ID, version, date, owner role. The script writes `ORG-SOP-<process_id>-v0.1`, a draft: replace `ORG` with the organization's prefix, and set version 1.0 at approval. Work instructions name the same ID, so change it in both files. If the SOP is already in a publication bundle, build the bundle again after that, because its manifest holds the hash of the file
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
- Header: role name
- The steps that the role performs or is Responsible for, with their numbers from the SOP and their inputs, outputs, systems and business rules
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

## The Agent Skill

An agent skill is a folder that an AI agent loads to help somebody carry out the process.

`node scripts/generate-agent-skill.mjs pns.yaml --out skills` writes `skills/<process-name>/SKILL.md` and a copy of the record beside it, in `references/`.

- The agent works for one role at a time. It prepares work for the other roles, and leaves each decision to the role that owns it. Before it approves, pays, sends, submits or deletes, it asks the person whose step it is.
- Each step keeps its id from the PNS, with its rules, checks, decisions and exceptions. Where the record doesn't say where a path leads or how to handle an exception, the skill says to stop and ask. Other empty fields are left out, so look for them when you read it.
- In a record made from a diagram, the flows say what comes next, with waits, side-by-side work, messages, errors and named endings. A flow that leads nowhere becomes a stop.
- The parts of a step follow it and are numbered inside it (2.1 is in step 2), so step numbers can differ from the SOP. The ids are the same.
- Over 500 lines, the script warns. Write a record for each phase instead.
- A waiver is shown with its check. The agent asks whether it covers the case.
- A record that is not validated is refused, and so is one with an open question marked `must_resolve_before_publish`. The script checks rules V1 to V7 again, whatever the status says. An error is refused. V4 (wording of a step), V7 (missing controls) and some V6 findings (a step that nothing leads to) only warn. It can't check the intake record (V8) or the diagram (V9). `--draft` writes the skill anyway, marked as a draft in its description and at the top.
- Stories (`step_stories[]`) are left out of the skill and of the copy. Their tellers agreed to share them with readers of the process.
- Text that a reader can't see is refused, even with `--draft`: control characters, characters that reverse the direction of a line, tag characters, and three or more zero-width or blank characters in a row. One or two in a row pass, because emoji and scripts such as Persian need them.
- A section such as `business_rules` that is not a list of maps counts as an error, because its entries could be missing from the skill. `--draft` turns the error into a warning. Write `[]` or `none` when there is nothing to list.
- A folder with files in it is never overwritten. `--name` sets another name.
- The skill goes out of date when the record changes. `node scripts/check-agent-skill.mjs pns.yaml skills/<process-name>` tells whether the two still match, and which sections and steps differ. It also finds steps that somebody edited by hand, which should be changed in the record. It changes no file, and its exit code is 1 when they differ, so a build can run it. To see the exact words, write the skill again to a new folder and compare. `okhp3-process-version-comparison` helps to discuss a change, but it doesn't compare every field that the skill uses.

Read the result before anybody installs it. An agent acts on every line, including a line that somebody typed into the record. The copy of the record travels with the skill, with everything but the stories. The skill can't check who somebody is, so keep approvals in the system that can. See [an example](assets/fixtures/agent-skill-example.md).

---

## Generation Workflow

Run the scripts from the folder that holds the process files, and give the full path to this skill's `scripts/` folder. The commands here shorten that path.

`node scripts/generate-sop.mjs pns.yaml --work-instructions work-instructions.md > sop.md` reads the PNS and:
1. Extracts header metadata from PNS frontmatter
2. Generates Purpose from `babok_core_concepts.need`, or from `process_box.trigger` when there is none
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

The commands here write `scripts/` for the folder inside this skill. Run them from the folder that holds your process files, and put this skill's full path before `scripts/`. Reports and documents then land beside your files and not in the skill.

- `scripts/generate-sop.mjs`: generates sop.md and work-instructions.md from PNS YAML
- `scripts/check-work-instructions.mjs`: checks that work-instructions.md leads back to the SOP and the PNS
- `scripts/generate-story-page.mjs`: generates process-story.md from PNS YAML
- `scripts/generate-agent-skill.mjs`: generates an agent skill folder from PNS YAML. `flow-words.mjs` says where each path leads, and `validate-pns.mjs` checks the record
- `scripts/check-agent-skill.mjs`: tells whether an agent skill still says what its record says

## Assets

- `assets/fixtures/sop-example.yaml`: canonical SOP metadata fixture for purchase-approval process
- `assets/fixtures/process-story-example.md`: the story page of the purchase-approval process, as the script writes it
- `assets/fixtures/agent-skill-example.md`: the SKILL.md of the same process, as the script writes it

## Evaluation and release status

This package has no evaluation file yet, and none of the five root-level `evals/` categories cover SOP output directly. The only current checks are the maintainer-facing tests in `tests/`. The tests of the story page and the agent skill use the example record of `okhp3-process-narrative-authoring`. Evidence status: `not-run` for task quality and skill uplift.

Version 0.2.0 (this pass) added the `compatibility` declaration, the script fallback instruction, and a discovery-time boundary clarifying the relationship between this skill's embedded RACI summary and the standalone `okhp3-raci-governance-matrix` document. Classified minor per the versioning table, not patch. No regression suite exists to run before this bump; that limitation is disclosed, not implied away.

Version 0.3.0 reads one PNS shape, with sections as top-level keys (older spellings are still read), and the command line now reads the whole file; the bundled YAML reader reads inline lists and block text and stops with a line number on YAML it cannot read. Decisions appear with their outcomes and where each leads, and `--work-instructions` writes the role-specific file. Definitions and Related Documents are written too. A step where branches meet again no longer carries a condition, outcomes can end the procedure, and open questions are listed. Classified minor per the versioning table.

Version 0.4.0 adds the story page (`generate-story-page.mjs`). `tests/story-page.test.mjs` checks it. The SOP and work instructions of an existing record do not change. Classified minor per the versioning table.

Version 0.4.1 says which level of detail an SOP and work instructions describe. The scripts are unchanged. Classified patch per the versioning table.

Version 0.5.0 adds the agent skill (`generate-agent-skill.mjs`). `tests/agent-skill.test.mjs` checks it. In two informal rounds, fresh agents answered questions from two generated example skills, and what misled them was fixed. That is not a benchmark, and no real process has been tried. The other documents do not change. Classified minor per the versioning table.

Version 0.6.0 links work instructions to their parent SOP, the process ID and the step they detail, and adds `check-work-instructions.mjs`. `tests/work-instructions.test.mjs` checks both. Work instructions also carry the inputs, outputs, systems and business rules of each step. The SOP shows each step's ID, says what to do in an exception at the step itself, and leaves out questions marked `resolved: true`. Documents made by an earlier version fail the check until both are generated again. Two lines on ISO 9001 §7.5 in the reference file are now in our own words. Classified minor per the versioning table.

Version 0.7.0 writes the draft document ID and version that `references/sop-structure-rules.md` asks for; before, an unapproved SOP called itself version 1.0. Work instructions also list a step where the role is Responsible in the RACI matrix but is not the recorded actor. The text says where the purpose comes from, and the BABOK section number is corrected. Classified minor per the versioning table.

Version 0.7.1 names the same draft document ID in the work instructions as in the SOP. Classified patch per the versioning table.

Version 0.7.2 makes the scripts easier to read for people and for security scanners. Helpers are called directly instead of being passed around or returned, the script that writes a skill imports its file functions at the top, and the tests run a command line in a thread instead of starting a program. What the scripts write is unchanged. Classified patch per the versioning table.

Version 0.7.3 names the row with the status of the process record "Process record status", so that a draft SOP doesn't look validated. Classified patch per the versioning table.

Version 0.7.4 says where to run the script commands from: your process folder, with this skill's full path before `scripts/`. The shared record check now holds back a question marked `resolved: true` without an `answer`. Classified patch per the versioning table.

Version 0.7.5 keeps a command between backticks as code in the agent skill and the story page. Before, backslashes were written into it, so a copied command could fail. The list of roles in the agent skill says which decisions and exceptions it names. This came out of the first real process, the release of this project's npm package. Classified patch per the versioning table.

Version 0.8.0 adds `check-agent-skill.mjs`, which tells whether an agent skill still matches its process record. `tests/check-agent-skill.test.mjs` checks it. What the other scripts write is unchanged. Classified minor per the versioning table.

Version 0.8.1 shortens the `compatibility` line, which was longer than the 500 characters that the Agent Skills format allows, and makes two test files easier to read for security scanners. The scripts are unchanged. Classified patch per the versioning table.

---

## About

Part of the **BP-SKILL: Business Process Agent Skill Suite**, published in [overkillhill/mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn). MIT License.
