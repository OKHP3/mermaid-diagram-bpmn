---
title: "Whose format is it now?"
primary_topic: "Agent Skills standard ownership and how BP-SKILL process skills began"
source_platform: "Claude"
capture_mode: "export-excerpt"
completeness: "partial"
extraction_depth: "comprehensive"
requested_extraction_depth: "comprehensive"
source_title: "Skills.md file standard and origins"
source_date: "2026-06-21"
source_time_context: "May 22 to June 21, 2026, America/Chicago"
source_locator: "not supplied"
retention_decision: "public-safe"
source_independence: "pass"
generated_at: "2026-12-30T06:22:38Z"
schema_version: "2.0"
artifact_type: thread-context-extract
---

# Whose format is it now?

## Introduction

In May 2026 a short question, what is a `SKILL.md` file and did Anthropic invent it, turned into the plan for this repository's 15 process skills. The first half of that answer has since changed: Anthropic created the Agent Skills format, but a foundation has governed it since October 2026. The planned submission of BP-SKILL to the standard has no route, because the standard doesn't take skills. This extract keeps what the conversation decided, shows what was built, and corrects what no longer holds.

## Extraction profile

- **Requested depth:** context and content, findings and new material
- **Selected depth:** comprehensive
- **Selection basis:** the request asked for the findings to be landed here and in the project's notes
- **Profile changes:** none
- **Focus areas:** the standard, the design decisions behind the skills, claims that went stale, reusable methods
- **Must preserve:** who contributed which idea, what was decided, and what was never built
- **Safe exclusions:** private links, named contacts, personal plans and employer details
- **Coverage rule:** messages are grouped where several did one job; attachments are listed one by one
- **Not carried forward:** points already in [The claim that outlived its correction](project-decisions-stale-claims-found-in-bpmn-mermaid-conversations.md), such as record before diagram and interview before form, and the install folders, which pull request 195 covers
- **Source-independence test:** pass

## Coverage accounting

| Material class | Assessed | Retained | Compressed | Omitted with reason | Missing or unavailable | Notes |
|---|---:|---:|---:|---:|---:|---|
| Messages | 36 | 14 | 21 | 1 | 0 | Two of the 36 came back cut short. One is the May 25 draft, which survives whole in this repository. The other is a long build prompt |
| Attachments | 8 | 2 | 3 | 1 | 1 | One more is a byte-for-byte duplicate |
| Generated build prompts | 4 | 0 | 0 | 0 | 4 | The files could not be opened. Their descriptions in the chat were read |

## Source synopsis

The conversation ran from May 22 to June 21, 2026. It opened with the origin of `SKILL.md`, then asked whether a machine-readable process diagram could serve people and agents at once. That led to a search for a prose companion to BPMN. None existed as a file format, so the conversation named one, the Process Narrative Specification, and put a chain of skills around it.

Three models then answered the same research prompt. Their results were compared, conflicts were decided one at a time, and the result became the BP-SKILL v0.3 build prompts. The rest covered the web pages, the documentation and how to announce the work.

## Turn ledger

| Turn | Role | Role confidence | Boundary evidence | Content elements | Summary |
|---|---|---|---|---|---|
| T001 to T006 | user and assistant | high | message records | a list of 23 links | What `SKILL.md` is, who made it, who adopted it, and whether it is a mega-prompt |
| T007 to T008 | user and assistant | high | message records | E001 | Could one machine-readable file serve people and agents? The answer kept the diagram and the skill apart |
| T009 to T014 | user and assistant | medium | the user's messages include long pasted answers with no named source | E002 | The search for a prose companion to BPMN and a body of knowledge for process analysts |
| T015 to T018 | user and assistant | high | message records | E003 | A research prompt for three models, then Claude's own answer to it |
| T019 to T020 | user and assistant | high | message records | cut short on reading | A cross-check of the site, repository and notes, and a build prompt |
| T021 to T024 | user and assistant | high | message records | E004 | ChatGPT's draft compared with Claude's, then a merged build prompt |
| T025 to T026 | user and assistant | high | message records | E005 to E008 | Perplexity's results folded into v0.3 |
| T027 to T034 | user and assistant | high | message records | build prompts, not opened | Announcement order, web pages, documentation |
| T035 to T036 | user and assistant | high | message records | E009 | Capture into private notes |

## Content element ledger

