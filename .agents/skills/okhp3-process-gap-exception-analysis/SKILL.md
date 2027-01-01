---
name: okhp3-process-gap-exception-analysis
description: "Identify deviations, gaps, and exception paths between an as-is process capture and its intended design. Use this skill when the user wants to find where a process breaks down, where steps are missing or inconsistent, where exception handling is undefined, or where current execution differs from documented procedure. Use when they say \\\"what's wrong with the current process\\\", \\\"find the gaps\\\", \\\"where does this break\\\", or \\\"analyze exceptions\\\". Records gaps only — it does not propose solutions or redesign; for that, hand off to okhp3-future-state-change-strategy. Produces a gap analysis report and exception catalog."
license: "MIT"
compatibility: "Reading the as-is capture and classifying gaps needs no special runtime. scripts/analyze-gaps.mjs needs a JavaScript runtime that executes ES modules (Node.js); no minimum version is pinned in this repository. If it cannot run, classify gaps by hand against the four gap-type patterns in references/gap-analysis-framework.md and say so in your output rather than presenting the result as machine-detected."
metadata:
  bp_skill_version: 0.4.0
  status: "core"
  version: "0.3.2"
  origin: "OKHP3/mermaid-diagram-bpmn"
  author-github: "https://github.com/OKHP3"
  in_scope: "Evidence-based identification of process gaps, deviations, and undefined exception paths."
  out_of_scope: "Solution design, future-state planning, invented causes, unauthorized remediation, or unsupported performance claims."
  author: "OverKill Hill P³"
  project: "BP-SKILL: Business Process Agent Skill Suite"
  category: "process-analysis"
  standards_refs: "BPM CBOK v4 §5.2 (Process Analysis Techniques); BABOK v3 §10.9 (Business Rules Analysis); ISO 9001:2015 §10.2 (Nonconformity and corrective action); Six Sigma DMAIC — Analyse phase"
  produces: gap-analysis.yaml, exception-catalog.yaml
  consumes: as-is-process.yaml
  depends_on: "okhp3-as-is-process-capture"
  tags: "gap-analysis, exception-analysis, process-improvement, root-cause, nonconformity, BPM-CBOK, six-sigma"
  triggers: "find the gaps in this process; what's wrong with the current process; exception analysis; where does this break; process gaps; analyze exceptions; root cause analysis; process improvement"
  homepage: "https://github.com/OKHP3/mermaid-diagram-bpmn/tree/main/skills/okhp3-process-gap-exception-analysis"
  repository: "https://github.com/OKHP3/mermaid-diagram-bpmn"
---

# okhp3-process-gap-exception-analysis

**BP-SKILL: Business Process Agent Skill Suite** · part of [mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn) · OverKill Hill P³

---

## Purpose

Systematically identify gaps, deviations, and exception paths in a captured as-is process. The analysis distinguishes:

1. **Structural gaps**: missing steps, undefined roles, absent inputs or outputs
2. **Execution gaps**: steps performed inconsistently or only by specific individuals
3. **Exception gaps**: failure paths with no documented handling
4. **Compliance gaps**: steps missing required controls or policy references

---

## When to use this skill

- You have an as-is-process.yaml and want to identify improvement opportunities
- User asks where the current process fails, slows down, or creates risk
- Preparing the input for `okhp3-future-state-change-strategy`
- User needs a root cause analysis of a known process failure

## When NOT to use this skill

- No as-is capture exists: run `okhp3-as-is-process-capture` first
- User wants to design the future state immediately: note the gap analysis is needed first, then run `okhp3-future-state-change-strategy`
- Do not design solutions here. `recommended_action` is one line that says what has to be settled; the design belongs in the future-state skill

---

## Running the Script

`node scripts/analyze-gaps.mjs as-is-process.yaml --exception-catalog exception-catalog.yaml > gap-analysis.yaml` writes both files as YAML. It carries the as-is file's `identified_gaps[]` (kept at their severity, `major` when none is given) and `open_questions[]` into the result, and refuses a file with no `steps[]`.

---

## Review disputed findings

For a disputed step, refer to the open questions card from
`okhp3-elicitation-interviews` if available. Keep the question ID, competing
accounts and next evidence check together in the review notes. An absent
assignment in a record shows a documentation gap. Confirm what happened
before calling it an operational failure or assigning the investigator to
that step.

## Gap Analysis Framework

Look for the patterns below. `scripts/analyze-gaps.mjs` checks the ones marked "script". Review the as-is process yourself for the ones marked "you", and say in the output that you did.

### Type 1: Structural gaps

| Pattern | Gap description | Checked by |
|---|---|---|
| Step with no `actor_role_id` | Unowned activity | script |
| Step with no `description` | Unknown activity | script |
| No start event or end event | Missing process boundary | you |
| Input with no `source` | Untraced input | you |
| Output with no `consumer` | Undelivered output | you |
| `business_rules` empty | Undocumented constraints | you |

### Type 2: Execution gaps

