# DSL Specification: process-map

> **Stability:** Unstable. Syntax may still change before v1.0. Changes are recorded in the
> [decision log](./decisions.md).

`process-map` describes a documented BPMN 2.0 descriptive subset. This page is the reference for
what the parser reads. A test checks that every keyword appears here
(`app/src/lib/__tests__/bpmn-parser-language.test.ts`).

---

## 1. The rule behind the language

**Every line is either understood or reported.** A line the parser does not recognize is an error
with a line, a column and, where a likely correction exists, that correction. It is never skipped.
One pass reports every problem in the file.

```
Line 3: "taks" is not a process-map keyword. Did you mean task?
```

---

## 2. A file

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

- **First line:** `process-map`. Front matter, `%%{init: ...}%%` directives and comments may come before
  it. Until version 0.3.0 the word was `bpmn-beta`, which is still read, with a warning (DEC-039).
- **Statements:** one per line.
- **Comments:** `%%` to the end of the line, on a line of its own or after a statement.
- **Direction:** the diagram is always drawn left to right. `process-map LR` is accepted. Any other
  direction gives a warning and is ignored.

### Ids and labels

- **Ids** are letters, digits, `_`, and `-` between them, in any script: `t1`, `check-stock`, `prüfung`.
  They must be unique among elements. Lane ids must be unique within their pool or sub-process.
- **Labels** are in double quotes. Single and curly quotes also work.
- Inside a label, `#quot;` or `\"` is a double quote, and `\n` or `<br/>` is a line break.
  `#amp;`, `#lt;`, `#gt;` and numeric codes such as `#35;` also work.
- Long labels wrap. They are never cut off.
- Both are optional. An event or gateway without a label is drawn without one. Any other element
  without a label shows its id.

### Title and accessibility

| Line | Effect |
|---|---|
| `title <text>` | Drawn above the diagram. A `title` in front matter wins. |
| `accTitle: <text>` | The accessible name (`<title>` in the SVG) |
| `accDescr: <text>` | The accessible description (`<desc>` in the SVG) |
| `accDescr { <text> }` | The same, over several lines |

---

## 3. Elements

```
<keyword>[:<type>] <id> "<label>"
```

### 3.1 Events

| Keyword | Drawn as | Meaning |
|---|---|---|
| `start` | One thin ring | Where the process begins |
| `intermediate` | Two thin rings, open marker | Waits for something to happen |
| `throw` | Two thin rings, filled marker | Makes something happen |
| `boundary` | Two rings on the border of an activity | Reacts to something while the activity runs |
| `end` | One thick ring, filled marker | Where a path stops |

An event can have a trigger: `start:timer s1 "Every night"`. BPMN does not allow every trigger in
every position, and the parser reports the ones it does not:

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

**Boundary events** name their activity after `on`. They stop it, unless the line ends in
`non-interrupting`, which draws dashed rings:

```
task:service t1 "Charge Card"
boundary:error b1 "Card declined" on t1
boundary:timer b2 "30 seconds" on t1 non-interrupting
```

`error`, `cancel` and `compensation` have no such form. BPMN has `cancel` only on a transaction. This
language has no sign for one yet, so it accepts `cancel` on any sub-process.

### 3.2 Activities

| Keyword | Marker |
|---|---|
| `task` | None |
| `task:user` | Person |
| `task:service` | Gear |
| `task:script` | Script |
| `task:send` | Filled envelope |
| `task:receive` | Open envelope |
| `task:manual` | Hand |
| `task:rule` | Table (business rule) |
| `subprocess` | A plus in a square: the contents are in another diagram |
| `subprocess ... { }` | A frame around its contents |
| `call` | A thick border and the plus: runs a process that is defined elsewhere |
| `call ... { }` | A thick frame around the contents of that process |
| `call:user`, `call:manual`, `call:script`, `call:rule`, `call:task` | A thick border and the marker of the task: runs a task that is defined elsewhere. `call:task` is a task with no type. |

An expanded sub-process or call holds its own flow. Connect the sub-process itself, not an element inside it:

```
subprocess sp1 "Assess Damage" {
  start a1
  task:user a2 "Inspect Photos"
  end a3
  a1 --> a2 --> a3
}
s1 --> sp1 --> e1
```

