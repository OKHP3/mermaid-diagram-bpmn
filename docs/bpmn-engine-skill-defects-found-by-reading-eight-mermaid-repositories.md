---
title: "Two defaults, one survivor"
primary_topic: "BPMN engine and skill defects found by reading eight Mermaid repositories"
source_platform: "GitHub"
capture_mode: "export-excerpt"
completeness: "partial"
extraction_depth: "comprehensive"
requested_extraction_depth: "comprehensive"
source_title: "Eight Mermaid repository trees"
source_date: "2026-12-29"
source_time_context: "America/Chicago"
source_locator: "https://github.com/OKHP3/mermaid-diagram-bpmn/tree/4b31f5d10f03c9960b21be04eddec2d26775abae"
retention_decision: "public-safe"
source_independence: "pass"
generated_at: "2026-12-30T05:38:34Z"
schema_version: "2.0"
artifact_type: thread-context-extract
---

# Two defaults, one survivor

## Introduction

Two default arrows can leave one gateway, and every check in this repository says the diagram is fine. Export it to BPMN 2.0 XML and one of the two defaults disappears without a note. That is the most useful result of reading the engine source line by line. This extract records it with seven other findings, the evidence behind each one, and an exact count of what was read and what wasn't.

It adds to [Does a refused order reach shipping?](checking-bpmn-decision-paths-across-eight-mermaid-repositories.md), which hashed and parsed every file in the same eight repositories. That review counted files. This one counts reading.

