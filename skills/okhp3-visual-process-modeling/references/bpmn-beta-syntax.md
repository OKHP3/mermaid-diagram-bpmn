# process-map DSL Syntax Reference

`process-map` draws a documented BPMN 2.0 descriptive subset. Every line is either understood or reported as an error. Nothing is skipped silently.

## A file

```
process-map
title Purchase approval
accTitle: Purchase Request Approval
accDescr: A manager reviews a request and either approves or rejects it.

start s1 "Request Raised"
task:user t1 "Review Request"
xor g1 "Approved?"
end e1 "Approved"
end e2 "Rejected"

s1 --> t1 --> g1
g1 --> e1: "yes"
g1 ==> e2: "no"
```

- The first line is `process-map`. Front matter, `%%{init: ...}%%` directives and comments may come before it.
- One statement per line.
- `%%` starts a comment, on its own line or after a statement. `#` does not.
- The diagram is always drawn left to right. There is no `direction` or `theme` statement. Colors come from the Mermaid theme.
- `title <text>` is drawn above the diagram. `accTitle:` and `accDescr:` (or `accDescr { ... }` over several lines) describe it for screen readers.

## Statements

```
<keyword>[:<type>] <id> "<label>"
<id> <operator> <id>: "<label>"
```

- Ids are letters, digits, `_`, and `-` between them. Element ids are unique and are not keywords: `start s1`, not `start start`. Lane ids are unique within their pool or sub-process.
- Labels are in double quotes. Inside a label, `#quot;` is a double quote and `<br/>` is a line break.
- A flow label ends its line: write the next flow on a new line, give a flow one label only, and quote a label that holds an arrow.
- A second `process-map`, title or description is reported: the first is ignored or replaced.
- Declare every element, then connect ids. A flow never holds a label or a shape in place of an id.

## Events

| Keyword | Meaning |
|---|---|
| `start` | Where the process begins |
| `intermediate` | Waits for something to happen |
| `throw` | Makes something happen |
| `boundary` | Reacts to something while an activity runs |
| `end` | Where a path stops |

A trigger follows a colon, as in `start:timer`. BPMN does not allow every trigger in every position:

| Trigger | `start` | `intermediate` | `throw` | `boundary` | `end` |
|---|:-:|:-:|:-:|:-:|:-:|
| `message` | yes | yes | yes | yes | yes |
| `timer` | yes | yes | | yes | |
| `conditional` | yes | yes | | yes | |
| `signal` | yes | yes | yes | yes | yes |
| `error` | | | | yes | yes |
| `escalation` | | | yes | yes | yes |
| `link` | | yes | yes | | |
| `terminate` | | | | | yes |
| `cancel` | | | | yes | yes |
| `compensation` | | | yes | yes | yes |
| `multiple` | yes | yes | yes | yes | yes |
| `parallel-multiple` | yes | yes | | yes | |

A **boundary event** is how you show a timeout, an error or a cancellation on a task, sub-process or call activity. It names its activity after `on`. It stops the activity unless the line ends in `non-interrupting`, which `error`, `cancel` and `compensation` do not allow. Nothing flows into it. It needs a trigger; `cancel` sits only on a sub-process, and `compensation` leads to its handler with `..>`.

```
process-map
start s1 "Order Placed"
task:service t1 "Charge Card"
boundary:error b1 "Card declined" on t1
boundary:timer b2 "30 seconds" on t1 non-interrupting
task:send t2 "Ask for Another Card"
task:service t3 "Log Slow Charge"
end e1 "Order Paid"
end e2 "Payment Abandoned"
end e3 "Delay Logged"

s1 --> t1 --> e1
b1 --> t2 --> e2
b2 --> t3 --> e3
```

## Activities

