# What bpmn-beta covers

**Checked:** 2026-12-23 against the parser (`app/src/lib/bpmn-parser.ts`) and the drawing code (`app/src/lib/bpmn-plugin.ts`). Check again after each change to either.

`bpmn-beta` is based on BPMN 2.0.2. It does not conform to BPMN or to one of its conformance classes, and no page of this project may say that it does.

Two passages in the [specification](../standards/omg-bpmn-2.0.2-formal-specification.pdf) decide the wording:

- Clause 2.2.2: a tool may claim a conformance sub-class only when it supports every element and every listed attribute of that sub-class.
- The compliance notice at the front: software that matches only a part may claim that it is based on the specification, and may not claim compliance or conformance.

| Measure | Result |
|---|---|
| OMG Table 2.1, the Descriptive sub-class | 14 of 24 rows |
| The first scope that Mermaid's creator set for BPMN | 13 of 16 elements |
| The 22 official reference models | 72.9% of 1,159 drawn elements |

---

## OMG Table 2.1

| Element | bpmn-beta | Syntax |
|---|---|---|
| participant (pool) | Yes | `pool id "label" { }` |
| laneSet | Yes, one level | `lane id "label" { }` |
| sequenceFlow (unconditional) | Yes | `a --> b` |
| messageFlow | Yes, without a label | `a ~~> b` |
| exclusiveGateway | Yes | `xor id "label"` |
| parallelGateway | Yes | `and id "label"` |
| task (None) | Yes | `task id "label"` |
| userTask | Yes | `task:user id "label"` |
| serviceTask | Yes | `task:service id "label"` |
| subProcess (expanded) | No | |
| subProcess (collapsed) | Yes | `subprocess id "label"` |
| CallActivity | No | |
| DataObject | No | |
| TextAnnotation | Yes | `note id "label"` |
| association/dataAssociation | Association only, without a direction | `a --- b` |
| dataStoreReference | No | |
| startEvent (None) | Yes | `start id "label"` |
| endEvent (None) | Yes | `end id "label"` |
| messageStartEvent | No | |
| messageEndEvent | No | |
| timerStartEvent | No | |
| terminateEndEvent | No | |
| documentation | No | |
| Group | No | |

These elements work too, although Table 2.1 does not list them:

| Element | Where BPMN lists it | Syntax |
|---|---|---|
| sendTask, receiveTask | Table 2.2, Analytic | `task:send`, `task:receive` |
| inclusiveGateway | Table 2.2, Analytic | `or id "label"` |
| sequenceFlow (conditional) | Table 2.2, Analytic | `a --> b: "condition"` |
| sequenceFlow (default) | Table 2.2, Analytic | `a ==> b` |
| scriptTask | Full class only | `task:script` |
| intermediate event without a trigger | Full class only | `intermediate id "label"` |

The parser also reads other subtypes, such as `task:manual`, and draws them as a plain task without a marker.

---

## Mermaid's first scope

On 2026-03-01 Knut Sveidqvist, who created Mermaid, listed a Level 1 for BPMN in [issue #2623](https://github.com/mermaid-js/mermaid/issues/2623#issuecomment-4003175792).

| Level 1 group | Elements | Missing here |
|---|---|---|
| Events | start, end, intermediate | None |
| Activities | tasks, collapsed subprocesses, expanded subprocesses | Expanded subprocesses |
| Gateways | exclusive, parallel, inclusive | None |
| Connections | sequence flows, message flows | None |
| Swimlanes | pools, lanes | None |
| Artifacts | data objects, annotations, groups | Data objects, groups |

Mermaid's own BPMN diagram is planned as `@mermaid-js/diagram-bpmn` in [issue #9252](https://github.com/mermaid-js/mermaid/issues/9252). It covers more than this list.

---

## Official reference models

The BPMN Model Interchange Working Group publishes [22 models](https://github.com/bpmn-miwg/bpmn-miwg-test-suite) that tools use to test whether they can exchange diagrams. `scripts/score-reference-models.mjs` takes every element that the models draw and asks whether a format has a way to write it.

| | This project | `bpmn-beta` proposed for Mermaid ([#8167](https://github.com/mermaid-js/mermaid/pull/8167)) |
|---|---|---|
| Exact | 845 (72.9%) | 1,106 (95.4%) |
| Reduced: drawn, but a type, marker or place is lost | 159 (13.7%) | 53 (4.6%) |
| Nothing to write | 155 (13.4%) | 0 |
| Models without a loss | 2 of 22 | 7 of 22 |

What this project loses most often, which is also the order of value for new elements:

| Elements | Lost |
|---|---|
| 132 | Data objects, data stores and the associations that join them |
| 72 | The trigger of an event: message, timer, error, terminate |
| 27 | Boundary events |
| 16 | A flow whose other end cannot be written |
| 10 | The inside of an expanded subprocess |
| 10 | Call activities |

To repeat the count:

```sh
git clone --depth 1 https://github.com/bpmn-miwg/bpmn-miwg-test-suite
node scripts/score-reference-models.mjs bpmn-miwg-test-suite/Reference
```

The figures use the models of commit `4d7d9ff` (2026-12-07). The script compares the models with the two syntax references. It does not run a parser, and it says nothing about how well a diagram is laid out.
