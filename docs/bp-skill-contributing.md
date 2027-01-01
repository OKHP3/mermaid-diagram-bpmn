# Contributing to BP-SKILL

Contribution guide for the BP-SKILL agent skill array. Read this before submitting a new skill, improving an existing skill, or adding eval fixtures.

---

## The Agent Skills spec requirements

Every SKILL.md must conform to the [Agent Skills specification](https://agentskills.io/specification). Checked December 29, 2026.

**File naming:** The file must be named exactly `SKILL.md`. The skill directory name is the skill's identifier (e.g., `skills/okhp3-process-narrative-authoring/SKILL.md` has ID `okhp3-process-narrative-authoring`).

**Frontmatter fields:**

| Field | Required | Constraint |
|---|---|---|
| `name` | Yes | 1 to 64 characters. Lowercase letters, digits and hyphens. No leading, trailing or doubled hyphen. Must match the directory name |
| `description` | Yes | 1 to 1,024 characters. Says what the skill does and when to use it |
| `license` | No | License name or a reference to a bundled license file |
| `compatibility` | No | Up to 500 characters. Only for real environment needs, such as Node.js |
| `metadata` | No | A map of string keys to string values |
| `allowed-tools` | No | Experimental. Support varies between agents |

The spec has no top-level `version` or `triggers` field. Put both under `metadata`. An agent decides whether to load a skill from `name` and `description`, so the trigger phrases that matter must be in the description.

**Progressive disclosure:** An agent loads a skill in three stages. It keeps the name and description in context, reads the full `SKILL.md` when the skill activates, and opens files in `references/`, `scripts/` and `assets/` only when a step needs them. The spec recommends keeping `SKILL.md` under 500 lines and moving detail into those folders.

---

## BP-SKILL additional requirements

These fields go under `metadata`. Each value is a string, because the spec defines `metadata` as a string-to-string map.

| Field | Format | Checked by `skill:validate` |
|---|---|---|
| `bp_skill_version` | The suite version the skill targets, e.g. `"0.4.0"` | Yes, must be present |
| `produces` | Comma-separated artifact names, e.g. `pir.yaml, scope-statement.md` | Yes, must be present |
| `consumes` | Comma-separated artifact and context file names | Yes, when `depends_on` is set |
| `depends_on` | Skill IDs that should finish first, or `""` | No |
| `standards_refs` | Semicolon-separated references, e.g. `"BABOK v3 §4; ISO 9001:2015 §4.4"`. Section numbers only, never the text | No |
| `status` | The current skills use `core` and `recommended-extension` | No |
| `version` | The skill's own version, e.g. `"0.3.0"` | No |
| `triggers` | Semicolon-separated example phrases, for people and the skills browser | No |

Reviewers check the fields the validator doesn't. A new skill that extends the 15-skill pipeline needs an issue first.

---

## How to propose a new skill

Open a GitHub issue with the following information before writing any code:

**Skill name and ID:** Lowercase kebab-case identifier and human-readable title.

**Trigger conditions:** At least 3 semantic phrases that should activate this skill. Be specific — vague triggers cause unintended activations.

**Input/output contract:** What does the skill consume? What does it produce? Use the `consumes`/`produces` vocabulary.

**Standards justification:** Which BABOK, BPM CBOK, APQC, or other standards section justifies this skill's existence in the pipeline? Skills without a standards anchor will not be accepted into the core suite.

**Pipeline position:** Where does this skill fit in the 15-skill pipeline? Which existing skill does it replace or supplement?

Issues without standards justification will not be accepted. This is not bureaucracy — it is how we prevent BP-SKILL from becoming a collection of loosely connected prompts.

---

## Writing a SKILL.md that passes pnpm skill:validate

The validator checks, for each skill:

1. The directory name starts with `okhp3-` and is 36 characters or fewer
2. `SKILL.md` exists and opens with a `---` frontmatter block
3. `name` matches the directory name
4. `description` is 50 to 1,024 characters
5. `metadata.produces` and `metadata.bp_skill_version` are present, and `metadata.consumes` is present when `depends_on` is set
6. Every file named in the body under `references/`, `scripts/`, `assets/` or `context/` exists
7. JSON assets parse
8. Scripts don't import React or use the DOM, and the skill's validator passes on its first canonical example
9. No employer name appears, and no overclaim appears outside a denial
10. Each of the 15 core skills has these sections, with text in them: Purpose, When to use this skill, When NOT to use this skill, Handoff Instruction, Execution contract, References, Scripts

It also checks the frontmatter of the nine files in `context/`. Copyrighted standards text has [its own check](#standards-licensing-constraint).

Run `pnpm run skill:validate` from the repository root before submitting a PR. CI runs it on every push.

---

## How to write tests and eval fixtures

Two kinds of check cover a skill. They answer different questions.

| | Skill tests | Eval suites |
|---|---|---|
| Where | `skills/<skill-id>/tests/*.test.mjs` | `evals/<category>/` |
| Question | Does this package work as its `SKILL.md` says? | Does a script accept good input and name what is wrong with poor input? |
| Organized by | Skill | Quality rule, such as control coverage. One suite covers whole skills |
| Run | `pnpm run skill:test` | `pnpm run eval:run` |
| Needed for | Every new skill, and every change to a script | A new or changed quality rule, and each core skill |

Neither one measures how well an agent writes when it uses the skill. No automated check here does. If you tried the skill on a real task, say so in the pull request, with what you gave it and what came back.

### Skill tests

Use Node's built-in test runner. Test at least one input that should pass and one that should be refused. A new skill's test folder must also be added to `skill:test` in the root `package.json`, because the list there is written out.

### Eval suites

Each directory in `evals/` is one category. It holds a `manifest.json`, a `rubric.md` that explains the pass and fail criteria, and the fixtures. The runner finds the directories by itself.

| Category | Rule | Checked by |
|---|---|---|
| `discovery-quality` | V8 | `validatePir` |
| `narrative-completeness` | V1, V6 | `validatePns` |
| `role-consistency` | V2, V3 | `validatePns` |
| `control-coverage` | V7 | `validatePns`, with V7 warnings counted as failures |
| `bpmn-traceability` | Trace comments | the built-in `bpmn-trace` check |
| `skill-outputs` | One script of each core skill | the script itself, see below |

This is a complete manifest for a quality rule:

```json
{
  "category": "discovery-quality",
  "description": "PIR structural completeness and trigger/scope quality",
  "v_rule": "V8",
  "validator_module": "skills/okhp3-process-intake-and-scope/scripts/validate-pir.mjs",
  "validator_fn": "validatePir",
  "fixture_type": "yaml",
  "weight": 20,
  "fixtures": [
    { "file": "good-intake-purchase-approval.yaml", "expected": "pass" },
    { "file": "poor-intake-missing-trigger.yaml", "expected": "fail" }
  ]
}
```

- `validator_module` is a path from the repository root. `validator_fn` is a function it exports. The function takes the parsed YAML and returns `{ valid, errors, warnings }`.
- `validator_type: "bpmn-trace"` replaces both for a `process-map` diagram in a `.mmd` file.
- `expected` is `pass` or `fail`. A `fail` fixture succeeds when the validator refuses it.
- `fail_on_warnings_matching` is optional. A warning that contains this text counts as a failure, for a rule that only warns.
- `weight` is the category's share of the score, and 20 when left out.

A fixture is an ordinary record or diagram, with no extra front matter. Give each category at least one `pass` and one `fail` fixture, and break one thing in each `fail` fixture, so that the failure proves the rule you meant. Use an invented process.

To add a fixture, put the file beside the manifest and list it there. A file that isn't listed doesn't run. Then run `pnpm run eval:run`. CI runs it too.

### A case for each core skill

[`benchmarks/skill-benefit`](../benchmarks/skill-benefit/README.md) compares what an agent writes with and without each skill.

The category for whole skills is [`evals/skill-outputs`](../evals/skill-outputs/rubric.md). Each of the 15 core skills has at
least two entries in its manifest:

- **pass:** a complete input. The skill's own script accepts it, and what it writes is complete enough.
- **fail:** the same input with one thing wrong. The script has to report that thing. `finding` holds words from the message,
  so an unrelated complaint doesn't count.

```json
{
  "file": "measures: a KPI without a formula",
  "skill": "okhp3-process-measures-controls",
  "script": "generate-measures-register.mjs",
  "fn": "generateMeasuresRegister",
  "inputs": [{ "file": "skills/okhp3-process-narrative-authoring/assets/fixtures/pns-example.yaml", "set": { "kpis.0.formula": "" } }],
  "expected": "fail",
  "finding": "has no formula"
}
```

`set` replaces fields of the file for this case, and `null` removes one. `pnpm run eval:test` fails when a core skill lacks a
pass or a fail case, or rules for the [completeness of its output](output-completeness.md).

These cases check the scripts. They don't check what an agent writes when it follows the `SKILL.md`.

---

## Standards licensing constraint

BABOK (IIBA), BPM CBOK (ABPMP), and APQC PCF are paywalled, copyrighted standards. This constraint is non-negotiable:

- Reference standards by section number and standard name only
- Do not quote, paraphrase, or reproduce standard text in any SKILL.md file or documentation
- Do not embed process classification codes from the APQC PCF beyond the ID numbers

- Treat ISO 9001 and ISO/IEC/IEEE 29148 the same way. They are sold too

`pnpm run check:standards-licensing` runs in CI and fails on three signs of copied text:

| Sign | Example of what it stops |
|---|---|
| `quote` | A quotation of 12 words or more in a paragraph that names one of these standards |
| `clause` | A clause cited down to its letter, which usually means its sentences were restated one by one |
| `pcf-name` | An APQC PCF number written with the element's published name |

It carries no text from any standard, so it can't compare against one. It doesn't see a paraphrase, or a copy that names no source. Read for those by eye. For quotations, it skips front matter and code blocks, and in code and YAML it reads only curly quotes. It also skips `docs/archive/`, which keeps its history.

---

## Scope firewall

This is an OverKill Hill P3 personal brand project. The following content is never acceptable in any contribution:

- Any reference to any employer, corporation, or third-party commercial entity
- Any proprietary process content from any organisation
- Any client-specific or engagement-specific process data

If you are uncertain whether something is in scope, ask in the issue before writing it.

---

## PR checklist

Before submitting a pull request:

- [ ] `pnpm run skill:validate` passes
- [ ] `pnpm --filter @workspace/mermaid-diagram-bpmn run test` passes with no regressions
- [ ] `pnpm run typecheck` passes
- [ ] `pnpm build` passes
- [ ] `pnpm run skill:test` passes, and a new skill's tests are listed in it
- [ ] `pnpm run skill:plugin:check` passes. A new skill joins the plugin unless `scripts/skill-plugin/plugin.json` leaves it out
- [ ] `pnpm run eval:run` passes, with a pass and a fail fixture for any new quality rule
- [ ] `pnpm run check:standards-licensing` passes, and no standards text is paraphrased
- [ ] No employer references appear anywhere in the contribution
- [ ] `skills-registry.ts` updated if a new skill was added (the registry is the source of truth for the UI)
- [ ] `pnpm --filter @workspace/mermaid-diagram-bpmn run skill:generate` has been run to regenerate `public/skills/`
