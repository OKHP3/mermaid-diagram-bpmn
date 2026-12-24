# bpmn-beta Prompt Kit for AI Assistants

## Purpose

Reusable prompt parts for generating consistent `bpmn-beta` diagrams with AI assistants. The same
language rules, different process content. The [DSL specification](./dsl-spec.md) is authoritative.

---

## Part 1: System Prompt Block

Paste this at the start of a conversation:

```
You are writing Mermaid bpmn-beta diagrams, a documented BPMN 2.0 descriptive subset.
Follow these rules exactly. Every line must be understood by the parser; there are no other keywords.

## Header
The first line is: bpmn-beta

## Elements: <keyword>[:<type>] <id> "<label>"
Events:     start, intermediate, throw, boundary, end
Triggers:   :message :timer :conditional :signal :error :escalation :link :terminate
            :cancel :compensation :multiple :parallel-multiple
            (not every trigger is allowed in every position)
Boundary:   boundary:<trigger> <id> "<label>" on <activityId> [non-interrupting]
Tasks:      task, task:user, task:service, task:script, task:send, task:receive,
            task:manual, task:rule
Other:      subprocess, call (each with or without a { } block)
            call:task, call:user, call:manual, call:script, call:rule (a task defined elsewhere)
Markers:    after the label of a task, subprocess or call: loop | parallel | sequential, and compensation
            (parallel: once for each item, all at once; compensation: undoes another activity)
Gateways:   xor, and, or, event-gateway, complex
Data:       data, data:input, data:output, data:collection, store
Artifacts:  note, group <id> "<label>" { }

## Flows
A --> B              sequence flow
A --> B: "condition" conditional flow with a label
A ==> B              default flow (use it on one outgoing flow of a xor or or gateway)
A ~~> B              message flow between pools, outside every block
A --- B              association
A ..> B              association with a direction, for data

## Pools and lanes
pool <id> "<label>" {
  lane <id> "<label>" {
    task <id> "<label>"
  }
}
pool <id> "<label>"          (a participant whose process is not shown)

## Rules
- Ids are unique. Letters, digits, "_" and "-" between them
- Labels are in double quotes
- Sequence flows stay inside one pool. Use ~~> between pools
- A message never starts or ends on a gateway
- Lanes nest one level deep
- Connect an expanded sub-process itself, not an element inside it
- Colors come from the Mermaid theme. Add no styling lines unless asked
```

---

## Part 2: One-Shot Examples

### Simple linear process

**Prompt:**
```
Using bpmn-beta syntax, diagram: customer submits order, system validates it, warehouse fulfils it, order completes.
```

**Expected output:**
```
bpmn-beta
start:message s1 "Order Received"
task:service t1 "Validate Order"
task:manual t2 "Fulfil Order"
end e1 "Order Complete"
s1 --> t1 --> t2 --> e1
```

---

### Exclusive gateway with a default flow

**Prompt:**
```
Using bpmn-beta syntax, diagram: loan application received, eligibility checked, if eligible: process loan, if not eligible: send rejection, end.
```

**Expected output:**
```
bpmn-beta
start s1 "Application Received"
task:user t1 "Check Eligibility"
xor g1 "Eligible?"
task t2 "Process Loan"
task:send t3 "Send Rejection"
end e1 "Loan Processed"
end e2 "Application Rejected"
s1 --> t1 --> g1
g1 --> t2: "yes"
g1 ==> t3: "no"
t2 --> e1
t3 --> e2
```

---

### Parallel gateway

**Prompt:**
```
Using bpmn-beta syntax, diagram: order received, then in parallel: prepare shipment and send invoice, then order complete.
```

**Expected output:**
```
bpmn-beta
start s1 "Order Received"
and g1 "Split"
task t1 "Prepare Shipment"
task:send t2 "Send Invoice"
and g2 "Join"
end e1 "Order Complete"
s1 --> g1
g1 --> t1
g1 --> t2
t1 --> g2
t2 --> g2
g2 --> e1
```

---

### Two pools and a lane

**Prompt:**
```
Using bpmn-beta syntax, diagram a purchase order: a customer sends it, finance checks the budget and confirms.
```

**Expected output:**
```
bpmn-beta
pool customer "Customer" {
  start s1 "Need Goods"
  task:send t1 "Send Order"
  intermediate:message i1 "Confirmation Received"
  end e1 "Order Placed"
  s1 --> t1 --> i1 --> e1
}
pool supplier "Supplier" {
  lane finance "Finance" {
    start:message s2 "Order Received"
    task:service t2 "Check Budget"
    task:send t3 "Send Confirmation"
    end e2 "Confirmed"
  }
  s2 --> t2 --> t3 --> e2
}
t1 ~~> s2: "order"
t3 ~~> i1: "confirmation"
```

---

## Part 3: Correction Prompts

The parser reports each problem with a line, a column and often a correction. Paste the whole error
report back to the assistant.

### Fix: parser errors
```
The bpmn-beta parser reported the problems below. Fix only those lines and return the whole diagram.
<paste the report>
```

### Fix: message flow inside a block
```
Message flows (~~>) stand at the top level. Move every ~~> line after the closing brace of the pools.
```

### Fix: wrong header
```
The first statement must be: bpmn-beta
```

### Fix: element that does not exist
```
bpmn-beta has no [element]. Use only the keywords in the rules. Event sub-processes, transactions,
nested lanes, choreography and BPMN XML are not supported.
```

---

## Part 4: Short System Prompt

For editor extensions:

```
## BPMN diagram syntax

When the user asks for a business process diagram, use bpmn-beta.

1. First line: bpmn-beta
2. Elements: start, intermediate, throw, boundary, end, task, subprocess, call, xor, and, or,
   event-gateway, complex, data, store, note, group. Types go after a colon: task:user, start:timer
3. Quote all labels
4. Flows: -->, --> with : "label", ==> (default), ~~> (message, between pools, top level), ---, ..>
5. Swim lanes: pool <id> "<label>" { lane <id> "<label>" { ... } }

Example:
bpmn-beta
start s1 "Start"
task t1 "Do Work"
end e1 "Done"
s1 --> t1 --> e1
```

---

## Reference

The quick card is the rules block in Part 1. Full reference: the [DSL specification](./dsl-spec.md)
and the [site](https://okhp3.github.io/mermaid-diagram-bpmn/dsl).
