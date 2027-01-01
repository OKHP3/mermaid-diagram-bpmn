---
title: "The picture that turned black"
primary_topic: "Plain color export and engine recheck from the Mermaid revival conversation"
source_platform: "Claude"
capture_mode: "export-excerpt"
completeness: "partial"
extraction_depth: "balanced"
requested_extraction_depth: "not specified"
source_title: "BPMN MAC Mermaid Revival"
source_date: "2026-12-24"
source_time_context: "December 23 to 24, 2026, America/Chicago"
source_locator: "not supplied"
retention_decision: "public-safe"
source_independence: "pass"
generated_at: "2026-12-30T06:24:07Z"
schema_version: "2.0"
artifact_type: thread-context-extract
---

# The picture that turned black

## Introduction

On December 23 and 24, 2026, one conversation rebuilt this project's drawing engine, answered six months of upstream comments and sorted out which repository owns which skill. It also left one question open: exported diagrams turned solid black outside a browser, and nobody had looked for a setting that fixes it. There is one. Mermaid 13 can write plain colors, and with that setting the same diagram converts correctly. This extract records that answer, two public statements that needed correcting, a fresh stress test of the current engine, and the working methods worth keeping.

It adds to [The claim that outlived its correction](project-decisions-stale-claims-found-in-bpmn-mermaid-conversations.md), which covers the project's conversations as a group. Anything recorded there isn't repeated here.

## Extraction profile

- **Requested depth:** not specified
- **Selected depth:** balanced
- **Selection basis:** default
- **Profile changes:** none
- **Focus areas:** what this repository doesn't already hold, checked against `main` at `c613d64`
- **Must preserve:** corrections, public commitments, and the difference between what was said then and what is true now
- **Safe exclusions:** progress notes, device and account details, and anything not cleared for a public repository
- **Coverage rule:** turns are grouped by topic; every finding was checked again before it was kept
- **Not carried forward:** the comparison study correction, the reason four repositories stay separate, the missing record-to-skill bridge, the npm release and the promises made on issue 9252, which are recorded elsewhere
- **Source-independence test:** pass

## Coverage accounting

| Material class | Assessed | Retained | Compressed | Omitted with reason | Missing or unavailable | Notes |
|---|---:|---:|---:|---:|---:|---|
| Turns | 40 | 14 | 15 | 0 | 11 | Ten arrived with no text. One long reply was cut short. |
| Attached files | 125 | 0 | 0 | 24 | 101 | One brief and 23 pictures were opened, at least one from every message that has files. The other 101 were not. |
| Findings checked against code or public pages | 5 | 5 | 0 | 0 | 0 | See the value inventory |

## Source synopsis

The conversation opened with a broad request: review what the project was meant to be, then make it better. The Mermaid 13 move had already landed, so the work went into the drawings, which still cut labels and ran connectors through shapes. A new layout engine followed, was reviewed, and was rebuilt again within a day.

The second part collected every upstream comment the project had made and found an unanswered request from the author of Mermaid's own BPMN proposal. Four replies and an example were posted. Research before posting found two wrong public statements and showed that each pair of Mermaid, BPMN and agent skills had an owner, while no project found held all three.

The last part was housekeeping: line endings, skill ownership, project pages, and landing every leftover branch and stash across six repositories.

## Turn ledger

| Turn | Role | Role confidence | Boundary evidence | Content elements | Summary |
|---|---|---|---|---|---|
| T000 to T003 | mixed | high | Structured role field | E001, E002 | New layout engine, review fixes, first stress test |
| T004 to T007 | mixed | high | Structured role field | E003 | Upstream comment history and reply drafts. T007 is cut short. |
| T008 to T017 | mixed | high | Structured role field | E004 | Research into Mermaid, BPMN and agent skills. T009 to T016 have no text. |
| T018 to T026 | mixed | high | Structured role field | E005 | Repository structure, skill ownership, user guide, approvals |
| T027 to T039 | mixed | high | Structured role field | E006 | Project pages, leftover branches, final status. T037 has no text. |

T003 also has no text.

## Content element ledger

| Element | Turn | Type | Owner | Fidelity | Source locator | Destination reference | Catalog action |
|---|---|---|---|---|---|---|---|
| E001 | T000 | file | user | text-extracted | not supplied | Source synopsis | omit-with-reason: an earlier brief for work already done |
| E002 | T001, T002 | image | assistant | metadata-only | 37 pictures, eight opened: drawings from before and after the new engine | none | omit-with-reason: checks of drawings that have since changed |
| E003 | T007 | generated_file | assistant | text-extracted | Full drafts are in private notes | Findings 1 and 2 | retain |
| E004 | T017 | citation | assistant | text-extracted | Public pages | Finding 5 | retain |
| E005 | T023, T026 | image | assistant | metadata-only | 3 pictures, all opened: two guide figures and a comment being written | none | omit-with-reason: the results are published |
| E006 | T028 to T038 | image | assistant | metadata-only | 83 pictures, 11 opened: workspace screens during the cleanup | none | omit-with-reason: account details |

