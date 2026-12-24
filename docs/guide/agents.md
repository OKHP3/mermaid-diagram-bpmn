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
| "Fix this diagram" | Run the validator, repair what it reports, then compare with the modeling rules below |
| "Explain this diagram" | Read lanes for who does what, flows for order, gateways for decisions, boundary events for what can go wrong |
| "Document this process properly" | Load the skill `okhp3-process-intake-and-scope` and follow its handoffs. See [Capturing a process](process-capture.md). |
| "Turn this process record into a diagram" | Load the skill `okhp3-visual-process-modeling` |
| "Draw how this skill works" | The same skill, section "An agent skill as a process" |
| "Show a diagram in a web page or script" | Follow [Embedding the plugin](embedding.md) |

## Grammar

```text
diagram   = "bpmn-beta" newline { line newline }
line      = element | block | flow | "}" | text | comment | blank
text      = "title" words | "accTitle:" words | "accDescr:" words
element   = ( event | activity | gateway | data ) id [ label ] [ tail ]
event     = ( "start" | "intermediate" | "throw" | "boundary" | "end" ) [ ":" trigger ]
trigger   = "message" | "timer" | "conditional" | "signal" | "error" | "escalation" | "link"
          | "terminate" | "cancel" | "compensation" | "multiple" | "parallel-multiple"
activity  = "task" [ ":" ( "user" | "manual" | "service" | "script" | "rule" | "send" | "receive" ) ]
          | "subprocess"
          | "call" [ ":" ( "task" | "user" | "manual" | "script" | "rule" ) ]
gateway   = "xor" | "and" | "or" | "event-gateway" | "complex"
data      = "data" [ ":" ( "input" | "output" | "collection" ) ] | "store" | "note"
tail      = "on" id [ "non-interrupting" ]                              after a boundary event
          | { "loop" | "parallel" | "sequential" | "compensation" }     after an activity
block     = ( "pool" | "lane" | "subprocess" | "call" | "group" ) id [ label ] [ tail ] "{"
flow      = id arrow id { arrow id } [ ":" label ]
arrow     = "-->"   sequence
          | "==>"   default path
          | "~~>"   message between participants, top level only
          | "---"   association, for notes and for compensation
          | "..>"   data in or out
id        = letters, digits and "_", with "-" between them
label     = '"' words '"'
comment   = "%%" words
```

## What the parser does for you

**Every line is read or reported.** You do not have to look for lines that were
dropped, because none are. One run lists every mistake with its line, its column
and, where one is likely, the correction.

It also warns about diagrams that draw but break a rule of BPMN, such as a
sequence flow between two pools or a message to an event that cannot receive one.

## Modeling rules

These are yours to keep. The parser cannot know what the process is.

1. Exactly one path leaves each element, except at a gateway. A boundary event has a path of its own.
2. An exclusive gateway (`xor`) has at least two ways out. Each has a label, or is the single default path (`==>`).
3. A parallel split (`and`) is closed by a parallel join (`and`).
4. Every path reaches an end event. Use a separate end event for each distinct outcome.
5. Name tasks verb plus object ("Review claim"), events object plus what happened ("Claim paid"), exclusive gateways as a question ("Approved?").
6. Use `task:user` for people in a system, `task:manual` for people without one, `task:service` for systems, and `task:send` and `task:receive` at the ends of a message.
7. Put each element in the lane of whoever does the work.
8. Show what happens when a step fails or takes too long with a `boundary:error` or a `boundary:timer`. If the request does not say, ask or leave it out and say so.
9. Include `accTitle` and `accDescr`.
10. Stay inside the grammar. Event sub-processes, transactions, nested lanes and vertical diagrams do not exist here. If the process needs one, say so in a `note` and tell the user.

## Template

