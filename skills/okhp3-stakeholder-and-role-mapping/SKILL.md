---
name: okhp3-stakeholder-and-role-mapping
description: "Derive and validate a structured stakeholder register from a completed Process Intake Record. Use this skill when you have a PIR from okhp3-process-intake-and-scope and need to identify all affected parties, classify their roles, assess influence and interest, and define engagement strategies. Use when the user asks who is involved in a process, needs a RACI-ready role list, wants to understand stakeholder impact, or needs an engagement plan before narrative authoring begins. Produces a stakeholder engagement register, not a one-page process summary — for that, use okhp3-sipoc-generation instead."
license: "MIT"
compatibility: "Interpreting and presenting the register needs no special runtime. scripts/generate-stakeholder-register.mjs needs a JavaScript runtime that executes ES modules (Node.js); no minimum version is pinned in this repository. If it cannot run, derive the register by hand from pir.actors[] using references/stakeholder-identification-rules.md and say so in your output rather than presenting the result as machine-derived."
metadata:
  bp_skill_version: 0.4.0
  status: "core"
  version: "0.5.2"
  origin: "OKHP3/mermaid-diagram-bpmn"
  author-github: "https://github.com/OKHP3"
  in_scope: "Stakeholder identification, role classification, influence and interest assessment, and engagement planning from a completed intake."
  out_of_scope: "Invented stakeholder data, employment decisions, unauthorized outreach, or unrelated organizational restructuring."
  author: "OverKill Hill P³"
  project: "BP-SKILL: Business Process Agent Skill Suite"
  category: "process-analysis"
  standards_refs: "BABOK v3 §3.2 (Stakeholder Analysis); BABOK v3 §10.43 (Stakeholder List, Map, or Personas); PMI PMBOK v7 §2.2 (Stakeholder Performance Domain); BPM CBOK v4 §4 (Process Modelling)"
  produces: stakeholder-register.yaml
  consumes: pir.yaml
  depends_on: "okhp3-process-intake-and-scope"
  tags: "stakeholder-analysis, role-mapping, stakeholder-register, BABOK, engagement-strategy, RACI, business-analysis"
  triggers: "who is involved in this process; stakeholder register; map the roles; identify stakeholders; engagement strategy; who needs to be consulted; RACI roles"
  homepage: "https://github.com/OKHP3/mermaid-diagram-bpmn/tree/main/skills/okhp3-stakeholder-and-role-mapping"
  repository: "https://github.com/OKHP3/mermaid-diagram-bpmn"
---

# okhp3-stakeholder-and-role-mapping

**BP-SKILL: Business Process Agent Skill Suite** · part of [mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn) · OverKill Hill P³

---

## Purpose

Derive a structured stakeholder register from a validated PIR. The register maps every actor to a stakeholder record with role classification, interest, influence, and engagement strategy, providing the role foundation for RACI matrices, governance documents, and process narrative authoring.

---

## When to use this skill

- PIR has `ready_for_narrative: true` and you need a stakeholder register before writing the PNS
- User asks who should be consulted, informed, or responsible for a process
- You need engagement strategies for each role before drafting governance content

## When NOT to use this skill

- PIR has not been validated (score < 70): return to `okhp3-process-intake-and-scope`
- User only needs a quick list of names without structured classification: ask if a full register is needed
- User wants a one-page process summary rather than an engagement register: use `okhp3-sipoc-generation`
- Do not invent stakeholders not present in the PIR actors array

---

## Derivation Rules

`scripts/generate-stakeholder-register.mjs` derives the register from `pir.actors[]`:

| Actor type | Engagement strategy |
|---|---|
| `initiator` | Collaborate |
| `performer` | Collaborate |
| `approver` | Consult |
| `reviewer` | Consult |
| `notified` | Inform |
| `system` | Monitor |

An actor with no `type` gets `primary_role: unspecified`, no strategy and a warning. A type that is not in the table is kept as written, also with no strategy and a warning. Set the type in the PIR; do not guess it.

`node scripts/generate-stakeholder-register.mjs pir.yaml > stakeholder-register.yaml` prints the register as YAML.

Each register entry contains:
- `stakeholder_id`: from `actors[].role_id`
- `name`: from `actors[].role_name`
- `department`: from `actors[].department` (defaults to `"Unspecified"`)
- `primary_role`: from `actors[].type`
- `interest`: from `actors[].interest` (`not recorded` when the PIR has none)
- `influence`: from `actors[].influence` (`not recorded` when the PIR has none)
- `engagement_strategy`: derived per table above