It can have lanes of its own, for the roles inside it. They stand in its frame, one level deep, also when
the sub-process itself stands in a lane:

```
subprocess credit "Check Credit" {
  lane clerk "Credit Clerk" {
    task:user c1 "Review the Account"
  }
  lane boss "Credit Manager" {
    task:user c2 "Decide on the Order"
  }
  c1 --> c2
}
```

**Markers** follow the label of any activity and stand at its lower edge:

| Word | Marker | Meaning |
|---|---|---|
| `loop` | A line that curls back | The activity repeats until it is done |
| `parallel` | Three upright lines | It runs once for each item, all at the same time |
| `sequential` | Three level lines | It runs once for each item, one after the other |
| `compensation` | Two triangles that point left | It undoes another activity |

An activity repeats in one way at most. `compensation` goes with any of them. A compensation activity
stands outside the flow, and the event on the activity it undoes leads to it:

```
task:user t1 "Check Each Line" parallel
subprocess sp1 "Pack Items" sequential {
  ...
}
task:service t2 "Charge Card"
boundary:compensation b1 on t2
task:service t3 "Refund Card" compensation
b1 ..> t3
```

### 3.3 Gateways

| Keyword | Gateway | Marker |
|---|---|---|
| `xor` | Exclusive: one path | X |
| `and` | Parallel: all paths | Plus |
| `or` | Inclusive: one or more paths | Circle |
| `event-gateway` | Event-based: the first event decides | Pentagon in two rings |
| `complex` | Complex | Asterisk |

### 3.4 Data and artifacts

| Keyword | Drawn as |
|---|---|
| `data` | Page with a folded corner |
| `data:input`, `data:output` | The same, with an open or a filled arrow |
| `data:collection` | The same, with three bars |
| `store` | Cylinder (data store) |
| `note` | Open bracket with text (annotation) |
| `group ... { }` | Dash-dot frame around the elements in the block. It has no effect on the flow. A group cannot hold another group. |

---

## 4. Flows

```
<id> <operator> <id>
<id> <operator> <id>: "<label>"
<id> --> <id> --> <id>
```

| Operator | Flow | Drawn as |
|---|---|---|
| `-->` | Sequence | Solid line, filled arrowhead |
| `--> ...: "<label>"` | Conditional sequence | The same with its label, and a small diamond when it is one of several ways out of an activity |
| `==>` | Default sequence | The same with a slash at the start, or where it parts from the other branches of a gateway. The path when no condition on the others holds. |
| `~~>` | Message | Dashed line, open circle at the start, open arrowhead |
| `---` | Association | Dotted line |
| `..>` | Association with a direction, for data | Dotted line, open arrowhead |

- Any flow can have a label. In a chain, the label belongs to the last flow. A label ends the line.
- A label can also stand on the arrow, as in Mermaid flowcharts: `g1 -->|yes| t1` or `g1 -- yes --> t1`. A space before the first `|` is allowed.
- Message flows connect participants, so they stand at the top level, outside every block with braces.
  Either end can be a whole pool. A message goes around a pool that stands between its two ends, on the right.
- Flows to and from a boundary event use its lower edge.
- A message or an association reaches an element inside an expanded sub-process through its border. A
  sequence flow may not cross that border, so it is drawn to the border and reported.

---

## 5. Pools and lanes

```
pool shop "Web Shop" {
  lane sales "Sales" {
    start s1 "Order Received"
    task:user t1 "Check Order"
  }
  lane stock "Warehouse" {
    task t2 "Pack Goods"
    end e1 "Shipped"
  }
  s1 --> t1 --> t2 --> e1
}

pool courier "Courier"

t2 ~~> courier: "pickup request"
```