| Keyword | Use it for |
|---|---|
| `task` | One step of work |
| `task:user`, `task:manual` | Work a person does with, or without, a system |
| `task:service`, `task:script` | Work a system or script does |
| `task:send`, `task:receive` | Sending or waiting for a message |
| `task:rule` | Applying a business rule or decision table |
| `subprocess` | A group of steps drawn in another diagram |
| `subprocess ... { }` | A group of steps shown inside its frame |
| `call` | Work done by a process that is defined elsewhere and reused |
| `call ... { }` | The same, with the steps of that process shown inside its frame |
| `call:user`, `call:manual`, `call:script`, `call:rule`, `call:task` | One task that is defined elsewhere and reused |

A word after the label says how often an activity runs, or that it undoes another one:

| Word | Meaning |
|---|---|
| `loop` | Again until it is done |
| `parallel` | Once for each item, all at the same time |
| `sequential` | Once for each item, one after the other |
| `compensation` | Undoes another activity. It stands outside the flow, and `boundary:compensation` leads to it |

```
process-map
start s1 "Order Placed"
task:user t1 "Check Each Line" parallel
task:service t2 "Charge Card"
boundary:compensation b1 on t2
task:service t3 "Refund Card" compensation
end e1 "Order Paid"

s1 --> t1 --> t2 --> e1
b1 ..> t3
```

A sub-process written with braces holds its own flow. Connect the sub-process itself, never an element inside it.

```
process-map
start s1 "Claim Received"
subprocess sp1 "Assess Damage" {
  start a1
  task:user a2 "Inspect Photos"
  end a3
  a1 --> a2 --> a3
}
call c1 "Run Payment Process"
end e1 "Claim Paid"

s1 --> sp1 --> c1 --> e1
```

## Gateways

| Keyword | Meaning |
|---|---|
| `xor` | Exclusive: one path |
| `and` | Parallel: all paths |
| `or` | Inclusive: one or more paths |
| `event-gateway` | The first event that happens decides the path |
| `complex` | A rule the other gateways cannot express |

Use one gateway to split and another to join. Never do both with one.

```
process-map
start s1 "Quote Requested"
task:send t1 "Send Quote"
event-gateway g1 "Wait for First"
intermediate:message i1 "Reply Received"
intermediate:timer i2 "5 Days Passed"
end e1 "Deal Moves On"
end e2 "Quote Expired"

s1 --> t1 --> g1
g1 --> i1 --> e1
g1 --> i2 --> e2
```

## Data and artifacts

| Keyword | Use it for |
|---|---|
| `data`, `data:input`, `data:output`, `data:collection` | A document or record |
| `store` | A database or other data store |
| `note` | An annotation |
| `group ... { }` | A frame around related elements. It has no effect on the flow. |

```
process-map
start s1 "Claim Received"
task:user t1 "Register Claim"
end e1 "Claim Registered"
data:input d1 "Claim Form"
store db "Claims System"
note n1 "Same-day target"

s1 --> t1 --> e1
d1 ..> t1
t1 ..> db
n1 --- t1
```

## Flow operators

| Operator | Flow |
|---|---|
| `-->` | Sequence |
| `--> ...: "label"` | Conditional sequence. When it is the only way out of an activity, it is a plain named flow. |
| `==>` | Default sequence: taken when no condition applies |
| `~~>` | Message, between participants, at the top level |
| `---` | Association |
| `..>` | Association with a direction, for data |

Any flow can have a label. In a chain such as `a --> b --> c: "yes"` the label belongs to the last flow. `-->|yes|` and `-- yes -->` are also read.

## Pools and lanes

```
process-map
pool shop "Web Shop" {
  lane sales "Sales" {
    start s1 "Order Received"
    task:user t1 "Check Order"
  }
  lane stock "Warehouse" {
    task:send t2 "Arrange Pickup"
    end e1 "Shipped"
  }
  s1 --> t1 --> t2 --> e1
}

pool courier "Courier"

t2 ~~> courier: "pickup request"
```

- Pools stand at the top level. Lanes stand directly inside a pool, or inside a sub-process or call with a block, one level deep.
- A pool written without braces is a participant whose process is not shown. Use it for an outside party whose steps you do not know.
- `~~>` lines stand outside every block with braces. Either end can be a whole pool.