---

## Influence-Interest Grid

After derivation, plot each stakeholder on the 2×2 grid:

| | Low Interest | High Interest |
|---|---|---|
| **High Influence** | Keep Satisfied | Manage Closely |
| **Low Influence** | Monitor | Keep Informed |

The script does not place anyone on the grid. Add `grid_position` to each entry by hand, once its influence is recorded and the user has said whether its interest is high or low. `interest` says what the role cares about, not how much. The actor type does not decide the position. See `references/stakeholder-identification-rules.md` for `medium` influence.

---

## Validation

Every register must pass:
- No stakeholder with empty `stakeholder_id`
- `influence` values are one of: `high | medium | low`, or `not recorded`. Ask the user for a missing one; do not guess it. The script warns about any other value

The script also warns when the PIR's `process_owner` is not among its actors, and when a register has no initiator, no `Collaborate` entry or no `Consult` entry. That is a question for the user, not a reason to add a role: some processes have no approver or reviewer.

---

## Handoff Instruction

Pass pir.yaml and the generated stakeholder-register.yaml together to `okhp3-process-narrative-authoring`. The narrative skill maps `stakeholder_id` values to RACI role assignments.

---

## Execution contract

Apply this contract on every run so the artifact is trustworthy and reusable:

1. State the input evidence, assumptions, and unresolved questions before drafting. Never invent missing process facts, owners, controls, dates, or approvals.
2. Preserve stable identifiers and source traceability. When transforming an upstream artifact, retain its IDs and cite the source field or section for each derived decision.
3. Produce the declared artifact exactly, including required fields and valid values. Keep unsupported, uncertain, or not-applicable items explicit instead of silently omitting them.
4. Validate the result with the bundled script or fixture when available. Report validation status, warnings, and any manual review still required.
5. Stop and request the missing input when a boundary, approval authority, or safety-critical rule cannot be inferred. A partial artifact with clearly marked open questions is safer than a confident fabrication.

If `scripts/generate-stakeholder-register.mjs` cannot run, derive the register by hand using `references/stakeholder-identification-rules.md`, and state in the output that automated derivation was not run.

## References

Load on demand:
- `references/stakeholder-identification-rules.md`: actor type definitions, engagement strategies, and grid placement rules

## Scripts

The commands here write `scripts/` for the folder inside this skill. Run them from the folder that holds your process files, and put this skill's full path before `scripts/`. Reports and documents then land beside your files and not in the skill.

- `scripts/generate-stakeholder-register.mjs`: derives register from PIR actors array

## Assets

- `assets/fixtures/stakeholder-register-example.yaml`: canonical register derived from purchase-approval PIR

## Evaluation and release status

This package has no evaluation file yet, and none of the five root-level `evals/` categories cover stakeholder-register output directly. The only current check is the maintainer-facing `tests/validate-skill.test.mjs` against `assets/fixtures/stakeholder-register-example.yaml`. Evidence status: `not-run` for task quality and skill uplift.

Version 0.2.0 (this pass) added the `compatibility` declaration, the script fallback instruction, and a discovery-time boundary against `okhp3-sipoc-generation` (reciprocal to that skill's own boundary against this one). Classified minor per the versioning table, not patch. No regression suite exists to run before this bump; that limitation is disclosed, not implied away.

Version 0.3.0: the bundled YAML reader reads inline lists and block text and stops with a line number on YAML it cannot read. The command line prints YAML, and an actor without a type is no longer given an engagement strategy. Classified minor per the versioning table.

Version 0.4.0 writes an interest or influence that the PIR does not hold as `not recorded`. Before, the register said `outcome quality` and `medium`. Classified minor per the versioning table.

Version 0.5.0: an actor type or influence that is not in the tables gets a warning, and an unknown type is no longer given the Inform strategy. The script warns when no one is consulted, as the rules here ask, even if there is a performer. Grid positions come from recorded influence and interest, not from the actor type. Classified minor per the versioning table.

Version 0.5.1 writes the engagement strategies without a dash, as in `Consult: involve in decision gates`, warns when the process owner is missing from the register, and corrects a BABOK section number. Classified patch per the versioning table.

Version 0.5.2 says where to run the script commands from: your process folder, with this skill's full path before `scripts/`. The scripts are unchanged. Classified patch per the versioning table.

---

## About

Part of the **BP-SKILL: Business Process Agent Skill Suite**, published in [overkillhill/mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn). MIT License.
