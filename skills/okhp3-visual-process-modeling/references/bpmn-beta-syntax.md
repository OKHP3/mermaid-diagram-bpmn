# bpmn-beta Syntax Reference

Everything the parser reads. A line that is not on this page stops the parser, which names the line.

## The shape of a diagram

```text
bpmn-beta                         the header, always first
accTitle: ...                     title for screen readers
accDescr: ...                     description for screen readers

<keyword> <id> "<label>"          elements, one on each line
<id> <arrow> <id>                 flows, one on each line
```

- An id starts with a letter and holds letters, digits and underscores: `t1`, `review_claim`. It is unique in the diagram.
- A label is in double quotes and holds no double quote. It may be long, because shapes grow to fit it.
- A comment is a line of its own that starts with `%%`.
- Indentation is for people. The parser ignores it.
- Mermaid front matter and `%%{init: ...}%%` may come before the header.

## Elements

| Statement | BPMN element |
|---|---|
| `start s1 "Order received"` | Start event |
| `intermediate i1 "Payment cleared"` | Intermediate event |
| `end e1 "Order shipped"` | End event |
| `task t1 "Pack order"` | Task with no type |
| `task:user t1 "Review claim"` | User task |
| `task:service t1 "Create order"` | Service task |
| `task:script t1 "Compute total"` | Script task |
| `task:send t1 "Send quote"` | Send task |
| `task:receive t1 "Receive order"` | Receive task |
| `subprocess p1 "Handle return"` | Collapsed sub-process |
| `xor g1 "Approved?"` | Exclusive gateway: one path |
| `and g1 "Start setup"` | Parallel gateway: every path. A second `and` joins them |
| `or g1 "Which checks?"` | Inclusive gateway: one or more paths |
| `note n1 "Over 500 only"` | Text annotation |

## Flows

| Statement | Meaning |
|---|---|
| `a --> b` | Sequence flow |
| `a --> b: "Yes"` | Sequence flow that is taken when the condition holds |
| `a ==> b` | Default flow: taken when no condition holds |
| `a ~~> b` | Message flow between two pools |
| `n --- a` | Association between a note and an element |

Write one flow on each line. `a --> b --> c` is not a statement.

## Pools and lanes

```bpmn-beta
bpmn-beta
accTitle: Order and delivery
accDescr: A customer places an order. A shop checks the stock and ships it.

pool customer "Customer" {
  start s1 "Wants item"
  task:send t1 "Place order"
  end e1 "Order placed"
  s1 --> t1
  t1 --> e1
}

pool shop "Shop" {
  lane sales "Sales" {
    start s2 "Order received"
    task:user t2 "Check stock"
  }
  lane warehouse "Warehouse" {
    task:user t3 "Pack and ship"
    end e2 "Order shipped"
  }
  s2 --> t2
  t2 --> t3
  t3 --> e2
}

t1 ~~> s2
```

- A pool is one party. A lane is a role inside it.
- A lane sits inside a pool, one level deep. A pool may have no lanes.
- Sequence flows stay inside one pool. A message flow joins two pools, and goes at the top level.
- `}` on a line of its own closes the block that was opened last.

## What it cannot say

| BPMN has | bpmn-beta |
|---|---|
| Timer, message, error, signal and terminate events | An event with no type. Put the type in the label |
| Events on the edge of a task | Nothing. Use an `xor` after the task |
| Data objects and data stores | Nothing. Use a `note` |
| Expanded sub-processes and call activities | `subprocess`, drawn closed |
| Manual and business rule tasks | `task:manual` and `task:businessrule` are read, and drawn as a plain task |
| Event-based and complex gateways | Nothing |
| Groups | Nothing |

Tell the user when a process needs one of these.

## Rules for a good diagram

1. One path leaves each element, except at a gateway.
2. An `xor` has at least two paths out. Each has a label, or is the one default flow.
3. Every path reaches an end event. Use a separate one for each distinct outcome.
4. Name a task with a verb and an object, an event with an object and what happened, and an `xor` with a question.