The remaining file belongs to T007. It is a picture that shows only black.

## Normalization exceptions

- Ten turns are empty in the record. Most sit between two steps of the research and probably held tool activity. That is a guess.
- The posted upstream replies weren't readable on 2026-12-30, so the findings first rested on the final drafts. The version 13 feedback note was compared with its draft a day later and matches.

## Value inventory

| Finding | Extracted value | Claim class | Source support |
|---|---|---|---|
| 1 | A Mermaid setting makes exported diagrams work outside a browser | stated, then tested | T007 raised it, answered here |
| 2 | A reply is wrong about dashed lines, both in Mermaid and in the plugin | stated, then checked | T007 against `bpmn-plugin.ts` |
| 3 | The current engine draws 80,000 random diagrams without a defect | tested here | Replaces the figure in T002 |
| 4 | The Mermaid skill copies match their originals again | stated, then checked | T019, T023, T029 |
| 5 | Microsoft's written process skills were missing from the strategy table | stated, then checked | T017 |

### Finding 1: the black picture has a one-line fix

The conversation reported that `rsvg-convert` 2.58 filled every shape black and lost the connectors, and said nobody had looked for an option that writes plain values. The guide told people to convert through a browser.

Mermaid 13.0.0 has that option. It goes in the site configuration:

```typescript
mermaid.initialize({ startOnLoad: false, output: { cssVariables: false } });
```

| Drawing | `var()` in the SVG | librsvg 2.63.4 | resvg |
|---|---:|---|---|
| Purchase order example, default | 86 | Black shapes, no connectors | Converts, picture not inspected |
| Same, `cssVariables: false` | 0 | Correct | Correct |
| Mermaid flowchart, default | 32 | Black shapes, no connectors | Converts, picture not inspected |
| Same, `cssVariables: false` | 0 | Correct | Converts, picture not inspected |

"Correct" means the picture was opened and looked at. The purchase order rows gave the same result with the published 0.2.0, with the 0.3.0 source and with the published 0.4.0 (2026-12-31) and 0.4.1 (2027-01-01).

Three things to know:

- The flowchart fails the same way, so the cause is Mermaid's output and not this plugin.
- `render` takes the setting too, inside `config`: `{ config: { output: { cssVariables: false } } }`. Without `config` it is ignored and nothing says so. Outside `output`, or in front matter, it is ignored with a warning. An earlier version of this page said that no render option works.
- The `mermaid render` command has no flag for it in 13.0.0, so a script has to call the library.

