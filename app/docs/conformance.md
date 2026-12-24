# Element coverage: BPMN 2.0.2 Descriptive sub-class

**Checked:** 2026-12-23 against `app/src/lib/bpmn-parser.ts` and `app/src/lib/bpmn-scene.ts`.

This page is a coverage table, not a conformance claim. The project's claim is "a documented
BPMN 2.0 descriptive subset". To claim the sub-class itself, a tool must support every listed
element and every listed attribute (BPMN 2.0.2, section 2.1). A text drawing has no place for
some of those attributes, and it has no BPMN XML interchange.

The syntax is defined in the [DSL specification](./dsl-spec.md). The decision to complete this
element set is [DEC-026](./decisions.md).

## Table 2.1 of BPMN 2.0.2

| Element in Table 2.1 | Drawn | Syntax | Limits |
|---|---|---|---|
| participant (pool) | Yes | `pool id "Name" { }` or without a block | No process reference |
| laneSet | Yes | `lane id "Name" { }` | One level. No child lane sets |
| sequenceFlow (unconditional) | Yes | `a --> b` | |
| messageFlow | Yes | `a ~~> b` | |
| exclusiveGateway | Yes | `xor` | |
| parallelGateway | Yes | `and` | |
| task (None) | Yes | `task` | |
| userTask | Yes | `task:user` | |
| serviceTask | Yes | `task:service` | |
| subProcess (expanded) | Yes | `subprocess id "Name" { }` | |
| subProcess (collapsed) | Yes | `subprocess id "Name"` | |
| CallActivity | Yes | `call` | The called element cannot be named |
| DataObject | Yes | `data` | |
| TextAnnotation | Yes | `note` | |
| association and dataAssociation | Yes | `a --- b`, `a ..> b` | One direction or none |
| dataStoreReference | Yes | `store` | |
| startEvent (None) | Yes | `start` | |
| endEvent (None) | Yes | `end` | |
| messageStartEvent | Yes | `start:message` | |
| messageEndEvent | Yes | `end:message` | |
| timerStartEvent | Yes | `start:timer` | |
| terminateEndEvent | Yes | `end:terminate` | |
| documentation | No | None | Not a visible element. There is no syntax for it |
| Group | Yes | `group id "Name" { }` | No category reference |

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

## Beyond Table 2.1

Also drawn: the other event triggers, throwing events, boundary events (interrupting and not),
manual, business rule, script, send and receive tasks, event-based and complex gateways,
conditional and default flows, and data inputs, outputs and collections.

## Not drawn

Event sub-processes, transactions, loop, multi-instance and compensation activity markers, nested
lanes, choreography and conversation diagrams, BPMN XML and execution semantics.

## Evidence

- `app/src/lib/__tests__/bpmn-parser-language.test.ts`: the vocabulary and every trigger position.
- `app/src/lib/__tests__/bpmn-plugin-integration.test.ts`: every file in `app/examples/` through
  a real Mermaid host, with shape counts.
- `app/src/lib/__tests__/bpmn-layout-invariants.test.ts`: layout rules on examples and random diagrams.

These tests do not replace a review of the notation by a BPMN practitioner. None is recorded.
