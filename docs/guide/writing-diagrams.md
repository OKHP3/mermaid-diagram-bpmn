# Writing diagrams

The `process-map` syntax, with a drawing for each construct. A test reads every
example on this page and redraws every picture, so what you see here is what
the parser accepts. The [language specification](../../app/docs/dsl-spec.md)
has every detail.

## The shape of a diagram

```text
process-map                       the header, always first
title ...                         optional title above the drawing
accTitle: ...                     optional title for screen readers
accDescr: ...                     optional description for screen readers

<keyword>[:<type>] <id> "<label>" elements, one per line
...

<id> <arrow> <id> <arrow> <id>    flows, one or several per line
<id> <arrow> <id>: "<label>"
```

- **Every line is read or reported.** A line that the parser does not know is an error with a line, a column and, where one is likely, the correction. Nothing is skipped in silence.
- One statement per line. A comment starts with `%%`.
- An id uses letters, digits, `_` and `-`, in any script: `t1`, `check-stock`, `prüfung`.
- A label goes in double quotes. Long labels wrap inside the shape. `\n` starts a new line.

## Elements

![A flow with a message start, five kinds of task, a timer, a collapsed sub-process, a decision and a note](figures/elements.svg)

Source: [`examples/elements.mmd`](examples/elements.mmd). Text drawing: [`figures/elements.txt`](figures/elements.txt).

### Events

| Write | Draws | Use for |
|---|---|---|
| `start s1 "Order received"` | One thin ring | Where the process begins |
| `intermediate i1 "Payment cleared"` | Two thin rings | Waiting for something |
| `throw th1 "Order shipped"` | Two thin rings, filled marker | Telling others that something happened |
| `end e1 "Order closed"` | One thick ring | An outcome. Use one end event for each distinct outcome. |

