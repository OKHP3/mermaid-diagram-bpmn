---
title: "The five-day skill"
primary_topic: "What became of the May 2026 plan for a BPMN agent skill"
source_platform: "Claude"
capture_mode: "export-excerpt"
completeness: "partial"
extraction_depth: "comprehensive"
requested_extraction_depth: "comprehensive"
source_title: "Planning a BPMN agent skill"
source_date: "2026-05-22"
source_time_context: "May to December 2026, America/Chicago"
source_locator: "not supplied"
retention_decision: "public-safe"
source_independence: "pass"
generated_at: "2026-12-30T06:22:41Z"
schema_version: "2.0"
artifact_type: thread-context-extract
---

# The five-day skill

## Introduction

What became of the May 2026 plan for a BPMN agent skill? The plan asked for one skill, `bpmn-for-mermaid`. It was built on May 24, replaced by a 15-skill suite on May 25 and deleted on May 29. Most of its reasoning survived. Two of its premises didn't: that `bpmn-beta` ships inside Mermaid, and that `triggers` is a field agents read. The install guide still carried the second one, along with the wrong project folder for four of five agents. The pull request that adds this document corrects the guide.

The conversation began with a practical question: when an agent draws a diagram, does the project need a prompt, a skill, or something Mermaid passes through to the agent? It ended with three competing plans, a comparison and a build. This extract keeps what a maintainer can still use.

It is a companion to [The claim that outlived its correction](project-decisions-stale-claims-found-in-bpmn-mermaid-conversations.md), which covers the project's other conversations.

## Extraction profile

