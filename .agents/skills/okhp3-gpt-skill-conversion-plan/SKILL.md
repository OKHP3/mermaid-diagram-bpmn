---
name: okhp3-gpt-skill-conversion-plan
description: >-
  Plan conversion of an existing Custom GPT into a portable Agent Skill. Use
  when a GPT already has instructions, knowledge files, actions, conversation
  starters, test prompts, or usage history and the user needs a capability map,
  semantic-loss analysis, reusable skill boundary, migration plan, a check on
  whether a skill is worth building, or handoff to okhp3-skill-foundry.
license: MIT
metadata:
  version: "1.3.0"
  author: "OverKill Hill P³"
  category: universal
  origin: okhp3/skillz
  homepage: https://overkillhill.com
  author-github: https://github.com/OKHP3
  in_scope: "Capability mapping, semantic-loss analysis, and migration planning from an existing Custom GPT to a portable Agent Skill."
  out_of_scope: "Exporting private platform data, bypassing permissions, implementing production integrations, or claiming unverified feature parity."
---

# okhp3-gpt-skill-conversion-plan

**OverKill Hill P³** · [overkillhill.com](https://overkillhill.com) · [github.com/OKHP3](https://github.com/OKHP3)

Convert a configured GPT into a durable, runtime-portable skill plan without
pretending that GPT configuration and Agent Skill instructions are equivalent.
This skill plans and audits the conversion; `okhp3-skill-foundry` authors and
benchmarks the final SKILL.md.

## Scope

| In scope | Out of scope |
|---|---|
| Asset inventory, a pre-build value test, capability mapping, boundary design, portability analysis, semantic-loss tracking, migration sequencing, and Foundry handoff | Exporting private platform data, bypassing permissions, writing production integrations, or claiming feature parity without verification |

## Conversion method

1. **Collect the source package.** Inventory GPT name and purpose, instructions, knowledge files, actions/apps, starters, examples, eval prompts, user feedback, platform assumptions, version history, and any prompt-chain stages with their outputs. Mark each item `available`, `partial`, `missing`, or `unverified` and label its claim class.
2. **Test the method before planning a build.** A polished GPT can score no better than the same model with no instructions. Follow [Value test](#value-test) and record one result per model: `gain`, `format_only`, `no_gain`, `inconclusive`, or `not_run`. If no model qualifies and none is `not_run` or `inconclusive`, stop here with the disposition `no_measured_gain`. On `format_only`, ask the owner whether a consistent format is reason enough to build for that model, and don't count the model as qualifying until they say yes. Set the disposition only after you have a result for every model. If the instructions are missing, use `needs_source_artifacts` instead.
3. **Map semantics, not wording.** For each source behavior record its skill equivalent: trigger description, imperative procedure, reference, script, output contract, safety rule, or unresolved platform dependency. Convert a useful chain stage into a named procedure with inputs, observable exit criteria, and a recovery path. Preserve intent while removing UI-only language. Treat a claimed behavior as unproven until an example, preview result, or evaluation demonstrates it.
4. **Separate portable from platform-bound behavior.** Keep reasoning patterns, schemas, rubrics, and public references in the skill. Isolate Builder toggles, ChatGPT-only UI, proprietary connectors, credentials, and undocumented model behavior as adapters or explicit exclusions.
5. **Detect semantic loss.** Identify capabilities that cannot transfer cleanly: retrieval ranking, hidden system behavior, tool auth, connector permissions, conversation memory, model-specific formatting, and publishing controls. For each, state impact and a mitigation or acceptance test.
6. **Design the skill boundary.** Define trigger phrases, in-scope and out-of-scope work, required inputs, outputs, escalation rules, references, scripts, assets, and version ownership. Avoid cloning an entire GPT when a smaller composable skill is more reliable. Record how the source hierarchy, tool policy, and failure handling will survive the move.
7. **Create a migration backlog.** Order work as `preserve`, `rewrite`, `externalize`, `replace`, `verify`, or `drop`. Assign acceptance criteria and dependencies. Never carry secrets or private data into a public skill.
8. **Plan Foundry validation.** Propose exactly three distinct eval cases with four evidence-anchored expectations each. Include one semantic-preservation case, one platform-bound loss or adapter case, and one boundary or safety case when applicable. The Foundry should later run with-skill and without-skill comparisons, grade evidence, compute the delta, and iterate.
9. **Issue a disposition:** `ready_for_foundry`, `needs_source_artifacts`, `partial_port`, `not_a_skill`, `no_measured_gain`, or `blocked_by_permissions`. Explain what must happen next. A `not_run` or `inconclusive` value test doesn't block `ready_for_foundry`, but the verdict must say the gain is unproven.

## Value test

This asks whether the GPT's method beats no method. It doesn't ask whether a
skill matches the GPT; `okhp3-gpt-behavior-baseline` answers that.

1. Write one to three realistic, hard cases per core job the GPT claims. Easy cases hide a real gain. If both sides pass everything on the first case, add a harder one before you settle on `no_gain`.
2. Write the pass or fail checks before any run. Check facts, omissions, and safety first. Keep format checks in a separate list.
3. Run each case two ways on the same model with the same request: once with the GPT's own instructions and any knowledge files they rely on, once with neither. Use a fresh context for each run, and at least two runs per side.
4. Use the model the skill will run on. Add the smallest model the owner expects to use, because a method can help a small model and do nothing for a large one.
5. Replace arm names with codes before grading. Use a grader who didn't write the checks when one is available, and say so when none is.
6. Report passed checks per side, output length, and errors the checks missed on either side. State the model, run count, and case count with the result.

Judge each model separately and use the first row that fits:

| Result | When |
|---|---|
| `not_run` | Both sides couldn't be run, or the GPT's value is a connector, action, or knowledge file the test couldn't load. Give the reason. |
| `gain` | On at least one case, every method run passes a fact, omission, or safety check that a plain run fails, and the method side does worse on no such check. |
| `inconclusive` | Fewer than two hard cases were run, or runs or cases point in different directions. |
| `format_only` | Fact, omission, and safety checks tie on at least two hard cases, and the method side's layout is more consistent. |
| `no_gain` | Anything else on at least two hard cases, including when the plain side does better. |

A model qualifies when it shows a `gain`, or a `format_only` the owner accepted.
One qualifying model is enough to plan a build, and the plan names the models it
covers. Use `no_measured_gain` only when no model qualifies and none is
`not_run` or `inconclusive`.

When no model qualifies but one is `not_run` or `inconclusive`, the plan can
continue as provisional. Say in the verdict that the gain is unproven, and make
the missing test the first item in the migration backlog.

`no_measured_gain` covers only the cases and models tested. Keep the source
archived so that the owner can reopen it with a harder case. It isn't a reason
to delete or retire the GPT; that decision belongs to the owner.

## Required output

Return these sections in order. For `no_measured_gain`, return only the verdict,
the source inventory, and the value test record, and mark portability confidence
and semantic-loss risk `not_assessed`:

1. **Conversion verdict** with disposition, value test result, portability confidence, semantic-loss risk, and blockers.
2. **Source inventory** table with `asset`, `status`, `portable_value`, `destination`, and `evidence`.
3. **Value test record** with model, cases, runs, checks passed per side, output length, and errors the checks missed.
4. **Capability map** linking each GPT behavior to a skill construct or adapter.
5. **Semantic-loss register** with impact, mitigation, and test.
6. **Skill architecture** covering trigger, scope, workflow, outputs, safety, references, scripts, and ownership.
7. **Migration backlog** with ordered actions and acceptance criteria.
8. **Foundry handoff** using `references/conversion-dossier-schema.md`.

Use public-safe or synthetic examples. Treat unknown platform behavior as
`unverified`; do not invent an export format or claim that hidden GPT behavior
can be reproduced in a SKILL.md.

## Quality gates

For `no_measured_gain`, only the value test gate applies.

- The value test result is recorded with its model and run count, or marked `not_run` with a reason.
- Every source capability has a destination, an explicit drop decision, or a blocker.
- Every proposed portable behavior has evidence, an explicit theory label, or a validation task.
- Platform-bound features are isolated from portable method content.
- Semantic loss is explicit and paired with a mitigation or eval.
- The proposed skill is smaller and composable where possible.
- Prompt-chain control language is converted into modular procedures or explicitly dropped; it is never copied as irreversible runtime instruction.
- Eval expectations test facts supplied by the skill, not generic competence.
- The handoff tells `okhp3-skill-foundry` exactly what to build and measure.

## Handoff

Read `references/conversion-dossier-schema.md` before producing a machine-readable dossier. Use `evals/evals.json` to calibrate eval design. When the verdict is `ready_for_foundry`, load `okhp3-skill-foundry` for architecture, drafting, live evaluation, grading, benchmarking, and fix loops.

## About

Built by [Jamie Hill](https://overkillhill.com) · [OverKill Hill P³](https://overkillhill.com)
Published at [github.com/OKHP3](https://github.com/OKHP3)
Part of the [OKHP3/skillz](https://github.com/OKHP3/skillz) Agent Skill library.
MIT License -- free to use, fork, and adapt. A nod to the source is appreciated.