**Changed here:** the [embedding](guide/embedding.md#make-a-png-without-a-browser) and [troubleshooting](guide/troubleshooting.md) guides now give the setting. A test added on 2026-12-31 renders every example with the setting and fails if a CSS variable remains.

### Finding 2: the dashed line note is wrong twice

The final draft for Mermaid's version 13 feedback thread says the plugin draws message flow dashes as separate path segments, because Mermaid offers outside authors no checked way to build a dash list.

Neither half of that holds. In 13.0.0 the `stroke-dasharray` attribute takes a `SafeValue`, and `checkStyle(['stroke-dasharray:6 4']).shape` from `@mermaid-js/core/svg` returns a checked one. No export is made for dash lists alone, which may be why the conversation missed it. The first version of this page missed it too. The path segments are gone too. [`bpmn-plugin.ts`](../app/src/lib/bpmn-plugin.ts) now writes a real `stroke-dasharray` and casts the string to Mermaid's type, which is what the note says outside authors are told not to do. The values come from a fixed table in `bpmn-scene.ts`, so no diagram text reaches them.

The [posted note](https://github.com/orgs/mermaid-js/discussions/8685) was read on 2026-12-31 and matches the draft, so it needs a correction on both points. It also says that nobody had looked for an option that writes plain values, which finding 1 answers. The plugin could use `checkStyle` in place of the cast. That would add a runtime import from Mermaid's core, and its effect on the package size wasn't measured.

### Finding 3: the stress test, run again on today's engine

The [capability ledger](capability-ledger.md) cited one pair of overlapping connectors in 80,000 random diagrams. That run tested an engine that was replaced within a day. The current checks use a harsher generator and separate defects, such as something missing or hidden, from flaws, such as a name crossing a line.

| Generator | Diagrams | Refused | Defects | With a flaw |
|---|---:|---:|---:|---:|
| Mixed elements | 40,000 | 0 | 0 | 1,859 (4.6%) |
| Conversations between pools | 40,000 | 0 | 0 | 1,134 (2.8%) |

Most flaws are a label crossing another connector. A pair of connectors sharing a line was reported 219 times. The two runs can't be compared directly, because the generators and the checks differ. Don't quote "one in 80,000" for the current engine. The [ledger](capability-ledger.md#random-diagram-run-2027-01-01) has the same run for 0.4.1: still no defect, and more conversations with a flaw (3.5%).

To repeat it, raise `SEEDS` from 400 to 40,000 in `bpmn-layout-invariants.test.ts` and collect the results instead of stopping at the first flaw. Both runs took about two and a half minutes together.

### Finding 4: the Mermaid skill copies are level again

On December 24 the copies of the Mermaid skills in Skillz were older than the originals in Theme Builder, and refreshing them was left undone. On December 30 all eight packages matched file for file. Skillz was read at `08fdfb4` and Theme Builder at `033967b`. **Changed here:** [skill ownership](skill-ownership.md) has the later date.

The process skills went the other way. Work in this repository on December 29 and 30 moved them ahead of their copies. They were level again on December 31, when 18 of 18 shared packages matched. `check:skill-mirror` shows any difference, but it is a manual command and nothing triggers the copy.

### Finding 5: the missing neighbor

[Strategy](strategy.md) listed who works where Mermaid, BPMN and agent skills meet, but not Microsoft. Its [Dataverse business skills](https://learn.microsoft.com/power-apps/maker/data-platform/data-platform-business-skill-overview) are written process instructions that agents find and follow, "similar to how you might document a process for a new employee". That is close to this project's process record, without the diagram. **Changed here:** the table has the row.

## Decisions and rationale

| Decision | Reason | Class |
|---|---|---|
| Correct public mistakes before making new claims | A claim to authority fails on the first wrong sample | stated |
| Answer the person who asked, in the thread where they asked | An apology and an answer belong together | stated |
| Leave old branches and stashes in place after landing their work | They cost nothing, and deleting them can't be undone | stated |
| Hold unreviewed commits out of a public repository, even when they merge cleanly | A pushed branch is public at once | stated |

## Actionable handoff

- **Current state:** five findings recorded and their repository work finished on 2026-12-31; the upstream correction is drafted
- **Resume point:** post the correction upstream
- **Required context:** this document and `AGENTS.md`

| Action | Owner | Status | Dependencies | Evidence or acceptance condition |
|---|---|---|---|---|
| Post a correction of the dash and converter lines | project owner | drafted | none | The thread has the correction |
| Test that `cssVariables: false` leaves no `var()` in a BPMN drawing | this repository | done 2026-12-31 | none | The test fails if a literal variable slips into the plugin |
| Update the 80,000 diagram entry in the capability ledger | this repository | done 2026-12-31 | none | The entry names the engine it measured |
| Refresh the process skills in Skillz | Skillz | done, 18 of 18 shared packages match at [`bd50701`](https://github.com/OKHP3/skillz/commit/bd50701) | none | `check:skill-mirror --strict` passes for the shared packages |

## Reusable methods and assets

- **Measure on fresh clones.** The skill comparison was wrong twice. First line endings looked like drift. Then an old local clone made the wrong repository look like the owner. Fetch, ignore line endings, then read the `origin` field.
- **Prove leftover work is covered before setting it aside.** One checkout had 158 old branches. Compare commit subjects first, then files, then test names. There, 39 of about 1,070 test names had no match, 17 of those had never reached GitHub, and all 17 turned out to be covered under other names.
- **Look for another session's pull request first.** Three pull requests were closed as duplicates in one day because parallel sessions had done the same work.
- **Put a sample through the parser before posting it.** Three August comments showed syntax the plugin couldn't read. Today the chained form `s1 --> t1 --> g1` draws, and the other old form gets an error that names the line.
- **Treat a review finding as a test case.** Two findings contradicted claims in the README. The claims were reworded as tested behavior and the cases joined the suite.

## Open questions and limits

- The live upstream threads couldn't be read on 2026-12-30. The version 13 feedback thread was read a day later.
- Nobody outside the project has compared the converted pictures with a browser's. They were checked by eye.
- 101 attached pictures were not opened. The 23 that were show drawings and steps described in the text.

## Rehydration test

| Test | Result | Evidence or gap |
|---|---|---|
| A reader can explain the objective without the source platform | pass | Source synopsis |
| Decisions and consequential rationale are recoverable | pass | Decisions and rationale |
| Current state and next action are unambiguous | pass | Actionable handoff |
| Retained assets are available or missing assets are explicitly cataloged | pass | Content element ledger |
| No source account, thread, project, canvas, or connector is a runtime dependency | pass | Every action points to this repository or a public page |

- **Overall source-independence result:** pass
- **Blocked capability, if any:** none

## Provenance and retention

- **Capture boundary:** one Claude conversation of 40 turns
- **Completeness:** partial
- **Source time context:** December 23 to 24, 2026, America/Chicago
- **Retention decision:** public-safe
- **Source caveats:** the original is private, and some material was left out because it isn't cleared for a public repository