## Levels of detail

Write one process once, with sub-processes inside sub-processes, and fold what a reader does not need yet:

```
process-map
start s1 "Order Received"
subprocess credit "Check Credit" {
  lane clerk "Credit Clerk" {
    start c1
    task:user c2 "Review the Account"
  }
  lane boss "Credit Manager" {
    task:user c3 "Decide on the Order"
    end c4 "Decided"
  }
  c1 --> c2 --> c3 --> c4
}
end e1 "Order Accepted"
s1 --> credit --> e1
credit@{ view: collapsed }
```

- `id@{ view: collapsed }` draws a sub-process or call as one box with a plus. `view: expanded` opens it. Nothing else can stand in `@{ }`.
- The contents stay in the text, and every check still covers them.
- It needs a version of the plugin after 0.2.0. Earlier ones report the line as an error.

## Links

`click t1 href "process-story.md#act-001" "Why this step"` opens a page from an event, an activity or a gateway.

- One line for each element, anywhere in the diagram. The words at the end are a tooltip and can be left out.
- The address is `https`, `http`, `mailto` or relative. Any other is left out with a warning.
- Data, stores, notes, pools, lanes and groups have no links.
- Link only to a page that exists. On the story page of `okhp3-sop-work-instructions`, the address of a step is its PNS id.
- It needs plugin 0.3.0 or later. Earlier ones report the line as an error and draw nothing.

## Common mistakes

| Mistake | Write instead |
|---|---|
| `[Review]`, `(( start ))`, `{Approved?}` | `task t1 "Review"`, `start s1`, `xor g1 "Approved?"` |
| `pool Finance Team {` | `pool finance "Finance Team" {` |
| `event:error e1` | `boundary:error b1 "..." on t1` or `end:error e1` |
| `==>` on a flow that is the only way out | `-->`. A default flow belongs on a gateway or activity that has other outgoing flows. |
| `==>` out of an event, an `and` gateway or an `event-gateway` | `-->`. None of them chooses a path by condition. |
| `~~>` to or from any other event | Receive with `start:message`, `intermediate:message` or `boundary:message`; send with `throw:message` or `end:message` |
| `-->` or `~~>` to `data`, `store` or `note` | `..>` for data and stores, `---` for notes |
| `boundary` without a trigger, `boundary:cancel` on a task, or `-->` out of `boundary:compensation` | Name a trigger; use `cancel` on a sub-process only; lead to a compensation handler with `..>` |
| `-->` to or from an activity that ends in `compensation` | Only the event on the activity it undoes leads to it, with `..>` |
| `task t1 "Check" loop parallel` | One of `loop`, `parallel` and `sequential` |
| `-->` from a pool to an element outside every pool, or `~~>` between two elements outside every pool | Put the element in a pool, or use `-->` within one process |
| A boundary event that nothing follows | Add the flow for what happens then (not needed for `boundary:compensation`) |
| An `event-gateway` leading to a gateway, a send or an ordinary task | A catching `intermediate` event or `task:receive` first |
| `~~>` inside one pool | `-->` |
| `~~>` to or from a gateway | Send or receive with a task or an event |
| `-->` from one pool to another | `~~>` |
| A flow into a start or boundary event | Point it at the first activity. For a loop, go back to an activity or gateway. |
| A flow out of an end event | Use an `intermediate` or `throw` event if the process continues |

## Not supported

Event sub-processes, transactions, ad-hoc sub-processes, lanes in lanes, vertical layout, choreography and conversation diagrams, and execution semantics. Say so when a process needs one of these; do not invent syntax for it.

BPMN XML is another format for the same processes. `scripts/bpmn-exchange.mjs` converts between the two. See
[bpmn-file-exchange.md](bpmn-file-exchange.md).

A second spelling (indented blocks, `user task t1`, `-.->`) has been proposed for Mermaid. The application reads it, but the scripts in this skill report it. Write the spelling on this page.
