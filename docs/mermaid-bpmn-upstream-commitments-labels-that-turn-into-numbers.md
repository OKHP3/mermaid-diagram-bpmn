---
title: "A step called 001"
primary_topic: "Mermaid BPMN upstream commitments and labels that turn into numbers"
source_platform: "Claude"
capture_mode: "full-paste"
completeness: "complete"
extraction_depth: "balanced"
requested_extraction_depth: "not specified"
source_title: "BPMN for Mermaid open items check"
source_date: "2026-12-30"
source_time_context: "December 29 and 30, 2026, America/Chicago"
source_locator: "not supplied"
retention_decision: "public-safe"
source_independence: "pass"
generated_at: "2026-12-30T06:19:47Z"
schema_version: "2.0"
artifact_type: thread-context-extract
---

# A step called 001

## Introduction

Mermaid's BPMN proposal has moved since this repository last described it. Its author has accepted this plugin's move to another keyword, asked for this project's layout checks, and taken the vendor onboarding example as a test fixture. This extract records those commitments, points to the two files that answer the request, and adds a defect the earlier reviews missed: a step labeled `001` becomes the number 1 in a process record drafted from a diagram.

It adds to [The claim that outlived its correction](project-decisions-stale-claims-found-in-bpmn-mermaid-conversations.md) and [Two defaults, one survivor](bpmn-engine-skill-defects-found-by-reading-eight-mermaid-repositories.md). Nothing from those two is repeated here.

**Since this was written** (checked December 31, 2026):

- Finding 1: the keyword move is done. 0.4.0 starts with `process-map`, and the issue says so. The order-to-cash text is posted there, and the grammar keeps the block under `subprocess` free. The generator and the checks are [ready to copy](../app/src/lib/__tests__/upstream/README.md), and the port has not started.
- Finding 2: fixed in 0.4.0.
- Finding 3: 0.3.0 and 0.4.0 are on npm.

The text below describes the commit that was read.

## Extraction profile

- **Requested depth:** not specified
- **Selected depth:** balanced
- **Selection basis:** default
- **Profile changes:** none
- **Focus areas:** upstream commitments, reproducible defects and release evidence that the repository lacked
- **Must preserve:** who promised what, and the exact input that shows the defect
- **Safe exclusions:** private project details and findings that belong to other repositories
- **Coverage rule:** each result of the source thread is kept, compressed or left out with a reason
- **Not carried forward:** pull requests that are simply merged, and anything the two companion documents hold
- **Source-independence test:** pass

## Coverage accounting

| Material class | Assessed | Retained | Compressed | Omitted with reason | Missing or unavailable | Notes |
|---|---:|---:|---:|---:|---:|---|
| Turns or turn groups | 3 | 2 | 1 | 0 | 0 | One status check, one request to record it, one recheck |
| Rich elements | 4 | 4 | 0 | 0 | 0 | See the element ledger |
| Findings | 6 | 3 | 1 | 2 | 0 | Left out: a review gate in another repository, and closed pull requests |
| Reusable assets | 2 | 2 | 0 | 0 | 0 | The generator and the checks, already in this repository |

## Source synopsis

A status check on December 29, 2026 compared older open-item lists with GitHub, npm and the upstream issue. Most of the listed work was finished. The upstream thread held new answers that this repository didn't record. One defect, noted in a pull request comment on December 24, was still in the code. On December 30 the issue was read again and the defect was reproduced.

## Turn ledger

| Turn | Role | Role confidence | Boundary evidence | Content elements | Summary |
|---|---|---|---|---|---|
| T001 | mixed | high | Status check, December 29, 2026 | E001 to E004 | What was open, what had closed, what was promised |
| T002 | user | high | Request, December 30, 2026 | none | Extract the findings and record them |
| T003 | tool | high | Recheck, December 30, 2026 | E001, E002, E004 | Issue read again, defect reproduced, npm queried |

## Content element ledger

