---
name: okhp3-raci-governance-matrix
description: "Generate and validate a RACI matrix and governance responsibility document from a validated PNS. Use this skill when the user needs a standalone RACI chart, a governance matrix, or a responsibility assignment document for a process; when they ask to produce a RACI table, document who is responsible for what, or generate a governance framework for a process. Do not use it when the RACI table embedded in the SOP's Responsibilities section is sufficient — use okhp3-sop-work-instructions directly for that. Derives directly from PNS roles_and_raci and activity_sequence sections. Produces raci.md and governance-matrix.md."
license: "MIT"
compatibility: "Reviewing and presenting the matrix needs no special runtime. scripts/generate-raci.mjs needs a JavaScript runtime that executes ES modules (Node.js); no minimum version is pinned in this repository. If it cannot run, build the RACI and governance tables by hand from PNS roles_and_raci and business_rules using references/raci-design-rules.md and say so in your output rather than presenting the result as machine-derived."
metadata:
  bp_skill_version: 0.4.0
  status: "core"
  version: "0.4.2"
  origin: "OKHP3/mermaid-diagram-bpmn"
  author-github: "https://github.com/OKHP3"
  in_scope: "Standalone RACI and governance responsibility documents derived from a validated process narrative."
  out_of_scope: "Unvalidated role assignments, unrelated organizational design, authorization decisions, or unsupported accountability claims."
  author: "OverKill Hill P³"
  project: "BP-SKILL: Business Process Agent Skill Suite"
  category: "process-governance"
  standards_refs: "PMI PMBOK v7 §2.2 (Stakeholder Performance Domain); BABOK v3 §3.2 (Stakeholder Analysis); ISO 9001:2015 §5.3 (Organizational roles, responsibilities and authorities)"
  produces: raci.md, governance-matrix.md
  consumes: pns.yaml
  depends_on: "okhp3-process-narrative-authoring"
  tags: "RACI, governance-matrix, responsibility-assignment, roles, accountability, PMI, ISO9001"
  triggers: "generate RACI matrix; RACI table; responsibility matrix; governance matrix; who is responsible; accountability matrix; roles and responsibilities"
  homepage: "https://github.com/OKHP3/mermaid-diagram-bpmn/tree/main/skills/okhp3-raci-governance-matrix"
  repository: "https://github.com/OKHP3/mermaid-diagram-bpmn"
---

# okhp3-raci-governance-matrix

**BP-SKILL: Business Process Agent Skill Suite** · part of [mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn) · OverKill Hill P³

---

## Purpose

Generate a standalone RACI matrix and governance responsibility document from a validated PNS. The RACI table makes role assignments explicit and auditable, supporting both operational clarity and ISO 9001 §5.3 accountability requirements.

---

## When to use this skill

- PNS quality score ≥ 75 and user needs a standalone RACI document
- User needs to communicate role assignments to a wider stakeholder audience
- Preparing governance documentation for audit or onboarding
- Supplementing the SOP with a responsibility reference table

## When NOT to use this skill

- PNS does not exist or `roles_and_raci` is empty: complete `okhp3-process-narrative-authoring` first
- RACI is only needed embedded in the SOP: use `okhp3-sop-work-instructions` instead

---

## Level of detail

