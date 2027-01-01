---
title: "The merge that outran the release"
primary_topic: "Checks that caught defects in the Mermaid 13 rebuild and release"
source_platform: "Claude"
capture_mode: "export-excerpt"
completeness: "partial"
extraction_depth: "comprehensive"
requested_extraction_depth: "comprehensive"
source_title: "BPMN for Mermaid 13 upgrade conversation"
source_date: "2026-12-30"
source_time_context: "December 23 to 30, 2026, America/Chicago"
source_locator: "not supplied"
retention_decision: "public-safe"
source_independence: "pass"
generated_at: "2026-12-30T06:20:39Z"
schema_version: "2.0"
artifact_type: thread-context-extract
---

# The merge that outran the release

## Introduction

On December 24, 2026, the pull request that announced version 0.2.0 said in its first line to merge it only after the package was on npm. It was marked ready at 19:45:36 UTC and merged 17 seconds later. The package arrived three days after that. The rebuild behind that release had 1,673 passing tests, and none of them could have caught this. This extract looks at what each check in the rebuild did catch, what got past it, and which release steps are still open.

It covers one conversation and leaves out what the repository already records. Two companions hold the rest: [Two defaults, one survivor](bpmn-engine-skill-defects-found-by-reading-eight-mermaid-repositories.md) reads the code, and [The claim that outlived its correction](project-decisions-stale-claims-found-in-bpmn-mermaid-conversations.md) reads the project's other conversations.

## Update, January 1, 2027

The findings below are the record of December 30. This is what has happened to the open steps since.

