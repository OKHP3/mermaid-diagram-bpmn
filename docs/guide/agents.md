# Agent reference

One page for an AI agent, or for a person directing one. If you have read this
page you can draw, check and explain a `bpmn-beta` diagram, and you know which
skill to load for anything larger. People: you can hand an agent this page and a
one-line request.

## Pick the task

| The request is | Do this |
|---|---|
| "Draw this process", with the steps given | Write `bpmn-beta` text using the grammar below, then validate it |
| "Draw this process", with only a vague description | Ask for the roles, the decision points and the outcomes first. Do not invent steps. |
| "Fix this diagram" | Run the validator, repair what it reports, then compare against the rules below |
| "Explain this diagram" | Read declarations for who does what, flows for order, gateways for decisions |
| "Document this process properly" | Load the skill `okhp3-process-intake-and-scope` and follow its handoffs. See [Capturing a process](process-capture.md). |
| "Turn this process record into a diagram" | Load the skill `okhp3-visual-process-modeling` |
| "Show a diagram in a web page or script" | Follow [Embedding the plugin](embedding.md) |

## Grammar

```text
diagram     = "bpmn-beta" NEWLINE { line NEWLINE }
line        = acc | node | flow | pool | lane | "}" | comment | blank
acc         = "accTitle:" text | "accDescr:" text
node        = keyword id '"' label '"'
keyword     = "start" | "intermediate" | "end"
            | "task" | "task:user" | "task:service" | "task:script"
            | "task:send" | "task:receive" | "subprocess"
            | "xor" | "and" | "or" | "note"
flow        = id "-->" id [ ':' '"' label '"' ]      sequence, optional condition label
            | id "==>" id                            default path
            | id "~~>" id                            message between pools, top level only
            | id "---" id                            note to element
pool        = "pool" id '"' label '"' "{"
lane        = "lane" id '"' label '"' "{"            only inside a pool, one level deep
comment     = "%%" text
id          = letter { letter | digit | "_" }
```

## Rules for the text

The plugin refuses a diagram that breaks one of the first five rules, and the
message names the line. Rules 6 to 9 are yours to keep. The validator below
checks 8 and 9.

1. First line is exactly `bpmn-beta`.
2. One statement per line. **Never chain flows.** Write `a --> b --> c` as `a --> b` and `b --> c`.
3. Declare every element before the flows. Every id in a flow must be declared.
4. Ids are unique across the whole diagram, including across pools.
5. Labels are in double quotes and contain no double quote.
6. Inside a pool, declare elements in the lane that does the work, then write the pool's flows after the lanes.
7. Write message flows (`~~>`) after all pools, at the top level, and only between elements in different pools.
8. Sequence flows (`-->`, `==>`) stay inside one pool.
9. Close every `{` with a `}` on its own line.

## Modeling rules

1. Exactly one path leaves each element, except at a gateway.
2. An exclusive gateway (`xor`) has at least two outgoing flows. Each has a label, or is the single default flow.
3. A parallel split (`and`) is closed by a parallel join (`and`).
4. Every path reaches an end event. Use a separate end event for each distinct outcome.
5. Name tasks verb plus object ("Review claim"), events object plus what happened ("Claim paid"), exclusive gateways as a question ("Approved?").
6. Use `task:user` for people, `task:service` for systems, `task:send` and `task:receive` at the ends of a message flow.
7. Include `accTitle` and `accDescr`.
8. Do not use elements outside the grammar. There are no timer events, boundary events, data objects or expanded subprocesses. If the process needs one, say so in a `note` and tell the user.

## Template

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

## The loop

```mermaid
flowchart LR
  w["Write the text"] --> v{"Validator<br/>passes?"}
  v -->|"No"| r["Repair the lines it names"] --> v
  v -->|"Yes"| c{"Reads like<br/>the request?"}
  c -->|"No"| w
  c -->|"Yes"| d["Return text and,<br/>if asked, the drawing"]
```

1. **Validate.** From a checkout of this repository:

   ```sh
   node skills/okhp3-visual-process-modeling/scripts/validate-bpmn-beta.mjs diagram.mmd
   ```

   The last line is `bpmn-beta check: PASS` or a list of issues with rule ids:

   | Rule | Meaning | Repair |
   |---|---|---|
   | `PARSE` | A line is not a statement, or an id is used twice. The message gives the line number. | Rewrite the line using the grammar, or rename the id |
   | `VR-003` | A flow starts at an id that is not declared | Declare the element or fix the id |
   | `VR-004` | A flow ends at an id that is not declared | Declare the element or fix the id |
   | `VR-005` | An exclusive gateway has fewer than two outgoing flows | Add the missing path, or remove the gateway |
   | `VR-006` | An exclusive gateway has an unlabeled path that is not the default | Add `: "answer"`, or use `==>` for one default path |

2. **Read it back** against the request. When you can run Mermaid,
   `mermaid.render(id, source, { format: 'ascii' })` returns the process as
   text.
3. **Return** the diagram text in a fenced code block. Say plainly what you
   assumed and what the syntax could not express.

Without a checkout, apply the rules above by hand and say that the diagram was
not machine-checked.

The npm release 0.1.1 is older. It skips a line it cannot read and says nothing.
On that version, count the shapes and arrows in the drawing against the lines
you wrote.

## What to tell the user, and what not to claim

- Say "a BPMN-style diagram" or "a subset of BPMN 2.0". Do not say it is BPMN 2.0 conformant.
- The diagram does not render on GitHub, GitLab, Notion or Obsidian unless that host loads the plugin. Offer the [playground](https://okhp3.github.io/mermaid-diagram-bpmn/playground) for viewing.
- There is no BPMN XML export. The text is the source.
- The npm release 0.1.1 targets Mermaid 12.4.1. The Mermaid 13 version is built from this repository.

## Skills, when the job is bigger than a diagram

| Need | Skill folder |
|---|---|
| Start from a brief | `okhp3-process-intake-and-scope` |
| Name roles and responsibilities | `okhp3-stakeholder-and-role-mapping` |
| Run interviews and keep evidence | `okhp3-elicitation-interviews` |
| Write down the current process | `okhp3-as-is-process-capture` |
| Write the full process record | `okhp3-process-narrative-authoring` |
| Draw the record | `okhp3-visual-process-modeling` |
| Find gaps and exceptions | `okhp3-process-gap-exception-analysis` |
| Check quality before publishing | `okhp3-process-validation-scoring` |
| Go from a diagram back to a record | `okhp3-bpmn-to-process-narrative` |

Each skill's `SKILL.md` says what it reads, what it produces and which skill
comes next. Skills live in [`skills/`](../../skills).

## Sources of truth

| Question | File |
|---|---|
| Exact syntax | [`app/docs/dsl-spec.md`](../../app/docs/dsl-spec.md) |
| What the parser accepts | [`app/src/lib/bpmn-parser.ts`](../../app/src/lib/bpmn-parser.ts) |
| Checked examples | [`docs/guide/examples/`](examples) and [`app/examples/`](../../app/examples) |
| Record format | [`docs/pns-schema.md`](../pns-schema.md) |
| Rules for changing this repository | [`AGENTS.md`](../../AGENTS.md) |
