# Writing diagrams

The complete `bpmn-beta` syntax, with a drawing for each construct. Every
example on this page is checked by the test suite, so what you see here is what
the parser accepts.

## The shape of a diagram

```text
bpmn-beta                         the header, always first
accTitle: ...                     optional title for screen readers
accDescr: ...                     optional description for screen readers

<keyword> <id> "<label>"          declarations, one per line
...

<id> <arrow> <id>                 flows, one per line
<id> <arrow> <id>: "<label>"
```

- One statement per line.
- An id starts with a letter and uses letters, digits and underscores: `t1`, `review_claim`.
- A label goes in double quotes. Long labels wrap inside the shape.
- A comment starts with `%%`.

## Elements

![One of each supported element in a single flow](figures/elements.png)

Source: [`examples/elements.mmd`](examples/elements.mmd). Text drawing: [`figures/elements.txt`](figures/elements.txt).

### Events

| Write | Draws | Use for |
|---|---|---|
| `start s1 "Order received"` | Thin circle | Where the process begins |
| `intermediate i1 "Payment cleared"` | Double circle | Something that happens partway through |
| `end e1 "Order shipped"` | Thick circle | An outcome. Use one end event for each distinct outcome. |

Name events as a thing plus what happened to it: "Order received", "Claim paid".

### Tasks

| Write | Marker | Use for |
|---|---|---|
| `task t1 "..."` | None | Work with no specific type |
| `task:user t1 "..."` | Person | Work a person does in a system |
| `task:service t1 "..."` | Gear | Work a system does on its own |
| `task:script t1 "..."` | Script | A script the process engine would run |
| `task:send t1 "..."` | Filled envelope | Sending a message to another participant |
| `task:receive t1 "..."` | Open envelope | Waiting for a message from another participant |
| `subprocess sp1 "..."` | Boxed plus sign | A step that is a process of its own, shown collapsed |

Name tasks as a verb plus an object: "Review claim", "Create purchase order".

### Gateways

| Write | Marker | Meaning |
|---|---|---|
| `xor g1 "Approved?"` | X | Exactly one outgoing path is taken |
| `and g1 "Start setup"` | Plus | All outgoing paths are taken at once. Use a second `and` to join them. |
| `or g1 "Which checks?"` | Circle | One or more outgoing paths are taken |

Label an exclusive gateway as a question and label each path with its answer.

![Three tasks run in parallel between two parallel gateways](figures/parallel.png)

Source: [`examples/parallel.mmd`](examples/parallel.mmd).

### Notes

```text
note n1 "Finance checks receipts over 500"
n1 --- t3
```

A note is drawn as a bracketed text box. Connect it to the step it explains
with `---`.

## Flows

| Write | Draws | Meaning |
|---|---|---|
| `a --> b` | Solid arrow | Sequence flow: `b` follows `a` |
| `a --> b: "Yes"` | Solid arrow with a label | A path taken when the condition holds |
| `a ==> b` | Solid arrow with a slash at the start | Default flow: the path taken when no condition holds |
| `a ~~> b` | Dashed arrow with a circle at the start | Message flow between two pools |
| `n --- a` | Dotted line | Association between a note and a step |

**One flow per line.** A chain such as `a --> b --> c` is not read, and the
parser does not warn about it. Write two lines.

A flow from a step to itself is allowed and draws a loop over the shape. A flow
back to an earlier step draws a return path under the row.

## Pools and lanes

A pool is one participant: a company, a department, a customer. A lane is a
role inside a pool.

```bpmn-beta
bpmn-beta
accTitle: Purchase request
accDescr: A requester raises a purchase request and a manager approves it or sends it back.

pool org "Acme Supplies" {
  lane req "Requester" {
    start s1 "Need identified"
    task:user t1 "Raise request"
    task:user t4 "Correct request"
  }
  lane mgr "Manager" {
    task:user t2 "Review request"
    xor g1 "Decision"
    task:service t3 "Create purchase order"
    end e1 "Order created"
  }
  s1 --> t1
  t1 --> t2
  t2 --> g1
  g1 --> t3: "Approve"
  g1 --> t4: "Send back"
  t4 --> t2
  t3 --> e1
}
```

![A pool with a requester lane and a manager lane, with a send-back loop](figures/lanes.png)

Rules:

| Rule | If you break it |
|---|---|
| Declare each element inside the lane that does the work | The element is drawn outside the lanes |
| Put flows that cross lanes inside the pool, after the lanes | Nothing breaks, but keeping them together reads better |
| Lanes go one level deep | Error `NESTED_LANE` |
| A lane must sit inside a pool | Error `LANE_OUTSIDE_POOL` |
| Pools do not nest | Error `NESTED_POOL` |
| A pool may have no lanes at all | Fine. The elements sit directly in the pool. |

## Messages between pools

Two pools talk through message flows. Sequence flows stay inside one pool.

```bpmn-beta
bpmn-beta
accTitle: Order and delivery
accDescr: A customer places an order and a shop confirms and ships it. Messages cross between the two pools.

pool customer "Customer" {
  start s1 "Wants item"
  task:send t1 "Place order"
  task:receive t2 "Receive confirmation"
  end e1 "Order confirmed"
  s1 --> t1
  t1 --> t2
  t2 --> e1
}

pool shop "Shop" {
  lane sales "Sales" {
    start s2 "Order received"
    task:user t3 "Check stock"
    task:send t4 "Confirm order"
  }
  lane ware "Warehouse" {
    task:user t5 "Pack and ship"
    end e2 "Shipped"
  }
  s2 --> t3
  t3 --> t4
  t4 --> t5
  t5 --> e2
}

t1 ~~> s2
t4 ~~> t2
```

![Customer and shop pools exchanging two messages](figures/collaboration.png)

Message flows go at the top level, after the pools. Inside a pool or lane they
raise the error `MESSAGE_FLOW_INSIDE_BLOCK`.

## How the drawing is laid out

You do not position anything. The layout engine does it.

```mermaid
flowchart LR
  a["Order steps<br/>left to right"] --> b["Give each lane<br/>its rows"] --> c["Route flows on<br/>straight lines"] --> d["Wrap labels,<br/>size shapes"]
```

- The process reads left to right. A step sits to the right of the steps that lead to it.
- All lanes and pools share the same columns, so a handoff between lanes is a short vertical line.
- Flows run on horizontal and vertical lines with rounded corners and are routed around shapes.
- Labels wrap. Shapes, rows and columns grow to fit them.
- The engine does not minimize crossings. If a dense diagram reads badly, change the order in which you declare elements or lanes.

## Accessibility

Add a title and a description to every diagram you publish.

```text
accTitle: Purchase request
accDescr: A requester raises a purchase request and a manager approves it or sends it back.
```

Both are written into the picture where screen readers find them.

## Checklist before you share a diagram

- [ ] First line is `bpmn-beta`
- [ ] Every id used in a flow is declared
- [ ] One flow per line, no chains
- [ ] Every exclusive gateway has at least two outgoing paths, each labeled or marked as the default
- [ ] Every path ends at an end event
- [ ] Message flows only run between pools and are written at the top level
- [ ] `accTitle` and `accDescr` are present
- [ ] The diagram passes the validator: see [Troubleshooting](troubleshooting.md#check-a-diagram)
