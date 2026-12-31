---
title: "The claim that outlived its correction"
primary_topic: "Project decisions and stale claims found in BPMN for Mermaid conversations"
source_platform: "Claude"
capture_mode: "export-excerpt"
completeness: "partial"
extraction_depth: "comprehensive"
requested_extraction_depth: "comprehensive"
source_title: "BPMN for Mermaid project conversations"
source_date: "2026-12-30"
source_time_context: "May to December 2026, America/Chicago"
source_locator: "not supplied"
retention_decision: "public-safe"
source_independence: "pass"
generated_at: "2026-12-30T05:49:25Z"
schema_version: "2.0"
artifact_type: thread-context-extract
---

# The claim that outlived its correction

## Introduction

On December 23, 2026, this project corrected a research claim in a public comment and noted that the same claim was also wrong on its own site. A week later the site still made it. The pull request that adds this document also corrects it. That is the clearest result of reading the project's own conversations against its repository. This extract records it, along with the decisions and lessons those conversations hold that the repository didn't, and a list of older open items that are now closed.

It is a companion to [Two defaults, one survivor](bpmn-engine-skill-defects-found-by-reading-eight-mermaid-repositories.md), which reads the code. This one reads the talk about the code.

## Extraction profile

- **Requested depth:** the project's own material, fully absorbed
- **Selected depth:** comprehensive
- **Selection basis:** the request asked for findings and new material to be landed here
- **Profile changes:** none
- **Focus areas:** decisions, corrections, reusable methods and open work
- **Must preserve:** what was decided, what was only proposed, and which older claims no longer hold
- **Safe exclusions:** account setup, device details, private correspondence and anything not cleared for a public repository
- **Coverage rule:** a chat counts as read whole only if every message was read; a task counts as read in part
- **Not carried forward:** anything already recorded in `app/docs/decisions.md`, `docs/strategy.md` or the review files
- **Source-independence test:** pass

## Coverage accounting

| Source group | Items | Read | Disposition |
|---|---:|---|---|
| Project threads, December 26 to 30 | 3 | whole | retain what the repository lacks |
| Older project chats | 4 | whole, except four messages the reader returned cut short | retain what is public-safe |
| Older agent tasks, July to September | 6 | the final reply of every turn, plus the newest 100 events of each | compress |
| Project notes | 6 | whole | compress |

The intermediate steps of the six agent tasks were not read. Their final replies carry the decisions, but a detail that never reached a reply could be missing.

## Source synopsis

The project began as a renderer proposal and became a documentation method with a renderer inside it. The conversations show the turn: first a text format for diagrams, then a process record that comes before the diagram, then skills that produce the record. Most of that is now written down in this repository. What follows is the part that wasn't.

## Turn ledger

Turns are grouped by source, since the originals aren't public.

| Turn | Role | Role confidence | Boundary evidence | Content elements | Summary |
|---|---|---|---|---|---|
| T001 | mixed | high | Project threads, December 2026 | E001, E002, E006 | Mermaid 13 move, release, status checks |
| T002 | mixed | high | Older project chats, May to December 2026 | E003, E007 | Method, narrative format, skill design |
| T003 | assistant | high | Older agent tasks, July to September 2026 | E002, E004, E005 | Audits, first npm release, reverse direction |
| T004 | mixed | high | Project notes, December 23 and 24, 2026 | E001, E003, E006 | Research brief, status record, posted replies |

## Content element ledger

