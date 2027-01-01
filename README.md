# BPMN for Mermaid: process-map and the BP-SKILL agent suite

**Text-first. Standards-aware. Git-native.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/order-fulfillment-dark.svg">
  <img src="docs/assets/order-fulfillment-light.svg" alt="Order fulfillment. In the pool Web Shop, the lane Sales checks an order and declines it or passes it to the lane Warehouse, which packs the goods and warns of a delay after two days. Three messages connect Web Shop with the pool Customer.">
</picture>

The plugin drew this from [31 lines of text](#a-sample).

This repository contains three related assets:

1. **process-map**: a text-first DSL for BPMN process diagrams, drawn by a Mermaid 13 plugin. No XML and no BPMN runtime. Process models live next to your code and diff like it.

2. **A playground app**: a live workbench, the DSL reference, worked examples, and the Agent Skills browser. Deployed at [okhp3.github.io/mermaid-diagram-bpmn](https://okhp3.github.io/mermaid-diagram-bpmn/).

3. **BP-SKILL v0.4**: a 15-skill Business Process Agent Skill Suite packaged in the Agent Skills open standard. The repository also carries five supplemental packages outside the 15-skill pipeline. `process-map` is the visual output layer of a broader business process documentation methodology.

---

## User guide

Open **Guides → User guide** in the app to explore three diagrams, open the
same examples in the Workbench or print the guide. For a real process, use the
[handbook](docs/guide/workbench.md) to choose between a sketch, a brief and
a transcript. The [illustrated reference](docs/guide/README.md) covers syntax,
embedding, process capture and troubleshooting.

Give your agent the [agent reference](docs/guide/agents.md) and a short
request. The [task list](docs/guide/agent-tasks.json) pairs each request with
the input it needs and the result to check. Both are indexed in
[`llms.txt`](app/public/llms.txt).

If a diagram draws or reads wrong, [report the problem](https://github.com/OKHP3/mermaid-diagram-bpmn/issues/new?template=diagram-problem.yml).
If you don't know how to draw something, [ask](https://github.com/OKHP3/mermaid-diagram-bpmn/issues/new?template=process-question.yml).
You don't need to know BPMN to ask. Issues are public, so change real names first.

## Current status

**Version 0.4.1 is on npm. It needs Mermaid 13.** Use 0.1.1 only with Mermaid 12.4.1 or earlier. The peer dependency declared by 0.1.1 allows Mermaid 13, but rendering fails with `plugin.parse is not a function`. If you see that error on Mermaid 13, upgrade the plugin to 0.2.0 or later.

| Area | Status |
|---|---|
| Language | A documented BPMN 2.0 descriptive subset. Unstable before 1.0 |
| Errors | Every line is read or reported, with line and column |
| Layout | One column grid across pools and lanes, routed connectors, wrapped labels |
| Mermaid plugin | 0.4.1 (`DiagramPlugin`), browser-tested against `mermaid@13.0.0` |
| Output | SVG in the host theme, and the same process drawn in text characters |
| Loading | `registerPlugins`, lazy entry, script tag, `mermaid render --plugin` |
| Editors | Errors, hover, rename, completion and outline through Mermaid's language server, with plugins allowed |
| npm | 0.4.1 for Mermaid 13. 0.1.1 for Mermaid 12.4.1 and earlier |
| Upstream Mermaid | Not decided. See [#9252](https://github.com/mermaid-js/mermaid/issues/9252) |

It is not a BPMN engine. The plugin does not read or write BPMN XML. The [visual modeling skill](skills/okhp3-visual-process-modeling/references/bpmn-file-exchange.md) converts between the text and `.bpmn` files of other tools. The [maturity baseline of 2026-08-22](docs/maturity-evidence-baseline-2026-08-22.md) records an earlier version; it does not show external adoption.

---

## What it draws

| Group | Elements |
|---|---|
| Events | Start, intermediate, throw, boundary (interrupting or not), end, with BPMN triggers |
| Activities | Seven task types and the plain task, sub-processes and call activities (collapsed and expanded), calls of a single task, and markers for loops, repeated work and compensation |
| Gateways | Exclusive, parallel, inclusive, event-based, complex |
| Flows | Sequence, conditional, default, message, association |
| Data and artifacts | Data objects, inputs, outputs, collections, data stores, notes, groups |
| Participants | Pools, including pools without contents, and lanes (one level). Since 0.3.0 also inside sub-processes and calls. |
| Levels of detail | One text from stages to single actions. Fold sub-processes, or draw one as a page (since 0.3.0) |
| Links | An event, an activity or a gateway opens the page behind it (since 0.3.0) |

**Not drawn:** event sub-processes, transactions, lanes in lanes, vertical layout, choreography and conversation diagrams. The [coverage table](app/docs/conformance.md) compares this with BPMN 2.0.2 Table 2.1. The [DSL specification](app/docs/dsl-spec.md) has the syntax.

---

## Why this exists

I didn't set out to build a product. I saw a gap and it needed fixing. People have asked for BPMN in Mermaid [since 2018](https://github.com/mermaid-js/mermaid/issues/660), and the [request from 2022](https://github.com/mermaid-js/mermaid/issues/2623) is still open. In May 2026 I started on it here.

The notation was only one of the gaps. The missing visual templates looked like an even bigger miss to me, and [Mermaid Theme Builder](https://github.com/OKHP3/mermaid-theme-builder) is my answer to that. And the part I know best happens before there is anything to draw. Somebody has to ask the people who do the work what they do, in what order, and what happens when it goes wrong, and then write it down so that others can check it. The agent skills in this repository are for that, and they are the contribution I care about most.

Jamie Hill, OverKill Hill P³

| Repository | What it owns |
|---|---|
| **mermaid-diagram-bpmn** (this one) | The `process-map` language and plugin, and the skills that turn a conversation into a process record and a diagram |
| [mermaid-theme-builder](https://github.com/OKHP3/mermaid-theme-builder) | How Mermaid diagrams look: palettes, theme code, and the skills for styling, repairing and publishing them |
| [skillz](https://github.com/OKHP3/skillz) | The catalog where the skills can be found and installed. A skill that another repository owns is a copy there |
| [first-diagram-is-a-liar](https://github.com/OKHP3/first-diagram-is-a-liar) | The essay and field guide this grew out of, kept as published |

---

## Using the plugin

For process owners and analysts, start in the [workbench](https://okhp3.github.io/mermaid-diagram-bpmn/playground).
Choose an example, then use Diagram, Source, or Split view to review and refine it.
Edits are saved as separate recovery drafts in this browser. Use **Recover saved work**
to open a copy of an earlier draft, and download `.mmd` source for a durable backup.
Shared URLs include the source text; share only process information you intend to disclose.
SVG export, source downloads, and all developer and skill routes remain available.

### Mermaid integration

```sh
npm install mermaid@13 @okhp3/mermaid-diagram-bpmn
```

The [package guide](lib/bpmn-plugin/README.md) has the other ways to load it, and how to build it from this source.

```typescript
import mermaid from 'mermaid';
import { bpmnPlugin } from '@okhp3/mermaid-diagram-bpmn';

mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
await mermaid.registerPlugins([bpmnPlugin]);
const source = `process-map
start s1 "Request in"
task:user t1 "Review request"
xor g1 "Approved?"
end e1 "Approved"
end e2 "Rejected"
s1 --> t1 --> g1
g1 --> e1: "yes"
g1 ==> e2: "no"`;
const { svg } = await mermaid.render('review', source);
const { text } = await mermaid.render('review-text', source, { format: 'ascii' });
```

The second call draws the process in characters, for terminals, code comments and pull requests:

```text
           ╭─ user ─────────╮ Approved?
   ( )────►│ Review request ├───►<X>─ yes ─►(●)
Request in ╰────────────────╯     /       Approved
                                  └ no ────►(●)
                                          Rejected
```

Pass `ascii: { charset: 'ascii' }` for 7-bit characters. The playground copies this drawing with one button.

Layout is automatic. All lanes and pools share one set of columns, so a handoff always reads left to right. Connectors run on horizontal and vertical lines and go around shapes. Labels wrap, and shapes grow to fit them. See [how it works](app/docs/architecture.md).

Until 0.3.0 a diagram started with `bpmn-beta`. Mermaid's own BPMN diagram is proposed with that word ([#9252](https://github.com/mermaid-js/mermaid/issues/9252)), so version 0.4.0 moved to `process-map`. The old word is still read, with a warning, and `npx @okhp3/mermaid-diagram-bpmn docs --new-keyword` changes it in a folder of files. The indented spelling of the proposal is read too.

See the [Plugin Setup page](https://okhp3.github.io/mermaid-diagram-bpmn/plugin) for the full guide including version compatibility, testing notes, and DSL reference links.

---

## A sample

```text
process-map
title Order fulfillment

pool shop "Web Shop" {
  lane sales "Sales" {
    start:message s1 "Order received"
    task:user t1 "Check order"
    xor g1 "In stock?"
    task:send t2 "Decline order"
    end e1 "Declined"
  }
  lane stock "Warehouse" {
    task:manual t3 "Pack goods"
    boundary:timer b1 "2 days" on t3 non-interrupting
    task:send t4 "Warn of delay"
    end e3 "Warned"
    end e2 "Shipped"
  }
  s1 --> t1 --> g1
  g1 --> t3: "yes"
  g1 ==> t2: "no"
  t2 --> e1
  t3 --> e2
  b1 --> t4 --> e3
}

pool customer "Customer"

customer ~~> s1: "order"
t2 ~~> customer: "refusal"
t4 ~~> customer: "delay notice"
```

Paste this into the [live playground](https://okhp3.github.io/mermaid-diagram-bpmn/playground) to see the SVG output. If a deep link is unavailable in a static host, use the [root app](https://okhp3.github.io/mermaid-diagram-bpmn/) and open Playground from the app navigation.

---

## OKHP³ Visual Language Stack

BPMN for Mermaid owns capturing a process and drawing it. It's part of a family of projects built on [ReFolDec](https://github.com/OKHP3/refoldec), the theory of folding an idea up into finished work and unfolding it back into parts. The [family map](https://github.com/OKHP3/refoldec/blob/main/ECOSYSTEM.md#the-family-map) shows every project and what it owns.

See [docs/strategy.md](./docs/strategy.md#okhp³-visual-language-stack) for where this project's job stops and the next one's starts.

---

## Project surfaces

| Surface | Purpose |
|---|---|
| [Public project page](https://overkillhill.com/projects/bpmn-for-mermaid/) | OverKill Hill P³ project home and public positioning |
| [Live playground](https://okhp3.github.io/mermaid-diagram-bpmn/playground) | In-browser `process-map` parser and SVG renderer |
| [Root app](https://okhp3.github.io/mermaid-diagram-bpmn/) | GitHub Pages application shell |
| [Agent Skills Browser](https://okhp3.github.io/mermaid-diagram-bpmn/skills) | Browse, explore, and download the BP-SKILL suite |
| [DSL Reference](https://okhp3.github.io/mermaid-diagram-bpmn/dsl) | Element vocabulary and syntax rules |
| [Architecture](https://okhp3.github.io/mermaid-diagram-bpmn/architecture) | Parser, layout, drawing and plugin design |
| [Roadmap](https://okhp3.github.io/mermaid-diagram-bpmn/roadmap) | What ships next |
| [Replit dev surface](https://replit.com/t/overkill-hill/repls/BPMN-for-Mermaid) | Active development workspace |
| [Strategy doc](docs/strategy.md) | Positioning, thesis, upstream engagement plan |
| [Version checklist](docs/version-checklist.md) | Completion criteria for each release |
| [Technology inventory](docs/technology-inventory.md) | Current and latest stable technology versions |
| [Delegation program](docs/delegation/README.md) | Bounded agent duties, dependencies, budgets, and executable receipt gates |

---

## Standards and compatibility references

| Resource | Link |
|---|---|
| BPMN standard home | https://www.bpmn.org/ |
| Who governs the skill format, and how the process skills began | [Whose format is it now?](./docs/agent-skills-standard-ownership-how-bp-skill-process-skills-began.md) |
| Where the process skills could be listed | [Skill catalogs and their rules](./docs/skill-catalog-listings.md) |
| OMG BPMN 2.0.2 specification | https://www.omg.org/spec/BPMN/2.0.2/PDF |
| Specification PDF in this repo | [app/standards/omg-bpmn-2.0.2-formal-specification.pdf](./app/standards/omg-bpmn-2.0.2-formal-specification.pdf) |
| BPMN compliance reference | [app/standards/bpmn-spec-reference.md](./app/standards/bpmn-spec-reference.md) |
| Mermaid compatibility notes | [docs/mermaid-compatibility.md](./docs/mermaid-compatibility.md) |
| How often public agent skills draw a process, with a count you can repeat | [Public skill count](./docs/public-skill-count.md) |
| What each check caught in the Mermaid 13 rebuild, and open release steps | [The merge that outran the release](./docs/checks-that-caught-defects-in-mermaid-13-rebuild-release.md) |
| Process review and source evidence | [Does a refused order reach shipping?](./docs/checking-bpmn-decision-paths-across-eight-mermaid-repositories.md) |
| Engine and skill defects, with reading coverage | [Two defaults, one survivor](./docs/bpmn-engine-skill-defects-found-by-reading-eight-mermaid-repositories.md) |
| Decisions, corrections and closed items from project conversations | [The claim that outlived its correction](./docs/project-decisions-stale-claims-found-in-bpmn-mermaid-conversations.md) |
| Upstream commitments, and labels that turn into numbers | [A step called 001](./docs/mermaid-bpmn-upstream-commitments-labels-that-turn-into-numbers.md) |
| DSL specification | [app/docs/dsl-spec.md](./app/docs/dsl-spec.md) |

---

## Repository structure

```text
mermaid-diagram-bpmn/
  app/                         React/Vite application package
    src/                       Application source
      data/skills-registry.ts  Canonical skill data
      pages/AgentSkills.tsx    Skills browser page
      pages/SkillDetail.tsx    Individual skill detail page
      lib/                     Parser, layout, router, scene, renderer, plugin
    examples/                  Canonical process-map examples
    public/
      skills/                  Generated SKILL.md files
      context/                 Generated variable layer templates
    scripts/
      generate-skill-files.mjs Pre-build asset generator
    docs/                      App and plugin documentation
    standards/                 BPMN reference material
  skills/                      BP-SKILL agent skill packages
  context/                     Variable layer configuration templates
  docs/                        Extended repository documentation
  evals/                       BP-SKILL quality evaluation suite
```

---

## BP-SKILL Agent Skill Suite

Skills are the AI analogue of SOPs: executable, version-controlled, portable instruction sets that auto-activate on semantic match.

BP-SKILL packages the business process documentation lifecycle as 15 core SKILL.md files conforming to the Agent Skills open standard. The central handoff artifact is `PNS.md`, a Process Narrative Specification that every process skill either reads or enriches.

### The pipeline

```text
LAYER 1: DISCOVERY
  01 okhp3-process-intake-and-scope
  02 okhp3-stakeholder-and-role-mapping
  03 okhp3-elicitation-interviews

LAYER 2: NARRATIVE
  04 okhp3-as-is-process-capture
  05 okhp3-process-narrative-authoring
  07 okhp3-process-gap-exception-analysis
  08 okhp3-future-state-change-strategy
  10 okhp3-process-validation-scoring

LAYER 3: VISUAL AND DECISION MODELING
  06 okhp3-visual-process-modeling
  09 okhp3-decision-model-authoring

LAYER 4: OPERATIONAL
  11 okhp3-process-measures-controls
  12 okhp3-sop-work-instructions

LAYER 5: GOVERNANCE
  13 okhp3-raci-governance-matrix
  14 okhp3-sipoc-generation

LAYER 6: PUBLICATION
  15 okhp3-publication-handoff-packaging
```

To install them in Claude Code, type this in a session:

```text
/plugin install bp-skill --marketplace OKHP3/mermaid-diagram-bpmn
```

It brings the 15 skills and three that read or compare existing records. See [docs/agent-skills-install.md](./docs/agent-skills-install.md) for GitHub Copilot, Codex, Gemini CLI and Cursor, for single skills, and for the full suite download.

The repository also contains support/meta skills and two recommended, not-yet-core extensions for the reverse direction: `okhp3-bpmn-to-process-narrative` reconstructs a draft PNS from process-map text, and `okhp3-bpmn-recoverability-audit` reports which narrative fields the diagram can and cannot support. They remain outside the 15-skill public application catalog until independent holdout evidence and a catalog decision are complete.

To compare how sites, teams, or revisions handle one process, use the standalone [process version comparison skill](skills/okhp3-process-version-comparison/README.md). It puts two or more process records side by side and traces shared steps, differences, and open questions to the source records.

---

## What process-map is, and is not

**It is:**

- A readable DSL for a documented BPMN 2.0 descriptive subset
- Text-first and Git-native
- Designed to work inside a Markdown code fence
- AI-generatable and intended to reduce syntax repair loops
- An external Mermaid diagram plugin, and a possible basis for an upstream contribution

**It is not:**

- Executable BPMN
- A format that other BPMN tools open. A [script in the visual modeling skill](skills/okhp3-visual-process-modeling/references/bpmn-file-exchange.md) converts to and from BPMN 2.0 XML
- Full BPMN 2.0 conformance
- A process engine or token simulator
- A stable 1.0 language yet

---

## Development

```bash
# Install dependencies
pnpm install

# Start dev server
pnpm --filter @workspace/mermaid-diagram-bpmn run dev

# Build for production
pnpm build

# Run tests
pnpm --filter @workspace/mermaid-diagram-bpmn run test

# Typecheck all packages
pnpm run typecheck

# Generate SKILL.md files from the registry
pnpm --filter @workspace/mermaid-diagram-bpmn run skill:generate
```

---

## Contributing

This project welcomes contributions in three areas:

**process-map DSL**: syntax proposals, shape corrections, pool/lane improvements, and plugin compatibility work. Open an issue first for syntax changes because syntax stability is the gating concern for upstream Mermaid submission.

**BP-SKILL agent skills**: new skills, skill improvements, additional variable file schemas, and eval fixtures. Read [docs/bp-skill-contributing.md](./docs/bp-skill-contributing.md) before submitting.

**React playground app**: UI improvements, new pages, accessibility improvements, and example coverage. Match the existing component patterns and styling tokens.

All contributions must pass `pnpm --filter @workspace/mermaid-diagram-bpmn run test`, `pnpm run typecheck`, and `pnpm build` before review.

## License

MIT. See [LICENSE](./LICENSE).