| Element | Turn | Type | Owner | Fidelity | Source locator | Destination reference | Catalog action |
|---|---|---|---|---|---|---|---|
| E001 | T001, T003 | citation | user | text-extracted | [mermaid-js/mermaid#9252](https://github.com/mermaid-js/mermaid/issues/9252) | Finding 1 | retain |
| E002 | T001, T003 | tool_event | tool | text-extracted | [`yamlScalar`](../skills/okhp3-bpmn-to-process-narrative/scripts/reverse-bpmn-beta.mjs#L487-L493) | Finding 2 | retain |
| E003 | T001 | file | tool | text-extracted | [Random diagrams](../app/src/lib/__tests__/support/random-diagram.ts), [layout checks](../app/src/lib/__tests__/support/layout-checks.ts) | Reusable methods and assets | retain |
| E004 | T001, T003 | tool_event | tool | text-extracted | [Publish workflow](../.github/workflows/publish-npm.yml), [npm registry](https://registry.npmjs.org/@okhp3%2Fmermaid-diagram-bpmn) | Finding 3 | retain |

## Normalization exceptions

- The issue page shows no comment times in the captured text. The search API gave December 28, 2026 as its last update, and the last comment calls the reply before it "this morning's answer".
- An earlier cached copy of the issue showed only four comments and none from this project. The live page has eight. The live page wins.

## Value inventory

| Finding | Extracted value | Claim class | Source support |
|---|---|---|---|
| 1 | The proposal's author accepted the keyword move and asked for the generator and checks | stated | Read on the live issue, E001 |
| 2 | Labels that look like numbers or dates lose their text in a drafted process record | stated | Reproduced, E002 |
| 3 | 0.3.0 passed a publish rehearsal, but that run is older than what `main` holds now | stated | Workflow run and registry, E004 |

### Finding 1: the upstream thread now holds agreed commitments

| Commitment | Who | When it falls due |
|---|---|---|
| Move this plugin to its own keyword and id, and document the change | This project | Before Mermaid's own `bpmn-beta` ships |
| Hand over the diagram generator and the layout checks | This project | When the Mermaid 13 port starts |
| Use the vendor onboarding pair as a fixture, with its four expectations as assertions | filipsajdak | During the port |
| Answer rwspatin's four points on flow rules and ids | filipsajdak | When the port starts |

The author's acceptance of the keyword move has one condition: if the maintainer knsv prefers another way, that decides.

This project then asked for one thing to stay possible in the grammar: a `subprocess` that holds its own steps and can be drawn folded with `id@{ view: collapsed }`. It also offered the order-to-cash example as a second fixture. Neither had an answer when the issue was read on December 30.

The issue is still open. No one is assigned now, and no maintainer has confirmed the 13 proposed answers in the thread. [`strategy.md`](strategy.md) said it was assigned, and this change corrects that.

### Finding 2: a label that looks like a number stops being a label

`reverse-bpmn-beta.mjs` drafts a process record from a diagram. It writes a value without quotes when it holds only letters, digits, `_`, `.` or `-`. YAML then decides the type. These labels were put through the script and read back with this repository's own YAML reader and with PyYAML:

| Label in the diagram | Where | Read back as |
|---|---|---|
| `001` | A step | the number 1, in both readers |
| `007` | The title | the number 7, in both readers |
| `1e3` | A lane | the number 1000, in this repository's reader |
| `2026-12-30` | A start event | a date, in PyYAML |
| `-` | An end event | nothing: both readers refuse the whole file |

The last row is the worst one. The script reports success and writes a file that the next skill can't open.

A step named only by its number, such as a form or transaction code, is a realistic case. The leading zeros are gone before anyone reviews the record.

**Proposed fix:** leave a value unquoted only when it starts with a letter or an underscore. The word list that already guards `true`, `null` and `no` stays. The script's own dates and version numbers would then be quoted too, which keeps them as text. Add the five labels above as a test. The copy in Skillz has the same function and needs the same change at its next sync.

### Finding 3: the 0.3.0 rehearsal is out of date

The "Publish to npm" workflow [ran on December 30 at 00:51 UTC](https://github.com/OKHP3/mermaid-diagram-bpmn/actions/runs/52649508215) and passed. It was a dry run at `50ee3cd`. The real publish step was skipped. Pull requests 183 to 191 merged after it, and #185 changed the plugin by adding links.

npm still serves 0.2.0 as the latest version. Until 0.3.0 is released, the script tag in the [package README](../lib/bpmn-plugin/README.md#with-script-tags) names a version that doesn't exist on npm.

## Decisions and rationale

| Decision | Reason | Class |
|---|---|---|
| The keyword moves on purpose, before a collision | A first-party diagram wins the id when both are installed | stated |
| Folding is requested upstream, not required for the first port | Keeping the block under `subprocess` free costs little now and avoids breaking files later | stated |
| Finding 2 is recorded here and not fixed | The request was to record findings. A fix changes a skill and needs its own test and review | stated |

## Actionable handoff

- **Current state:** commitments and defect recorded, and `strategy.md` corrected
- **Resume point:** the fix in Finding 2
- **Required context:** this document and `AGENTS.md`

| Action | Owner | Status | Dependencies | Evidence or acceptance condition |
|---|---|---|---|---|
| Quote values that don't start with a letter or underscore | unknown | ready | none | The five labels above read back as the text that went in |
| Repeat the publish dry run on the commit to be released | project owner | ready | none | The run names the release commit |
| Publish 0.3.0 | project owner | open | the dry run | npm lists 0.3.0 and the script tag loads |
| Choose the new keyword and id | project owner | open | none | Recorded in `app/docs/decisions.md` |
| Send the generator and checks upstream | project owner | blocked | the port starts | A link on #9252 |

## Reusable methods and assets

- **The files the proposal's author asked for exist.** [`random-diagram.ts`](../app/src/lib/__tests__/support/random-diagram.ts) builds a diagram from a seed. [`layout-checks.ts`](../app/src/lib/__tests__/support/layout-checks.ts) reports defects and flaws in a layout. [`bpmn-layout-invariants.test.ts`](../app/src/lib/__tests__/bpmn-layout-invariants.test.ts) runs both over 400 seeds. They read this plugin's own model and layout, so they need an adapter before they fit Mermaid's `validateLayout`.
- **Read an issue live before saying who commented.** A cached copy hid four comments, two of them from this project.
- **Open a passing publish run before calling it a release.** The workflow defaults to a dry run, and a dry run is green too.

## Open questions and limits

- No date is known for the Mermaid port, so there is none for the keyword move.
- Whether the maintainer prefers another way to settle the keyword is unanswered.
- Finding 2 was tested with five labels. Other YAML readers may treat more values as numbers or dates.

## Rehydration test

| Test | Result | Evidence or gap |
|---|---|---|
| A reader can explain the objective without the source platform | pass | Introduction |
| Decisions and consequential rationale are recoverable | pass | Decisions and rationale |
| Current state and next action are unambiguous | pass | Actionable handoff |
| Retained assets are available or missing assets are explicitly cataloged | pass | Both files are in this repository |
| No source account, thread, project, canvas, or connector is a runtime dependency | pass | Every claim points to this repository or a public page |

- **Overall source-independence result:** pass
- **Blocked capability, if any:** none

## Provenance and retention

- **Capture boundary:** one project thread, December 29 and 30, 2026, read whole
- **Completeness:** complete
- **Source time context:** December 29 and 30, 2026, America/Chicago
- **Retention decision:** public-safe
- **Source caveats:** the thread is private, so its results are restated here and checked against public sources