```bpmn-beta
bpmn-beta
accTitle: Purchase request
accDescr: A requester raises a purchase request and a manager approves it or sends it back. After two days the manager is reminded.

pool org "Acme Supplies" {
  lane req "Requester" {
    start s1 "Need identified"
    task:user t1 "Raise request"
    task:user t4 "Correct request"
  }
  lane mgr "Manager" {
    task:user t2 "Review request"
    boundary:timer b1 "2 days" on t2 non-interrupting
    task:send t5 "Remind manager"
    end e2 "Reminded"
    xor g1 "Decision"
    task:service t3 "Create purchase order"
    end e1 "Order created"
  }
  s1 --> t1 --> t2 --> g1
  b1 --> t5 --> e2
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
  v -->|"No"| r["Repair what it reports"] --> v
  v -->|"Yes"| c{"Does it say what<br/>the user said?"}
  c -->|"No"| w
  c -->|"Yes"| d["Return text and,<br/>if asked, the drawing"]
```

1. **Validate.** From a checkout of this repository:

   ```sh
   node skills/okhp3-visual-process-modeling/scripts/validate-bpmn-beta.mjs diagram.mmd
   ```

   It prints `bpmn-beta check: PASS`, or each error with its code and line, and
   ends with exit code 1 when there is an error. Warnings follow. The codes are
   in [Troubleshooting](troubleshooting.md#errors-that-stop-the-drawing).

2. **Read it back.** `mermaid.render(id, source, { format: 'ascii' })` returns
   the process as text, and `ascii: { maxWidth: 1 }` returns it as a list of
   elements and flows. Compare that with the request, not with your own source.
3. **Return** the diagram text in a fenced code block. Say plainly what you
   assumed and what the syntax could not express.

Without a checkout, apply the rules above by hand and say that the diagram was
not machine-checked.

## What to tell the user, and what not to claim

- Say "a documented subset of BPMN 2.0". Do not say that it conforms to BPMN 2.0, and do not say that the BPMN Model Interchange Working Group tested it. The [coverage page](../../app/docs/conformance.md) says what is covered and how that was measured.
- The diagram does not render on GitHub, GitLab, Notion or Obsidian unless that host loads the plugin. Offer the [playground](https://okhp3.github.io/mermaid-diagram-bpmn/playground) for viewing, or commit the SVG or the text drawing beside the source.
- There is no BPMN XML export. The text is the source.
- The npm release 0.1.1 targets Mermaid 12.4.1. The Mermaid 13 version, which this page describes, is built from this repository.
- A diagram states an order and roles. It does not enforce them.

## Skills, when the job is bigger than a diagram

| Need | Skill folder |
|---|---|
| Start from a brief | `okhp3-process-intake-and-scope` |
| Name roles and responsibilities | `okhp3-stakeholder-and-role-mapping` |
| Run interviews and keep evidence | `okhp3-elicitation-interviews` |
| Write down the current process | `okhp3-as-is-process-capture` |
| Write the full process record | `okhp3-process-narrative-authoring` |
| Draw the record, or a skill's own workflow | `okhp3-visual-process-modeling` |
| Find gaps and exceptions | `okhp3-process-gap-exception-analysis` |
| Check quality before publishing | `okhp3-process-validation-scoring` |
| Go from a diagram back to a record | `okhp3-bpmn-to-process-narrative` |

Each skill's `SKILL.md` says what it reads, what it produces and which skill
comes next. Skills live in [`skills/`](../../skills).

## Sources of truth

| Question | File |
|---|---|
| Exact syntax, every error and warning | [`app/docs/dsl-spec.md`](../../app/docs/dsl-spec.md) |
| What the parser accepts | [`app/src/lib/bpmn-parser.ts`](../../app/src/lib/bpmn-parser.ts) |
| Checked examples | [`docs/guide/examples/`](examples) and [`app/examples/`](../../app/examples) |
| Record format | [`docs/pns-schema.md`](../pns-schema.md) |
| Rules for changing this repository | [`AGENTS.md`](../../AGENTS.md) |
