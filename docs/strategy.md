# BPMN for Mermaid — Strategy

This document is the canonical strategy record for the project. It replaces any external planning documents as the source of truth for positioning, thesis, and engagement decisions.

---

## Thesis

Mermaid ships no BPMN diagram type (checked 2026-12-23). People who document processes next to their code either draw them in a graphical tool, write BPMN XML, or bend a flowchart into something that looks like BPMN. A readable `process-map` diagram type covers what a process description needs without any knowledge of BPMN's execution model.

The diagram is the smaller half of the problem. Somebody has to find out what the process is before anyone can draw it. The BP-SKILL suite is for that half, and it is where this project has most to add.

---

## Where Mermaid, BPMN and agent skills meet (2026-12-23)

A written procedure for an agent and a business process have the same parts: steps, an order, decisions, exceptions, and somebody who acts. Three layers describe them, and each has its own job:

| Layer | Says | Written as |
|---|---|---|
| Process | Who acts, when, what waits for a person, what happens when it goes wrong | `process-map` |
| Skill | How one step is done | `SKILL.md` and its files |
| Run | What a machine does right now | An engine, a script, or Mermaid's `agentflow` |

BPMN has a sign for the seam between the first two: the plus on an activity means "the steps are somewhere else". A skill's reference file is that somewhere else. `check-skill-map.mjs` in `okhp3-visual-process-modeling` checks that the two agree.

