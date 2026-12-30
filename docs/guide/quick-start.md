# Quick start

Five minutes, a browser, nothing to install.

## 1. Open the playground

Go to the [playground](https://okhp3.github.io/mermaid-diagram-bpmn/playground).
The **Diagram**, **Source** and **Split** tabs sit above the work area. Choose
**Split** to see and edit the source beside its drawing. The drawing updates as
you type when the source has no errors. For a control-by-control tour, see the
[workbench guide](workbench.md).

## 2. Paste a process

Replace the text with this:

```process-map
process-map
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
  h["Line 1: process-map"] --> d["Declare shapes<br/>keyword, id, label"] --> f["Connect them<br/>id, arrow, id, arrow, id"]
```

| Line | Meaning |
|---|---|
| `process-map` | Says which diagram type this is. Always the first line. |
| `accTitle:` and `accDescr:` | A title and description for screen readers. Optional and recommended. |
| `start s1 "Claim submitted"` | A start event with the id `s1` and the label "Claim submitted" |
| `task:user t1 "Review claim"` | A task done by a person |
| `xor g1 "Approved?"` | A decision where exactly one path is taken |
| `s1 --> t1 --> g1` | A flow from `s1` to `t1`, and one from `t1` to `g1` |
| `g1 --> t2: "Yes"` | A flow from `g1` to `t2`, labeled "Yes" |

The words in quotes are display labels. Changing `"Review claim"` changes the
text shown on the task. It does not change who owns or performs the work. The
task type describes the kind of work, while its lane places it with the role
that performs it. Add pools and lanes when you need to show those roles.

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

## 5. Keep and export your work

The workbench keeps separate recovery drafts in this browser. That is useful
while editing, but it is not a durable backup. Download **.mmd** to keep the
editable source. Download **SVG** for a document or slide. The SVG control is
unavailable while the source has errors. **Text** copies a character drawing
for a terminal, chat or code comment. **Share** copies a URL containing the
diagram source, so share it only when that source is okay to disclose.

If browser storage is unavailable or the draft is too large, download the
source before leaving. **Recover saved work** opens a copy of an earlier draft
and leaves other editing tabs alone.

## 6. Three rules that prevent most mistakes

1. **Declare what you connect.** Every id in a flow must appear in a
   declaration.
2. **Labels use double quotes.** `task t1 "Review claim"`, not `task t1 Review claim`.
3. **Use `-->` inside a pool and `~~>` between pools.** The first is the order of
   the work. The second is a message to somebody else.

## Next

- Every element with a picture: [Writing diagrams](writing-diagrams.md)
- Use it in your own page: [Embedding the plugin](embedding.md)
- Document a real process: [Capturing a process](process-capture.md)
- Screen controls and handoffs in the [Workbench guide](workbench.md)