| Step | State |
|---|---|
| Check the version named on the pages against npm | Done in [#245](https://github.com/OKHP3/mermaid-diagram-bpmn/pull/245) |
| Bring the interface rules of both sites back together | Done in [#244](https://github.com/OKHP3/mermaid-diagram-bpmn/pull/244), which gives both sites one source, and [#249](https://github.com/OKHP3/mermaid-diagram-bpmn/pull/249), which removes the local differences |
| Home page wording | Done |
| Repeat the count of skill files | Done with a new, pinned list: [How often public agent skills draw a process](public-skill-count.md) |
| Note on recurring task capture | Done in [#230](https://github.com/OKHP3/mermaid-diagram-bpmn/pull/230) |
| Move Replit off Nix channel `stable-25_05` | Blocked. See [Vendor maintenance](vendor-maintenance.md#replits-nix-channel) |
| Require CI on `main` | Decided: yes. CI is ready for it. The rule is a repository setting, and it was not on yet on January 1: [Merging into `main`](../CONTRIBUTING.md#merging-into-main) |
| Deprecate old versions on npm | Done. npm shows the notice on 0.1.0 and 0.1.1 |

## Extraction profile

- **Requested depth:** context and content extraction of the whole conversation
- **Selected depth:** comprehensive
- **Selection basis:** the request asked for findings and new material to be landed here
- **Profile changes:** none
- **Focus areas:** verification methods, release order and unfinished steps
- **Must preserve:** which numbers were checked again and which rest on the session's own report
- **Safe exclusions:** account and device details, private pages, and work in other repositories
- **Coverage rule:** every visible message was read; tool results and intermediate files did not survive the move to a new workspace
- **Not carried forward:** anything already in [the decision log](../app/docs/decisions.md), [the strategy](strategy.md), [the coverage page](../app/docs/conformance.md), the changelog or the two companions
- **Source-independence test:** pass

## Coverage accounting

| Material class | Assessed | Disposition |
|---|---|---|
| Visible messages, December 23 to 30 | all | compress into five turn groups |
| The two reports the conversation produced | both, whole | retain only what the repository lacks |
| Research and status notes | two whole, one in part, one left to the earlier extraction | compress; mostly recorded already |
| Tool results and scratch files | not available | flag as missing |

## Source synopsis

The conversation began with a request to catch up with Mermaid 13 and measure the project against its original goals. The version turned out to be current already. The faults were elsewhere: lines dropped in silence, connectors through shapes and wrong symbols. The engine was rebuilt, reviewed and merged as [#132](https://github.com/OKHP3/mermaid-diagram-bpmn/pull/132). Research into Mermaid, BPMN and agent skills followed, then a decision on how four repositories share skills, then the release. Other agent sessions worked in the same repositories throughout.

## Turn ledger

| Turn | Role | Role confidence | Boundary evidence | Content elements | Summary |
|---|---|---|---|---|---|
| T001 | mixed | high | First request, December 23 | E001, E002 | Audit and engine rebuild |
| T002 | mixed | high | Research request, December 24 | E003 | Reading on Mermaid, BPMN and skills |
| T003 | mixed | high | Repository question, December 24 | E004 | Four repositories, one owner for each skill |
| T004 | mixed | high | Request to land everything, December 24 | E005 | Merges, and pages that ran ahead of npm |
| T005 | user | high | Request of December 30 | none | This extraction |

## Content element ledger

| Element | Turn | Type | Owner | Fidelity | Source locator | Destination reference | Catalog action |
|---|---|---|---|---|---|---|---|
| E001 | T001 | text | assistant | text-extracted | Progress messages; [#132](https://github.com/OKHP3/mermaid-diagram-bpmn/pull/132) | Finding 2 | retain |
| E002 | T001 | document | assistant | text-extracted | Release report, private | Finding 3 | retain |
| E003 | T002 | document | assistant | text-extracted | Research brief, private | Finding 4 | retain |
| E004 | T003 | text | assistant | text-extracted | [DEC-032](../app/docs/decisions.md) | Finding 5 | compress |
| E005 | T004 | text | assistant | text-extracted | [#141](https://github.com/OKHP3/mermaid-diagram-bpmn/pull/141) and the npm registry | Finding 1 | retain |

## Normalization exceptions

- Assistant messages from one turn arrived joined together. Their order is clear, their exact times are not.
- The conversation gives several test totals because the suite grew while it ran. The merged pull request gives 1,673, which is the number used here.

## Value inventory

| Finding | Extracted value | Claim class | Source support |
|---|---|---|---|
| 1 | A written warning and draft status didn't hold a merge back | stated | Pull request timeline and npm registry, read December 30 |
| 2 | Each kind of check caught a fault the others had passed | stated | Session report; two rows are also in the repository |
| 3 | Four follow-ups to the release are still open | stated | Checked on December 30 |
| 4 | A count of public skill files that supports the project's position | unresolved | Session report only; the list of sources is lost |
| 5 | One ownership note is out of date | stated | Mirror check, run December 30 |

### Finding 1: the merge that outran the release

| Time, UTC | Event |
|---|---|
| December 24, 19:45:36 | [#141](https://github.com/OKHP3/mermaid-diagram-bpmn/pull/141), "After the release: say that 0.2.0 is on npm", is marked ready |
| December 24, 19:45:53 | It is merged |
| December 27, 22:10:40 | Version 0.2.0 reaches npm |

For 74 hours the README on `main` said that 0.2.0 was on npm, and it wasn't. Three safeguards were in place, and all three were only words: draft status, a first line in bold that said to wait, and step 8 of the [release checklist](../app/docs/release-checklist.md), which puts publishing before the pages. The matching change to the project's website carried a warning comment and was merged the same afternoon.

The conversation can't say who pressed the button. Several sessions share one GitHub login, so the record shows the owner's name either way.

A new check alone wouldn't have helped, because 17 seconds is less than a CI run takes. On December 30, `main` has no branch protection and no rulesets, so nothing makes a merge wait for CI.

**Proposed, not done:** a check that asks the npm registry whether the version named on the pages exists, and a rule on `main` that requires CI to pass. Either one without the other leaves the gap open.

### Finding 2: which check caught what

The rebuild used many kinds of checks. The useful part is what each one found after the ones before it had passed.

| Check | What it caught | What had already passed |
|---|---|---|
| Install the published package beside the new Mermaid | 0.1.1 installs without a warning, then every diagram fails | The repository's own tests, which ran the source |
| Look at the project's own examples | Lines through boxes and cut-off labels | 973 tests, some of which pinned those positions |
| Draw random diagrams | Slanted return lines and connectors on top of each other, in 44% of dense diagrams at first | All ten examples |
| Damage real files at random | Crashes, one of them from a stray carriage return inside a line | The parser's written cases |
| Use diagrams other people drew | Five defects, such as a message that wasn't drawn at all ([DEC-031](../app/docs/decisions.md)) | 1,556 tests and 54,000 random diagrams |
| Run every CI step locally, in order | Six steps that would have failed, three of them bookkeeping | The test suite alone |
| Ask reviewers who hadn't written the code | Request and reply messages that covered each other | Everything above except the outside models |

The pattern is that a check finds what its author didn't imagine only when someone or something else supplies the input. Random input, damaged input, strangers' models and fresh reviewers all did. More tests by the same author mostly didn't.

### Finding 3: release steps still open

| Step | State on December 30 |
|---|---|
| Deprecate versions before 0.2.0 on npm, step 7 of the checklist | Not done. Neither 0.1.0 nor 0.1.1 carries a notice, and 0.1.1 still declares `mermaid >=10.0.0`, which admits Mermaid 13 |
| Move Replit off Nix channel `stable-25_05` | Not done. [`.replit`](../.replit) still names it, and [NixOS 25.05 stopped getting security updates after December 31, 2025](https://nixos.org/blog/announcements/2025/nixos-2511/). [Vendor maintenance](vendor-maintenance.md) lists the channel without saying so |
| Bring the interface rules of this site and Theme Builder back together | Open. The [UI contract](../app/docs/okh-forge-ui-contract.md) lists the differences |
| Say "Write your process as plain text and get a diagram" on the home page | Proposed. The page still says "Author process diagrams in a readable DSL" |

Whether the old `NPM_TOKEN` secret was deleted couldn't be checked from here.

The npm step matters less than it did, because a plain install now gets 0.2.0. It still helps anyone whose lockfile holds 0.1.1.

### Finding 4: a count worth repeating, not quoting

The research counted 11,759 distinct skill files in 26 public repositories, leaving out this project's own. It reported that 79% had numbered steps, 40 held a Mermaid diagram, 19 named BPMN and none did both.

If it holds, it is the best evidence for the position in [the strategy](strategy.md): people write procedures for agents all the time and almost never draw them. The list of repositories and the counting script weren't kept, so nobody can repeat it. **Don't publish these numbers** until a script in this repository reproduces them.

The same research found no measurement of whether a process diagram makes an agent work better. **That was wrong** (corrected January 1, 2027).
[FlowBench](https://arxiv.org/abs/2406.14884) measured it in 2024 for Mermaid flowcharts: turn by turn, a better choice of tools than text or code, and no clear gain in finished tasks.
It didn't test who does each step, and it had no BPMN. [Our own benchmark](../benchmarks/process-following/results.md) did that and found no reliable difference.

### Finding 5: an ownership note that no longer holds

[Skill ownership](skill-ownership.md) says to reconcile extra files in `okhp3-recurring-task-capture` before replacing either copy. Against [Skillz at `08fdfb4`](https://github.com/OKHP3/skillz/tree/08fdfb4a7841b9184ffb6116026cbec742593fda), `check:skill-mirror` now reports that package as in sync. Of 20 packages, ten match, eight differ and two aren't mirrored, the same totals as the review of December 29.

## Decisions and rationale

| Decision | Reason | Class |
|---|---|---|
| Rebuild the engine, not just move to Mermaid 13 | The version was already current. The faults were in the parser, layout and symbols | stated |
| Fold a competing layout ([#126](https://github.com/OKHP3/mermaid-diagram-bpmn/pull/126)) into the rebuild | Both were drawn on the same ten diagrams and were about equal. The other branch had text output, so that idea was kept | stated |
| Draft comments for other projects, and post only after approval | They appear under the owner's name in other people's spaces | stated |

## Actionable handoff

- **Current state:** findings recorded. No code, page or setting was changed
- **Resume point:** the npm deprecation notice, which takes one command
- **Required context:** this document, `AGENTS.md` and the release checklist

| Action | Owner | Status | Dependencies | Evidence or acceptance condition |
|---|---|---|---|---|
| Run the `npm deprecate` command in step 7 of the checklist | project owner | ready | npm login | `npm view @okhp3/mermaid-diagram-bpmn@0.1.1 deprecated` prints the notice |
| Require CI on `main` | project owner | proposed | a choice about how sessions merge | A merge attempt before CI finishes is refused |
| Check the version named on the pages against npm | unknown | proposed | the rule above | The check fails on a version that npm doesn't have |
| Change the Nix channel and start the app once | project owner | ready | the newest channel Replit offers | The app starts and `technology:check` agrees |
| Repeat the count of skill files with a script | unknown | proposed | a chosen list of repositories | Two runs give the same totals |
| Update the note on recurring task capture | unknown | ready | none | The page matches the mirror check |

## Reusable methods and assets

- **Test the published package, not only the source.** Install it in an empty folder beside the newest host.
- **Distrust a perfect score.** When the group check found no faults, the next step was to count how many groups it had seen. It was 1,091, so the result stood.
- **Sort failures before fixing them.** After the rebuild, 51 of 973 tests failed. Most pinned the old drawing. Two looked like behavior, and those were read first.
- **Measure the noise of your tool.** Before trusting local screenshots, build a version that CI already accepted and compare it with the accepted pictures. Here 3 of 23 differed slightly with no change in the code.
- **Suspect the tool as well as the code.** A dark mode fault turned out to be partly a screenshot tool that painted a dark page without telling the browser it preferred dark.
- **Show that a new test fails on the old code.** Otherwise it may prove nothing.
- **Compare rival branches on the same inputs.** It settles which to keep, and shows what the other one does better.

## Open questions and limits

- Finding 2 rests on the session's own account, apart from the outside models and the npm failure, which the repository also records.
- Counts of random diagrams differ between sources, 54,000 before the merge and 60,000 in it. The later figure is the one in the merged pull request.
- Browsers on Windows and macOS weren't tested in this work, and no BPMN practitioner has reviewed the notation.

## Rehydration test

| Test | Result | Evidence or gap |
|---|---|---|
| A reader can explain the objective without the source platform | pass | Introduction and synopsis |
| Decisions and consequential rationale are recoverable | pass | Decisions and rationale |
| Current state and next action are unambiguous | pass | Actionable handoff |
| Retained assets are available or missing assets are explicitly cataloged | pass | The lost counting script is named in Finding 4 |
| No source account, thread, project, canvas, or connector is a runtime dependency | pass | Every open action points to this repository or a public service |

- **Overall source-independence result:** pass
- **Blocked capability, if any:** repeating the count in Finding 4

## Provenance and retention

- **Capture boundary:** one conversation, its two reports and its notes, as of December 30, 2026
- **Completeness:** partial, because tool results didn't survive
- **Source time context:** December 23 to 30, 2026
- **Retention decision:** public-safe
- **Source caveats:** the originals are private and aren't linked. Times come from GitHub and npm