| Neighbor | Mermaid | BPMN | Skills |
|---|---|---|---|
| Mermaid `agentflow` (since 12.0) and Mermaid Flow | Yes | No. Five shapes of its own, no people, roles or messages | Reads a skill file as input |
| [#9252](https://github.com/mermaid-js/mermaid/issues/9252), a first-party `bpmn-beta` | Yes | Planned. No marker for loops or repeated work | No |
| [`mermaid-bpmn`](https://github.com/derari/mermaid-bpmn) by Arian Treffer | Yes, on Mermaid 11 | Yes, with BPMN XML in and out | No |
| [`bpmn-skill`](https://github.com/rwspatin/bpmn-skill) by rwspatin | A Mermaid-like language | Yes, with XML out | One skill, which reads processes out of code |
| [`tok`](https://github.com/tok-lang-bpm/tok) by Marek Deja | No | Yes, in full, with XML and DMN | Two skills |
| [Camunda skills](https://github.com/camunda/skills) | No | Yes, executable XML | Yes, for building on Camunda |
| [Dataverse business skills](https://learn.microsoft.com/power-apps/maker/data-platform/data-platform-business-skill-overview) by Microsoft (read 2026-12-30) | No | No | Written process instructions that agents find and follow. No diagram |
| This project | Yes | A documented descriptive subset | From the first interview to the published page |

**How rare it is:** of 8,739 skill files in 50 popular repositories, 80% contain numbered steps, 30 draw a Mermaid diagram, five name BPMN and none do both. See [the count](public-skill-count.md).

**Does a diagram help an agent?** Partly known. [FlowBench](https://arxiv.org/abs/2406.14884) (2024) saw a better choice of tools, turn by turn,
with Mermaid flowcharts than with text, and no clear gain in finished tasks. [Our test](../benchmarks/process-following/results.md) (January 2027)
found no reliable difference between steps, `process-map`, a flowchart, and steps with the map, when a model only has to follow a process. When it has to act,
[there was no reliable difference either](../benchmarks/process-acting/results.md). As a hint, a small model got the order right most often with the steps and the map together, and least often with
the map alone, and it did other roles' work in every form. A larger one had every path right with the steps and with the map, and wrong roles in one case.
So don't claim that a diagram makes an agent work better. The case for it is that people can read it and correct it, and that the steps can be written from it.

**What nobody else in this list does:** start with the people who do the work, and end with a diagram and a document that can be checked against each other.

**What would change this plan:** Mermaid ships its own BPMN diagram. This plugin gave up the `bpmn-beta` keyword for that in 0.4.0. The method and the skills stay.
An hourly check looks for it on npm, in releases and in previews, and opens an issue that lists what to do. Run it by hand with `pnpm run vendor:bpmn-alarm`.

---

## Strategic positioning

### What this project is not

- It is not a full BPMN 2.0 implementation. Execution semantics and BPMN choreography are out of scope. The plugin has no XML, and a skill converts `.bpmn` files.
- It is not a replacement for bpmn.io. It targets plain-text workflow documentation, not graphical modeling.
- It is not a fork of or competitor to Mermaid. It is a plugin that extends Mermaid.

### What this project is

- A Mermaid-native DSL (`process-map`) that is readable as plain text and renderable as SVG
- A reference implementation (parser + renderer + layout) built as a Mermaid external diagram plugin
- A 15-skill BP-SKILL agent suite (with five supplemental skills) that packages the full business process documentation lifecycle as portable SKILL.md files
- A plugin of its own, which reaches 1.0 with a frozen syntax and a stable npm release, whatever Mermaid decides about a core diagram (DEC-041)

---

## OKHP³ Visual Language Stack

BPMN for Mermaid is one component of the OKHP³ Visual Language Stack. The [family map](https://github.com/OKHP3/refoldec/blob/main/ECOSYSTEM.md#the-family-map) in the ReFolDec repository shows every project and what it owns. This section covers only where this project's job stops and the next one's starts.

### Role of BPMN for Mermaid in the stack

BPMN for Mermaid is the **process-structure and notation layer**. It formalizes process intent — captured through conversation, analysis, or AI elicitation — into a text-first, Git-native, Mermaid-compatible model. It does not own:

- Style decisions, color palettes, or renderer visual profiles (Mermaid Theme Builder)
- Executable agent instruction sets or reusable workflow prompts (skillz / BP-SKILL)
- The public narrative, routing, or cross-project story (OverKill Hill)

### Relationship to ReFolDec

ReFolDec is the recursive folding/unfolding transformation grammar that underpins the OKHP³ stack. BPMN for Mermaid is a concrete instance of this theory: process ideas are *folded* into structured `process-map` notation and *unfolded* into diagrams, documentation, and downstream artifacts. The DSL keyword, the `BpmnDb` data model, and the layout/renderer pipeline are all expressions of a fold-then-unfold transformation.

### Relationship to Mermaid Theme Builder

Mermaid Theme Builder handles the visual-governance contract that BPMN for Mermaid produces diagrams for. Responsibilities are strictly separated:

| This project | Mermaid Theme Builder |
|---|---|
| Process semantics — what the diagram means | Visual governance — how the diagram looks |
| BPMN notation correctness | Renderer profile, palette, and style tokens |
| `process-map` DSL and `BpmnDb` data model | Semantic color contracts and theme variables |
| Diagram structure output | Style-preserving update, syntax repair, export |

### Relationship to skillz / BP-SKILL

BP-SKILL is the skillz layer for this stack: 15 portable SKILL.md agent workflows covering the full business process documentation lifecycle. The skills do the human-in-the-loop work — elicitation, narrative authoring, gap analysis, governance, publication — and produce `PNS.md` (Process Narrative Specification) as the central handoff. `okhp3-visual-process-modeling` (skill 06) is the bridge that converts a completed PNS into `process-map` syntax.

### PathScrib-R / Flowpilot Scribbler lineage

Earlier experiments under the names PathScrib-R, Path Scribbler, and Flowpilot Scribbler explored conversational process discovery and Mermaid diagram generation. These custom declarative-agent-like instruction sets informed the process-to-Mermaid workflow that BPMN for Mermaid formalizes. Their public story lives on OverKill Hill; this repository contains only the formalized result.

### Process lifecycle

The end-to-end flow the stack is designed to support:

```text
1. Raw process idea
2. Guided capture (skillz elicitation)
3. Process narrative (PNS.md)
4. Structured model (BpmnDb)
5. process-map syntax
6. Mermaid diagram (SVG output)
7. Visual governance (Mermaid Theme Builder styling)
8. Publication and documentation (skillz packaging)
```

Each step is owned by a distinct layer. BPMN for Mermaid owns steps 4–6.

---

## Related Mermaid upstream issues

| Issue | Title | Relevance |
|---|---|---|
| [#7699](https://github.com/mermaid-js/mermaid/issues/7699) | BPMN support (Andreas Emrich, DFKI, 2026-05-02) | Primary upstream reference. Proposes a metadata-heavy DSL. Our `process-map` is a deliberately readable alternative. |
| [#2623](https://github.com/mermaid-js/mermaid/issues/2623) | BPMN diagram type request | Earlier community request; useful as evidence of demand. |
| [#660](https://github.com/mermaid-js/mermaid/issues/660) | BPMN 2.0 diagram | The first detailed request, from 2018-05-08. Closed. |

### What #9252 means (updated 2027-01-01)

- [#9252](https://github.com/mermaid-js/mermaid/issues/9252) proposes a first-party `@mermaid-js/diagram-bpmn` with the `bpmn-beta` keyword and an indentation syntax. Filip Sajdak opened it on 2026-11-12. No one is assigned, and no maintainer had confirmed the proposed answers on 2027-01-01.
- If it ships, the first-party package takes the `bpmn-beta` id. This plugin moved to `process-map` before that, in 0.4.0 (DEC-039), and the issue says so. The move was [promised on the issue](https://github.com/mermaid-js/mermaid/issues/9252#issuecomment-8021898901) on 2026-12-24. The proposal's author has since agreed, unless the maintainer prefers another way. [A test](../app/src/lib/__tests__/bpmn-beside-mermaid.test.ts) registers this plugin beside a stand-in for Mermaid's diagram, and fails once this project moves to a Mermaid that has its own, so that the real one can take its place.
- The author asked for this project's diagram generator and layout checks when the port starts, and will use the vendor onboarding example as a fixture. [The commitments record](mermaid-bpmn-upstream-commitments-labels-that-turn-into-numbers.md) lists who owes what. Both are ready to copy in [`app/src/lib/__tests__/upstream/`](../app/src/lib/__tests__/upstream/README.md).
- A contributor, akdkara, has a running version in the syntax of the proposal, with a layout of its own. Its author and Filip Sajdak agreed to build on it together. They open no pull request until a maintainer says whether the layout has to use the swimlane engine.
- The parser reads both spellings, so diagrams do not need a rewrite (DEC-027).
- Offering this work upstream is not decided.
- Status elsewhere: #8160 closed on 2026-12-12; #8166, #7699 and #2623 are open.

### Engagement strategy for Issue #7699

Andreas Emrich's proposal (issue #7699) uses a metadata-heavy DSL with type annotations on every node. Our `process-map` takes the opposite position: readability first, with type inferred from context where possible.

Engagement approach:
1. Do not publish a competing proposal before demonstrating a working prototype
2. Share the prototype link on issue #7699 once the external diagram plugin is wired (V0.6)
3. Frame the proposal as an alternative readable syntax, not a rejection of #7699's approach
4. Seek common ground on the BPMN element subset before locking syntax

---

## BP-SKILL positioning

BP-SKILL is a business process agent skill suite in the SKILL.md format. It covers a process from intake to publication and draws on published standards, without a claim to conform to any of them. It targets practitioners who use AI agents for business analysis work — BAs, process consultants, operations analysts — and want a portable, platform-agnostic instruction set that uses the terms of standards they already work with (BABOK v3, BPM CBOK v4.0, ISO 9001:2015).

**BABOK skill landscape — re-verified 2026-08-07:**

The SKILL.md ecosystem has grown significantly since the project's initial positioning memo. Cross-agent registries report 93,000–164,000+ SKILL.md-format files as of August 2026 (GuildSkills: 164,000+ total / 93,000+ quality-filtered; OpenAgentSkill: 20,876 curated). Note: `agentskills.io` is the open standard specification site, governed since October 2026 by the Agentic AI Foundation. It is not a searchable skill directory and does not accept skill submissions. The 89,000+ figure in earlier strategy drafts referred to skills across GitHub-indexed registries, not an agentskills.io internal catalog.

At least two BABOK-implementing skill packages exist in public repositories as of 2026-08-07:

| Package | BABOK coverage | Created | Stars | Notes |
|---|---|---|---|---|
| `s1dd4rth/babok` | All 6 knowledge areas, 50 techniques, 5 perspectives | 2026-04-29 | 0 | MIT; single comprehensive skill file |
| `majiayu000/claude-skill-registry-data/business/ba-orchestration` | 14 techniques across strategic analysis, problem solving, planning, design | Unknown | N/A | Part of a multi-skill data repo |

The prior claim “Zero implement a BABOK knowledge area” is no longer accurate and must not appear in any external post or issue comment. Neither package has measurable adoption as of the check date.

**BP-SKILL’s defensible differentiation** is not uniqueness in the BABOK space but completeness and integration: 15 skills covering the full process lifecycle from elicitation through publication, the PNS handoff artifact as a structured interchange between lifecycle stages, and direct integration with the `process-map` diagram type via `okhp3-visual-process-modeling`. No comparable suite was found in public registries on 2026-08-07. Do not repeat that today: [tok](https://github.com/tok-lang-bpm/tok-agent) and [IBM](https://developer.ibm.com/tutorials/bpmn-to-agents-bob-skills-watsonx-orchestrate/) now have skills for BPMN work.

---

## Key decisions

| Decision | Rationale |
|---|---|
| No bpmn-js dependency | Avoids coupling to a heavyweight library with different design goals and a non-plain-text rendering model |
| `process-map` keyword only | "beta" belongs only in the DSL header keyword, not in the project name or documentation |
| Plugin-first path | Target an external plugin first (`registerPlugins()` on Mermaid 13); upstream core proposal comes after syntax stabilizes |
| Client-side only | No backend routes for diagram rendering; parser, layout, and renderer all run in the browser |
| Descriptive subset | Explicitly not full BPMN 2.0; MVP scope documented and deferred features named |
| BP-SKILL as repo content | The skill suite lives in the same repository as the DSL prototype; they share a GitHub release |
| SKILL.md as the format | Targets the agentskills.io open standard for portability across Claude Code, Cursor, VS Code, etc. |

---

## Contribution path summary

See the Roadmap page and `docs/version-checklist.md` for the full progression. The high-level arc:

1. Validate DSL syntax and rendering model (V0.1 — done)
2. Prove the BP-SKILL pipeline concept (V0.2–V0.3 — done)
3. Add content quality, interactivity, and validation tooling (V0.4–V0.5)
4. Wire the Mermaid external diagram API (V0.6)
5. Harden with a formal grammar and quality gates (V0.7–V0.8)
6. Engage the community (V0.9), then freeze the syntax and publish a stable 1.0 plugin (V1.0, DEC-041)
