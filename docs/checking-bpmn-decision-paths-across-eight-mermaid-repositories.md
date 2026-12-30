---
title: "Does a refused order reach shipping?"
primary_topic: "Checking BPMN decision paths across eight Mermaid repositories"
source_platform: "GitHub"
capture_mode: "export-excerpt"
completeness: "partial"
extraction_depth: "comprehensive"
requested_extraction_depth: "comprehensive"
source_title: "Eight Mermaid repository trees and the North purchase review"
source_date: "2026-12-29"
source_time_context: "America/Chicago"
source_locator: "https://github.com/OKHP3/mermaid-diagram-bpmn/tree/b840312f4aa3003703c1ddcff4eb4cd81114cce4"
retention_decision: "public-safe"
source_independence: "pass"
generated_at: "2026-12-30T05:16:27Z"
schema_version: "2.0"
artifact_type: thread-context-extract
---

# Does a refused order reach shipping?

## Introduction

Would you ship an order after refusing credit? In the [coffee roaster example](../app/examples/15-order-to-cash.mmd#L101-L106), swapping two labels does exactly that. The diagram still renders. Counting arrows still gives the right answer. Checking **which answer goes where** exposes the error.

The [runnable review](../app/scripts/check-process-meaning.mjs) pairs that counterexample with a [synthetic purchase request](north-purchase-review.mmd). Try it from the repository root with the Node and pnpm versions pinned here.

```sh
pnpm install --frozen-lockfile
pnpm --filter @okhp3/mermaid-diagram-bpmn run build
node app/scripts/check-process-meaning.mjs
```

A failed assertion stops the check. A separate `LIMIT` line reports a host behavior that matters to readers who need text first. See [Host results](#host-results) before choosing a loading strategy.

## Extraction profile

This is an engineering review of eight public Git trees, with a worked case and a replayable source check. It applies the comprehensive evidence, provenance and handoff rules of the [Skillz context extraction family](https://github.com/OKHP3/skillz/blob/11416c4355c2aaf77aa586fbbbdc8a5789c670ff/context-extraction/FAMILY.md) and [extraction contract](https://github.com/OKHP3/skillz/blob/11416c4355c2aaf77aa586fbbbdc8a5789c670ff/context-extraction/okhp3-thread-context-extraction/SKILL.md) 2.1.0. The generic writer supplies the front matter and section names. Its turn IDs below refer to repository inputs. No conversation transcript is included.

## Coverage accounting

The [coverage manifest](mermaid-source-coverage.json) accounts for **28,131 tracked paths and 470,363,812 bytes**. A program read the full payloads, decoded 27,560 UTF-8 texts (3,096,409 lines), checked three symlink blobs without following them and inspected 568 binary entries. It decoded 535 raster images and four audiovisual files, extracted text from eight PDFs and checked 11 containers, including the compressed results table. Eight font files and two binary fixtures received identity checks only. Detailed interpretation concentrated on the linked behavior, tests, examples and contradictions. The counts describe file coverage, not manual inspection of every line, image, page or frame.

The [earlier path ledger](https://github.com/OKHP3/first-diagram-is-a-liar/blob/afe09162005531a88b85c901b26b3184ca15b9cf/docs/mermaid-repository-review/coverage-ledgers.zip) supplies **28,104 unchanged entries**. The manifest records **27 additions or changes** by path, mode, bytes, Git blob and SHA-256. No baseline paths disappeared. First Diagram added its research companion and the follow-up review exercises (13 paths including its README). BPMN added the levels guide and changed 13 files after `1bec81c`. The other six pins held. See the [prior synthesis](https://github.com/OKHP3/first-diagram-is-a-liar/blob/afe09162005531a88b85c901b26b3184ca15b9cf/docs/mermaid-repository-review/mermaid-ecosystem-source-review-across-eight-repositories.md) for the wider component profiles.

The [follow-up exercise](https://github.com/OKHP3/first-diagram-is-a-liar/blob/1ebcc8f9d19edd43eff2715e995df942967cc5f4/docs/mermaid-repository-review/testing-mermaid-diagrams-against-claims-they-make.md) used Mermaid 13.0.0 and published BPMN 0.2.0. Recounting its [6,114 results](https://github.com/OKHP3/first-diagram-is-a-liar/blob/1ebcc8f9d19edd43eff2715e995df942967cc5f4/docs/mermaid-repository-review/diagram-results.tsv.gz) yields 5,305 accepted inputs including 1,310 with warnings, and 809 refusals. The set includes incomplete editor fixtures. Those results came from the recorded run. The executable case here uses the local 0.3.0 build for order-to-cash because its nested lanes exceed the published plugin's support.

## Source synopsis

A process owner supplies the rule, the process record names its outcomes, and a diagram selects a view. Styling and delivery can obscure a missing path. Each review therefore starts with a named decision and follows it through the model, the rendered output and the destination. Source code, a published package, a hosted editor and an article answer different questions. Preserve the version of each that supplied the evidence.

## Turn ledger

| ID | Public snapshot | Branch and commit | Paths | Role in this review |
| --- | --- | --- | ---: | --- |
| R1 | [OKHP3/mermaid-diagram-bpmn](https://github.com/OKHP3/mermaid-diagram-bpmn/tree/b840312f4aa3003703c1ddcff4eb4cd81114cce4) | main · `b840312f4` | 1,267 | Process model and consumer |
| R2 | [OKHP3/mermaid-theme-builder](https://github.com/OKHP3/mermaid-theme-builder/tree/5c262ebbaa9ee52aea6a97ddddd6be022ffe0d8a) | main · `5c262ebba` | 1,147 | Appearance and preservation |
| R3 | [OKHP3/first-diagram-is-a-liar](https://github.com/OKHP3/first-diagram-is-a-liar/tree/1ebcc8f9d19edd43eff2715e995df942967cc5f4) | main · `1ebcc8f9d` | 889 | Evidence from revision |
| R4 | [OKHP3/skillz](https://github.com/OKHP3/skillz/tree/11416c4355c2aaf77aa586fbbbdc8a5789c670ff) | main · `11416c435` | 4,948 | Distribution and ownership |
| R5 | [mermaid-js/mermaid](https://github.com/mermaid-js/mermaid/tree/8816152368322bfe6c617ceeafe4269b9c83e7ee) | develop · `881615236` | 17,427 | Host registration and output |
| R6 | [mermaid-js/mermaid-live-editor](https://github.com/mermaid-js/mermaid-live-editor/tree/62b0086b2498c698fd4f88499d08df190e503222) | develop · `62b0086b2` | 248 | Editor state and sharing |
| R7 | [mermaid-js/mermaid-bot](https://github.com/mermaid-js/mermaid-bot/tree/1bd73755119d66fb5a3393aff949b796d6241038) | main · `1bd737551` | 20 | Contribution events |
| R8 | [mermaid-js/zenuml-core](https://github.com/mermaid-js/zenuml-core/tree/14fce97e267a3e2e6b5c51949f0f85b35ed1bbe2) | main · `14fce97e2` | 2,185 | Parser recovery |

## Content element ledger

| ID | Source evidence | Finding and disposition |
| --- | --- | --- |
| E1 | R3 [V1](https://github.com/OKHP3/first-diagram-is-a-liar/blob/afe09162005531a88b85c901b26b3184ca15b9cf/archive/diagramming-shootout/diagrams/v1/etch-ai-sketch-using-a-council-to-design-at-velocity-claude-v1.mmd#L39-L42) and [V2](https://github.com/OKHP3/first-diagram-is-a-liar/blob/afe09162005531a88b85c901b26b3184ca15b9cf/archive/diagramming-shootout/diagrams/v2/etch-ai-sketch-using-a-council-to-design-at-velocity-claude-v2.mmd#L87-L100) | The revision keeps E back to C but drops D to E. Preserve the original pair. Reuse the failure as an edge-removal test. |
| E2 | R1 [North record](../skills/okhp3-process-version-comparison/assets/fixtures/north.yaml) and [purchase order](../app/examples/08-purchase-order-approval.mmd), R4 [analyst flowchart](https://github.com/OKHP3/skillz/blob/11416c4355c2aaf77aa586fbbbdc8a5789c670ff/mermaid/okhp3-mermaid-bpmn/references/process-examples/purchase-approval-analyst-v1.mmd#L9-L28) | Resubmission, terminal rejection and correction are distinct outcomes. Keep the three variants separate. |
| E3 | R1 [levels guide](guide/levels.md#L28-L45), [order source](../app/examples/15-order-to-cash.mmd#L54-L106) and [exchange test](../app/src/lib/__tests__/bpmn-exchange.test.ts#L106-L114) | Follow the overview into the decision. Inspect conversion losses before relying on names or process boundaries. |
| E4 | R2 [theme guard](https://github.com/OKHP3/mermaid-theme-builder/blob/5c262ebbaa9ee52aea6a97ddddd6be022ffe0d8a/src/lib/document-themes.ts#L158-L164) and [tests](https://github.com/OKHP3/mermaid-theme-builder/blob/5c262ebbaa9ee52aea6a97ddddd6be022ffe0d8a/src/__tests__/document-themes.test.ts#L177-L207), R4 [drawing skill](https://github.com/OKHP3/skillz/blob/11416c4355c2aaf77aa586fbbbdc8a5789c670ff/mermaid/okhp3-mermaid-bpmn/SKILL.md#L39-L54) | Preserve native source where the theming operation is unsupported. Label a flowchart fallback explicitly. |
| E5 | R5 [preparation](https://github.com/mermaid-js/mermaid/blob/8816152368322bfe6c617ceeafe4269b9c83e7ee/packages/mermaid-base/src/prepare.ts#L57-L68), [registry](https://github.com/mermaid-js/mermaid/blob/8816152368322bfe6c617ceeafe4269b9c83e7ee/packages/mermaid-base/src/registry.ts#L643-L652) and R1 [lazy entry](../lib/bpmn-plugin/src/lazy.ts) | Format checks precede loading. Record cold and warm results separately. |
| E6 | R6 [sharing codec](https://github.com/mermaid-js/mermaid-live-editor/blob/62b0086b2498c698fd4f88499d08df190e503222/src/lib/util/serde.ts#L19-L64), [source highlighting test](https://github.com/mermaid-js/mermaid-live-editor/blob/62b0086b2498c698fd4f88499d08df190e503222/tests/sourceLink.spec.ts#L116-L160), R1 [URL format](../app/src/lib/url-share.ts#L4-L25) | Keep links native to their editor. A shared URL carries source and does not install a plugin. |
| E7 | R7 [handler](https://github.com/mermaid-js/mermaid-bot/blob/1bd73755119d66fb5a3393aff949b796d6241038/src/index.ts#L5-L29) and [event fixture](https://github.com/mermaid-js/mermaid-bot/blob/1bd73755119d66fb5a3393aff949b796d6241038/test/index.test.ts#L37-L58) | The handler listens for a closed pull request. The test exercises an issue event. Keep closure, merge and publication as separate facts. |
| E8 | R8 [parser](https://github.com/mermaid-js/zenuml-core/blob/14fce97e267a3e2e6b5c51949f0f85b35ed1bbe2/src/parser/index.ts#L254-L280) and [validation tests](https://github.com/mermaid-js/zenuml-core/blob/14fce97e267a3e2e6b5c51949f0f85b35ed1bbe2/src/parser/validate.spec.ts#L14-L52), R5 [ZenUML comparison](https://github.com/mermaid-js/mermaid/blob/8816152368322bfe6c617ceeafe4269b9c83e7ee/packages/diagram-zenuml/src/parser/core-oracle.spec.ts) | Reuse the recovery test pattern. A recovered syntax tree cannot establish validity. Mermaid's own implementation and standalone ZenUML remain separate. |
| E9 | R1 [skill ownership](skill-ownership.md), R2 and R4 package directories | Compare every relative path, mode and file hash before relying on a distributed skill. The manifest lists differences for all 29 package comparisons. |

## Normalization exceptions

The fixtures reuse names such as `g1`. Identify a node by record, revision and ID. A revision of a different process can have the same ID. The First Diagram experiments have 15 submissions and 18 slides including framing material. Preserve separate comparison conditions for the core group, exhibition, specialty and attempted entries. Replit's later participation cannot establish a head-to-head ranking. See the [count reconciliation](https://github.com/OKHP3/first-diagram-is-a-liar/blob/afe09162005531a88b85c901b26b3184ca15b9cf/docs/diagram-count-reconciliation-2026-08-27.md) and [brief](https://github.com/OKHP3/first-diagram-is-a-liar/blob/afe09162005531a88b85c901b26b3184ca15b9cf/archive/diagramming-shootout/council-brief.md).

## Value inventory

### Three ways a purchase can come back

| Record | Decision | Where the negative answer goes | What a reviewer must be able to say |
| --- | --- | --- | --- |
| North, `proc-purchase-review` 1.0 | `dec-003` | Return to `act-001`, then review again at `act-003` | The requester resubmits. Approval leads to notice at `act-009`. |
| Purchase order, example 08 | `g1` | Send a rejection notice at `t4`, then end at `e2` | The current request ends. There is no correction loop. |
| Skillz analyst flowchart | `g1` | Correct at `t5`, then return to `t2` | The reviewer sees the corrected request. A separate budget decision can refuse it. |

The North diagram selects the activity sequence, responsible lanes and decision outcomes. It leaves the budget criterion, missing quote, second sign-off and two-business-day target in the Process Narrative Specification (PNS). The diagram alone cannot establish those controls. The amount threshold and timer in the Skillz example belong to that example alone.

### Host results

The checked source is **0.3.0** at R1. The [published package](https://registry.npmjs.org/@okhp3%2Fmermaid-diagram-bpmn/0.2.0) and [GitHub release](https://github.com/OKHP3/mermaid-diagram-bpmn/releases/tag/v0.2.0) were **0.2.0** on December 29, 2026, Central time. The local build and installed 0.2.0 were exercised with Mermaid 13.0.0. The R5 development branch supplies code evidence for the loading order. It was not the installed runtime.

| Fresh host | First request | Observed result |
| --- | --- | --- |
| Eager plugin | ASCII | Text available immediately. |
| Lazy entry | ASCII | Type detected as `BPMNDiagram`, but `supportsFormat` returns false. Rendering reports `UNSUPPORTED_FORMAT`. |
| Same lazy host | SVG, then ASCII | Both succeed. The case compares them with eager output on the local build. |

For a text-first reader, register `bpmnPlugin` eagerly. The [full plugin](../app/src/lib/bpmn-plugin.ts#L333-L350) declares both formats. Its small lazy descriptor omits the list. Manifest-based loading is a separate route. A future change could advertise both formats in the descriptor and its public types, then require a successful first ASCII render in the packed consumer. This review leaves runtime behavior unchanged.

### Package distribution

Of the 15 core and two reverse-direction packages owned by BPMN, **nine match and eight differ** in Skillz. For example, compare [the local gap analysis](../skills/okhp3-process-gap-exception-analysis/SKILL.md) with [the distributed copy](https://github.com/OKHP3/skillz/blob/11416c4355c2aaf77aa586fbbbdc8a5789c670ff/process-capture/okhp3-process-gap-exception-analysis/SKILL.md). Version 0.3.0 alone misses a difference in how disputed evidence is handled. All eight Theme Builder-owned packages match. The Skillz-owned governance copy differs. Recurring task capture matches. Skill promotion differs from its owner under `universal/`. Process version comparison has no required distribution copy. These are review results, with no automatic synchronization.

## Decisions and rationale

- Check the labels **and their targets**. In the credit case, `c5` refusal reaches `c7`. At the parent level, `o2` refusal reaches `o4` and approval reaches `ship`. The overview only shows the usual path. Do not infer approval by following its arrows.
- Keep the source after a failed edit. The case locates a misspelled task, restores it under the same render ID and compares the corrected SVG with a fresh render. On import, check the [loss report](../app/src/lib/exchange/import.ts#L1404-L1415) for `processes-together` and `process-name`. Two unpooled processes can become one view. XML exchange remains a skill operation.
- Verify the destination independently. The BPMN workbench uses a versioned source parameter plus view controls. Live Editor serializes its own state. Test a round trip in each and inspect the actual rendered result before sharing. Keep private source out of public links.

## Actionable handoff

Run the three commands above. If a decision check fails, inspect the relevant PNS outcome and source arrow together. Confirm the rule with its owner before changing the expected target. For a new host, record the exact host and plugin versions, initial loading method, first requested format, result after repair and exported output. Ask a reader where the request goes after refusal and who acts next. A machine pass leaves that reader check open.

## Reusable methods and assets

- [Executable review](../app/scripts/check-process-meaning.mjs) and [North diagram](north-purchase-review.mmd). The example uses only synthetic records. The two broken order variants exist in memory during the check.
- [Input manifest](mermaid-source-coverage.json) and [verification utility](../scripts/verify-mermaid-sources.py). From the repository root, pass one local Git object store or checkout for each pin. The utility reads Git objects, ignores working files and needs no network when the objects are present.

```sh
python scripts/verify-mermaid-sources.py OKHP3/mermaid-diagram-bpmn=. OKHP3/mermaid-theme-builder=../mermaid-theme-builder OKHP3/first-diagram-is-a-liar=../first-diagram-is-a-liar OKHP3/skillz=../skillz mermaid-js/mermaid=../mermaid mermaid-js/mermaid-live-editor=../mermaid-live-editor mermaid-js/mermaid-bot=../mermaid-bot mermaid-js/zenuml-core=../zenuml-core
```

## Open questions and limits

No live editor deployment, upstream acceptance, external adoption, human comprehension or visual accessibility is certified here. The suite verifies specific process statements, SVG labels, text routes and navigation references. It cannot judge every business rule or prove a complete BPMN implementation. The project models a documented BPMN 2.0 descriptive subset.

## Rehydration test

A reviewer can retrieve the inputs by commit, validate the PNS, trace the return loop, run the two faulty variants and identify when lazy ASCII fails. A matching ledger establishes source identity. It cannot substitute for the business owner's decision or a reader's answer.

## Provenance and retention

The default trees are the capture boundary. Earlier commits, other branches, issues, untracked files and external project workspaces are outside that boundary. The coverage digest hashes UTF-8 records in recursive Git tree order, each formed from mode, tab, path, tab, lowercase SHA-256 and LF. Signal counts are keyword hits by path for triage. They are not feature scores. The manifest plus the baseline ledgers reconstruct the inventory. Original sources and their licenses stay with their repositories.