**Since this was written:** findings 1 to 7 are fixed. Finding 8 belongs to First Diagram. A second reading of this repository on December 31, 2026 is in the [addendum](#addendum-second-reading-december-31-2026). The text between here and there describes the commits that were read first.

## Extraction profile

- **Requested depth:** the entire contents of eight repositories
- **Selected depth:** comprehensive
- **Selection basis:** the request asked for full absorption
- **Profile changes:** none
- **Focus areas:** the BPMN engine, its process skills, and the parts of the other seven repositories that touch them
- **Must preserve:** measured numbers, reproductions, source locations, and the boundary between read and unread
- **Safe exclusions:** generated files, lockfiles, vendored copies, snapshots, fixtures, archives and binary assets
- **Coverage rule:** a file counts as read only if it was read from start to end; anything cut short counts as read in part
- **Not carried forward:** findings the companion review already covers, such as the cold text format failure, swapped branch labels, process name loss on import, and the skill copies that differ between repositories
- **Source-independence test:** pass

The structure follows the [context extraction contract](https://github.com/OKHP3/skillz/blob/11416c4355c2aaf77aa586fbbbdc8a5789c670ff/context-extraction/okhp3-thread-context-extraction/SKILL.md). The family has no separate content extraction skill. Its thread extraction skill covers both context and content, so it was used for both.

## Coverage accounting

**These repositories were not read in full.** The table counts authored files, after leaving out the exclusions above. "Unread" means a script recorded the path, size and headings or exports, and nobody read the body.

| Repository | Files tracked | Authored files | Read whole | Read in part | Unread | Authored lines read whole |
|---|---:|---:|---:|---:|---:|---:|
| mermaid-diagram-bpmn | 1,272 | 730 | 82 | 9 | 639 | 18,648 of 120,306 |
| mermaid-theme-builder | 1,147 | 687 | 14 | 5 | 668 | 5,680 of 123,624 |
| first-diagram-is-a-liar | 877 | 184 | 6 | 4 | 174 | 1,218 of 18,446 |
| skillz | 4,948 | 4,067 | 11 | 7 | 4,049 | 1,412 of 449,475 |
| mermaid | 17,427 | 13,155 | 11 | 12 | 13,132 | 3,402 of 1,350,620 |
| mermaid-live-editor | 248 | 235 | 24 | 2 | 209 | 3,456 of 16,115 |
| mermaid-bot | 20 | 17 | 9 | 1 | 7 | 451 of 1,799 |
| zenuml-core | 2,185 | 927 | 13 | 4 | 910 | 3,127 of 145,322 |
| **Total** | **28,124** | **20,002** | **170** | **44** | **19,788** | **37,394 of 2,225,707** |

[mermaid-reading-coverage.tsv](mermaid-reading-coverage.tsv) names the files read whole or in part. This table counts the first 214 of them. The addendum gives the count after the second reading.

In this repository, the reading covers the whole parsing, validation, layout, scene, plugin, steps, text and exchange pipeline, plus the instructions of 19 of the 20 packages in `skills/`. The React renderer and the skill promotion instructions were read in part. Site pages, components, hooks, most tests, most documents and most skill scripts are unread.

Mermaid's authored count includes a large body of conformance data. The parts read there are the plugin contract, the registry, drawing context, plugin discovery and part of the theme system.

## Source synopsis

`bpmn-beta` text is parsed into a model, validated, folded, laid out and turned into one scene that both the Mermaid plugin and the playground draw. The same model feeds the numbered steps, the text drawing, the editor support and the BPMN 2.0 exchange script. One shared scene is the strongest design choice in the code: a shape changes in one place.

The weak points sit at the edges. The validator checks each flow on its own, so a rule about two flows from one gateway goes unchecked. The exporter reports losses carefully, except where it assumes the validator already caught the problem. Two skill scripts work on lines of text without knowing which block they are in. Colors come from the host theme, and one theme color is too faint for the job it's given.

## Turn ledger

The turns here are source snapshots.

| Turn | Role | Role confidence | Boundary evidence | Content elements | Summary |
|---|---|---|---|---|---|
| T001 | tool | high | [`4b31f5d`](https://github.com/OKHP3/mermaid-diagram-bpmn/tree/4b31f5d10f03c9960b21be04eddec2d26775abae) | E001 to E004, E006 to E008 | The language, plugin and process skills |
| T002 | tool | high | [`5c262eb`](https://github.com/OKHP3/mermaid-theme-builder/tree/5c262ebbaa9ee52aea6a97ddddd6be022ffe0d8a) | E002 | Palettes and exports; not the newest commit |
| T003 | tool | high | `first-diagram-is-a-liar` at `b49656a` | E005 | The publication and its interactive site; not the newest commit |
| T004 | tool | high | [`11416c4`](https://github.com/OKHP3/skillz/tree/11416c4355c2aaf77aa586fbbbdc8a5789c670ff) | method only | The extraction skills |
| T005 | tool | high | [`8816152`](https://github.com/mermaid-js/mermaid/tree/8816152368322bfe6c617ceeafe4269b9c83e7ee) | E002, E009 | The plugin contract and registry |
| T006 | tool | high | [`62b0086`](https://github.com/mermaid-js/mermaid-live-editor/tree/62b0086b2498c698fd4f88499d08df190e503222) | E010 | Links, embeds, import and export |
| T007 | tool | high | [`1bd7375`](https://github.com/mermaid-js/mermaid-bot/tree/1bd73755119d66fb5a3393aff949b796d6241038) | none | No bearing on this project |
| T008 | tool | high | [`14fce97`](https://github.com/mermaid-js/zenuml-core/tree/14fce97e267a3e2e6b5c51949f0f85b35ed1bbe2) | E011 | Grammar, recovery and SVG output |

## Content element ledger

| Element | Turn | Type | Owner | Fidelity | Source locator | Destination reference | Catalog action |
|---|---|---|---|---|---|---|---|
| E001 | T001 | tool_event | tool | text-extracted | [`ruleDefaultFlow`](../app/src/lib/bpmn-validate.ts#L335-L349), [exporter](../app/src/lib/exchange/export.ts#L318) | Finding 1 | retain |
| E002 | T001, T002, T005 | tool_event | tool | text-extracted | [Plugin colors](../app/src/lib/bpmn-plugin.ts#L150-L155) | Finding 2 | retain |
| E003 | T001 | tool_event | tool | verbatim | [Repair script](../skills/okhp3-visual-process-modeling/scripts/repair-bpmn-beta.mjs#L36-L42) | Finding 3 | retain |
| E004 | T001 | tool_event | tool | verbatim | [Normalize script](../skills/okhp3-visual-process-modeling/scripts/normalize-bpmn-beta.mjs#L46) | Finding 4 | retain |
| E005 | T003 | artifact | tool | text-extracted | `src/handoff.ts` line 91, `src/App.tsx` line 105 | Finding 8 | retain |
| E006 | T001 | artifact | tool | text-extracted | [Decision model skill](../skills/okhp3-decision-model-authoring/SKILL.md#L103-L116) | Finding 5 | retain |
| E007 | T001 | tool_event | tool | text-extracted | [Register script](../skills/okhp3-stakeholder-and-role-mapping/scripts/generate-stakeholder-register.mjs#L73-L74) | Finding 6 | retain |
| E008 | T001 | artifact | tool | text-extracted | [RACI example](../skills/okhp3-raci-governance-matrix/SKILL.md#L70-L76) and [rule](../skills/okhp3-raci-governance-matrix/SKILL.md#L96) | Finding 7 | retain |
| E009 | T005 | artifact | tool | text-extracted | [Registry](https://github.com/mermaid-js/mermaid/blob/8816152368322bfe6c617ceeafe4269b9c83e7ee/packages/mermaid-base/src/registry.ts#L705-L775) | Reusable methods | retain |
| E010 | T006 | artifact | tool | text-extracted | [Import rules](https://github.com/mermaid-js/mermaid-live-editor/blob/62b0086b2498c698fd4f88499d08df190e503222/src/lib/util/fileLoaders/ingest.ts) | Reusable methods | retain |
| E011 | T008 | artifact | tool | text-extracted | [Parser result](https://github.com/mermaid-js/zenuml-core/blob/14fce97e267a3e2e6b5c51949f0f85b35ed1bbe2/src/parser/index.ts#L254-L280) | Reusable methods | retain |

## Normalization exceptions

- Theme Builder and First Diagram were read at commits just before their newest merges. Those merges added review documents. The code findings weren't rechecked against them.
- The host color measurements assume a page background: white for light themes, `#333333` for dark and `#0d1117` for neo-dark. A different page changes the numbers.

## Value inventory

| Finding | Extracted value | Claim class | Source support |
|---|---|---|---|
| 1 | Two default flows from one gateway pass every check, and export drops one silently | stated | Reproduced, E001 |
| 2 | Pool and lane outlines miss 3:1 contrast in five of the seven Mermaid themes and four of the seven Theme Builder palettes measured | stated | Measured, E002 |
| 3 | The repair script rewrites prose inside an accessible description | stated | Reproduced, E003 |
| 4 | The normalize script misindents a `call` block | stated | Reproduced, E004 |
| 5 | The decision table example breaks its own hit policy, and the validator accepts it | stated | Reproduced, E006 |
| 6 | The stakeholder register fills in influence and interest that nobody recorded | stated | Reproduced, E007 |
| 7 | The RACI example conflicts with the RACI rule below it | stated | Read, E008 |
| 8 | A First Diagram export says no analytics are involved, while the site calls an analytics function | inferred | Read, E005 |

### Finding 1: a second default flow is lost

A gateway has at most one default in BPMN. This source marks two.

```text
process-map
accTitle: Two defaults
start s
xor g "Which way?"
task a "Ship"
task b "Hold"
end e
s --> g
g ==> a
g ==> b
a --> e
b --> e
```

The app's validator and the skill's validator both pass it. The numbered steps say "Otherwise" twice. The exported XML holds one `default` attribute, and the report has no entry about the other. Reading the file back gives `g ==> a` and `g --> b`.

`ruleDefaultFlow` looks at whether a default is allowed and whether it is the only way out. It never counts them. The exporter then uses `find`, which takes the first. The skill's own connection check has the same gap.

**Proposed fix:** warn on the second default in both validators, and add an export note when a second one is written as an ordinary path.

### Finding 2: pool and lane outlines are too faint

**Fixed after 0.4.0**, step borders included, with the theme table proposed below. The table shows the ratios before
the fix.

These ratios were measured in Chromium on plugin output from Mermaid 13.0.0. [WCAG 2.2 success criterion 1.4.11](https://www.w3.org/TR/WCAG22/#non-text-contrast) asks for 3:1 on graphics needed to understand content, and [this project's own comment](../app/src/lib/bpmn-styles.ts#L61-L62) applies it to outlines.

| Theme or palette | Outline contrast | At least 3:1 |
|---|---:|---|
| Mermaid default | 1.87 | no |
| Mermaid base | 1.48 | no |
| Mermaid forest | 2.80 | no |
| Mermaid neo | 1.25 | no |
| Mermaid neo-dark | 2.21 | no |
| Mermaid neutral | 4.95 | yes |
| Mermaid dark | 6.76 | yes |
| Ocean Depth | 1.51 | no |
| Forest Sage | 1.57 | no |
| Slate Ember | 1.48 | no |
| Violet Mist | 1.53 | no |
| OverKill Hill | 4.60 | yes |
| Glee-fully | 3.78 | yes |
| AskJamie | 5.11 | yes |

Step borders also fall short under base (1.54) and neutral (2.85). All text measured 7.87:1 or better.

The plugin draws frames with the host's `clusterBorder`, which many themes keep faint because a flowchart cluster is decoration. In BPMN the frame says who does the work.

**Workaround today:** set `clusterBorder` in `themeVariables`. **Proposed fix:** give the plugin its own frame color. Mermaid 13 lets a plugin ship a [theme table](https://github.com/mermaid-js/mermaid/blob/8816152368322bfe6c617ceeafe4269b9c83e7ee/packages/core/src/theme/diagram.ts#L73) keyed by theme family, which this plugin doesn't use yet.

### Finding 3: repair changes an accessible description

Given a valid file with this block:

```text
accDescr {
Wait... the manager decides.
event:timer is a word
}
```

`repair-bpmn-beta.mjs` writes `Wait--- the manager decides.` and `intermediate:timer is a word`. With `--write` it saves that over the author's text. The [comment above the rule](../skills/okhp3-visual-process-modeling/scripts/repair-bpmn-beta.mjs#L40) says label text is never touched. **Proposed fix:** skip lines inside `accDescr { }`.

### Finding 4: normalize misindents call blocks

**Fixed on December 31, 2026**, with a test.

The block pattern lists `pool`, `lane`, `group` and `subprocess`, and leaves out `call`. The contents of `call c "Pay" {` stay flat and every later line sits one level too far left. Only whitespace changes, so the meaning holds. **Proposed fix:** add `call` to the pattern.

### Finding 5: the decision table example contradicts its hit policy

Hit policy U means exactly one rule matches. In the skill's example, an amount of 15,000 from staff matches both "> 1000, staff" and "> 10000, any". The validator passes the same table, as its instructions warn it might, because it doesn't compare ranges. An agent copying the example learns the wrong pattern. **Proposed fix:** cap the middle rows at 10,000.

### Finding 6: the stakeholder register invents values

An actor with no recorded influence or interest comes out as `influence: medium` and `interest: outcome quality`, with nothing marking them as defaults. The instructions document the default, but the same skill says never to invent process facts. The measures skill met this problem and now writes `not recorded`. **Proposed fix:** do the same here.

### Finding 7: the RACI example breaks its rule

The rule says no role is both Responsible and Accountable unless it is the process owner. The example marks three different roles as both. The script doesn't check this. **Proposed fix:** correct the example or relax the rule.

### Finding 8: a privacy line worth checking

The First Diagram handoff export says no analytics are involved. The same app calls `trackTutorialStepView`. The line may refer only to assembling the file, and whether analytics runs in production wasn't checked. **Proposed fix:** say exactly what the line covers.

### Smaller observations

- Notes and data written outside every lane gained a lane after an export and import in 235 of 1,000 generated diagrams. The report doesn't mention it.
- No check caught an exclusive split that ends in a parallel join. `JOIN_NEVER_COMPLETES` now does. Nothing catches a loop that can't be reached from a start, a second pool without a start or end, a duplicate flow, or two branches with the same label. These are possible lint rules. They break no documented promise.
- Two sets of 1,000 generated diagrams went through export and import without a crash. The repository's tests don't cover that round trip on generated diagrams.
- A 3,000-step chain took about 0.16 seconds to analyze and 0.7 seconds each to export and import in one run on Node 22.

## Decisions and rationale

- **Land findings only.** The code stays unchanged so each fix can be reviewed with its own test.
- **Keep the companion review.** Its results stand and are linked here instead of repeated.
- **Publish the unread count.** A file inventory can look like a full review. The table prevents that reading.

## Actionable handoff

- **Current state:** findings 1 to 7 fixed in this repository
- **Resume point:** the open items in the addendum
- **Required context:** this document, `AGENTS.md` and `app/docs/dsl-spec.md`

| Action | Owner | Status | Dependencies | Evidence or acceptance condition |
|---|---|---|---|---|
| Warn on a second default flow and report it on export | unknown | done | none | A test with two defaults gets one warning and one export note |
| Leave `accDescr` text alone in repair, and indent `call` blocks in normalize | unknown | done | none | The two samples above come out right |
| Choose a frame color that reaches 3:1 | unknown | done | none | Every row of the table passes |
| Correct the decision, stakeholder and RACI skills | unknown | done | none | The examples follow their own rules |

## Reusable methods and assets

- **A keyword collision fails quietly.** Mermaid checks its own diagrams first, then discovered packages, then registered plugins, and the first match wins. A first-party diagram that claims `bpmn-beta` would take the source even if this plugin keeps a different id. If the id or type itself matches, registration throws unless the host passes `replace: true`. The keyword and the id both have to move before that day.
- **Return the errors beside the recovered tree.** ZenUML's `parse` repairs incomplete text so a drawing can continue, and still reports `pass: false`. Drawing something and calling it valid are separate answers.
- **Clean each import once, at the door.** The live editor sends links, files, gists and history through one module that strips unsafe settings. Its embed widget keeps diagram source in the URL fragment, which stays out of server logs.
- **Generate diagrams and follow them through a round trip.** This also catches Finding 1: 31 generated diagrams had two defaults and no export note.

## Open questions and limits

- 19,788 authored files were unread after the first reading, most of them in Mermaid and Skillz. Another defect could sit in any of them.
- Issues, pull requests and discussions are outside the clones and weren't reviewed.
- Measurements came from single runs in one Linux container with Node 22.24.0, while this repository pins Node 26.15.1.

## Rehydration test

| Test | Result | Evidence or gap |
|---|---|---|
| A reader can explain the objective without the source platform | pass | Introduction |
| Decisions and consequential rationale are recoverable | pass | Decisions and rationale |
| Current state and next action are unambiguous | pass | Actionable handoff |
| Retained assets are available or missing assets are explicitly cataloged | pass | Samples are inline; unread files are counted |
| No source account, thread, project, canvas, or connector is a runtime dependency | pass | Public repositories at named commits |

- **Overall source-independence result:** pass
- **Blocked capability, if any:** none

## Provenance and retention

- **Capture boundary:** eight public Git trees at the commits in the turn ledger
- **Completeness:** partial
- **Source time context:** read on December 29 and 30, 2026
- **Retention decision:** public-safe
- **Source caveats:** coverage describes one reading pass and does not certify any repository

## Addendum: second reading, December 31, 2026

The second reading covered this repository's site, its maintenance scripts, the user guide, the package documents, the context templates and most skill scripts and reference files. The coverage list now names 235 files of this repository, 220 read whole and 15 in part. It leaves out the skill scripts and reference files, which weren't tallied one by one.

Still unread here: most test files, the decision log past its first part, the product requirement documents, the delegation, closeout and external review records, and other dated history. **This is still not a full review.**

### Defects found and fixed

| Where | What was wrong |
|---|---|
| Every page | Google Analytics loaded on a site whose privacy page says it uses no cookies and no tracking |
| Skills page | The 13 process record sections and the fields of the nine context templates were a different list from the real files |
| Three walkthroughs | Scorecards used sections, rules and lifecycle states that don't exist |
| Context templates | They named skills that no longer exist and an option the syntax dropped |
| `docs/variable-layer-guide.md` | It described fields and checks that don't exist |
| Site links | A link to a section opened the page at the wrong place |
| Playground | A cut-off shared link or an unknown example opened the default diagram without a word |
| Transcript sessions | A time or a web address at the start of a line was read as a speaker |
| Offboarding example | IT didn't wait for the leaver to be confirmed, and the two pools exchanged no message |
| SOP and story page | They showed open questions that were already resolved |
| Repository checks | An evaluation category that couldn't be read counted as a pass, and two other scripts mishandled normal input |

### Known and left alone

- Several BABOK Guide v3 section numbers in the skills are wrong, such as 10.14 for document analysis, which is 10.18 in the [technique list](https://www.slideshare.net/slideshow/babok-v3-chapter-10-techniques/76561034). [PR 242](https://github.com/OKHP3/mermaid-diagram-bpmn/pull/242) corrects them.
- Only the intake skill names the context files in its instructions. The other 14 don't tell an agent to read them. The site and the guide now say so.
- `app/src/hooks/usePageTracking.ts` has no caller left. Deleting it is a separate decision.

### The other repositories since the first reading

| Repository | Read up to | Still open there |
|---|---|---|
| skillz | `bd50701` | The community ERD guide lists `}{` as a cardinality and swaps identifying and non-identifying lines. The process skills need a new copy after the fixes above. |
| mermaid-theme-builder | `2725b24` | `git-decrapify.sh` force-deletes `subrepl-*` and `agent/*` branches after one prompt. The Markdown export credits `%%{init}%%` for applying the theme. |
| first-diagram-is-a-liar | `7deeeb6` | The checklist validator accepts only `true`, while the page stores `false` when a box is cleared. The text alternative counts two return paths even when loops are hidden. Finding 8 wasn't rechecked. |
| The four `mermaid-js` repositories | unchanged | None recorded |

These were read as changes since the first commits, not as whole repositories.