| Element | Turn | Type | Owner | Fidelity | Source locator | Destination reference | Catalog action |
|---|---|---|---|---|---|---|---|
| E001 | T007 | file | user | text-extracted | not supplied | Decisions 2 and 6 | compress |
| E002 | T009 | file | user | text-extracted | not supplied | Decision 1 | compress |
| E003 | T018 | artifact | assistant | verbatim | [archived v0.1 draft](archive/2026-10-22-bp-skill-working-draft-v0.1.md) | Finding 4 | retain |
| E004 | T021 | file | user | text-extracted | not supplied | Decisions 3 and 4 | retain |
| E005 | T025 | file | user | unavailable | not supplied | none | flag-missing |
| E006 | T025 | file | user | text-extracted | not supplied | none; almost all of it is an unrelated bibliography, and the draft it announces isn't in it | omit-with-reason |
| E007 | T025 | file | user | text-extracted | not supplied | Decision 5 | compress |
| E008 | T025 | file | user | metadata-only | not supplied | identical to E007 | omit-with-reason |
| E009 | T035 | file | user | text-extracted | not supplied | none; private capture instructions | omit-with-reason |

## Normalization exceptions

- Several of the user's messages paste answers from another model without saying which. This extract calls them "a pasted answer" and doesn't guess.
- The chat describes a "ten-state" process record lifecycle. That was a miscount: the nine-state list it extended already had the `analyzed` state. The repository uses nine.

## Value inventory

