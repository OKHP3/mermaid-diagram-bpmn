# Element coverage: BPMN 2.0.2 Descriptive and Analytic sub-classes

**Checked:** 2026-12-23 against `app/src/lib/bpmn-parser.ts` and `app/src/lib/bpmn-scene.ts`.

This page is a coverage table, not a conformance claim. The project's claim is "a documented
BPMN 2.0 descriptive subset". To claim a sub-class itself, a tool must support every listed
element and every listed attribute (BPMN 2.0.2, clause 2.2.2). A text drawing has no place for
some of those attributes, and the script that converts BPMN XML files names them as left out (DEC-037).
The compliance notice at the front of the specification says what is left: software that matches a part
may claim that it is based on the specification, and may not claim compliance or conformance.

What can be said, and what the tests check: every element of the two tables below that has a
shape in a diagram can be written and is drawn, and so can the two reference models that the BPMN
Model Interchange Working Group made to hold every element of each table.

The syntax is defined in the [DSL specification](./dsl-spec.md). The decisions are
[DEC-026, DEC-030, DEC-031 and DEC-033](./decisions.md). In the syntax columns, `a` and `b` are any two
elements and `t` is the activity an event sits on.

## Table 2.1 of BPMN 2.0.2: Descriptive

| Element in Table 2.1 | Drawn | Syntax | Limits |
|---|---|---|---|
| participant (pool) | Yes | `pool id "Name" { }` or `pool id "Name"` | No process reference |
| laneSet | Yes | `lane id "Name"`, inside a pool or a sub-process with a block | One level in each. No child lane sets |
| sequenceFlow (unconditional) | Yes | `a --> b` | |
| messageFlow | Yes | `a ~~> b` | |
| exclusiveGateway | Yes | `xor id` | |
| parallelGateway | Yes | `and id` | |
| task (None) | Yes | `task id "Name"` | |
| userTask | Yes | `task:user id "Name"` | |
| serviceTask | Yes | `task:service id "Name"` | |
| subProcess (expanded) | Yes | `subprocess id "Name" { }` | |
| subProcess (collapsed) | Yes | `subprocess id "Name"` | Also one with contents that is folded (DEC-033) |
| CallActivity | Yes | `call id "Name"`, `call:user id "Name"` | A process, with or without its contents, or a task of a type. No reference to what is called |
| DataObject | Yes | `data id "Name"` | |
| TextAnnotation | Yes | `note id "Text"` | |
| association and dataAssociation | Yes | `a --- b`, `a ..> b` | One direction or none |
| dataStoreReference | Yes | `store id "Name"` | |
| startEvent (None) | Yes | `start id` | |
| endEvent (None) | Yes | `end id` | |
| messageStartEvent | Yes | `start:message id` | |
| messageEndEvent | Yes | `end:message id` | |
| timerStartEvent | Yes | `start:timer id` | |
| terminateEndEvent | Yes | `end:terminate id` | |
| documentation | No | None | Not a visible element. There is no syntax for it |
| Group | Yes | `group id "Name" { }` | No category reference |

## Table 2.2 of BPMN 2.0.2: Analytic

The Analytic sub-class adds these elements to those of Table 2.1.

| Element in Table 2.2 | Drawn | Syntax | Limits |
|---|---|---|---|
| sequenceFlow (conditional) | Yes | `a --> b: "yes"` | The label is the condition. No expression |
| sequenceFlow (default) | Yes | `a ==> b` | |
| sendTask | Yes | `task:send id "Name"` | |
| receiveTask | Yes | `task:receive id "Name"` | |
| Looping Activity | Yes | `task id "Name" loop` | No condition and no maximum |
| MultiInstance Activity | Yes | `task id "Name" parallel`, `task id "Name" sequential` | No collection |
| exclusiveGateway (default attribute) | Yes | `a ==> b`, from an `xor` | |
| inclusiveGateway | Yes | `or id` | |
| eventBasedGateway | Yes | `event-gateway id` | Not at the start of a process |
| Link catch and throw Intermediate Event | Yes | `intermediate:link id "Name"`, `throw:link id "Name"` | The two are paired by name only |
| signalStartEvent | Yes | `start:signal id` | |
| signalEndEvent | Yes | `end:signal id` | |
| Catching message Intermediate Event | Yes | `intermediate:message id` | |
| Throwing message Intermediate Event | Yes | `throw:message id` | |
| Boundary message Intermediate Event | Yes | `boundary:message id on t` | |
| Non-interrupting Boundary message Intermediate Event | Yes | `boundary:message id on t non-interrupting` | |
| Catching timer Intermediate Event | Yes | `intermediate:timer id` | |
| Boundary timer Intermediate Event | Yes | `boundary:timer id on t` | |
| Non-interrupting Boundary timer Intermediate Event | Yes | `boundary:timer id on t non-interrupting` | |
| Boundary error Intermediate Event | Yes | `boundary:error id on t` | |
| errorEndEvent | Yes | `end:error id` | |
| Non-interrupting Boundary escalation Intermediate Event | Yes | `boundary:escalation id on t non-interrupting` | |
| Throwing escalation Intermediate Event | Yes | `throw:escalation id` | |
| escalationEndEvent | Yes | `end:escalation id` | |
| Catching signal Intermediate Event | Yes | `intermediate:signal id` | |
| Throwing signal Intermediate Event | Yes | `throw:signal id` | |
| Boundary signal Intermediate Event | Yes | `boundary:signal id on t` | |
| Non-interrupting Boundary signal Intermediate Event | Yes | `boundary:signal id on t non-interrupting` | |
| conditionalStartEvent | Yes | `start:conditional id` | |
| Catching conditional Intermediate Event | Yes | `intermediate:conditional id` | |
| Boundary conditional Intermediate Event | Yes | `boundary:conditional id on t` | |
| Non-interrupting Boundary conditional Intermediate Event | Yes | `boundary:conditional id on t non-interrupting` | |
| message (the messageRef of a messageFlow) | As a label | `a ~~> b: "order"` between two pools | The message has no envelope of its own on the flow |