| Element | Turn | Type | Owner | Fidelity | Source locator | Destination reference | Catalog action |
|---|---|---|---|---|---|---|---|
| E001 | T001, T004 | text | mixed | text-extracted | Site data at `4b31f5d`, [paper](https://arxiv.org/html/2507.11356v1) | Finding 1 | retain |
| E002 | T001, T003 | text | mixed | text-extracted | [PRD-06](../app/docs/PRD-06-product-convergence-and-distribution-experience.md#L184) | Finding 2 | retain |
| E003 | T002, T004 | text | mixed | text-extracted | Project notes; [skill map check](../skills/okhp3-visual-process-modeling/scripts/check-skill-map.mjs) | Finding 3 | retain |
| E004 | T003 | text | assistant | text-extracted | [Skill ownership](skill-ownership.md) | Finding 4 | retain |
| E005 | T003 | text | assistant | text-extracted | [Equilibrium review](external-review/2026-08-29-bpmn-interchange-equilibrium-review.md) | Finding 5 | retain |
| E006 | T001, T004 | text | mixed | text-extracted | Current source, checked December 30 | Superseded items | compress |
| E007 | T002 | text | mixed | text-extracted | Older project chats | Decisions and rationale | retain |

## Normalization exceptions

- Four long messages came back cut short. Nothing here depends on the missing parts.
- Some material was left out because it isn't cleared for a public repository. The findings don't rely on it.
- Older sources disagree with newer ones on status. The newer source, or the current code, wins.

## Value inventory

| Finding | Extracted value | Claim class | Source support |
|---|---|---|---|
| 1 | The site and one document said Mermaid wins all six criteria in a study; the study says otherwise | stated | Checked against the paper, E001 |
| 2 | A required check of public download links has no implementation | stated | Searched the scripts and workflows, E002 |
| 3 | No tool turns a finished process record into an agent skill | stated | Searched the skills and scripts, E003 |
| 4 | Parallel agent sessions built overlapping skills on the same day | stated | Reported in the source, E004 |
| 5 | Reverse direction needs two skills, because a diagram cannot hold the whole record | stated | Reported in the source, E005 |

### Finding 1: a corrected claim stayed on the site

At `4b31f5d`, [`SyntaxComparison.tsx`](https://github.com/OKHP3/mermaid-diagram-bpmn/blob/4b31f5d10f03c9960b21be04eddec2d26775abae/app/src/pages/SyntaxComparison.tsx#L201) said "Mermaid wins 6/6 PMo criteria". [`competitive-landscape.md`](https://github.com/OKHP3/mermaid-diagram-bpmn/blob/4b31f5d10f03c9960b21be04eddec2d26775abae/app/docs/competitive-landscape.md#L327) said the same. Both cited [Brissard, Cuppens and Zouaq](https://arxiv.org/html/2507.11356v1). The paper's own scores say this:

| Criterion | Mermaid, of 5 | Best score in the study |
|---|---:|---|
| Token compactness | 5 | 5, shared with POWL code |
| Expressivity | 4 | 5, four other formats |
| Human readability | 4 | 5, BPMN text and JSON branches |
| Visualization | 5 | 5, shared with BPMN and Graphviz |
| Usability | 3 | 5, PME |
| Extensibility | 3 | 5, three other formats |
| **Average** | **4.00** | **4.00, Mermaid** |

Mermaid has the highest average. It ties for the top on two criteria and leads none alone. On generating a correct model from text it came third, at 0.48, behind BPMN text at 0.54 and JSON branches at 0.53.

The study covers Mermaid flowcharts. It didn't test `bpmn-beta`.

**Fixed here:** both places now give the average and the generation rank. The correction already posted on the Mermaid issue uses the same reading. Two other lines in `competitive-landscape.md` still call Mermaid "empirically" the best target for models. They need the same care.

### Finding 2: release checks don't open the public links

[PRD-06](../app/docs/PRD-06-product-convergence-and-distribution-experience.md#L184) asks each release to "verify all public download links against actual HTTP responses". An August audit found no implementation. A search of `scripts/` and `.github/workflows/` still finds none. `check:roadmap-live-evidence` tests four evidence links, not downloads.

The gap has cost something twice. In August the README told people to run an `npm install` that returned 404. In December pages described 0.2.0 as published before it reached npm on December 27. The release checklist now publishes before it corrects the pages, which covers the order but not the links.

**Closed December 30:** `scripts/check-public-downloads.mjs` opens every public download. It runs after each deployment and each npm publication, and [the release checklist](../app/docs/release-checklist.md) asks for it.

A smaller mismatch sat nearby. The site builds `bp-skill-suite-v0.3.zip`, while `scripts/package-skills.mjs` wrote `bp-skill-suite-complete-v0.2.zip`.

**Fixed December 31:** the script takes the suite version from the skill registry and each skill's version from its `SKILL.md`.

### Finding 3: the bridge from record to skill is missing

The project's thesis is one captured process shown three ways: a narrative people can correct, a diagram they can read, and a skill an agent can follow. The first two exist. `check-skill-map.mjs` can check that a skill and its diagram agree. Nothing generates the skill from a finished Process Narrative Specification.

| Bridge | State |
|---|---|
| Record to diagram | exists, `okhp3-visual-process-modeling` |
| Diagram to record | exists, `okhp3-bpmn-to-process-narrative` |
| Diagram to and from BPMN 2.0 XML | exists, `bpmn-exchange.mjs` |
| Record to `SKILL.md` folder | proposed, not built |
| Record to a Microsoft Dataverse business skill | proposed, not built |
| Diagram to Mermaid `agentflow` | proposed, not built |

The December research ranked the first missing bridge as the most distinctive next step, because nobody else in that survey held all three forms.

### Finding 4: two sessions, one checkout, three skills

On August 29 two agent sessions worked on the same checkout without knowing about each other. Within a day it held three overlapping reverse-direction skills, all uncommitted. They were later reduced to the two that ship now. One session's report also claimed 267 of 267 checks when a fresh run showed 265.

**Practice that follows:** one session per repository at a time, commit before handing over, and rerun a check before repeating its number.

### Finding 5: why reversal and audit are separate skills

A diagram holds tasks, order, lanes, branches and triggers. It doesn't hold measures, controls, the reason for a rule, or most of a responsibility matrix. A single skill that rebuilt a record from a diagram would hide that gap. So `okhp3-bpmn-to-process-narrative` drafts the record, and `okhp3-bpmn-recoverability-audit` says what the diagram could never have told it.

The claim that follows is narrow. A diagram and its record can be checked against each other. They aren't interchangeable.

## Decisions and rationale

These were stated in conversation. The repository had the result but not the reason, or neither.

| Decision | Reason | Class |
|---|---|---|
| The process record comes before the diagram | Finding out what the process is takes most of the work. The drawing is the last step | stated |
| The record is a typed file, not prose passed between prompts | A shared file makes the skills a pipeline. Without it they are separate prompts | stated |
| Interview first, form second | The skilled part of discovery is knowing which question to ask next. A template can't do that | stated |
| Fold this repository only if Mermaid ships BPMN and this plugin retires | Until then each repository has its own tests and release path ([DEC-032](../app/docs/decisions.md)) | proposal |
| Land findings here without changing behavior | Each fix gets its own review and test. One wrong sentence was corrected | stated |

## Superseded items

Older notes list these as open. They aren't. Each was checked against `main` at `4b31f5d`, npm or GitHub on December 30, 2026.

| Older note | Now |
|---|---|
| 0.2.0 is unpublished | On npm since December 27. The source is at 0.3.0, which isn't released |
| No BPMN 2.0 XML export | A skill opens and saves it (DEC-037) |
| Unknown lines are dropped silently | Every line is read or reported (DEC-028) |
| The package has no Mermaid plugin manifest and pins 13.0.0 | It has one, and its peer range is `^13.0.0` |
| Two stricter record rules await a decision | `validate-pns.mjs` requires every process box field and reports questions that block publication |
| The site claims no other skill covers BABOK | The claim is gone from the site |

## Actionable handoff

- **Current state:** findings recorded, and the wording in Finding 1 corrected
- **Resume point:** Finding 2, the missing download check
- **Required context:** this document and `AGENTS.md`

| Action | Owner | Status | Dependencies | Evidence or acceptance condition |
|---|---|---|---|---|
| Reword the two remaining "empirically best" lines | unknown | proposed | none | Each says what the study measured |
| Add a download link check to the release steps | unknown | proposed | none | Each public file returns 200 and the expected type |
| Use one version label for the skill suite ZIP | unknown | proposed | none | The site and the packaging script agree |
| Prototype a record to `SKILL.md` converter | unknown | proposed | a decision on the next goal | `check-skill-map.mjs` passes on its output |
| Move this plugin to its own keyword and id | project owner | open | a chosen name | Done before Mermaid's own BPMN package ships |

## Reusable methods and assets

- **Look for the second copy.** When a claim is corrected in one place, search every surface for it before closing the item. Finding 1 is what happens otherwise. In August the same thing happened with the BABOK claim: the strategy file was fixed and the home page wasn't.
- **Rule out line endings before calling something drift.** Two skill copies once looked badly out of step. The difference was CRLF. Compare with line endings ignored, then judge.
- **Fetch tags before saying there are none.** One audit reported a missing release tag that existed. The clone hadn't fetched tags.
- **A blocked request isn't a missing page.** A 403 from a bot filter says nothing about whether the thing exists. Record it as unverified.
- **Check where the commits went.** In August the engine had no commits for nine weeks while the project looked busy. File dates by area showed it in one look. [PRD-03](../app/docs/PRD-03-plugin-convergence-directive.md) has the record.

## Open questions and limits

- The next goal isn't decided: adoption, a place upstream, or the method and skills.
- No review of the notation by a BPMN practitioner is recorded, as [`conformance.md`](../app/docs/conformance.md) also says.
- The live site couldn't be opened from the review environment. Finding 1 rests on the source that builds it.
- Finding 4 and the August part of Finding 2 rest on session reports. They weren't reproduced.

## Rehydration test

| Test | Result | Evidence or gap |
|---|---|---|
| A reader can explain the objective without the source platform | pass | Introduction |
| Decisions and consequential rationale are recoverable | pass | Decisions and rationale |
| Current state and next action are unambiguous | pass | Actionable handoff |
| Retained assets are available or missing assets are explicitly cataloged | pass | Files are linked; missing bridges are listed |
| No source account, thread, project, canvas, or connector is a runtime dependency | pass | Every claim that needs action points to this repository or a public page |

- **Overall source-independence result:** pass
- **Blocked capability, if any:** none

## Provenance and retention

- **Capture boundary:** three project threads, four chats, six agent tasks and six notes, as of December 30, 2026
- **Completeness:** partial
- **Source time context:** May to December 2026
- **Retention decision:** public-safe
- **Source caveats:** the originals are private, so quoted wording comes only from public files