| Area | Extracted value | Claim class | Source support |
|---|---|---|---|
| Finding 1: who owns the format | Anthropic introduced Skills on October 16, 2025 and published the format as an open standard on December 18, 2025. On October 22, 2026 it gave the project, name and domain to the Agentic AI Foundation, part of the Linux Foundation | stated | [Anthropic, Skills](https://claude.com/blog/skills); [Anthropic, donation](https://www.anthropic.com/news/donating-agent-skills-to-the-agentic-ai-foundation) |
| Finding 2: no submission route | The standard's contribution guide says it doesn't accept skill submissions and keeps no directory of community skills. Changes to the format start as GitHub Discussions. Client listings are for products that run skills | stated | [agentskills contribution guide](https://github.com/agentskills/agentskills/blob/main/CONTRIBUTING.md) |
| Finding 3: our own docs misstated the format | The contributor guide required top-level `version` and `triggers` and capped descriptions at 280 characters. The standard has neither field and allows 1,024. 16 of the 19 single-line descriptions here are longer than 280, and all 20 packages pass our own validator | stated | [Specification](https://agentskills.io/specification); `scripts/validate-skills.mjs` |
| Finding 4: the archived draft has an author | The v0.1 draft was written by Claude on May 25, 2026, in this conversation. The archive doesn't name an author | stated | T018 matches the archived text |
| Finding 5: one format, different behavior | The chat said a skill "works identically" everywhere and, in the same message, that platforms differ in discovery and tooling. The second statement is the right one. This repository had repeated the first | stated | T006; [adoption blockers](adoption-blockers.md) |
| Finding 6: one install tab was wrong | The site's Gemini CLI tab saved skills to a bare `skills/` folder. Gemini CLI documents `.gemini/skills/` and `.agents/skills/`. The tab now uses the second | stated | [Gemini CLI documentation](https://geminicli.com/docs/cli/skills/) |
| Reasoning | A diagram says what happens. A skill says how an agent should behave when asked to do it. "The diagram is the map. The skill is the operating manual for the agent holding the map" | stated | T008 |
| Reasoning | A skill is a packaged prompting unit, not a mega-prompt. It lives in files, combines with other skills, and loads only when needed | stated | T006 |

## Decisions and rationale

1. **A named prose record sits beside the diagram.** The process record is the written truth, the `bpmn-beta` diagram is the visual truth, and `SKILL.md` is the agent's instructions. Standard operating procedures, SIPOC and RACI are outputs around that record. **Built:** `pns.yaml` and `pns.md`.
2. **The diagram doesn't replace the skill.** A pasted answer argued that one text file could serve as documentation, agent instructions and automation. The conversation kept the first idea and refused the merger: the diagram is something a skill refers to. The repository still makes no claim to run a process.
3. **Fifteen skills: 12 core and three extensions.** Claude's draft had 14 and left out future-state work. ChatGPT's included it. The decision was to include it with a limit: process redesign, not organizational change management. **Built.**
4. **Two ideas came from ChatGPT's draft whole:** the nine-state record lifecycle and a ninth context file for the business glossary and rules. **Built.** Its separate `artifacts/` tree was adopted in the chat but **not built**.
5. **Three rules came from Perplexity:** build a SIPOC from outputs first with three to seven steps, allow exactly one Accountable per task, and link each work instruction to its parent procedure. The Accountable rule is **built** and stops the RACI script. The SIPOC skill doesn't set the outputs-first order and allows five to nine steps instead. The work instruction link check was **built** on December 31, 2026, as `check-work-instructions.mjs`.
6. **Non-standard fields belong under `metadata`.** An attached plan said so on May 25: no top-level `version` or `triggers`. The skills followed it. The contributor guide written later didn't, until the pull request that adds this file.
7. **Evaluations belong in the first phase.** Neither draft had them. The comparison called that the sharpest gap. **Built:** five suites (six since 2026-12-31) under `evals/`.
8. **Rejected: calling `bpmn-beta` native Mermaid syntax.** One of the plans compared in the attachment said Mermaid 11.15 had shipped it. The plan was kept only for its script ideas.

## Actionable handoff

- **Current state:** the skills, context files, record format and evaluations exist. The corrections in Findings 3, 5 and 6 ship with this file. [Pull request 195](https://github.com/OKHP3/mermaid-diagram-bpmn/pull/195) corrects the install guide and records what became of the earlier single-skill plan.
- **Resume point:** decide which catalogs to list BP-SKILL in, now that a submission to the standard isn't possible. [The options](skill-catalog-listings.md) are ready.
- **Required context:** [strategy](strategy.md) and [skill ownership](skill-ownership.md).

| Action | Owner | Status | Dependencies | Evidence or acceptance condition |
|---|---|---|---|---|
| Submit BP-SKILL to agentskills.io as a domain extension | project owner | closed, no such route | none | Finding 2 |
| Pick public skill catalogs to list the suite in | project owner | researched, waiting for a decision | none | [Where to list the process skills](skill-catalog-listings.md) |
| Rewrite the evaluation fixture section of the contributor guide | none | done, December 31, 2026 | none | [Contributor guide](bp-skill-contributing.md#how-to-write-tests-and-eval-fixtures) |
| Build the standards licensing check the docs call "roadmap", or drop the mention | none | done, December 31, 2026 | none | `pnpm run check:standards-licensing`, with its limits in the [contributor guide](bp-skill-contributing.md#standards-licensing-constraint) |

## Reusable methods and assets

- **Compare models, then decide.** Give the same prompt to each model. List what each did better, name the real conflicts, and settle each one with a reason. Don't blend them. The gap that all of them share is often the most useful finding.
- **Date a claim about a fast-moving standard.** "Who owns it" and "how do I submit" both changed or proved wrong within seven months.
- **Search for fragments before saying "zero".** Claude's draft said no business analysis skills existed. ChatGPT found several partial ones the same day. The chat accepted that correction, then used "zero" again as its best headline an hour later. [The strategy file](strategy.md) retired the claim in August.
- **Artifact first, then audience.** Before announcing anything, make sure the thing people will click on works.

## Open questions and limits

- How many products support the format isn't stated here. The foundation announcement gives figures, but they are the publisher's own.
- The governance facts are as of December 30, 2026.
- E005 and the four generated build prompts could not be opened, so a detail that appears only there is missing.

## Rehydration test

| Test | Result | Evidence or gap |
|---|---|---|
| A reader can explain the objective without the source platform | pass | Introduction and synopsis |
| Decisions and consequential rationale are recoverable | pass | Eight decisions with outcomes |
| Current state and next action are unambiguous | pass | Actionable handoff |
| Retained assets are available or missing assets are explicitly cataloged | pass | The v0.1 draft is in the archive. Missing files are listed |
| No source account, thread, project, canvas, or connector is a runtime dependency | pass | Every working link is public |

- **Overall source-independence result:** pass
- **Blocked capability, if any:** none

## Provenance and retention

- **Capture boundary:** one conversation of 36 messages and its eight attachments
- **Completeness:** partial
- **Source time context:** May 22 to June 21, 2026
- **Retention decision:** public-safe
- **Source caveats:** two messages were cut short on reading, one attachment was unavailable, and external facts were checked on December 29 and 30, 2026
