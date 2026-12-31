# Product Brief — BPMN for Mermaid

**Project:** BPMN for Mermaid (`mermaid-diagram-bpmn`)
**Owner:** Jamie Hill / OverKill Hill P³
**Status:** Contributor prototype. Version 0.4.0 is on npm, for Mermaid 13
**Last updated:** 2026-12-23

---

## What it is

BPMN for Mermaid is an external Mermaid diagram type for business process modeling. It reads a documented BPMN 2.0 descriptive subset written as text. It draws in Mermaid hosts that load the plugin. Stock GitHub and Notion are not assumed to load it.

The source targets `mermaid@13.0.0` and registers with `mermaid.registerPlugins([bpmnPlugin])`. The path is an external plugin first. Whether any of it goes upstream is not decided.

---

## The problem it solves

Mermaid is the dominant text-to-diagram tool in developer documentation. It has no native BPMN diagram type. Business analysts, architects, and developers who want version-controllable process diagrams must either misuse `flowchart`, leave Markdown, or use heavyweight tools like bpmn-js or Camunda Modeler that have fundamentally different design goals.

`process-map` fills this gap with a Mermaid-idiomatic DSL:

```
process-map
start s1 "Order Received"
task:user t1 "Review Order"
xor g1 "Valid?"
task t2 "Fulfil Order"
end e1 "Order Fulfilled"
end e2 "Order Rejected"
s1 --> t1 --> g1
g1 --> t2: "yes"
g1 ==> e2: "no"
t2 --> e1
```

---

## Core workflow

```
process-map text → detect → parse → layout → scene → SVG or text
```

1. **Write** the text in any file or Markdown block
2. **Detect** the `process-map` header
3. **Parse** every line or report it with line and column
4. **Layout** on one column grid with routed connectors
5. **Draw** one scene, used by the plugin and the playground
6. **Preview** in the playground with pan and zoom

---

## Non-goals (v1)

- No BPMN XML in the plugin or the playground. A script in the visual modeling skill converts files (DEC-037)
- No full BPMN 2.0 execution semantics
- No bpmn-js runtime dependency
- No backend, login, or cloud storage
- No choreography or conversation diagrams

---

## Target audience

| Persona | Goal | How this helps |
|---|---|---|
| Mermaid contributor | Reuse a tested implementation for other BPMN work | Working DSL + plugin + tests to build on |
| Mermaid maintainer | See how a BPMN plugin uses the plugin contract | Complete spec, tests, playground, compatibility doc |
| Developer/BA | Write BPMN as code in Markdown | Text-first, version-controllable process diagrams |
| BPMN practitioner | Validate notation correctness | Playground for live feedback |

---

## What has been built

- A parser for the language in the [DSL specification](./dsl-spec.md)
- Layout, routing and BPMN shapes for the documented subset ([coverage table](./conformance.md))
- A Mermaid 13 `DiagramPlugin`, tested with a real host in the app test suite
- A playground and documentation site on GitHub Pages
- Canonical examples in `app/examples/`
- Version 0.4.0 on npm, for Mermaid 13. Version 0.1.1 uses the earlier Mermaid API and does not work there

## What is still missing

- A stable DSL (it may change before 1.0)
- Event sub-processes, transactions, nested lanes
- Review of the notation by BPMN practitioners

Run `cd app && pnpm test` for the current test results.

---

## Competitive context

[Mermaid issue #7699](https://github.com/mermaid-js/mermaid/issues/7699) (filed 2026-05-02 by Andreas Emrich, DFKI) proposes a BPMN implementation with academic backing. [#9252](https://github.com/mermaid-js/mermaid/issues/9252) proposes a first-party `@mermaid-js/diagram-bpmn` with the keyword `bpmn-beta`, which was this project's until version 0.3.0. It is open and undecided as of 2026-12-30. See [DEC-027 and DEC-039](./decisions.md) and [the strategy note](../../docs/strategy.md).

---

## Stack context

BPMN for Mermaid is the process-structure and notation layer of the OKHP³ Visual Language Stack. It sits between the agent workflow layer (skillz / BP-SKILL, which elicits and narrativizes process intent) and the visual governance layer (Mermaid Theme Builder, which applies renderer profiles and palette contracts to diagram output). The recursive transformation theory that frames this layered fold/unfold approach is ReFolDec. For every related project, see the [family map](https://github.com/OKHP3/refoldec/blob/main/ECOSYSTEM.md#the-family-map). For scope separations, see [docs/strategy.md](../../docs/strategy.md).

---

## Disclaimer

BPMN for Mermaid is a personal OverKill Hill P³ project by Jamie Hill. It is not affiliated with the mermaid-js maintainers, Mermaid Chart, Mermaid.ai, or any standards body. It implements a documented descriptive subset of BPMN 2.0 — it does not claim full BPMN 2.0 compliance.
