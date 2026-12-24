# BPMN 2.0.2 Specification Reference

**Standard:** Business Process Model and Notation (BPMN) Version 2.0.2
**Issuing body:** Object Management Group (OMG)
**Document number:** OMG Document Number: formal/2013-12-09
**ISO publication:** ISO/IEC 19510:2013
**Status in this project:** Authoritative notation reference — all rendered elements must conform to the notation defined in this specification

---

## Specification file

| File | Purpose |
|---|---|
| [`omg-bpmn-2.0.2-formal-specification.pdf`](./omg-bpmn-2.0.2-formal-specification.pdf) | Full OMG BPMN 2.0.2 formal specification — included in this repository as the authoritative notation reference |

---

## Official links

| Resource | URL |
|---|---|
| BPMN standard home | https://www.bpmn.org/ |
| OMG BPMN specification landing page | https://www.omg.org/spec/BPMN/ |
| BPMN 2.0.2 PDF (OMG) | https://www.omg.org/spec/BPMN/2.0.2/PDF |
| Original OMG document submission | http://www.omg.org/cgi-bin/doc?dtc/10-06-02 |

---

## Dual-compliance requirement

`bpmn-beta` has two co-equal hard requirements. **Both must be satisfied. Neither takes priority.**

| Requirement | What it means | Acceptance target |
|---|---|---|
| **Mermaid rendering compliance** | Output must render correctly in Mermaid hosts that load the plugin. Stock GitHub and Notion are not assumed to load it | `mermaid.registerPlugins()` and `mermaid.render()` on `mermaid@13.0.0`, plus the playground |
| **BPMN notation compliance** | Every shape, marker, flow line, and gateway symbol must match this specification | Ongoing — all rendered elements must match the OMG BPMN 2.0.2 spec |

A diagram that renders correctly but uses wrong BPMN notation is a failed document. A diagram that follows correct notation but fails to render is equally failed. Neither standard takes priority.

## Why this spec is here

Every shape, marker, flow type, gateway symbol, and event marker that this project renders must be grounded in the OMG BPMN 2.0.2 notation standard — not invented independently.

Including the spec in the repository means:
- Contributors can verify notation correctness without leaving the repo
- AI agents working on this codebase can resolve notation questions against the authoritative source
- Reviewers can cite a specific section when flagging a notation deviation
- The project's compliance claims are traceable to a concrete document
- When Mermaid and BPMN notation requirements create tension, the spec is the starting point for the decision log entry

---

## Descriptive conformance subset

`bpmn-beta` targets the **Descriptive Conformance Sub-Class** defined in BPMN 2.0.2 Section 2.1. This is the subset intended for human-readable process documentation — it excludes orchestration execution semantics, choreography, and conversation diagrams.

| Element | BPMN 2.0.2 section | bpmn-beta status |
|---|---|---|
| Start and End Events, with triggers | 10.5.2, 10.5.3, 10.5.5 | ✅ Implemented (`start`, `end`, `:trigger`) |
| Intermediate and Boundary Events | 10.5.4 | ✅ Implemented (`intermediate`, `throw`, `boundary`) |
| Tasks: abstract, user, service, script, send, receive, manual, business rule | 10.3.3 | ✅ Implemented (`task`, `task:<type>`) |
| Sub-Process, collapsed and expanded | 10.3.5 | ✅ Implemented (`subprocess`) |
| Call Activity: of a process, collapsed and expanded, and of a global task | 10.3.6 | ✅ Implemented (`call`, `call:<type>`) |
| Data Object, Input, Output, Collection, Store | 10.4.1 | ✅ Implemented (`data`, `store`) |
| Gateways: exclusive, inclusive, parallel, complex, event-based | 10.6.2 to 10.6.6 | ✅ Implemented (`xor`, `or`, `and`, `complex`, `event-gateway`) |
| Sequence Flow, conditional and default | 8.4.13 | ✅ Implemented (`-->`, `==>`) |
| Message Flow | 9.4 | ✅ Implemented (`~~>`) |
| Pool | 9.3 | ✅ Implemented (`pool`) |
| Lane (one level) | 10.8 | ✅ Implemented (`lane`) |
| Group, Text Annotation, Association | 8.4.1 | ✅ Implemented (`group`, `note`, `---`, `..>`) |
| Event Sub-Process, Transaction | 10.3.5 | ⬜ Not implemented |
| Loop, multi-instance and compensation activity markers | 10.3.8, 10.7 | ✅ Implemented (`loop`, `parallel`, `sequential`, `compensation`) |
| Choreography, Conversation | 11, 9.5 | ⬜ Out of scope |

Legend: ✅ Implemented · ⬜ Not implemented or out of scope. Implemented means the element is read
and drawn. It is not a conformance claim. The row-by-row comparison with Table 2.1 is in
[`app/docs/conformance.md`](../docs/conformance.md).

---

## Key spec sections for contributors

When adding, modifying, or reviewing a rendered element, consult the relevant section:

| Topic | Spec section | What it defines |
|---|---|---|
| Connection rules | 7.6 | Where sequence and message flows may start and end |
| Artifacts and sequence flow | 8.4 | Annotations, groups, associations, conditions |
| Collaboration | Chapter 9 | Pools, participants, message flows |
| Activities | 10.3 | Task types, sub-processes, call activities |
| Events | 10.5 | Event types, triggers, boundary events |
| Gateways | 10.6 | Gateway markers and behavior |
| Lanes | 10.8 | Lane borders and labels |
| Descriptive conformance class | Section 2.1 | Official definition of the subset this project targets |

---

## Notation compliance rules

These rules apply to every element drawn by `bpmn-scene.ts`, which both the plugin and the playground use:

1. **Start events**: one thin ring; no marker for the "None" type (10.5.2)
2. **Intermediate and boundary events**: two thin rings; dashed when non-interrupting (10.5.4)
3. **End events**: one thick ring; markers are filled (10.5.3)
4. **Activities**: rounded rectangle; task type marker in the top left corner (10.3.3); a call activity has a thick border (10.3.6); loop, multi-instance, compensation and collapsed markers in one group at the bottom center (figures 10.9 and 10.28)
5. **Gateways**: diamond with X, plus, circle, asterisk, or a pentagon in two rings (10.6)
6. **Default flow**: slash on the source end of the sequence flow (8.4.13)
7. **Conditional flow**: small diamond at the source when it leaves an activity, never a gateway (8.4.13)
8. **Message flow**: dashed line, open circle at the start, open arrowhead (9.4)
9. **Sequence flow**: solid line with filled arrowhead (8.4.13)
10. **Pool**: rectangle whose name is set apart by a line (9.3)
11. **Lane**: subdivision of a pool with a label and no separating line for the name (10.8)

Any deviation from these rules in a PR must cite a specific rationale and a `app/docs/decisions.md` entry.

---

## Accessing the specification

The PDF included at `app/standards/omg-bpmn-2.0.2-formal-specification.pdf` is the full formal specification. It is publicly available from OMG at no cost:

- Direct PDF download: https://www.omg.org/spec/BPMN/2.0.2/PDF
- Specification home: https://www.omg.org/spec/BPMN/
- BPMN community: https://www.bpmn.org/

The OMG publishes its specifications for free public use. Including a copy in this repository is permitted under OMG's standard specification distribution policy.
