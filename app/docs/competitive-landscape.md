# BPMN for Mermaid (bpmn-beta): Competitive Landscape, Market Validation, and Strategic Positioning

> Parser and upstream coordination update (2026-10-22): see the
> [reconciled audit](../../docs/external-review/2026-10-22-mermaid-compliance-closeout.md)
> and DEC-025. The dated research and proposals below retain their historical
> context; their Langium assumptions do not schedule a parser migration.

## Update, 2026-12-23

The rest of this page is the research of mid 2026. These points replace what it says about the same things.

- **There is now a second BPMN plugin for Mermaid.** [`mermaid-bpmn`](https://github.com/derari/mermaid-bpmn) by Arian Treffer (first commit 2026-07-26, version 1.2.0) runs on Mermaid 11, draws a wide BPMN vocabulary, and reads and writes BPMN XML. The sentence below that no released tool does this is out of date.
- **Mermaid may ship its own.** [#9252](https://github.com/mermaid-js/mermaid/issues/9252) specifies a first-party package with the keyword `bpmn-beta`. It is open, with no decision.
- **Mermaid has a diagram for agent workflows.** `agentflow` has five shapes: flow, task, decision, input and connector. It has no people, roles, messages, approvals or waiting.
- **Dates.** BPMN was requested in Mermaid in 2018 (#660) and 2022 (#2623). An early wrapper, `benjamen/mermaid-bpmn-plugin`, is from October 2025. This project's first BPMN code is from 2026-05-05, before `mermaid-bpmn` (2026-07-26) and before the pull requests for Mermaid itself (#8160, 2026-08-29). Do not call it the first attempt.
- **Coverage is measured now,** on the 22 reference models of the BPMN Model Interchange Working Group. See [conformance.md](./conformance.md).
- **Where this project stands apart** is in [the strategy](../../docs/strategy.md#where-mermaid-bpmn-and-agent-skills-meet-2026-12-23): the skills that find out what a process is, before anyone draws it.

---

## TL;DR

- **No released tool today lets you author BPMN-semantic diagrams in a readable, Mermaid-native text DSL without either BPMN XML or a heavyweight bpmn-js/modeler runtime.** That is the genuine, defensible whitespace bpmn-beta occupies — but the competing DFKI proposal (Mermaid issue #7699, filed 2026-05-02 by Andreas Emrich) targets the same gap with an evolving tiered syntax, so positioning must be sharp on working evidence and clarity, not just on "BPMN in Mermaid."
- **Market-size claims in the source document need correction.** There is no credible "$300 billion BPM industry" figure: the BPM *software* market is roughly USD 21.51B in 2025 per Fortune Business Insights (growing at 17.2% CAGR to USD 91.87B by 2034), while the much larger Business Process *Outsourcing* (BPO) market is ~USD 300–415B in 2025. These are entirely different markets and the source document conflates them. BPMN being "the de facto standard for process modeling" is well-supported in the literature; that one stands.
- **The realistic path is the external plugin first, with patient upstream advocacy second.** Mermaid Chart (the commercial entity behind core Mermaid) has raised USD 7.5M and is targeting ServiceNow-class workflow automation as its long-term vision — BPMN is strategically adjacent to that vision, which is a tailwind. But the parallel DFKI proposal #7699 already has the maintainers' attention. Its issue describes a scientific reference paper as being prepared; the current issue and project references reviewed here provide no linked DOI or preprint, and publication status remains unverified. A community contributor proposing bpmn-beta must differentiate on syntax quality, working prototype evidence, and LLM-friendliness rather than novelty alone.

---

## 1. Competitive Landscape

### 1.1 The core question

*Does any tool today let you author BPMN-semantic diagrams as readable text the way Mermaid does for flowcharts, without XML and without a heavyweight modeler?*

**Short answer: No — but with caveats.** Existing options fall into four buckets:

1. **BPMN with XML + a graphical/JS modeler** (bpmn-js, Camunda Modeler, Signavio, Bizagi, Visio, Lucidchart, draw.io). Authoritative but heavy; no readable text DSL.
2. **Text-first diagram tools that don't really do BPMN** (Mermaid flowchart, D2, Graphviz/DOT, Structurizr DSL, Eraser). Some can approximate a process with flowchart syntax, but they do not render BPMN-shaped artifacts (event circles, gateway diamonds with markers, pools/lanes as BPMN pools).
3. **PlantUML + BPMN add-ons** (PlantUML activity-beta with "BPMN flavour", the community PlantBPMN converter, and stdlib BPMN sprites). The closest existing match — but they are either frozen, third-party, or render via the activity-diagram engine rather than as native BPMN.
4. **Aggregator services** (Kroki). Kroki renders BPMN via bpmn-js — so its "BPMN" support is actually XML rendered by the Camunda toolkit, not a readable text DSL.

### 1.2 Feature/capability matrix

| Tool | Text DSL? | BPMN-native shapes (events/gateways/pools)? | License / commercial model | Strengths | Weakness vs. a readable Mermaid-native BPMN DSL |
|---|---|---|---|---|---|
| **Mermaid (flowchart)** | Yes (Markdown-like) | No — only generic rectangles/diamonds/circles | MIT, open source | Native GitHub/GitLab/Notion/Obsidian rendering; ~77.6k GitHub stars (per Issue #6432 UI snapshot, Mar 2025) | Cannot express BPMN event subtypes, gateway markers, message flows, or pools/lanes as BPMN |
| **Mermaid Chart (commercial)** | Same Mermaid DSL + visual editor + AI generator | No | Open-core; USD 7.5M seed (M12/Sequoia/OCV, Mar 2024) | Enterprise features, AI prompt-to-diagram, JetBrains/VS Code plugins | Same DSL surface as core Mermaid — no BPMN |
| **PlantUML** | Yes (@startuml DSL) | Partial via activity-beta "BPMN flavour"; pools/lanes via partitions/swimlanes | GPL/LGPL family, open source | Mature, ~13,013 GitHub stars (github.com/plantuml organization page, accessed May 2026), broad UML coverage; community BPMN sprites in stdlib | BPMN support is "frozen" per the maintainers; rendered as activity diagrams, not true BPMN; layout requires Graphviz |
| **PlantBPMN** (community converter) | PlantUML in → BPMN 2.0 XML out | Yes (target output) | Open source (codeberg) | Bridges PlantUML and Flowable | Generates XML; not a Mermaid-style render-in-browser story |
| **bpmn-js / diagram-js (Camunda/bpmn.io)** | No — BPMN 2.0 XML | Yes (canonical) | bpmn.io license (free for non-commercial use; commercial license required for some uses) | The reference implementation; full BPMN 2.0; extensible; widely embedded in modeling products | XML-only authoring; heavy bundle; not human-writable |
| **Camunda Modeler (desktop)** | No — graphical + XML | Yes | Apache-2.0 | Production-grade modeler; deploys to Camunda 7/8 engines | Heavyweight desktop app; not text-first |
| **SAP Signavio** | No — graphical | Yes | Commercial SaaS | Enterprise process intelligence, mining, governance | Heavy enterprise tool; XML interchange; not for developer docs |
| **Bizagi Modeler** | No — graphical | Yes | Freemium / commercial | Free desktop modeler, large user base | Windows-centric; no DSL |
| **Microsoft Visio** | No — graphical | Yes (BPMN stencil) | Commercial (M365) | Ubiquitous in enterprises | Proprietary, no text DSL, version-control unfriendly |
| **Lucidchart** | No — graphical | Yes (BPMN shape library) | Commercial SaaS | Strong collaboration; BPMN templates | Not text-first; vendor-locked |
| **draw.io / diagrams.net** | No — graphical (XML behind the scenes) | Yes (BPMN 2.0 shape library) | Apache-2.0 / freemium SaaS | Free, embeds in Confluence, GitHub, GitLab; BPMN templates | XML format; not a human-writable DSL |
| **Kroki** | Aggregator | BPMN via bpmn-js (= BPMN XML) | MIT | Single API for ~25 diagram formats including Mermaid, PlantUML, D2, BPMN | "BPMN" path is XML rendered by bpmn-js — no readable BPMN DSL |
| **D2 (Terrastruct, open-sourced November 2022)** | Yes (declarative) | No BPMN-native shapes | MPL-2.0 | Modern declarative syntax, animations, grid layout, fast-growing | General-purpose diagrams; no BPMN semantics |
| **Structurizr DSL (Simon Brown)** | Yes (DSL) | No (it's for C4 architecture) | Apache-2.0 + commercial cloud | Strong "models as code" community for C4 | Not a process-modeling tool |
| **Graphviz / DOT** | Yes (DOT) | No | EPL-1.0 | Foundational; used by PlantUML, D2 internals | No BPMN shapes; layout-only |
| **Eraser.io** | Yes (proprietary DSL + AI) | Has a "BPMN diagram" type in DiagramGPT (one of five available types) | Commercial SaaS | AI-first; Mermaid import; multiple diagram types | Proprietary DSL and SaaS-locked; "BPMN" appears template-driven, not full BPMN 2.0 semantics |
| **GitHub/GitLab native rendering** | Renders Mermaid (since Feb 2022) and PlantUML (GitLab) | Whatever the embedded DSL supports | n/a | Frictionless dev-doc rendering of Mermaid | Inherits Mermaid's lack of BPMN |
| **`benjamen/mermaid-bpmn-plugin`** (existing community plugin) | Yes (Mermaid plugin) | Partial | MIT (GitHub) | Demonstrates feasibility — there is already a community attempt | Low activity; not a maintained, fleshed-out DSL |
| **`signavio/bpmn2constraints`** | No — BPMN XML/JSON in, Mermaid flowchart out (one-way) | Renders to flowchart, not BPMN-native | Open source | Useful for ETL of existing BPMN | One-way export; flowchart-style output, not BPMN-shaped |
| **DFKI proposal — Mermaid issue #7699** | Yes — proposed | Targets full BPMN 2.0 element set | Would be MIT (Mermaid core) | Later author update proposes a concise default layer with detailed syntax for advanced semantics | Syntax direction is still evolving; the issue links a community prototype, but not one from the DFKI author (see §1.3 below) |

### 1.3 The DFKI competing proposal (Mermaid issue #7699) — what it actually proposes

The competing proposal, filed by Andreas Emrich (senior researcher at DFKI's Institute for Information Systems, Saarbrücken, under Prof. Peter Loos / Prof. Peter Fettke; not a professor himself) on 2026-05-02 as **"Add Native BPMN 2.0 Support to Mermaid.js"**, originally included a detailed attribute form and a pool/message-flow example. In a later author update on 2026-05-24, Emrich proposed a tiered model with a concise default layer. The current comparison should show that later example verbatim:

```
bpmn
  start --> review[Review Request] --> approved{Approved?}
  approved -- Yes --> accepted[Approved]
  approved -- No --> rejected[Rejected]
```

Key facts about the proposal:

- **Title:** "Add Native BPMN 2.0 Support to Mermaid.js"
- **Filed by:** GitHub user `andreas-emrich` (DFKI IWi group, Saarland Informatics Campus)
- **Backing paper:** Emrich, A., Hollax, J. (2025), "Domain-Specific Languages for Business Process Modeling: Mermaid Diagrams for BPMN", DFKI — **still described in the issue as in preparation. The repeatable source check records the issue's current evidence but cannot prove that the paper has no DOI or preprint; reviewed 2026-08-22.**
- **Maintainer engagement**. The issue is open and marked `needs: decision`. On 2026-05-28, Mermaid collaborator @knsv suggested merging it with #2623. Community discussion followed.
- **Element ambition:** start/end events with all subtypes, tasks (send/receive/user/manual/service/script/business rule), all gateways (exclusive/parallel/inclusive/event-based/complex), intermediate events, sequence/message flows, subprocesses (expanded/collapsed), call activities, pools, lanes, boundary events
- **Implementation status:** The later author update describes local detector, parser, renderer, and shape work, but the DFKI author has not linked a public implementation or pull request. The issue does link a separate community prototype by [@derari](https://derari.github.io/mermaid-bpmn/editor.html), posted on 2026-07-25.

**Honest comparative read:** The original detailed form is close to an attribute dictionary (`type:event,subtype:none,behaviour:start,label:,lane:,pool:`), but the later simple/default layer is intentionally Mermaid-like. The DFKI author does not yet publish a grammar, normalization rules, or a public implementation, so that proposed syntax should not be treated as settled. bpmn-beta's differentiation must rest on a working, documented implementation and clear scope rather than on claiming that the competing proposal is inherently verbose.

**Source review, 2026-10-06 (historical):** The issue remained open with the same labels and
the same two author-authored examples. Its latest timestamp reflects
[OKHP3's 2026-09-28 BP-SKILL comment](https://github.com/mermaid-js/mermaid/issues/7699#issuecomment-5876479011),
which discusses portable process-capture methods and asks for a core-versus-external
direction. It introduces no new author-authored syntax example or maintainer decision.
The earlier [2026-09-10 contributor comment](https://github.com/mermaid-js/mermaid/issues/7699#issuecomment-5615202671)
links the separate native BPMN series tracked in
[#8160](https://github.com/mermaid-js/mermaid/issues/8160). The 2026-09-17 API inspection
confirmed that the diagram PR [#8166](https://github.com/mermaid-js/mermaid/pull/8166)
and syntax documentation PR [#8167](https://github.com/mermaid-js/mermaid/pull/8167)
were open drafts targeting `develop`, not merged work. The contributor explicitly
acknowledges OKHP3's published plugin and the existing `bpmn-beta` keyword. This
is contributor recognition, not maintainer endorsement or a decision about core
integration versus external plugins. The contributor also flags a potential
`bpmn-beta` detector collision if native support ships in
[#2623](https://github.com/mermaid-js/mermaid/issues/2623#issuecomment-5615197016).
The project's declared and locked Mermaid target is 13.0.0; this source review does not
extend that compatibility claim. The older dated observations below remain
historical; they do not describe the current number of competing implementations.
The public comparison now links this series. The DFKI author's examples remain
unchanged, and this review does not establish a DOI or preprint for the cited paper.

**Automated source recheck, 2026-11-24:** The live issue remains open and has
eight comments. The issue body and all comments were compared with the preceding
review; the two author-authored fenced examples retain the same fingerprint.
The tracked update is `2026-11-17T21:39:53Z`, and the only label difference
from the 2026-10-06 baseline is the addition of `Triage: AI Classified`.
This is metadata drift, not a new proposal, author example, or maintainer
decision. The issue still describes the paper as being prepared. No newer DOI
or preprint link was found in the changed issue material or the repository's
project references; publication status remains unverified. This was an
automated source comparison, not a human review or confirmation that no
publication exists.

**Automated source recheck, 2026-12-18.** On December 17, GitHub recorded
the `legacy` label on [Mermaid issue #7699](https://github.com/mermaid-js/mermaid/issues/7699)
at 09:13:35 UTC and its removal at 23:59:56 UTC. The removal changed the
issue timestamp to `2026-12-17T23:59:56Z`. The issue remains open with the
same six labels and eight comments as in the November 24 review. The
fingerprints of both examples from the issue author still match. The issue
and comments contain no DOI or preprint link for the cited DFKI paper.
Its publication status remains unverified.

**Source review, 2026-12-22.** [#7699](https://github.com/mermaid-js/mermaid/issues/7699)
now carries only `diagram: new` and `needs: decision`. Both author example
fingerprints are unchanged. The separate [tracker](https://github.com/mermaid-js/mermaid/issues/8160)
closed on December 12. Its [diagram](https://github.com/mermaid-js/mermaid/pull/8166)
and [documentation](https://github.com/mermaid-js/mermaid/pull/8167) pull requests
remain open. No upstream decision adopting this project's grammar was found.

**Source review, 2026-12-24 UTC.** The [ninth comment on #7699](https://github.com/mermaid-js/mermaid/issues/7699#issuecomment-8022143885)
links to a [vendor onboarding example on the v13 proposal](https://github.com/mermaid-js/mermaid/issues/9252#issuecomment-8022082241).
The example tests whether an overview preserves the requirement for a signed
agreement before a purchase order can be issued. The external plugin rendered
both views after translating the four branch labels. The proposed first-party
parser remains untested here. The issue state, labels and both of Andreas
Emrich's example fingerprints are unchanged. The additional comment contains
no publication link for the DFKI paper.

**The proposed syntax against the reference models, 2026-12-24.** The 22 models
of the BPMN Model Interchange Working Group draw 1,159 elements. The syntax
proposed in [#9252](https://github.com/mermaid-js/mermaid/issues/9252) writes
1,106 of them (95.4%) and 7 models without a loss. What is lost is on its own
list of things left out, apart from the inside of an expanded sub-process. The
default flow alone would bring the whole models to 10. Two of its checks refuse
an official model: A.4.0 draws two lanes without a pool beside a pool, which
clause 9.3 allows once in a diagram, and C.6.0 joins a compensation event to
its handler with an association, as clause 10.7.1 asks.
`scripts/score-proposed-syntax.mjs` repeats the count from commit `4d7d9ff` of
the [test suite](https://github.com/bpmn-miwg/bpmn-miwg-test-suite). It compares
the models with the documented syntax and runs no parser.

### 1.4 Implications for bpmn-beta

- The competitive whitespace is real: no tool combines (a) text-first DSL, (b) BPMN-shaped rendering, (c) no XML, (d) no bpmn-js dependency, and (e) Mermaid-idiom readability.
- The DFKI proposal now explicitly targets a concise default layer as well as detailed forms. bpmn-beta should lead with working behavior, a clear scope, and honest side-by-side syntax comparisons.
- "PlantUML already does BPMN" is a common objection — the truthful response is that PlantUML's BPMN support is frozen/third-party and renders activity-diagram approximations, not BPMN-native artifacts.

---

## 2. The "Diagrams as Code" and "AI-Generated Diagrams" Trends

### 2.1 How widely adopted is Mermaid?

- **GitHub native rendering since February 2022** — fenced ` ```mermaid ` code blocks render to SVG via an iframe to GitHub's "Viewscreen" service; the rollout was a joint engineering effort between GitHub and Knut Sveidqvist (Mermaid's creator). This is the single biggest distribution event in Mermaid's history.
- **Repository scale:** the mermaid-js/mermaid repository is at ~77.6k stars and ~7.3k forks (per the GitHub UI quoted in issue #6432, March 2025); a second source cites ~74k stars and 6.8k forks in early 2025, with Wikipedia citing ~65k at the time of the Mermaid Chart funding announcement.
- **User base:** Mermaid Chart's own press release (TechCrunch, 20 March 2024) cites the open-source project as having "over 8 million users in 2023."
- **Native rendering elsewhere:** Notion, Obsidian, GitLab, VS Code (multiple extensions), JetBrains IDEs (Writerside, Mermaid Studio plugin), Mintlify, ReadMe, Docusaurus, Miro (via app), Confluence (via marketplace add-ons).
- **Commercial parent:** Mermaid Chart Inc. (San Francisco, founded 2022 by Sveidqvist; CEO Andrew Firestone) raised USD 7.5M seed in March 2024 from Microsoft's M12, Sequoia, Open Core Ventures, and others. Per TechCrunch the company's stated long-term ambition is "to go after ServiceNow and similar workflow automation services" — directly adjacent to BPM/BPMN.

### 2.2 The diagrams-as-code movement

The pattern is now well-established and well-documented: PlantUML (2009), Mermaid (2014), Structurizr (Simon Brown, for C4), D2 (Terrastruct, open-sourced November 2022), Diagrams (the Python library), and Kroki (aggregator). The shared value proposition is version control, PR review, and diff-ability of architectural artifacts. C4 + diagrams-as-code is now widely cited as the de facto pattern for technical architecture documentation in 2024–2026 industry writing.

### 2.3 LLMs and structured diagram generation — what the research actually says

This is the most important — and most under-cited — block of evidence for bpmn-beta's positioning. Two academic results are directly relevant:

**(a) Brissard, Cuppens, and Zouaq (Polytechnique Montréal — LabCys / LAMA-WeST Lab), "What is the Best Process Model Representation? A Comparative Analysis for Process Modeling with Large Language Models", arXiv 2507.11356 (2025).**

The first empirical comparison of nine Process Model Representations (PMRs) for LLM-based Process Modeling, introducing the publicly named "PMo Dataset" of 55 process descriptions paired with models in nine PMRs (BPMN XML, BPMN-text, Mermaid, Graphviz/DOT, and five additional custom DSL representations). Key verbatim finding (from the abstract): *"Mermaid achieves the highest overall score across six PMo criteria, whereas BPMN text delivers the best PMG results in terms of process element similarity."*

Interpretation:
- For *human-LLM-collaborative* process modeling (Token compactness, Expressivity, Human readability, Visualization, Usability, Extensibility), **Mermaid won the head-to-head against eight other representations including raw BPMN, BPMN-text simplifications, Graphviz/DOT, and several custom DSLs**.
- For *raw process model generation accuracy from text* (graph-edit-distance to ground truth), a custom "BPMN text" representation won.
- **The strategic implication for bpmn-beta is direct:** a Mermaid-flavoured BPMN DSL is positioned at the intersection of the *two* representations that won the two head-to-head comparisons. It is, in principle, the best candidate yet for LLM-generated process diagrams.

**(b) Shbita, Ahmed, and DeLuca (all IBM-affiliated at time of publication, per research.ibm.com), "MermaidSeqBench: An Evaluation Benchmark for NL-to-Mermaid Sequence Diagram Generation", arXiv 2511.14967, presented at the NeurIPS 2025 workshop "Evaluating the Evolving LLM Lifecycle: Benchmarks, Emergent Abilities, and Scaling."**

A 132-sample human-verified benchmark with LLM-as-a-judge evaluation across Syntax, Mermaid-only fidelity, Logic, Completeness, Activation Handling, and Error & Status Tracking. Demonstrates that frontier LLMs do generate Mermaid reliably but with measurable, capability-specific gaps — confirming Mermaid is a serious target for LLM tool-chaining and validating dedicated per-diagram-type benchmarking as a research direction (where bpmn-beta could eventually contribute a BPMN-specific benchmark).

**(c) Kampik et al. (SAP, with co-authors from TU Berlin, University of Vienna, University of Melbourne, and others), "Large Process Models: A Vision for Business Process Management in the Age of Generative AI", arXiv 2309.00900 (published in Springer KI - Künstliche Intelligenz, 2024).**

The seminal SAP/academic vision paper coining "Large Process Models" (LPMs) — LLMs fused with symbolic process knowledge and reasoning. Co-authored by SAP, Signavio (Gero Decker), and several academic groups. Relevant because it positions process modeling as a first-class LLM application domain. bpmn-beta's text-first BPMN DSL is exactly the kind of representation an LPM would emit or consume.

**(d) Companion industry evidence:** Eraser's DiagramGPT, Mermaid Chart's "Mermaid AI" prompt-to-diagram feature, the Mermaid MCP server, and an emerging cluster of "LLM + Mermaid" tutorials confirm that LLM-generated diagram code (with Mermaid as the dominant target) is a real, growing workflow.

### 2.4 Implications for bpmn-beta

- "AI-friendly BPMN DSL" is a defensible positioning angle, anchored in arXiv 2507.11356 (Brissard, Cuppens, Zouaq, Polytechnique Montréal).
- The honest claim is **not** "BPMN for Mermaid is the best LLM target for process modeling" (no benchmark exists yet for it) but rather "Among nine representations in the PMo Dataset, Mermaid had the highest average over six criteria (4.00 of 5). It was not first at everything: when models generated the diagrams, BPMN text (0.54) and JSON branches (0.53) scored above it (0.48)." The study did not test this project's syntax. (Corrected 2026-12-31. An earlier version called Mermaid "empirically the best LLM target".)
- A future contribution could be a BPMN-flavoured analogue of MermaidSeqBench.

---

## 3. Market-Claim Verification

### 3.1 The "$300 billion BPM industry" claim — corrected

The source document's "third-party BPM industry valued over $300 billion" claim **conflates two completely different markets**. The correct picture, sourced from named market-research firms (which are themselves vendor-funded sources and should be treated as directional, not authoritative):

| Market measured | 2024 / 2025 figure | Source | What's actually being measured |
|---|---|---|---|
| **BPM software market (the relevant one for BPMN tooling)** | USD 21.51B (2025) → USD 25.88B (2026), CAGR 17.2% to USD 91.87B by 2034 | **Fortune Business Insights, "Business Process Management Market Size, Share & Industry Analysis," 2025** | Software platforms for designing, automating, monitoring business processes (Appian, IBM, Pega, SAP, Oracle, OpenText, Bizagi, etc.) |
| **BPM software market** (alternate) | USD 18.89B (2024) → USD 20.6B (2025), CAGR ~11.3% to USD 75.97B by 2037 | Research Nester (May 2025) | Same definition |
| **BPM software market** (alternate) | USD 14.4B by 2025 from USD 8.8B (2020), CAGR 10.5% | MarketsandMarkets | Same definition (older, lower estimate) |
| **Business Process Outsourcing (BPO) — services, NOT software** | USD 298.6B (2024) → USD 643B (2033), CAGR 8.9% | ResearchAndMarkets / GlobeNewswire (Sept 2025) | Companies outsourcing customer service, finance, HR, IT support to Accenture, Genpact, TCS, Cognizant, Concentrix, etc. |
| **BPO market** (alternate) | USD 347.95B (2025) → USD 906.27B (2035), CAGR 10.05% | Precedence Research | Same definition |
| **BPO market** (alternate) | USD 415.73B (2025) → USD 491.15B (2030), CAGR 3.39% | Passive Secrets aggregation | Same definition |
| **BPO market** (alternate) | USD 370B (2024) → USD 560B (2033), CAGR 4.69% | SkyQuest | Same definition |

**Verdict on the source document:** The "$300 billion" figure roughly matches the **BPO** market (people-and-services outsourcing), **not** the BPM software market. BPMN tooling is relevant to the BPM software market (USD ~21B in 2025), not to BPO. **Using the BPO number to size the addressable market for a diagramming DSL is misleading and should be removed from public-facing documentation.** A defensible alternative framing: "BPM software is a USD 21.5B market in 2025 growing at a 17.2% CAGR to USD 91.87B by 2034 per Fortune Business Insights, and BPMN is its dominant modeling notation."

**One additional caveat:** All of these figures come from for-profit market-research firms whose primary product is selling reports to vendors in the market they're measuring. Gartner produces a "Market Guide for Business Process Automation Tools" (most recent dated 23 October 2023) but does not publish a single dollar TAM figure publicly. Numbers should be cited with the firm name and date attached, and ranges acknowledged.

### 3.2 BPMN as "the de facto standard"

This claim is **well-supported**. Multiple independent sources frame BPMN as the de facto standard:

- Trisotech: *"Over the last few years, BPMN rapidly became the de facto standard for process modeling."*
- BPMN 2.0 Handbook (white papers via conradbock.org): *"BPMN is already acknowledged as a de facto standard for business process modeling."*
- Ritter (SAP, arXiv 1403.4053): describes BPMN as *"a 'de-facto' standard for modeling business process semantics and their runtime behavior."*
- DEMO-BPMN paper (arXiv 2012.09557): *"The Business Process Model and Notation (BPMN) is the de facto standard used by industry and researchers for business process modeling and execution."*
- It is also a formal **ISO/IEC 19510:2013** standard maintained by OMG, with the current spec being BPMN 2.0.2.

**Defensible language:** "BPMN 2.0 is the OMG-maintained, ISO/IEC 19510 standard for business process modeling notation and is widely cited in industry and academic literature as the de facto standard for process diagrams." Avoid "the standard" without qualification — there are legitimate alternatives (EPC, UML Activity, ArchiMate, Petri nets, DEMO, BPM+Health, CMMN/DMN companions) in specific niches.

### 3.3 Mermaid's current diagram-type catalog — confirming BPMN is not a native type

Per the mermaid-js DeepWiki (indexed 16 May 2026) and the mermaid.js.org diagram-syntax reference, the native diagram types are: **flowchart, sequenceDiagram, classDiagram, stateDiagram(-v2), erDiagram, gantt, journey, pie, requirementDiagram, gitGraph, C4 (C4Context et al.), mindmap, timeline, sankey, xychart-beta, block, quadrantChart, packet, kanban, architecture-beta, treemap, radar, and Ishikawa (added 2024–2025)**.

**BPMN is absent from this list.** Issues #2623 and #660 document past requests for native BPMN support. Proposal #7699 remains open and awaiting a decision as of December 22, 2026.

### 3.4 Mermaid adoption claims

Defensible statements:
- ~77.6k GitHub stars on mermaid-js/mermaid (Issue #6432 UI snapshot, March 2025).
- "Over 8 million users in 2023" per Mermaid Chart's PR (TechCrunch 20 March 2024) — a vendor claim, so cite as a vendor claim.
- Native rendering in GitHub since February 2022 (GitHub blog).
- Native or first-party rendering also in: GitLab, Notion, Obsidian, VS Code, JetBrains IDEs, Mintlify, ReadMe, Docusaurus.

Avoid: precise market-share claims for Mermaid vs. PlantUML vs. D2 (no reliable numbers exist).

---

## 4. The Mermaid Contribution / Ecosystem Angle

### 4.1 How Mermaid actually accepts new diagram types

From the official "Adding a New Diagram/Chart" guide:

1. Define a JISON grammar (or use the newer Langium-based pattern) for the new diagram type, with a clear opening keyword (e.g., `bpmn`, `bpmn-beta`).
2. Add detection in `diagram-api/detectType.ts` returning a key used as the SVG's `aria-roledescription` (so the keyword should be a real word, not an abbreviation).
3. Implement a parser that populates a `db` data store.
4. Implement a renderer (dagre-based recommended; flowchart-v2 is the template; ELK is the newer alternative for complex layouts).
5. Implement accessibility (accTitle/accDescr), themes (integrated theming engine), and at least one example file in `packages/examples/`.
6. Submit a PR; expect a maintainer review covering grammar, renderer, themes, accessibility, and visual-regression tests (Applitools/Argos in CI).

This pipeline is well-documented and the architecture is registry-based (`addDiagrams` in `diagram-orchestration.ts`) — meaning external plugins can also register diagram types without forking core.

### 4.2 Recent diagram-type additions — who, how long?

| Diagram type | Released around | Contributor pattern | Notes |
|---|---|---|---|
| **architecture-beta** | Mermaid 11.1 (mid 2024) | Cloud-architecture proposal (Issue #5367) by community contributor; significant maintainer review on the SVG-icon infrastructure | The `-beta` suffix has become Mermaid's convention for evolving diagram types — a defensible naming precedent for `bpmn-beta` |
| **Ishikawa (fishbone)** | 2024–2025 (per Mermaid Studio docs) | Community contributor | Listed as native type |
| **radar, treemap, packet, kanban, block** | 2024–2025 | Mix of core team + community | All are recent additions |
| **xychart-beta, quadrantChart** | 2023–2024 | Community contributors | Both retain the `-beta` suffix |
| **timeline, mindmap** | 2022–2023 | Knut Sveidqvist's roadmap (the README explicitly mentions "Adding more types of diagrams like mindmaps, ert diagrams, etc." as community-contributable) | |
| **C4 (multiple subtypes)** | 2021–2022 | Community contribution (PlantUML-C4 inspired) | Demonstrates Mermaid does accept large, externally-defined notations |
| **Sankey, journey, gitGraph** | Various years | Community + core | |

**Realistic time-to-merge for a new diagram type:** measured in months to a year, including grammar review, renderer iteration, visual-regression test setup, documentation, and at least one minor release cycle. The `-beta` naming is essentially a release-with-caveats mechanism that lets the team ship faster.

### 4.3 Mermaid Chart's interest in BPMN

No public statement from Mermaid Chart explicitly mentions BPMN. However:

- The CEO Andrew Firestone told TechCrunch that the long-term vision is to "go after ServiceNow and similar workflow automation services" — workflow automation is the commercial home of BPM/BPMN.
- The company's roadmap commitments are "automated documentation tools for software engineers, advanced AI-driven diagramming features, and comprehensive workflow management solutions" — BPMN is the canonical workflow-management notation.

**Strategic read:** BPMN is plausibly on Mermaid Chart's medium-term roadmap, but not visibly committed. A community contribution that lands in core Mermaid first would be a *complement* to the company's stated direction, not a competitor.

### 4.4 How a community contributor's BPMN proposal is likely to be received given DFKI #7699

Honest assessment:

- #7699 remains open and awaits a decision. Mermaid collaborator @knsv suggested merging it with #2623 on 2026-05-28.
- Two competing proposals for the same diagram type *can* be merged or chosen between by maintainers. The DFKI author has since proposed a Mermaid-like simple layer as well as a detailed layer, so syntax is an evolving comparison rather than a fixed contrast.
- The DFKI author describes local prototype work in the issue but does not link a public implementation or pull request. #7699 does link a separate [@derari community prototype](https://derari.github.io/mermaid-bpmn/editor.html).
- The cited Emrich & Hollax 2025 paper remains unavailable publicly as of the 2026-08-20 review and cannot be cited as peer-reviewed support today.
- A community contributor who arrives with (a) a working prototype rendering BPMN SVG in-browser, (b) no bpmn-js dependency, (c) a syntax that is demonstrably more concise and Mermaid-idiomatic than #7699, and (d) the explicit `bpmn-beta` naming aligned with Mermaid's existing convention, has a credible path. The realistic outcomes are:
  - (i) bpmn-beta lands as the external plugin and is referenced from #7699 as prior art;
  - (ii) the two proposals are synthesized — likely DFKI's element coverage with a more Mermaid-idiomatic surface syntax;
  - (iii) the DFKI proposal wins on academic-reference weight.

The defensible strategic move is to ship the external plugin, document the syntax-design rationale publicly (a blog post comparing the two syntaxes side-by-side is concrete leverage), and engage constructively on #7699 with code rather than opinion.

---

## 5. Defensible Positioning for bpmn-beta

### 5.1 Where bpmn-beta genuinely differentiates

| Differentiator | Defensible? | Notes |
|---|---|---|
| "First text-first BPMN DSL that renders BPMN-native shapes in browser without bpmn-js" | **Not defensible as a broad first claim.** The existing landscape includes parallel proposals and prototypes; position bpmn-beta on its actual implementation and scope instead. | #7699 is conceptually in the same lane and its author describes local prototype work; a separate community prototype is also public. |
| "Mermaid-idiomatic syntax — concise, defaults-first" | **Only if demonstrated.** #7699's later simple layer aims for the same goal, while its original detailed form is verbose. Side-by-side, source-linked comparisons are the strongest evidence. | Treat this as a comparison of implemented behavior and documented rules, not a claim about intent. |
| "LLM-friendly text format for BPMN" | **Yes, with the right citation.** Anchor in arXiv 2507.11356 (Brissard, Cuppens, Zouaq, Polytechnique Montréal — Mermaid has the highest average suitability score of nine representations, 4.00 of 5 across six criteria, and ranks third on generation accuracy at 0.48, behind BPMN text at 0.54 and JSON branches at 0.53). MermaidSeqBench (Shbita et al., IBM Research, arXiv 2511.14967) covers sequence diagrams only. | Do NOT claim "best for LLM BPMN generation" until a BPMN-specific benchmark exists. |
| "Targets Descriptive Conformance subset, not full BPMN execution" | **Retired 2026-12-24.** The OMG allows a conformance claim only for every element and attribute of a class. | Say "based on BPMN 2.0.2, a readable subset" and link to [`conformance.md`](./conformance.md). |
| "Ecosystem fit: ships natively where Mermaid renders" | **Yes.** GitHub native rendering (since Feb 2022), GitLab, Notion, Obsidian, VS Code, Mintlify, ReadMe all render Mermaid. An external Mermaid plugin inherits much of this surface; an upstream-merged diagram type inherits all of it. | Single biggest distribution lever. |
| "Reputation/credibility wedge for OverKill Hill P³" | **Yes, contingent.** Shipping a well-designed BPMN diagram type into Mermaid would be a meaningful open-source contribution credit for the author and brand. | This is a reputation play, not a revenue play, at this stage. |

### 5.2 Realistic addressable user segments

| Segment | Why bpmn-beta is relevant | Sizing intuition |
|---|---|---|
| **Developers writing technical documentation** | Already use Mermaid; want to document workflows in PR-reviewable text without leaving the repo | Large — every team that uses Mermaid for sequence/flowchart diagrams is a candidate |
| **Technical writers and platform-engineering docs teams** | Mintlify, ReadMe, Docusaurus, GitBook all support Mermaid; BPMN is requested in those communities (cf. Issue #2623) | Medium — the docs-as-code crowd |
| **Process analysts who already work in Notion / Obsidian** | Issue #2623 was literally filed because Mermaid renders in Notion and the requester wanted BPMN there. This is the canonical use case. | Niche but well-defined — the "lightweight BPMN" crowd |
| **AI tool builders (MCP servers, agentic frameworks)** | Need a structured text format LLMs can reliably emit/consume for process diagrams; arXiv 2507.11356 gives Mermaid the highest average across six PMo criteria (4.00 of 5), though not the top score for generated models | Growing fast — likely the most strategic segment for the next 12–24 months |
| **Enterprise architects (Visio/Signavio/Lucidchart users)** | Probably not — they need the heavy modelers' governance and execution features | Out of scope |
| **BPM execution engine developers (Camunda, Flowable, Zeebe users)** | Probably not — they need executable BPMN XML | Out of scope |

### 5.3 Honest limitations

These should appear in public documentation rather than be hidden:

- **Early-stage prototype with no adoption metrics.** No npm downloads, no production references, no public benchmark scores yet.
- **A readable subset only.** [`conformance.md`](./conformance.md) lists it. Does not aim for full BPMN 2.0 execution semantics (no expressions, no service task implementations, no error event payloads, no boundary-event compensation semantics in execution form).
- **Not authoritative BPMN.** For governance, audit, or hand-off to BPM execution engines, the BPMN 2.0 XML round-trip (via bpmn-js, Signavio, Camunda) remains the canonical artifact.
- **No bpmn-js round-trip.** A BPMN XML import/export is not (yet) part of the project; this is a meaningful gap for users who need interchange.
- **A parallel proposal (DFKI #7699) exists.** It has academic backing (a paper in preparation). The eventual upstream decision is the Mermaid maintainers' to make, and the outcome is not under bpmn-beta's control.
- **Single maintainer / personal project.** "Bus factor" of one. Solo open-source projects have higher attrition risk than corporate-backed ones.

### 5.4 Claims that are NOT defensible (and should be removed or rewritten)

| Overstated claim | Honest rewrite |
|---|---|
| "The third-party BPM industry is valued at over $300 billion" | Remove. Per Fortune Business Insights (2025), the BPM *software* market is USD 21.51B in 2025 (CAGR 17.2% to USD 91.87B by 2034); the BPO services market is the ~USD 300–400B figure but is unrelated to diagramming. |
| "BPMN for Mermaid is the AI-native BPMN format" | "Mermaid was the highest-scoring of nine process model representations evaluated for LLM-based process modeling (Brissard, Cuppens, Zouaq, Polytechnique Montréal, arXiv 2507.11356, 2025). bpmn-beta extends that strength into BPMN semantics." |
| "First and only Mermaid-native BPMN solution" | "A working Mermaid-native BPMN DSL that renders BPMN-shaped SVG without an XML or bpmn-js dependency. Parallel proposals and prototypes, including Mermaid issue #7699, target the same problem." |
| "BPMN is *the* standard" | "BPMN 2.0 is the OMG-maintained ISO/IEC 19510 standard and the most widely cited de facto standard for process modeling." |

### 5.5 The narrow commercial wedge

A pure open-source plugin is unlikely to be a revenue product on its own. The plausible commercial pathways, in increasing speculativeness:

1. **Consulting / authorship credibility** for the OverKill Hill P³ brand — reputation translating to contract work. Highest near-term probability.
2. **A BPMN-specific extension on top of Mermaid Chart** if Mermaid Chart elects to sell it as an enterprise add-on — speculative, depends on a Mermaid Chart partnership.
3. **An LLM-evaluation benchmark for BPMN-DSL generation** (a "BPMNSeqBench" analogue to MermaidSeqBench) — academic-credibility play, not direct revenue.
4. **A round-trip converter between bpmn-beta DSL and BPMN 2.0 XML** — would open a real commercial wedge by bridging the diagramming-as-code crowd with the bpmn-js/Camunda ecosystem; this is genuinely valuable and not currently filled by any vendor.

---

## Recommendations

**Element coverage vs @knsv's MVP scope — see [`app/docs/conformance.md`](./conformance.md)** (checked 2026-08-21). Summary: bpmn-beta covers 6 of @knsv's 9 Level 1 categories fully; three gaps remain — intermediate events (highest priority), annotations/notes (covered by task #282), and collapsed subprocesses.

**Stage 1 — Ship now (next 0–60 days):**
- Publish the external Mermaid plugin at npm with the `bpmn-beta` keyword, MIT license, working prototype, ≥10 representative diagrams in the README, and a `mermaid-bpmn-plugin` comparison note.
- Publish a side-by-side syntax comparison blog post (bpmn-beta vs. DFKI #7699 vs. PlantUML BPMN vs. Mermaid flowchart approximation). This is the single highest-leverage piece of collateral.
- Cite arXiv 2507.11356 (Brissard, Cuppens, Zouaq, Polytechnique Montréal) prominently and accurately (do NOT overclaim).
- Update the project documentation to remove the "$300 billion BPM industry" framing and replace with the corrected BPM-software figure (USD 21.51B in 2025, Fortune Business Insights).
- File a comment on Mermaid issue #7699 introducing bpmn-beta as prior art, professionally and without confrontation.

**Phase D outreach completed 2026-08-05:**
A comment was posted on Mermaid issue #7699 introducing `bpmn-beta` as a working prototype with a different DSL approach. Comment URL: https://github.com/mermaid-js/mermaid/issues/7699#issuecomment-5196155299. The comment included: repo link, live demo link, side-by-side syntax comparison, `mermaid@11.4.1` integration test reference, and three open questions inviting maintainer input before a Langium grammar port. See `app/docs/decisions.md` DEC-012 for the full execution record.

Comments were also posted on issue #2623 (https://github.com/mermaid-js/mermaid/issues/2623#issuecomment-5198000488) and issue #660 (https://github.com/mermaid-js/mermaid/issues/660#issuecomment-5198000626) on the same date.

**Phase D reply-state check — 2026-08-07:**

Reply state for #7699, #2623, and #660 checked via GitHub API on 2026-08-07. Summary:

| Issue | OKHP3 comment posted | New comments since 2026-08-05 | Maintainer reply to OKHP3? | Notes |
|---|---|---|---|---|
| **#7699** (DFKI proposal) | 2026-08-05 | 0 | No | Last maintainer activity: @knsv (COLLABORATOR) suggested merging with #2623 on 2026-05-28. No engagement with OKHP3 comment. |
| **#2623** (BPMN + Notion) | 2026-08-05 | 0 | No | Last maintainer activity: @pbrolin47 (COLLABORATOR) on 2026-06-12 (see below). No engagement with OKHP3 comment. |
| **#660** (2018 original) | 2026-08-05 | 0 | No | Dormant — last substantive comment was 2026-08-05. No engagement expected. |

**Critical new intelligence since the Phase D outreach memo (2026-08-06):**

1. **#7699 is formally approved.** On 2026-06-12, @pbrolin47 (COLLABORATOR) posted on #2623: *"Note: The issue [#7699] has been approved, and one contributor volunteered to create a PR for a MVP to support BPMN."* This supersedes the prior "Maintainer engagement on #7699 is zero" note in the Caveats section below. The competitive clock is running — a PR for #7699 is being actively prepared.

2. **A second competing prototype exists: @derari.** GitHub user @derari posted a working bpmn prototype at `https://derari.github.io/mermaid-bpmn/editor.html` on 2026-07-25 in both #7699 and #2623. On 2026-07-31 they escalated: *"@knsv I have started using mermaid bpmn at my job and, in the process, I think I have ironed out most issues. I would be interested in contributing this as a PR."* @derari's prototype appears to use a regex-based parser (explicitly mentioned in their comment) similar to bpmn-beta's current approach.

3. **@knsv engaged on #2623 in March 2026** with a community scoping request — far more substantive than previously documented. He asked the community to define the MVP BPMN element subset.

4. **The competitive field is now: bpmn-beta (OKHP3), DFKI #7699 (Emrich), and @derari's prototype** — three independent BPMN-for-Mermaid implementations. The maintainers have at minimum approved the concept (#7699) and a PR volunteer is actively working on it.

**Recommended next action:** Wait. Do not post a second comment on any issue until @derari's PR materializes and maintainer review reveals what syntax/approach is being favored. A second comment before a PR exists would add noise without leverage. The strategic options at that point are: (a) engage constructively on the open PR as a reviewer, (b) offer bpmn-beta's test suite and corpus as a contribution to whichever PR is moving, or (c) post a second comment with the syntax-comparison angle if the PR adopts a verbose/XML-flavored approach. Re-check reply state on or after 2026-09-07 (30 days).

**Phase D @derari PR check — 2026-08-21:**

Checked via GitHub API (mermaid-js/mermaid PR search + @derari repo scan). Today is 2026-08-21 — three weeks after @derari expressed PR intent on 2026-07-31.

**Result: No PR exists.** @derari has not opened a pull request against mermaid-js/mermaid. There is also no fork of mermaid-js/mermaid in @derari's public repo list.

**@derari's `mermaid-bpmn` repo status (as of 2026-08-21):**

| Property | Value |
|---|---|
| Repo | `derari/mermaid-bpmn` (TypeScript, not a fork) |
| Created | 2026-07-24 |
| Last push | 2026-08-09 |
| Stars | 5 |
| Live demo | https://derari.github.io/mermaid-bpmn/editor |

Recent commits (most recent first):

| Date | Commit |
|---|---|
| 2026-08-08 | feat: bpmn import |
| 2026-08-02 | feat: add auto layout |
| 2026-08-01 | feat: allow ports on every entity; settle auto port sides from the real layout |
| 2026-07-30 | feat: improved line routing; release 1.1.0 |

**Intelligence from @derari's 2026-07-31 comment on issue #2623** (the PR-intent comment, confirmed verbatim):

> *"@knsv I have started using mermaid bpmn at my job and, in the process, I think I have ironed out most issues. I would be interested in contributing this as a PR. Some questions before I start: 1) question for everyone: thoughts/comments on the syntax? 2) the parser is just a bunch of regexes. is it important that I use langium? 3) I build a rather complex system for routing lines to nested objects which change layout direction. It is disabled by default, but can be enabled if needed."*

**What this reveals about @derari's technical approach:**

- **Regex-based parser**: Same pattern as bpmn-beta. @derari is unsure whether Langium is required — this is the same strategic question bpmn-beta faces. If maintainers say Langium is required, both prototypes have an equivalent migration cost.
- **BPMN XML import** (added 2026-08-08): @derari is adding round-trip import from BPMN 2.0 XML — a meaningful differentiator bpmn-beta explicitly defers (see §5.3). This could be a significant advantage in the PR review.
- **Complex auto-layout** (added 2026-08-02): Graph layout with nested objects and configurable direction — more complex than bpmn-beta's current flat/pool layout.
- **Ports on entities** (2026-08-01): Suggests fine-grained control over connection attachment points, consistent with a more complete BPMN connector model.

**Reply state update — issues #7699, #2623, #660 as of 2026-08-21:**

No new maintainer replies to @OKHP3 on any issue since 2026-08-05. The last maintainer comment on #2623 was @pbrolin47 (COLLABORATOR) on 2026-06-12. @knsv's last substantive engagement on #2623 was 2026-05-28.

**Interpretation:** @derari is still in pre-PR preparation — solving complex layout, adding BPMN import, and polishing the 1.x release. The 2026-08-09 last push suggests they are still active but not yet PR-ready. The BPMN import feature specifically is a non-trivial addition that signals @derari's PR may target import/export interoperability that bpmn-beta's scope explicitly excludes.

**Revised recommended next action:** Continue to wait. The engagement window remains: when @derari opens a PR, engage as a reviewer with the syntax-comparison angle and the bpmn-beta corpus as a reference test suite. **Priority monitoring signal: watch `derari/mermaid-bpmn` for a new fork of `mermaid-js/mermaid` appearing in @derari's repos — that is the clearest pre-signal of an imminent PR.** Next scheduled check: 2026-09-07 (per task #259 re-check target).

**Phase D scheduled re-check — 2026-08-21 (ahead of 2026-09-07 target):**

Formal 30-day re-check ran 16 days early. GitHub API queried for new comments on #7699, #2623, and #660 since 2026-08-07. Results:

| Issue | New comments since 2026-08-07 | Maintainer reply to OKHP3? | @derari activity |
|---|---|---|---|
| **#7699** | 0 | No | — |
| **#2623** | 0 | No | — |
| **#660** | 0 | No | — |

**@derari status as of 2026-08-21:** No PR opened against mermaid-js/mermaid. No fork of the repo in @derari's public repositories. Last push to `derari/mermaid-bpmn` was 2026-08-09 (BPMN import feature). See Phase D @derari PR check above for full detail.

**Overall read:** The competitive field is stable — no new entrants, no maintainer movement, no DFKI PR. The 2026-08-05 outreach comments remain unanswered by any maintainer at 16 days. Silence at this stage is normal for Mermaid (the team is small and the queue is long). The recommended action remains: wait for @derari's PR or a maintainer signal before posting a second comment.

**Next scheduled check:** When @derari opens a Mermaid PR (watch `derari/mermaid-bpmn` for a fork of `mermaid-js/mermaid`), or 2026-10-05 (60 days from outreach), whichever comes first.

**Phase E — Wider distribution push — sequenced 2026-08-07:**

> **Publication check, 2026-12-27.** npm lists [`@okhp3/mermaid-diagram-bpmn@0.2.0`](https://www.npmjs.com/package/@okhp3/mermaid-diagram-bpmn/v/0.2.0)
> as `latest`. A clean install of the published package with Mermaid 13.0.0 passed all 29
> [smoke test assertions](../../fixtures/plugin-smoke/smoke.mjs). The check below records the August release.

**Historical prerequisite check (August 2026)**

**Prerequisite check:** npm publication confirmed live: `@okhp3/mermaid-diagram-bpmn@0.1.1` published 2026-08-06, `npm view @okhp3/mermaid-diagram-bpmn` returns `0.1.1`. Install path (`npm install @okhp3/mermaid-diagram-bpmn`) and smoke test (12/12) CI-gated in `publish-npm.yml`. Prerequisite is met.

**Channel selection:** LinkedIn first (lower risk; professional network; controlled feedback loop), then HN Show HN 24–48 hours after LinkedIn engagement is assessed. HN is selected over r/programming, r/devtools, and Product Hunt because the primary target segment — developers writing technical documentation — is HN's core audience, and HN culture rewards working prototypes with honest technical detail and open acknowledgement of competing approaches.

**Sequencing rules:**
1. Do not post to HN before the LinkedIn post has at least 6 hours of settled engagement.
2. Post the HN submission on a weekday (Tuesday–Thursday), 8–10 AM PT.
3. Do not post to both channels on the same day.
4. Put the link in a LinkedIn *comment*, not in the post body's first paragraph.
5. No superlatives: no "first", "only", "zero competitors". Acknowledge the DFKI #7699 parallel proposal directly. Do not use the "$300B BPM industry" figure. Do not mention "zero BABOK skills" (claim is no longer accurate — see strategy.md).

---

**Updated 2026-12-23:** both drafts below had stale version, size and test figures. Recheck every status claim, including the other proposals (#9252 is newer than these drafts), before posting.

**LinkedIn post draft (build-in-public, ready to publish) — refreshed 2026-09-20:**

Refresh notes: the 2026-08-07 draft had a DSL syntax bug (`gateway` is not a valid keyword; corrected to `xor` per `app/docs/dsl-spec.md`), stale stats (717 tests / 5.68 kB), and named only the DFKI #7699 parallel proposal. This version fixes the syntax, updates stats to the 2026-08-23 capability-ledger baseline (846 tests — the most recent sourced figure available; confirm against a live run before posting if one exists), and extends the competitive acknowledgment to cover Filipsajdak's #8160 PR series (opened 2026-09-10). Em dashes removed throughout per brand voice rules; the closing "happy to answer questions" line is kept deliberately as a soft CTA appropriate to a post (the hard-ending rule applies to articles, not posts).

Post this as body text; add the link (https://okhp3.github.io/mermaid-diagram-bpmn/) as the first comment, not in the post itself.

> Six months ago I needed to document a process workflow in a GitHub PR, and hit the same wall I'd hit a dozen times before. Draw.io produces a binary blob. BPMN XML is machine-readable but not human-writable. Mermaid is ideal for sequence and flowchart diagrams, but it has no BPMN type.
>
> So I built a prototype: `bpmn-beta`, an external Mermaid diagram type plugin. Pools, lanes, tasks, gateways, message flows, authored as plain text, rendered to BPMN-shaped SVG in the browser. No bpmn-js dependency, no XML.
>
> ```
> process-map
>
> pool procurement "Procurement" {
>   lane buyer "Procurement Officer" {
>     start s1 "Request Submitted"
>     task:user t1 "Review Request"
>     xor g1 "Approved?"
>     end e1 "Order Placed"
>     end e2 "Request Rejected"
>   }
>   s1 --> t1 --> g1
>   g1 --> e1: "yes"
>   g1 ==> e2: "no"
> }
> ```
>
> Worth being upfront: this isn't the only approach in the Mermaid community right now. There's a parallel proposal in the Mermaid issues (#7699, from DFKI researchers) with both a concise default layer and a more detailed layer, still evolving. A separate contributor has draft PRs exploring native core support (#8160 series). A source-linked comparison of all three lives on the demo site.
>
> Alongside the diagram plugin, I've been building a 15-skill agent suite (BP-SKILL), SKILL.md-format workflows for the full process documentation lifecycle from elicitation through publication. Researchers at Polytechnique Montréal found that Mermaid achieves the highest overall score across six criteria when evaluating nine process model representations for LLM-based process modeling (arXiv 2507.11356). The thesis: a Mermaid-flavoured BPMN DSL sits at the intersection of the two representations that perform best.
>
> Status, plainly: version 0.4.0 is on npm and needs Mermaid 13. It covers a documented BPMN 2.0 descriptive subset. The syntax may change before 1.0. Demo and GitHub in the comments. Happy to answer questions about the parser or layout.
>
> #BPMN #Mermaid #ProcessModeling #DiagramsAsCode #OpenSource #BuildInPublic

*Comment text (first comment under the post):*
> Demo and playground: https://okhp3.github.io/mermaid-diagram-bpmn/
> npm: https://www.npmjs.com/package/@okhp3/mermaid-diagram-bpmn
> GitHub: https://github.com/OKHP3/mermaid-diagram-bpmn

---

**HN Show HN post draft (ready to submit):**

*Title:* `Show HN: bpmn-beta – BPMN process diagrams as readable text, without XML or bpmn-js`

*Post body (submitted with the title; keep to ~4–6 paragraphs):*

> BPMN (Business Process Model and Notation) is the standard for process diagrams, but every authoring tool requires either XML or a graphical modeler. I wanted process diagrams that live in a git repo alongside code, the way Mermaid works for sequence and flowchart diagrams.
>
> `bpmn-beta` is a Mermaid external diagram type plugin. You write pools, lanes, tasks, events, gateways, sub-processes, data and message flows in a text DSL; it draws BPMN-style shapes in the browser with no bpmn-js dependency.
>
> There's a parallel BPMN proposal for Mermaid core (issue #7699, by DFKI researchers). Its author has proposed both a simple default layer and a detailed BPMN-aware layer; the design is still evolving. The proposal targets full BPMN 2.0, while mine targets the Descriptive Conformance subset used in documentation-grade diagrams. A source-linked side-by-side syntax comparison is on the demo site at /comparison.
>
> Technical details: a hand-written TypeScript parser that reports every line it cannot read, its own layout with routed connectors, and SVG output that takes its colors from the Mermaid theme. Version 0.4.0 is on npm and needs Mermaid 13.
>
> The repo also includes a 15-skill agent suite (BP-SKILL) — SKILL.md-format workflows for business process documentation from elicitation through publication.
>
> Demo: https://okhp3.github.io/mermaid-diagram-bpmn/
> npm: https://www.npmjs.com/package/@okhp3/mermaid-diagram-bpmn
> GitHub: https://github.com/OKHP3/mermaid-diagram-bpmn

---

**Post status as of 2026-09-20:** LinkedIn draft refreshed (syntax bug fixed, stats updated, Filipsajdak #8160 series acknowledged) and passed through `okhp3-linkedin-voice`. Still not yet published — posting is a human action. HN draft has the same staleness issues (717 tests, `gateway` keyword bug, single-competitor framing) and was not refreshed in this pass; refresh it before it's actually queued, per sequencing rule 1 (HN follows LinkedIn by 24-48h). Update this section with post URLs and dates when published, and add an initial response summary after 12 hours of monitoring.

**Reply monitoring checklist (fill in when posts go live):**
- [ ] LinkedIn post URL: ___
- [ ] LinkedIn post published: ___ (date/time)
- [ ] LinkedIn 12-hour response summary: ___
- [ ] HN post URL: ___
- [ ] HN post published: ___ (date/time, after LinkedIn engagement assessed)
- [ ] HN 12-hour response summary: ___

**Stage 2 — Engage with maintainers (60–180 days):**
- Open a parallel Mermaid issue specifically for `bpmn-beta` if #7699 has not progressed, framed as a complementary lightweight alternative, with a working PR or working external plugin as evidence.
- Reach out to Mermaid Chart (Knut Sveidqvist directly via the open-source repo) and the DFKI authors (Emrich, IWi/DFKI Saarbrücken) to explore syntax-convergence — open-source norms favor collaboration over forking.
- Build out the LLM-evaluation evidence: publish a small benchmark of GPT-5/Claude/Gemini generating bpmn-beta vs. BPMN XML vs. DFKI syntax for the same 20 process descriptions.

**Stage 3 — Decide the commercial wedge (180+ days):**
- Decide whether to invest in the BPMN-XML round-trip (highest commercial value, highest cost) or remain a pure-documentation tool (lowest cost, strongest open-source credibility).
- Benchmark to revisit: if bpmn-beta has ≥1,000 weekly npm downloads, ≥3 third-party integrations (GitHub Action, VS Code extension, etc.), or a public adoption by a recognized docs platform, prioritize the round-trip converter; otherwise hold.

**Benchmarks that should change the strategy:**
- If Mermaid maintainers merge or actively endorse #7699: pivot to a "compatibility wrapper" that emits #7699's syntax from a more concise surface DSL, rather than competing head-on.
- If Mermaid Chart announces BPMN: pivot to deep integration with Mermaid Chart (the open-source plugin remains; commercial differentiation moves to round-trip and AI-generation tooling).
- If the Emrich & Hollax 2025 DFKI paper publishes with strong empirical results: cite it, do not dismiss it; co-author a comparison response if the data allow.
- If arXiv 2507.11356 is followed by a BPMN-specific representational study from the Polytechnique Montréal group: ensure bpmn-beta is included in the comparison set.

---

## Caveats

- **All market-research figures are vendor-funded.** Research Nester, Fortune Business Insights, Precedence Research, Grand View Research, MarketsandMarkets, and Straits Research are commercial firms whose primary product is selling reports to vendors in the markets they size. Treat all dollar figures as directional ranges, not as authoritative.
- **Mermaid Chart's "8 million users" claim** is a company press-release figure (TechCrunch, 20 March 2024) with no independent verification; treat as a vendor claim.
- **The Emrich & Hollax 2025 DFKI paper is not publicly available** as of the 2026-08-22 review — it is explicitly described in issue #7699 as in preparation. The source check cannot prove that the paper has no DOI or preprint, so do not cite it as published peer-reviewed work without independently verifying that.
- **Maintainer engagement on #7699: the issue was approved by 2026-06-12** (per @pbrolin47/COLLABORATOR on #2623) and a contributor (@derari) has volunteered to submit a PR. The prior "zero engagement" note is superseded. See Phase D reply-state check above for the current competitive picture.
- **Mermaid star/user counts** vary across sources (~65k–78k stars; 8M users) and reflect different snapshot dates between 2024 and 2026.
- **The BPMN "de facto standard" framing is consensus in academic and industry literature** but BPMN is not without critics; some communities (DEMO, Petri-net formalism, ArchiMate at enterprise-architecture level) treat BPMN as one notation among several.
- **bpmn-beta has no public adoption metrics yet.** Avoid any framing that implies traction the project does not yet have.
- **Source-quality flags:** Wikipedia, Grokipedia, Medium posts, and LinkedIn posts in the source list have been used only where the underlying primary source is also cited; treat them as starting points, not authorities.
