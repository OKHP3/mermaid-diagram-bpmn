# BPMN 2.0.2 Specification Reference

**Standard:** Business Process Model and Notation (BPMN) Version 2.0.2
**Issuing body:** Object Management Group (OMG)
**Document number:** OMG Document Number: formal/2013-12-09
**ISO publication:** ISO/IEC 19510:2013
**Status in this project:** Authoritative notation reference. Every element that is drawn must match the notation defined in this specification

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
| **Mermaid rendering compliance** | Output must render correctly in all Mermaid-compatible hosts (GitHub, Notion, live editor) | Plugin v1 target: render via `registerExternalDiagrams()`. Current state: standalone React app with direct SVG renderer and GitHub Pages playground. |
| **BPMN notation compliance** | Every shape, marker, flow line, and gateway symbol must match this specification | Ongoing — all rendered elements must match the OMG BPMN 2.0.2 spec |

A diagram that renders correctly but uses wrong BPMN notation is a failed document. A diagram that follows correct notation but fails to render is equally failed. Neither standard takes priority.

## Why this spec is here

Every shape, marker, flow type, gateway symbol, and event marker that this project renders must be grounded in the OMG BPMN 2.0.2 notation standard — not invented independently.

Including the spec in the repository means:
- Contributors can verify notation correctness without leaving the repo
- AI agents working on this codebase can resolve notation questions against the authoritative source
- Reviewers can cite a specific section when flagging a notation deviation
- Each statement about coverage is traceable to a concrete document
- When Mermaid and BPMN notation requirements create tension, the spec is the starting point for the decision log entry

---

## What this project may claim

`bpmn-beta` is based on BPMN 2.0.2. It does not conform to a conformance class, because clause 2.2.2 asks for every element of the class. [`conformance.md`](../docs/conformance.md) lists each element of the Descriptive sub-class (Table 2.1) with its state here: 14 of 24.

---

## Key spec sections for contributors

When adding, modifying, or reviewing a rendered element, consult the relevant clause:

| Topic | Clause | What it defines |
|---|---|---|
| Conformance sub-classes | 2.2.2 | The elements of the Descriptive and Analytic sub-classes |
| Which flows may join which elements | 7.6 | Connection rules for sequence flows and message flows |
| Associations, groups, text annotations | 8.4.1 | Artifacts and how they attach |
| Sequence flows | 8.4.13 | Uncontrolled, conditional and default flows |
| Pools and participants | 9.3 | Pool border rules, black-box pools, participant identity |
| Message flows | 9.4 | Ends, line style and labels |
| Tasks | 10.3.3, 10.3.4 | Task types and markers. User and manual tasks are in 10.3.4 |
| Subprocesses, call activities | 10.3.5, 10.3.6 | Collapsed and expanded forms |
| Start, end, intermediate events | 10.5.2, 10.5.3, 10.5.4 | Rings, triggers and results |
| Gateways | 10.6 | Exclusive 10.6.2, inclusive 10.6.3, parallel 10.6.4 |
| Lanes | 10.8 | Lane sets, labels and nesting |

---

## Notation compliance rules

These rules apply to every element rendered by `bpmn-renderer.tsx`:

1. **Start events** — thin single-line circle, no fill marker for "None" type (clause 10.5.2)
2. **End events** — thick single-line circle (clause 10.5.3)
3. **Tasks** — rounded rectangle; type marker in top-left corner (clause 10.3.3)
4. **Exclusive gateway** — diamond shape with an X marker (clause 10.6.2)
5. **Parallel gateway** — diamond shape with a + marker (clause 10.6.4)
6. **Inclusive gateway** — diamond shape with an O (circle) marker (clause 10.6.3)
7. **Default flow** — slash marker on the *source* end of the sequence flow line (clause 8.4.13)
8. **Message flow** — dashed line with open arrowhead (clause 9.4)
9. **Sequence flow** — solid line with filled arrowhead (clause 8.4.13)
10. **Pool** — rectangular container with a horizontal header on the left (vertical text) or top (clause 9.3)
11. **Lane** — horizontal subdivision of a pool with a label (clause 10.8)

Any deviation from these rules in a PR must cite a specific rationale and a `docs/decisions.md` entry.

---

## Accessing the specification

The PDF included at `artifacts/mermaid-diagram-bpmn/standards/omg-bpmn-2.0.2-formal-specification.pdf` is the full formal specification. It is publicly available from OMG at no cost:

- Direct PDF download: https://www.omg.org/spec/BPMN/2.0.2/PDF
- Specification home: https://www.omg.org/spec/BPMN/
- BPMN community: https://www.bpmn.org/

The OMG publishes its specifications for free public use. Including a copy in this repository is permitted under OMG's standard specification distribution policy.
