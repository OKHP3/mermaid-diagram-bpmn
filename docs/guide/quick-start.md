# Quick start

Five minutes, a browser, nothing to install.

## 1. Open the playground

Go to the [playground](https://okhp3.github.io/mermaid-diagram-bpmn/playground).
The left side is the diagram text. The right side is the drawing. It redraws as
you type.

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

s1 --> t1
t1 --> g1
g1 --> t2: "Yes"
g1 --> t3: "No"
t2 --> e1
t3 --> e2
```

You should see this:

![Expense claim process](figures/first-diagram.png)

## 3. Read what you wrote

A diagram has two halves. The first half declares the shapes. The second half
connects them.

```mermaid
flowchart LR
  h["Line 1: bpmn-beta"] --> d["Declare shapes<br/>keyword, id, label"] --> f["Connect them<br/>id, arrow, id"]
```

| Line | Meaning |
|---|---|
| `bpmn-beta` | Says which diagram type this is. Always the first line. |
| `accTitle:` and `accDescr:` | A title and description for screen readers. Optional and recommended. |
| `start s1 "Claim submitted"` | A start event with the id `s1` and the label "Claim submitted" |
| `task:user t1 "Review claim"` | A task done by a person |
| `xor g1 "Approved?"` | A decision where exactly one path is taken |
| `g1 --> t2: "Yes"` | A flow from `g1` to `t2`, labeled "Yes" |

## 4. Change it

Try each of these and watch the drawing:

1. Change `task:user` to `task:service`. The icon changes from a person to a gear.
2. Add a step. Declare `task:user t4 "Check receipts"`, then replace `s1 --> t1`
   with two lines: `s1 --> t4` and `t4 --> t1`.
3. Put the work in lanes. See [pools and lanes](writing-diagrams.md#pools-and-lanes).

## 5. Three rules that prevent most mistakes

1. **One flow per line.** Write `a --> b` and `b --> c` on two lines. A chain
   such as `a --> b --> c` is not read.
2. **Declare before you connect.** Every id in a flow must appear in a
   declaration.
3. **Labels use double quotes.** `task t1 "Review claim"`, not `task t1 Review claim`.

## Next

- Every element with a picture: [Writing diagrams](writing-diagrams.md)
- Use it in your own page: [Embedding the plugin](embedding.md)
- Document a real process: [Capturing a process](process-capture.md)