| Pattern | Gap description | Checked by |
|---|---|---|
| `capture_quality: low` on step | Poorly understood activity | script |
| Step with `notes` containing "usually", "sometimes" or "depends on" | Inconsistent execution | you |
| Single role as sole performer across >50% of steps | Key-person dependency | script (as a warning) |

### Type 3: Exception gaps

| Pattern | Gap description | Checked by |
|---|---|---|
| Decision point with no exception path | Unhandled failure branch | you |
| Exception in PIR with no `handling` | Undefined recovery procedure | script, when `exceptions[]` is in the as-is file |
| Exception path with `owner_role_id` empty | Unowned error handling | you |

### Type 4: Compliance gaps

| Pattern | Gap description | Checked by |
|---|---|---|
| `controls` empty on process | No governance controls | script |
| Approval step with no `approver` role | Missing segregation of duties | you |
| High-risk exception with no escalation path | Escalation path undefined | you |

---

## Severity Classification

| Severity | Description |
|---|---|
| `critical` | Process cannot complete without this being resolved |
| `major` | Significant risk of nonconformity or failure |
| `minor` | Inconsistency or improvement opportunity |
| `observation` | Informational: no immediate action required |

---

## Exception Catalog

The script lists only exceptions with no `handling`, because those are gaps. Add the others by hand when the catalog has to hold every exception. For each one, record:
- `exception_id`: stable identifier
- `description`: what goes wrong
- `trigger_condition`: what causes this exception
- `affected_steps[]`: which `act-NNN` IDs are affected
- `current_handling`: what the process does today (if anything)
- `severity`: critical | major | minor | observation
- `recommended_action`: brief description (not a full solution)

---

## Handoff Instruction

Pass gap-analysis.yaml and exception-catalog.yaml to `okhp3-future-state-change-strategy` to prioritise gaps and design the target state.

Also use exception-catalog.yaml to enrich `exception_paths[]` in `okhp3-process-narrative-authoring`.

---

## Execution contract

Apply this contract on every run so the artifact is trustworthy and reusable:

1. State the input evidence, assumptions, and unresolved questions before drafting. Never invent missing process facts, owners, controls, dates, or approvals.
2. Preserve stable identifiers and source traceability. When transforming an upstream artifact, retain its IDs and cite the source field or section for each derived decision.
3. Produce the declared artifact exactly, including required fields and valid values. Keep unsupported, uncertain, or not-applicable items explicit instead of silently omitting them.
4. Validate the result with the bundled script or fixture when available. Report validation status, warnings, and any manual review still required.
5. Stop and request the missing input when a boundary, approval authority, or safety-critical rule cannot be inferred. A partial artifact with clearly marked open questions is safer than a confident fabrication.

If `scripts/analyze-gaps.mjs` cannot run, classify gaps by hand using the four pattern tables in `references/gap-analysis-framework.md`, and state in the output that automated detection was not run.

## References

Load on demand:
- `references/gap-analysis-framework.md`: gap type taxonomy, severity classification, and root cause analysis templates

## Scripts

The commands here write `scripts/` for the folder inside this skill. Run them from the folder that holds your process files, and put this skill's full path before `scripts/`. Reports and documents then land beside your files and not in the skill.

- `node scripts/analyze-gaps.mjs <as-is-process.yaml>` prints a YAML report with gaps, an exception catalog, open questions and a summary. To save the catalog separately, add `--exception-catalog <output.yaml>` with a new output path. The full report still goes to standard output.

## Assets

- `assets/fixtures/gap-analysis-example.yaml`: canonical gap analysis for purchase-approval as-is process

## Evaluation and release status

This package has no evaluation file yet, and none of the five root-level `evals/` categories cover gap-analysis output directly. The only current check is the maintainer-facing `tests/validate-skill.test.mjs` against `assets/fixtures/gap-analysis-example.yaml`. Evidence status: `not-run` for task quality and skill uplift.

Version 0.2.0 (this pass) added the `compatibility` declaration and the script fallback instruction; the description already stated the solutions-vs-gaps boundary, so this pass moved that sentence earlier for discovery-time visibility rather than adding a new one. Classified minor per the versioning table, not patch. No regression suite exists to run before this bump; that limitation is disclosed, not implied away.

Version 0.3.0: the command line reads the whole as-is file. Before, it kept only the process ID and reported on an empty process. The pattern tables say which checks the script makes. The command line writes YAML, carries the as-is file's recorded gaps and open questions into the result, and writes the exception catalog with `--exception-catalog`. The advice on controls names the types the intake accepts. Classified minor per the versioning table.

Version 0.3.1 keeps the step of a recorded gap that is written as `affected_step`; it was dropped before. The text says which exceptions the script lists and what a recommended action is. The BABOK section number is corrected. Classified patch per the versioning table.

Version 0.3.2 says where to run the script commands from: your process folder, with this skill's full path before `scripts/`. The scripts are unchanged. Classified patch per the versioning table.

---

## About

Part of the **BP-SKILL: Business Process Agent Skill Suite**, published in [overkillhill/mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn). MIT License.
