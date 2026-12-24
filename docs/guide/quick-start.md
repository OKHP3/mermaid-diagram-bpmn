# Quick start

Five minutes, a browser, nothing to install.

## 1. Open the playground

Go to the [playground](https://okhp3.github.io/mermaid-diagram-bpmn/playground).
It shows the diagram text and the drawing, side by side or one at a time. The
drawing follows as you type.

## 2. Paste a process

Replace the text with this:

```bpmn-beta
bpmn-beta
accTitle: Expense claim
accDescr: An employee submits a claim, a manager decides, and finance pays approved claims.

start s1 "Claim submitted"
task:user t1 "Review claim"
xor g1 "Approved?"
task:service t2 "Pay claim"
task:send t3 "Send rejection"
end e1 "Claim paid"
end e2 "Claim rejected"

s1 --> t1 --> g1
g1 --> t2: "Yes"
g1 --> t3: "No"
t2 --> e1
t3 --> e2
```

You should see this:

![Expense claim process](figures/first-diagram.svg)

## 3. Read what you wrote

A diagram has two halves. The first half declares the shapes. The second half
connects them.

```mermaid
flowchart LR
  h["Line 1: bpmn-beta"] --> d["Declare shapes<br/>keyword, id, label"] --> f["Connect them<br/>id, arrow, id, arrow, id"]
```

| Line | Meaning |
|---|---|
| `bpmn-beta` | Says which diagram type this is. Always the first line. |
| `accTitle:` and `accDescr:` | A title and description for screen readers. Optional and recommended. |
| `start s1 "Claim submitted"` | A start event with the id `s1` and the label "Claim submitted" |
| `task:user t1 "Review claim"` | A task done by a person |
| `xor g1 "Approved?"` | A decision where exactly one path is taken |
| `s1 --> t1 --> g1` | A flow from `s1` to `t1`, and one from `t1` to `g1` |
| `g1 --> t2: "Yes"` | A flow from `g1` to `t2`, labeled "Yes" |

## 4. Change it

Try each of these and watch the drawing:

1. Change `task:user` to `task:service`. The icon changes from a person to a gear.
2. Add a step. Declare `task:user t4 "Check receipts"`, then put it in the chain:
   `s1 --> t4 --> t1 --> g1`.
3. Say what happens when nobody answers. Add
   `boundary:timer b1 "2 days" on t1 non-interrupting`, a step
   `task:send t5 "Send reminder"`, an end `end e3 "Reminded"`, and
   `b1 --> t5 --> e3`.
4. Misspell a word. The playground names the line and suggests the correction.
5. Put the work in lanes. See [pools and lanes](writing-diagrams.md#pools-and-lanes).

## 5. Three rules that prevent most mistakes

1. **Declare what you connect.** Every id in a flow must appear in a
   declaration.
2. **Labels use double quotes.** `task t1 "Review claim"`, not `task t1 Review claim`.
3. **Use `-->` inside a pool and `~~>` between pools.** The first is the order of
   the work. The second is a message to somebody else.

## Next

- Every element with a picture: [Writing diagrams](writing-diagrams.md)
- Use it in your own page: [Embedding the plugin](embedding.md)
- Document a real process: [Capturing a process](process-capture.md)