A trigger says what kind of event it is: `start:message`, `intermediate:timer`,
`end:error`. The [trigger table](../../app/docs/dsl-spec.md#31-events) shows
which trigger can stand where. Name events as a thing plus what happened to it:
"Order received", "Claim paid".

### Tasks and other activities

| Write | Marker | Use for |
|---|---|---|
| `task t1 "..."` | None | Work with no specific type |
| `task:user t1 "..."` | Person | Work a person does in a system |
| `task:manual t1 "..."` | Hand | Work a person does without a system |
| `task:service t1 "..."` | Gear | Work a system does on its own |
| `task:script t1 "..."` | Script | A script that a process engine runs |
| `task:rule t1 "..."` | Table | A business rule or a decision table |
| `task:send t1 "..."` | Filled envelope | Sending a message to another participant |
| `task:receive t1 "..."` | Open envelope | Waiting for a message from another participant |
| `subprocess sp1 "..."` | Plus in a square | A step whose own steps are in another diagram |
| `call c1 "..."` | Thick border and plus | A process that is defined elsewhere and used here |

Name tasks as a verb plus an object: "Review claim", "Create purchase order".

A word after the label adds a marker: `loop` (repeats until it is done),
`parallel` (once for each item, all at once), `sequential` (once for each item,
one after the other) and `compensation` (undoes another step).

### Gateways

| Write | Marker | Meaning |
|---|---|---|
| `xor g1 "Approved?"` | X | Exactly one path is taken |
| `and g1` | Plus | All paths are taken at once. Use a second `and` to join them. |
| `or g1 "Which checks?"` | Circle | One or more paths are taken |
| `event-gateway g1` | Pentagon in two rings | The first event that happens decides |
| `complex g1` | Asterisk | A rule that none of the others can state |

Label an exclusive gateway as a question and label each path with its answer.

![Three tasks run in parallel between two parallel gateways](figures/parallel.svg)

Source: [`examples/parallel.mmd`](examples/parallel.mmd).

### When something goes wrong, or takes too long

An event can sit on the border of an activity. It names the activity after `on`.

```process-map
process-map
accTitle: Card payment
accDescr: A card is charged. After 30 seconds the customer sees a notice while the charge goes on. A declined card leads to another payment method.

start s1 "Checkout started"
task:service t1 "Charge card"
boundary:timer b1 "30 seconds" on t1 non-interrupting
boundary:error b2 "Card declined" on t1
task:send t2 "Show notice"
task:user t3 "Choose another method"
end e1 "Paid"
end e2 "Customer informed"

s1 --> t1 --> e1
b1 --> t2 --> e2
b2 --> t3 --> t1
```

![A timer that does not stop the task, and an error that does](figures/exceptions.svg)

With `non-interrupting` at the end, the activity goes on. Without it, the event
stops the activity.

### Sub-processes, data and notes

```process-map
process-map
accTitle: Damage claim
accDescr: Damage is assessed photo by photo in a sub-process. The payment is calculated by a process that is defined elsewhere, and the decision is sent.

start:message s1 "Claim received"
subprocess sp1 "Assess damage" {
  start a1
  task:user a2 "Inspect photo" parallel
  end a3
  a1 --> a2 --> a3
}
call c1 "Calculate payment"
task:send t1 "Send decision"
end e1 "Claim decided"
data d1 "Photos"
store db "Claims"
note n1 "Once for each photo"

s1 --> sp1 --> c1 --> t1 --> e1
d1 ..> sp1
c1 ..> db
n1 --- a2
```

![A sub-process drawn as a frame, a call, a document, a database and a note](figures/parts.svg)

| Write | Draws |
|---|---|
| `subprocess sp1 "..." { ... }` | A frame around the steps. Connect the sub-process, not a step inside it. |
| `call c1 "..." { ... }` | The same with a thick border |
| `data d1 "..."` | A page. `data:input`, `data:output` and `data:collection` add a marker. |
| `store db "..."` | A cylinder |
| `note n1 "..."` | An open bracket with text |
| `group g1 "..." { ... }` | A dash-dot frame around elements that belong together. It does not change the flow. |

## Flows

| Write | Draws | Meaning |
|---|---|---|
| `a --> b` | Solid arrow | Sequence flow: `b` follows `a` |
| `a --> b: "Yes"` | Solid arrow with a label | A path taken when the condition holds |
| `a ==> b` | Solid arrow with a slash | Default flow: the path taken when no condition holds |
| `a ~~> b` | Dashed arrow with a circle at the start | Message between two participants |
| `n --- a` | Dotted line | Association between a note and a step |
| `d ..> a` | Dotted arrow | Data that goes into a step or comes out of it |

Flows can be chained: `a --> b --> c`. Every kind of flow can have a label. In
a chain it belongs to the last flow.

A flow back to an earlier step draws a return path under or over the row.

## Pools and lanes

A pool is one participant: a company, a department, a customer. A lane is a
role inside a pool.

```process-map
process-map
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
  s1 --> t1 --> t2 --> g1
  g1 --> t3: "Approve"
  g1 --> t4: "Send back"
  t4 --> t2
  t3 --> e1
}
```

![A pool with a requester lane and a manager lane, with a send-back loop](figures/lanes.svg)

| Rule | If you break it |
|---|---|
| Declare each element inside the lane that does the work | The element is drawn in a lane without a name |
| Lanes go one level deep | Error `NESTED_LANE` |
| A lane sits inside a pool, or inside a [sub-process with lanes](#levels-of-detail) | Error `LANE_OUTSIDE_POOL` |
| Pools do not nest | Error `NESTED_POOL` |
| A pool may have no lanes at all | Fine. The elements sit directly in the pool. |

## Messages between pools

Participants talk through message flows. Sequence flows stay inside one pool.

```process-map
process-map
accTitle: Order and delivery
accDescr: A customer places an order and a shop confirms and ships it. Messages cross between the two pools.

pool customer "Customer" {
  start s1 "Wants item"
  task:send t1 "Place order"
  task:receive t2 "Receive confirmation"
  end e1 "Order confirmed"
  s1 --> t1 --> t2 --> e1
}

pool shop "Shop" {
  lane sales "Sales" {
    start:message s2 "Order received"
    task:user t3 "Check stock"
    task:send t4 "Confirm order"
  }
  lane ware "Warehouse" {
    task:user t5 "Pack and ship"
    end e2 "Shipped"
  }
  s2 --> t3 --> t4 --> t5 --> e2
}

t1 ~~> s2: "order"
t4 ~~> t2: "confirmation"
```

![Customer and shop pools exchanging two messages](figures/collaboration.svg)

Message flows go at the top level, after the pools. Inside a pool or lane they
raise the error `MESSAGE_FLOW_INSIDE_BLOCK`.

`pool courier "Courier"` without braces is a participant whose process is not
shown. A message can start or end at the whole pool: `t5 ~~> courier`.

## Levels of detail

An executive wants the stages of a process, a manager wants the workflow inside
one of them, and the person doing the work wants the steps inside one task. Write
all of it once, as sub-processes inside sub-processes, and fold what a reader does
not need yet. This needs plugin 0.3.0 or later. The playground has it.
[One map, every reader](levels.md) names the levels from L0 to L6 and who reads each.

```process-map
process-map
accTitle: Order to cash
accDescr: The order goes through a credit check, which is open and shows a clerk and a manager, and then through shipping, which is folded.

start s1 "Order received"
subprocess credit "Check credit" {
  lane clerk "Credit clerk" {
    start c1
    task:user c2 "Review the account"
  }
  lane boss "Credit manager" {
    task:user c3 "Decide on the order"
    end c4 "Decided"
  }
  c1 --> c2 --> c3 --> c4
}
subprocess ship "Ship the order" {
  start p1
  task:manual p2 "Pick and pack"
  task:user p3 "Book the carrier"
  end p4
  p1 --> p2 --> p3 --> p4
}
end e1 "Order shipped"

s1 --> credit --> ship --> e1
ship@{ view: collapsed }
```

![A credit check open with a lane for each role, and shipping folded to one box with a plus](figures/levels.svg)

| To | Write |
|---|---|
| Fold one sub-process or call | `ship@{ view: collapsed }`, on a line of its own anywhere in the diagram |
| Open one that `depth` folds | `credit@{ view: expanded }` |
| Open a number of levels | `config: process-map: depth: 1` in front matter. `0` folds them all. |
| Draw one sub-process on a page of its own | `config: process-map: focus: credit` in front matter |
| Show who does what inside a sub-process | Lanes in its block, as in a pool |

Folding changes the picture, never the text. Every line is still checked, also in
the levels that nobody is looking at. To try it, open
[Order to cash, level by level](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=15-order-to-cash)
and pick a page under **Show**.

In the playground, click a folded box to open it. The minus on its corner closes it again. The Tab key,
Enter and Space do the same. A page of your own can offer that too:
see [Let readers open and close](embedding.md#let-readers-open-and-close). A picture in a document does not
open, so there link each stage to the page that shows its inside.

## Link a step to the page behind it

A diagram shows what happens. Why a step is done that way fits on a page beside it. Join the two with one line for
each step, the same line as in a Mermaid flowchart:

```text
click t1 href "process-story.md#act-001" "Why this step"
```

`t1` is the id in the diagram. The address can be a web page (`https`, `http`), a `mailto` address, or a place on your
own site. The words at the end appear as a tooltip. Leave them out if the page speaks for itself.

- **On the drawing**, the shape is a link and its name is underlined. A box that opens and closes has its link on the
  small arrow in its corner. The Tab key and Enter work too.
- **In the numbered steps**, the link comes after the step.
- **In the playground**, a web page opens in a new tab. An address such as `#act-001` works only where you publish the
  diagram, so the playground just names it.

The process skills can write that page: see [the story page](../../skills/okhp3-sop-work-instructions/SKILL.md#the-story-page).
Links need plugin 0.3.0 or later. Earlier versions report the line as an error and draw nothing.

## How the drawing is laid out

You do not position anything. The layout engine does it.

```mermaid
flowchart LR
  a["Order steps<br/>left to right"] --> b["Give each lane<br/>its rows"] --> c["Route flows on<br/>straight lines"] --> d["Wrap labels,<br/>size shapes"]
```

- The process reads left to right. A step sits to the right of the steps that lead to it.
- All lanes and pools share the same columns, so a handoff between lanes is easy to follow.
- Flows run on horizontal and vertical lines with rounded corners and go around shapes.
- Labels wrap. Shapes, rows and columns grow to fit them.
- If a dense diagram reads badly, change the order in which you declare elements or lanes, or split it with a sub-process.

## Accessibility

Add a title and a description to every diagram you publish.

```text
accTitle: Purchase request
accDescr: A requester raises a purchase request and a manager approves it or sends it back.
```

Both are written into the picture where screen readers find them. Every element
and every connector also has a name of its own, such as "Sequence flow from
Review request to Decision".

A reader who can't see the drawing, or doesn't read BPMN, can take the process as numbered steps. In the
playground, choose **Read as steps**. The steps show the level of detail that the drawing shows: a folded
sub-process is one step, and an open one has its steps inside. Each "go to step 4" is a link.

```text
3. Decide: Approved? Yes: go to step 4. Otherwise (no): go to step 6.
```

A step that doesn't say where to go leads to the next one. The steps say so at the top.

The steps are in English, whatever language your labels are in. They leave out groups and the type of a task,
such as user or service. In a page or a script of your own, the plugin writes the same text. This needs
plugin 0.3.0 or later:

```js
import { bpmnSteps, stepsText } from '@okhp3/mermaid-diagram-bpmn/steps';

console.log(stepsText(bpmnSteps(source, { depth: 1 })));
```

## Checklist before you share a diagram

- [ ] Every exclusive gateway has at least two paths, each labeled or marked as the default
- [ ] Every path ends at an end event
- [ ] What happens when a step fails or takes too long is on the diagram, or you left it out on purpose
- [ ] Message flows run between participants, never inside one
- [ ] `accTitle` and `accDescr` are present
- [ ] The diagram passes the validator: see [Troubleshooting](troubleshooting.md#check-a-diagram)