- **Requested depth:** context and content, landed in this repository
- **Selected depth:** comprehensive
- **Selection basis:** the conversation holds decisions, rules and samples that could be tested against the current code
- **Profile changes:** none
- **Focus areas:** decisions, rules, sample syntax, install paths and outcomes
- **Must preserve:** what was decided and why, and what no longer holds
- **Safe exclusions:** the three planning documents in full, unrelated work context and anything not cleared for a public repository
- **Coverage rule:** a claim about today is included only if the code, the history or a vendor's documentation was checked
- **Theme skill:** its half of the plan was checked on December 31 and is summarized in finding 6. The skill itself lives in the [Mermaid Theme Builder](https://github.com/OKHP3/mermaid-theme-builder) repository
- **Source-independence test:** pass

## Coverage accounting

| Source group | Items | Read | Disposition |
|---|---:|---|---|
| Conversation messages | 10 | whole, except the first, which was returned cut short | retain decisions, compress the rest |
| Planning documents written by three AI assistants | 3 | whole | test samples, compress |
| Reusable capture prompts | 2 | whole | catalog only |
| Final build prompts | 2 | not available | unknown |

## Source synopsis

The conversation settled where a skill beats a prompt. A prompt suits one answer. A skill suits repeated work that needs reference files, examples and checks. Three AI assistants then each wrote a plan, a fourth step scored the plans, and the winning ideas became a build prompt. The scoring praised one plan for the clarity of its compliance section. Nobody ran the samples.

## Turn ledger

Turns are grouped, since the original isn't public.

| Turn | Role | Role confidence | Boundary evidence | Content elements | Summary |
|---|---|---|---|---|---|
| T001 | mixed | high | May 22, 2026, opening questions | E001 | Skill, prompt or pass-through; what the output must satisfy; where files live |
| T002 | mixed | high | May 22 to 24, 2026, planning | E002, E003, E004 | Long plan, three-way comparison, build package |
| T003 | mixed | high | June 21, 2026, capture | E005 | Findings listed for a private catalog |
| T004 | mixed | high | December 24, 2026, review | E005 | Earlier findings checked again |

## Content element ledger

| Element | Turn | Type | Owner | Fidelity | Source locator | Destination reference | Catalog action |
|---|---|---|---|---|---|---|---|
| E001 | T001 | text | mixed | text-extracted | [Agent page](guide/agents.md), [ownership](skill-ownership.md) | Decisions and rationale | retain |
| E002 | T002 | text | assistant | text-extracted | Commits `4986dac`, `a75d3f1`, `f9796be` | Finding 1 | retain |
| E003 | T002 | code | assistant | text-extracted | [Validator](../skills/okhp3-visual-process-modeling/scripts/validate-bpmn-beta.mjs) | Findings 2, 3 and 5 | retain |
| E004 | T002 | text | assistant | text-extracted | [Install guide](agent-skills-install.md) | Finding 4 | retain |
| E005 | T003, T004 | text | mixed | text-extracted | Not needed | Superseded items | compress |

## Normalization exceptions

- The first message came back cut short. Later messages restate its question, so nothing here depends on the missing part.
- Quoted syntax is given in short fragments. It is wrong syntax, kept only to show what failed.
- Where the plan and the current code disagree, the current code wins.

## Value inventory

| Finding | Extracted value | Claim class | Source support |
|---|---|---|---|
| 1 | The planned skill lived five days; its job moved to `okhp3-visual-process-modeling` | stated | Commit history, E002 |
| 2 | All three plans contained syntax the parser rejects | stated | Samples run December 30, E003 |
| 3 | Seven of twelve planned rules are now warnings | stated | Cases run December 30, E003 |
| 4 | The install guide named folders most agents don't read | stated | Vendor documentation read December 30, E004 |
| 5 | Most of the May list of deferred features is now drawn or exchanged | stated | [Conformance](../app/docs/conformance.md) and test cases, E003 |
| 6 | The planned theme skill still exists; three of its eight planned palettes were unreadable | stated | Samples drawn December 31, E003 |

### Finding 1: the plan lasted five days, its reasoning didn't

| Date | Commit | What happened |
|---|---|---|
| May 24 | `95a3e78` | `skills/bpmn-for-mermaid` added, under the name in the plan |
| May 24 | `4986dac` | `skills/okhp3-bpmn-for-mermaid` added |
| May 25 | `37e302a` | The copy without the prefix removed |
| May 25 | `a75d3f1` | The 15-skill suite scaffolded |
| May 29 | `f9796be` | `okhp3-bpmn-for-mermaid` deleted, 24 files, already marked deprecated |

The commit that deleted it is titled "Remove old API and mockup server artifacts". Its description says only that the old skill is deprecated, not that its files are gone. This table records where it went.

### Finding 2: the samples were never run

| Fragment from a plan | What the parser does | Working form |
|---|---|---|
| `task("...")@{ type: "userTask" }` | Stops: unexpected text | `task:user id "Label"` |
| `gateway("...")@{ type: "exclusive" }` | Stops: not a statement | `xor id "Question?"` |
| `message a --> b: "label"` | Stops: invalid flow | `a ~~> b: "label"` |
| `event:message id "Label"` | Stops: not a statement | `intermediate:message id "Label"` |
| `annotation id "Text"` | Stops: not a statement | `note id "Text"` |

The first two came from a plan that described them as shipped in Mermaid 11.15. They weren't. The third came from a second plan. The third plan listed 13 supported names, and 4 of them stop the parser: `annotation` and three `event:` forms, which the second plan also used. `bpmn-beta` is this project's own plugin, and it targets Mermaid 13.

### Finding 3: most planned errors became warnings

The plan had twelve rules, VR-001 to VR-012. Eleven were errors and VR-012 was a warning. Each was run against the current validator.

| Rule | May 2026 | Now |
|---|---|---|
| VR-001 no start event | error | warning |
| VR-002 no end event | error | warning |
| VR-003 flow from an undeclared id | error | error |
| VR-004 flow to an undeclared id | error | error |
| VR-005 exclusive gateway with one way out | error | warning, when it neither splits nor joins |
| VR-006 unlabeled exclusive branch | error | warning; a default flow, `==>`, also satisfies it |
| VR-007 unconnected element | error | warning |
| VR-008 sequence flow across pools | error | warning |
| VR-009 unclosed pool or lane | error | error |
| VR-010 label without quotes | error | error |
| VR-011 keyword used as an id | error | warning on an element, `KEYWORD_AS_ID`, added after this review; pools, lanes and groups may use one |
| VR-012 parallel split without a join | warning | not in the validator; `lint-process-model.mjs` reports it |

This is deliberate. [DEC-028](../app/docs/decisions.md) says mistakes in BPMN are warnings and mistakes in the text are errors: what can be drawn is drawn and reported. That is a better rule than the plan's. Two consequences matter. A script that checks only for errors accepts a process with no start, no end and an unconnected task. And an agent that runs only the validator never hears about VR-012.

### Finding 4: the install guide sent people to the wrong folder

The guide told Claude Code, Codex, Gemini CLI and Cursor users to put skills in `skills/`. Their documentation names `.claude/skills/`, `.agents/skills/`, `.gemini/skills/` and `.cursor/skills/`. Only the Copilot folder was right. The app's own intake handoff already used the correct folders for Claude Code, Codex and Copilot, so the guide contradicted the product.

The guide also installed `SKILL.md` alone. Every package in the suite has supporting files that its instructions point to, so a copy without them has instructions that lead nowhere. Copying the whole `okhp3-visual-process-modeling` folder to `.claude/skills/` and running its validator on the purchase order example passed.

### Finding 5: most of the deferred list has been built

One plan listed ten features to leave out. Six have arrived since. Data objects and data stores were two of the ten, and share a row here.

| Deferred in May | Now |
|---|---|
| BPMN XML import and export | A skill opens and saves it. The site and the plugin don't (DEC-037) |
| Boundary events | Drawn, `boundary:timer id "Name" on task` |
| Multi-instance markers | Drawn, `parallel` or `sequential` on an activity |
| Compensation | Drawn |
| Data objects and data stores | Drawn, `data` and `store` |
| Event sub-processes | Not supported; needs a decision first |
| Transactions | Not supported; needs a decision first |
| Lanes inside lanes | Not supported; stops with `NESTED_LANE` |
| Executable semantics | Out of scope |

[Conformance](../app/docs/conformance.md) is the current list.

### Finding 6: the theme skill survived, its samples had the same problem

`okhp3-mermaid-theme-builder` was added on May 22 (`a7951c7`) under the name in the plan. It kept that name and place, and is at version 0.7.4. Its scope file, scripts and structure test survived too. The `triggers` list never went in.

The plans' theme samples were run on December 31, on Mermaid 11.15.0 and 13.0.0.

| In a plan | What happens |
|---|---|
| Eight palettes with 21 values each | Three draw white node labels on nearly white boxes, at about 1.1:1. The skill ships seven palettes with other colors |
| "The Markdown bootstrap": paste the `%%{init}%%` line before each code fence | Outside the fence it is ordinary text, so it themes nothing |
| `labelBackground`, one of the 21 names | In Mermaid 11.15. Not in 13 |
| `critTaskBkgColor` and `critTaskBorderColor` | In neither version. The names are `critBkgColor` and `critBorderColor` |
| Gantt bars and pie slices ignore the theme | Both take theme colors in Mermaid 13 |
| GitHub removes `%%{init}%%` | It applies it, by that repository's [renderer check](https://github.com/OKHP3/mermaid-theme-builder/blob/main/docs/renderer-compatibility.md) of December 23. Not repeated here |

The three palettes fail for one reason. The plan paired `primaryTextColor` with `primaryColor`, but Mermaid fills a flowchart node with `mainBkg`. Reading the hex values would not have shown it. Drawing one diagram does.

## Decisions and rationale

| May decision | Reason given | State on December 30, 2026 | Class |
|---|---|---|---|
| A skill, not only a prompt | Reference files, examples and checks travel with it | Held | stated |
| One skill for BPMN and one for themes | They change for different reasons | Held, in separate repositories; the BPMN side became a suite | stated |
| Keep skills inside existing repositories | The skill and the syntax it teaches change together | Held, see [skill ownership](skill-ownership.md) | stated |
| Ship scripts in the first version | An agent can check its own output | Held | stated |
| Test every skill package | Broken packages fail silently | Held, `validate-skill.test.mjs` in all 15 core packages | stated |
| Audit the repository before building | The plan's claims needed checking | Done, see [the audit](skill-readiness-audit.md) | stated |
| Keep a prompt for agents without skills | Not every host loads folders | Held in effect: the [agent page](guide/agents.md) and its task list | inferred |
| Put a `triggers` list in the frontmatter | Activation would be explicit | Superseded: the standard uses `description`; here `triggers` is a note under `metadata` | stated |
| Satisfy BPMN 2.0.2 and Mermaid 11.15 at once | Both were thought to define the syntax | Superseded: the claim is a documented BPMN 2.0 descriptive subset, drawn by this project's Mermaid 13 plugin | stated |
| Require a scope firewall file | Keep private material and false claims out | The file went with the skill; the limits live in `metadata.out_of_scope` and `AGENTS.md` | stated |

The opening question now has a short answer. Mermaid doesn't pass instructions through to an agent. The agent needs the skill folder, or the [agent page](guide/agents.md) pasted in.

## Superseded items

| Older note | Now |
|---|---|
| `bpmn-beta` is part of Mermaid 11.15 | It is an external plugin, [`lib/bpmn-plugin`](../lib/bpmn-plugin), for Mermaid 13 |
| The skill is `bpmn-for-mermaid` | `okhp3-visual-process-modeling` |
| Eleven of the twelve rules stop a diagram | Four do |
| The BPMN build prompt is ready to use | It was run in May; running it again would rebuild a deleted skill |

## Actionable handoff

- **Objective:** keep the useful parts of the plan and stop the rest from being reused
- **Current state:** the install guide and the commands on the skill pages copy whole folders; the validator warns about keywords used as ids
- **Next action:** none

| Action | Owner | Status | Dependencies | Evidence or acceptance condition |
|---|---|---|---|---|
| Correct the install guide | this pull request | done | none | Folders match vendor documentation; the copied skill passes its validator |
| Warn when a keyword is used as an element's id | project owner | done, decided December 30 | none | `start start "S"` reports `KEYWORD_AS_ID` and still draws |
| Point the Gemini CLI tab on the skill pages at `.agents/skills` | [PR 196](https://github.com/OKHP3/mermaid-diagram-bpmn/pull/196) | done | none | `InstallTabs.tsx` no longer uses the portable `skills` folder for Gemini |
| Say on every skill page that the command copies instructions only | project owner | done another way, December 31 | none | The command now copies the whole folder. It was run for all 15 skills, and each copy matched its source |

## Reusable methods and assets

- **Run the samples before scoring the plan.** A plan can be complete, well organized and wrong about the syntax. Paste each sample into the parser first, then compare.
- **Agreement between assistants isn't evidence.** A premise repeated in more than one plan can still be false. Check it against the package or the documentation.
- **Say what a commit removes.** A skill deleted under a title about server files is easy to miss later.
- **Test an install guide by following it.** Copy to the folder it names, run one script and record the result.

## Open questions and limits

- The two final build prompts weren't available, so this extract relies on what they produced.
- Only the samples named above were run. The theme samples were flowchart, Gantt and pie diagrams.
- The live site couldn't be opened from the review environment. Statements about downloads rest on the source that builds them.
- The folders for Codex, Copilot, Gemini CLI and Cursor come from their documentation. None of those agents was run.

## Rehydration test

| Test | Result | Evidence or gap |
|---|---|---|
| A reader can explain the objective without the source platform | pass | Introduction |
| Decisions and consequential rationale are recoverable | pass | Decisions and rationale |
| Current state and next action are unambiguous | pass | Actionable handoff |
| Retained assets are available or missing assets are explicitly cataloged | pass | Coverage accounting lists the missing prompts |
| No source account, thread, project, canvas, or connector is a runtime dependency | pass | Every claim that needs action points to this repository or a public page |

- **Overall source-independence result:** pass
- **Blocked capability, if any:** none

## Provenance and retention

- **Capture boundary:** one conversation of ten messages and its attachments
- **Completeness:** partial
- **Source time context:** May to December 2026
- **Retention decision:** public-safe
- **Source caveats:** the original is private, and only short syntax fragments are quoted from it