## Reference models

The [BPMN Model Interchange Working Group](https://github.com/bpmn-miwg/bpmn-miwg-test-suite) publishes 22
models so that tools can compare what they read and write. They are a fair yardstick, because people outside
this project chose what is in them. All 22 are written in `process-map` in
[`corpus/miwg`](../src/lib/__tests__/corpus/miwg/README.md) and checked against a count of the shapes and
connectors in the published XML: 1,159 of them, with their types and their names.

| Model | Subject | Shapes and connectors | What the text cannot say |
|---|---|---|---|
| A.1.0 | Elements on one line | 9 | |
| A.2.0 | Splits and joins | 17 | |
| A.2.1 | Splits and joins, with kinds of sequence flow | 19 | |
| A.3.0 | Events on the border of an activity | 18 | |
| A.4.0 | Sub-processes, lanes and pools | 35 | |
| A.4.1 | The same, drawn from top to bottom | 37 | 2 vertical pools, drawn as horizontal ones |
| B.1.0 | Every element of the Descriptive sub-class | 63 | |
| B.2.0 | Every element of the Analytic sub-class | 186 | |
| C.1.0 | Invoices | 52 | |
| C.1.1 | Invoices, for execution | 26 | |
| C.10.0 | Planning a trip to a client | 76 | |
| C.2.0 | Buying in an online shop | 65 | |
| C.3.0 | A refrigerator repair service | 29 | |
| C.4.0 | A new employee | 107 | |
| C.5.0 | A new bank customer | 115 | |
| C.6.0 | Booking a trip | 78 | 1 event sub-process, and its compensation start event |
| C.7.0 | Advertising a job | 36 | |
| C.8.0 | A vacation request | 46 | |
| C.8.1 | A vacation request, automated | 47 | |
| C.9.0 | A new customer | 47 | 2 event sub-processes, and the error start event of one |
| C.9.1 | Asking a customer for a document | 18 | |
| C.9.2 | Checking a customer by hand | 33 | 3 event sub-processes, whose start events do not interrupt |

Not measured: anything a drawing does not show, such as expressions, forms, assignments and extensions. This is
not a result in the working group's own tests, which compare BPMN XML.

## The maintainer's starting list

On 2026-03-01, @knsv
[described a first scope](https://github.com/mermaid-js/mermaid/issues/2623#issuecomment-4003175792)
for BPMN in Mermaid, based on the Descriptive sub-class. That comment is the reason for this list.
It was read on 2026-08-21 and has not been read again for this update.

| Listed | Status |
|---|---|
| Start, end and simple intermediate events | Drawn |
| Tasks, collapsed and expanded sub-processes | Drawn |
| Exclusive, parallel and inclusive gateways | Drawn |
| Sequence and message flows | Drawn |
| Pools and lanes | Drawn |
| Data objects, annotations and groups | Drawn |

## Beyond the two tables

Also drawn: `cancel`, `compensation`, `multiple` and `parallel-multiple` events, manual, business rule and
script tasks, compensation activities, complex gateways, and data inputs, outputs and collections.

## Not drawn

Event sub-processes, transactions, ad-hoc sub-processes, lanes in lanes, choreography and conversation
diagrams, and execution semantics. Pools are always horizontal.

## Evidence

- `app/src/lib/__tests__/bpmn-coverage.test.ts`: every row of the tables above, read from this page, and the
  22 reference models.
- `app/src/lib/__tests__/bpmn-notation.test.ts`: the marks of each element, one rule of the standard at a time.
- `app/src/lib/__tests__/bpmn-parser-language.test.ts`: the vocabulary and every trigger position.
- `app/src/lib/__tests__/bpmn-plugin-integration.test.ts`: every file in `app/examples/` through
  a real Mermaid host, with shape counts.
- `app/src/lib/__tests__/bpmn-layout-invariants.test.ts`: layout rules on examples and random diagrams.

These tests do not replace a review of the notation by a BPMN practitioner. None is recorded.
The [notation review](../../docs/notation-review/README.md) is the kit for one: eight drawings with every element, and ten questions.