- Pools stand at the top level. Lanes stand directly inside a pool, or inside a sub-process or call with a
  block ([3.2](#32-activities)), one level deep.
- `pool courier "Courier"` without a block is a participant whose process is not shown.
- Elements inside a pool but outside its lanes are drawn in a lane without a name. Notes and data have no
  lane of their own in BPMN, so they stand with the element they are connected to. So does a note outside
  the pools.
- Flows between lanes can stand anywhere inside the pool, or after it.

---

## 6. Levels of detail

One text can hold a process from its stages down to single actions, as sub-processes inside sub-processes.
What a reader sees of it is a separate question. The whole text is read and checked every time, whatever is
drawn.

**Fold** a sub-process or call with the statement that Mermaid's flowcharts use for a subgraph:

```
credit@{ view: collapsed }
```

It is then drawn like one without a block, with the plus that says there is more. A connector that reached into
it ends at its border, and several that say the same become one. `view: expanded` opens one that an option
folds. The last statement about an id counts. It is the only thing that can stand in `@{ }`: names, types and
shapes have their own syntax.

**Fold by depth** with the option `depth`: `0` draws no sub-process open, `1` those of the process itself, `2`
also those inside them. A `view` in the text comes before it.

**Draw one sub-process as a page** with the option `focus` and its id. The page has its name as the title. Its
lanes are drawn as the lanes of a pool with that name. Connectors that lead out of it are left out, and
`depth` counts from there.

```
---
config:
  process-map:
    focus: credit
    depth: 0
---
```

**Open one in the page** with a click, Enter or Space, where the page offers it. That draws the text with one more
`view` statement at its end. The text itself does not change.

With every sub-process folded, each element is on exactly one page: that of the sub-process it was written in.

### 6.1 A page behind a step

**Link** an event, an activity or a gateway to a page, with the statement that Mermaid's flowcharts use:

```
click t1 href "process-story.md#act-001" "Why this step"
```

It needs plugin 0.3.0 or later. Earlier ones report the line as an error.

| Part | Rule |
|---|---|
| `click <id>` | On a line of its own, anywhere in the diagram. Data, stores, notes, pools, lanes and groups have no links. The last statement about an id counts |
| `href "<address>"` | `http`, `https`, `mailto` or a relative address. Any other is left out with the warning `LINK_REFUSED`, and the diagram is drawn. The word `href` can be left out |
| `"<what is there>"` | Optional. A tooltip in the drawing, and the words of the link in the written steps |
| `_self`, `_blank`, `_parent`, `_top` | Optional. Where the page opens |

The whole shape is the link, and its name is underlined. On a sub-process or call with contents, a click on the box
opens the box, so the link is a small arrow on its upper left corner. In the written steps the address comes after the
step. A folded sub-process hides the links of what is inside it.

With `securityLevel: 'stricter'` only relative addresses become links, as in Mermaid's own diagrams. A click cannot run
a function: `click t1 call show()` is an error. The drawing in character cells has no links.

An element can still have the id `click`. A line such as `click --> t1` is a flow.

---

## 7. The other spelling

Another spelling of BPMN as text has been proposed for Mermaid itself, with the first word `bpmn-beta`
([#8160](https://github.com/mermaid-js/mermaid/issues/8160),
[#9252](https://github.com/mermaid-js/mermaid/issues/9252)). The parser reads both, and both give the
same model, so a file written for either one draws here. See DEC-027.

| This project | Also read |
|---|---|
| `start:message s1 "..."` | `start message s1 "..."` |
| `task:user t1 "..."` | `user task t1 "..."` |
| `data:input d1` | `data-input d1` (also `data-output`, `data-collection`, `data-store`) |
| `pool p "P" {` ... `}` | `pool p "P"` with its contents indented under it |
| `boundary:timer b1 "..." on t1` | `boundary timer b1 "..."` indented under the activity |
| `a ~~> b` | `a -.-> b` |
| `a --- b` | `a ... b` |
| `a --> b: "yes"` | `a -- yes --> b` |

Write the spelling in the left column in this repository's files. Braces can be mixed with
indentation: a block that opens with `{` ends at its `}`, and any other ends where the indentation does.

---

## 8. Options

Options go under `process-map` in Mermaid's configuration or in front matter:

```
---
title: Purchase approval
config:
  theme: neutral
  process-map:
    rankSpacing: 60
---
process-map
...
```

| Option | Default | Effect |
|---|---|---|
| `fontSize` | From the theme | Size of element labels in pixels. Shapes scale with it. |
| `rankSpacing` | `36` | Least space between columns |
| `nodeSpacing` | `22` | Least space between rows |
| `useMaxWidth` | `true` | Scale down to the width of the page |
| `depth` | All levels | How many levels of sub-process to draw open ([section 6](#6-levels-of-detail)) |
| `focus` | None | Id of a sub-process or call to draw as a page of its own |
| `foldToggle` | `true` | Whether a reader can open and close sub-processes in the page, where `bpmnFolding` is registered (DEC-034) |

Colors come from the Mermaid theme, from the same variables as flowcharts. Outlines are made darker, or
lighter on a dark page, where the theme keeps them faint. Set `clusterBorder` (pools and lanes) or `nodeBorder` (steps)
in `themeVariables` to choose their color, or `poolBorder` and `stepBorder` to choose it for process maps alone.

---

## 9. Errors and warnings

**Errors** stop the drawing. Each has a code, a position and a message.

| Code | Meaning |
|---|---|
| `MISSING_HEADER` | The first statement is not `process-map` or `bpmn-beta` |
| `UNKNOWN_STATEMENT` | Not an element and not a flow |
| `UNEXPECTED_TEXT` | Something after a complete statement |
| `UNKNOWN_SUBTYPE` | No such task type, trigger or data role |
| `TRIGGER_NOT_ALLOWED` | BPMN does not draw this trigger in this position |
| `UNTERMINATED_LABEL` | A label without its closing quote |
| `INVALID_FLOW` | A flow with a missing or malformed end |
| `UNDEFINED_NODE_REF` | A flow to an id that nothing declares |
| `DUPLICATE_ID` | An id that is already used |
| `BOUNDARY_WITHOUT_HOST` | A boundary event that sits on no activity |
| `UNCLOSED_BLOCK`, `UNEXPECTED_CLOSE_BRACE` | Braces that do not match |
| `MIXED_INDENT` | Tabs and spaces mixed, so it is not clear what a line belongs to |
| `NESTED_POOL`, `NESTED_LANE`, `NESTED_GROUP`, `LANE_OUTSIDE_POOL`, `NESTED_TOO_DEEP` | A block where it cannot be |
| `MESSAGE_FLOW_INSIDE_BLOCK` | `~~>` inside braces |
| `INVALID_VIEW` | `@{ }` with anything but `view: collapsed` or `view: expanded`, or after an id that is not a sub-process or call |
| `INVALID_LINK` | A `click` line without an address in quotes, or for an id that is not an event, an activity or a gateway |
| `NODE_LIMIT`, `EDGE_LIMIT` | More elements or flows than the Mermaid host allows. Reported by the plugin. |
| `NO_NODES` | A header and no elements. Reported by the playground and the intake page. |

**Warnings** come with a drawing. The source is readable, but a BPMN reader or tool would object:

| Code | Meaning |
|---|---|
| `LINK_REFUSED` | A link to an address that is not `http`, `https`, `mailto` or relative. The step is drawn without it. |
| `CROSS_POOL_SEQUENCE_FLOW` | A sequence flow between pools, or into a pool from outside. Use `~~>`. |
| `MESSAGE_FLOW_SAME_POOL` | A message within one pool, or in a diagram without pools. Use `-->`. |
| `MESSAGE_FLOW_ON_GATEWAY` | A message to or from a gateway. Send it from a task or an event. |
| `MESSAGE_FLOW_ON_EVENT` | A message to an event that cannot receive one, or from one that cannot send. `start:message`, `intermediate:message` and `boundary:message` receive. `throw:message` and `end:message` send. |
| `FLOW_ON_ARTIFACT` | A sequence or message flow to data, a store or a note. Use `..>` for data and `---` for a note. |
| `FLOW_CROSSES_SUBPROCESS` | A flow into or out of the middle of a sub-process or call |
| `START_EVENT_INFLOW`, `END_EVENT_OUTFLOW` | A flow into a start or boundary event, or out of an end event |
| `BOUNDARY_EVENT_NO_OUTFLOW` | A boundary event that nothing follows |
| `BOUNDARY_EVENT_MISUSED` | A boundary event without a trigger, `cancel` on anything but a sub-process, or a sequence flow out of `compensation`, which leads to its handler with `---` |
| `COMPENSATION_IN_FLOW` | A sequence flow to or from a `compensation` activity, which only its boundary event leads to |
| `EVENT_GATEWAY_TARGET` | An event-based gateway that leads to something other than a catching event or `task:receive` |
| `DEFAULT_FLOW_ALONE`, `DEFAULT_FLOW_NOT_ALLOWED` | `==>` as the only way out, or out of an element that does not choose by condition |
| `DEFAULT_FLOW_TWICE` | A second `==>` out of one element, which can have only one default. The steps and the export read it as `-->` |
| `JOIN_NEVER_COMPLETES` | An `and` that waits for two paths of one `xor` or `event-gateway`, which takes only one of them |
| `DIRECTION_IGNORED` | A direction other than left to right |
| `OLD_KEYWORD` | The diagram starts with `bpmn-beta`. It draws the same. The word is proposed for Mermaid's own BPMN diagram. |
| `UNCLOSED_DIRECTIVE` | `%%{` without `}%%`. The line is skipped, and the lines after it are read as usual. |
| `EMPTY_GROUP` | A group without elements, for which nothing is drawn |
| `LANE_IN_GROUP` | A lane inside a group. The lane is drawn outside the group, and the frame goes around what stands in the lane. |
| `NOTHING_TO_FOLD` | A `view` of an activity without contents |
| `FOCUS_NOT_FOUND` | A `focus` in front matter that is not the id of a sub-process or call with contents. The whole diagram is drawn. |
| `REPEATED_LINE` | A second `process-map`, which is ignored, or a second title, description or `click` line for one id, which replaces the first |
| `TRIGGER_READ_AS_ID` | `start message "Order"` names the event "message" and gives it no trigger |
| `KEYWORD_AS_ID` | `start start "Order"` names the event "start". An element should have an id that is not a keyword. Pools, lanes and groups may use one, such as `lane store "Warehouse"`. |

The workbench adds advice on style. The diagram is correct without following it: a process without a
start or an end event (`NO_START_EVENT`, `NO_END_EVENT`), an element that nothing connects to
(`ORPHAN_NODE`), a gateway that neither splits nor joins (`GATEWAY_SINGLE_OUTFLOW`), one that does both
(`UNBALANCED_GATEWAY`), a sub-process that ends in different ways with no decision after it
(`OUTCOME_NOT_USED`), and one followed by a decision where only some of those ends have a name
(`OUTCOME_NOT_NAMED`).

---

## 10. What is not here

These need a decision-log entry before any work starts: event sub-processes, transactions, ad-hoc
sub-processes, lanes in lanes, vertical layout, choreography and conversation diagrams, and
execution semantics.

BPMN 2.0 XML is not part of the language. The visual modeling skill converts between the two
([DEC-037](./decisions.md)).

---

## 11. Examples

The files in [`app/examples/`](../examples) are the canonical examples. Every one of them is parsed,
drawn and checked in the test suite.

| File | Shows |
|---|---|
| `01-linear-process.mmd` | One path |
| `02-gateway-decision.mmd` | A decision with a default path |
| `03-pool-lane-collaboration.mmd` | Two pools and a message |
| `04-multi-event.mmd` | Several decisions and ends |
| `05-parallel-split.mmd` | A parallel split and join |
| `06-cross-pool-collaboration.mmd` | Messages in both directions |
| `07-employee-onboarding.mmd` | Three lanes working in parallel |
| `08-purchase-order-approval.mmd` | One pool with three lanes |
| `09-quote-to-order.mmd` | Three decisions across three lanes |
| `10-support-ticket-triage.mmd` | Escalation in parallel |
| `11-insurance-claim.mmd` | A timer on a task, an expanded sub-process, a call activity, data, a note and a participant without contents |
| `12-payment-retry.mmd` | Interrupting and non-interrupting boundary events, and a loop |
| `13-event-based-gateway.mmd` | Waiting for the first of three events |
| `14-refund-agent.mmd` | A person and an AI agent in one process: each skill is a call, with a loop, a repeated check and an undo step |
| `15-order-to-cash.mmd` | One process in five levels of detail, folded to its stages. Sub-processes with lanes. |
| `16-chocolate-chip-cookies.mmd` | Four phases that each open three more times. Links tell the steps of a published recipe from the made-up ones. A `boundary:error` leads around missing butter, and each stand-in returns at its own step. |