A RACI answers who does each step of the workflow, L3, where the work passes from role to role. Rows for the clicks inside one person's task, L4 and below, repeat the same role and hide the handoffs. A row for a whole stage, L2, says who answers for the stage. Levels run from L0, the company's value chain, to L6, a system operation: see [One map, every reader](https://github.com/OKHP3/mermaid-diagram-bpmn/blob/main/docs/guide/levels.md).

---

## RACI Matrix Generation

`scripts/generate-raci.mjs` builds the matrix from `pns.roles_and_raci` and `pns.activity_sequence`:

- Iterates activities in sequence order
- Joins RACI entries by `activity_id`
- Prints raci.md as a Markdown table on stdout; redirect it to the file. The `generateRaci` export returns `{ roles[], matrix[{ activity_id, description, R[], A, C[], I[] }] }`
- With `--governance governance-matrix.md` it also writes the governance matrix
- Warns when a role other than `process_owner` is both R and A for an activity, or when the PNS names no owner to check against
- Stops with exit code 1 and prints no table when an activity has no RACI entry, no **R**, not exactly one **A**, a duplicate entry, or a role that is not in `roles_and_raci.roles[]`

```
node scripts/generate-raci.mjs pns.yaml --governance governance-matrix.md > raci.md
```

### Output format

```markdown
## RACI Matrix: Purchase Order Approval (proc-purchase-approval)

| Activity | Requester | Finance Manager | Procurement Officer | Director |
| --- | --- | --- | --- | --- |
| act-001: Submit purchase request form with vendor quote attached | **R** | **A** | - | - |
| act-002: Review purchase request for completeness and policy compliance | - | **R/A** | C | - |
| act-003: Approve or reject the purchase request | I | **R/A** | - | C |
| act-006: Approve or reject a purchase request over $10,000 | I | **A** | - | **R** |
| act-004: Issue approved purchase order to vendor | I | **A** | **R** | - |
| act-005: Notify requester of approval or rejection outcome | I | **R/A** | - | - |
```

Here the Finance Manager is the process owner, the one role that may hold both letters.

---

## Governance Matrix

governance-matrix.md has one row per role with these columns:
- **Accountable for**: the activities the role is Accountable for
- **Escalation path**: from the `exception_paths[]` the role owns
- **Delegation rule** and **Absence cover**: the PNS holds neither, so the script writes "Not recorded". Fill them in by hand, only from what the user says
- **Rules that may limit authority**: the `business_rules[]` that apply to those activities. Read them and keep the ones that are real limits

---

## Validation Rules

Every RACI matrix must satisfy:
- Each activity has exactly one **A** (Accountable) (script)
- Each activity has at least one **R** (Responsible) (script)
- No role appears as both R and A unless they are the process owner (the script warns). Ask who answers for the activity; do not pick an A to clear the warning
- No role is both C and I for one activity (check by hand)
- All role IDs match entries in `roles_and_raci.roles[]` (script)

---

## Handoff Instruction

Pass raci.md and governance-matrix.md to `okhp3-publication-handoff-packaging` for bundle assembly.

---

## Execution contract

Apply this contract on every run so the artifact is trustworthy and reusable:

1. State the input evidence, assumptions, and unresolved questions before drafting. Never invent missing process facts, owners, controls, dates, or approvals.
2. Preserve stable identifiers and source traceability. When transforming an upstream artifact, retain its IDs and cite the source field or section for each derived decision.
3. Produce the declared artifact exactly, including required fields and valid values. Keep unsupported, uncertain, or not-applicable items explicit instead of silently omitting them.
4. Validate the result with the bundled script or fixture when available. Report validation status, warnings, and any manual review still required.
5. Stop and request the missing input when a boundary, approval authority, or safety-critical rule cannot be inferred. A partial artifact with clearly marked open questions is safer than a confident fabrication.

If `scripts/generate-raci.mjs` cannot run, build both tables by hand using `references/raci-design-rules.md`, and state in the output that automated generation was not run.

## References

Load on demand:
- `references/raci-design-rules.md`: RACI cell definitions, validation rules, governance matrix extensions, and escalation path conventions

## Scripts

The commands here write `scripts/` for the folder inside this skill. Run them from the folder that holds your process files, and put this skill's full path before `scripts/`. Reports and documents then land beside your files and not in the skill.

- `scripts/generate-raci.mjs`: builds RACI matrix and governance matrix from PNS

## Assets

- `assets/fixtures/raci-example.yaml`: canonical RACI fixture for purchase-approval process

## Evaluation and release status

This package has no evaluation file yet, and none of the five root-level `evals/` categories cover standalone RACI output directly (the closest, `role-consistency`, targets the PNS's own validate-pns.mjs, not this skill's generate-raci.mjs). The only current check is the maintainer-facing `tests/validate-skill.test.mjs` against `assets/fixtures/raci-example.yaml`. Evidence status: `not-run` for task quality and skill uplift.

Version 0.2.0 (this pass) added the `compatibility` declaration, the script fallback instruction, and a discovery-time boundary against the RACI table already embedded in `okhp3-sop-work-instructions` — the pair's trigger terms otherwise overlap ("who is responsible for this step"). Classified minor per the versioning table, not patch. No regression suite exists to run before this bump; that limitation is disclosed, not implied away.

Version 0.2.1 corrects the description of the root-level eval categories. Classified patch per the versioning table.

Version 0.3.0 reads one PNS shape, with sections as top-level keys (older spellings are still read); the bundled YAML reader reads inline lists and block text and stops with a line number on YAML it cannot read. The command line prints the Markdown table, writes the governance matrix with `--governance`, and stops on a RACI that breaks the one-A rule. Classified minor per the versioning table.

Version 0.3.1 says which level of detail a RACI describes. The script is unchanged. Classified patch per the versioning table.

Version 0.3.2 corrects the example matrix and fixture, in which three roles were both Responsible and Accountable. The script is unchanged. Classified patch per the versioning table.

Version 0.4.0: the script warns when a role that does not own the process is both Responsible and Accountable. The table it prints is the same. The design rules now describe the table and governance columns that the script writes. Classified minor per the versioning table.

Version 0.4.1 adds the Director's decision to the example, as in the example process record, and the sample table in the text is now that example. The script is unchanged. Classified patch per the versioning table.

Version 0.4.2 says where to run the script commands from: your process folder, with this skill's full path before `scripts/`. The scripts are unchanged. Classified patch per the versioning table.

---

## About

Part of the **BP-SKILL: Business Process Agent Skill Suite**, published in [overkillhill/mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn). MIT License.
