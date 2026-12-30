# BPMN for Mermaid: user guide

**First visit?** Open [the app](https://okhp3.github.io/mermaid-diagram-bpmn/)
and choose **Guides → User guide**. Switch between a decision, parallel work
and a handoff. You can inspect the source, edit the same example or print
the guide. For screen-by-screen instructions, start with the
[Workbench handbook](workbench.md).

This guide is for people who want to use the platform: draw a process diagram
from text, embed the diagram type in their own pages, or capture a business
process with the agent skills. It is also written so that an AI agent can read
one page and do the same work without a long prompt. Contributors who want to
change the code should read [`AGENTS.md`](../../AGENTS.md) instead.

BPMN for Mermaid is an experimental project. It draws a useful subset of BPMN
2.0 and does not claim full conformance or process execution. An agent skill converts
`.bpmn` files of other tools.

## What the platform is

Three parts work together. You can use any one of them alone.

```mermaid
flowchart LR
  subgraph capture["1. Capture (BP-SKILL agent skills)"]
    brief["Brief and interviews"] --> pns["Process record<br/>pns.yaml"]
  end
  subgraph draw["2. Draw (process-map syntax)"]
    source["Diagram text<br/>.mmd"]
  end
  subgraph show["3. Show (plugin and workbench)"]
    svg["Picture<br/>SVG"]
    text["Text drawing<br/>terminal, chat"]
  end
  pns --> source
  source --> svg
  source --> text
  pns --> docs["SOPs, RACI, SIPOC,<br/>scorecard"]
```

| Part | What it does | Where it lives |
|---|---|---|
| Capture | Fifteen agent skills take a process from a one-paragraph brief to a reviewed, versioned process record | [`skills/`](../../skills), [skill browser](https://okhp3.github.io/mermaid-diagram-bpmn/skills) |
| Draw | A short text syntax, `process-map`, for events, tasks, gateways, pools, lanes and flows | [Writing diagrams](writing-diagrams.md) |
| Show | A Mermaid 13 diagram plugin that lays the process out and draws it as a picture or as text | [Embedding the plugin](embedding.md), [playground](https://okhp3.github.io/mermaid-diagram-bpmn/playground) |

## Choose your path

```mermaid
flowchart TD
  q{"What do you want to do?"}
  q -->|"See a diagram in five minutes"| a["Quick start"]
  q -->|"Write or fix diagram text"| b["Writing diagrams"]
  q -->|"Show diagrams in my site or tool"| c["Embedding the plugin"]
  q -->|"Document a real process properly"| d["Capturing a process"]
  q -->|"I am an AI agent, or I direct one"| e["Agent reference"]
  q -->|"Something looks wrong"| f["Troubleshooting"]
```

| Page | Read it when |
|---|---|
| [Quick start](quick-start.md) | You have never used the project |
| [Workbench handbook](workbench.md) | You need to edit, recover or share a diagram, capture a brief or review a transcript |
| [Short requests for an agent](agents.md#start-with-the-files) | You want a specific result without writing a detailed prompt |
| [Writing diagrams](writing-diagrams.md) | You need the syntax, with a picture for every construct |
| [One map, every reader](levels.md) | Executives, supervisors and clerks need the same process at different levels, or you use L0 to L6 |
| [Chocolate chip cookies](cookies.md) | You want to practice opening levels on a process that everybody knows |
| [Embedding the plugin](embedding.md) | You render Mermaid in your own page, site generator or script |
| [Capturing a process](process-capture.md) | You want a process record that people have reviewed, with the diagram as one of its outputs |
| [Agent reference](agents.md) | You are an agent, or you want to hand this work to one with a short instruction |
| [Troubleshooting](troubleshooting.md) | A diagram does not draw, or an install fails |

## One example, start to finish

Source:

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

Picture:

![Expense claim process with a review task, an approval gateway and two end events](figures/first-diagram.svg)

Text drawing, from the same source and the same layout:

```text
                                Expense claim
                ╭─ user ───────╮ Approved?     ╭─ service ─╮
      ( )──────►│ Review claim ├───►<X>─ Yes ─►│ Pay claim ├────────►(●)
Claim submitted ╰──────────────╯     │         ╰───────────╯      Claim paid
                                     │
                                     │       ╭─ send ─────────╮
                                     └ No ──►│ Send rejection ├─────►(●)
                                             ╰────────────────╯ Claim rejected
```

## What is in scope today

This guide covers [plugin 0.4.0 on npm](https://www.npmjs.com/package/@okhp3/mermaid-diagram-bpmn/v/0.4.0)
for Mermaid 13. For Mermaid 12.4.1 or earlier, use [plugin 0.1.1](embedding.md#which-version-to-use).

| Works | Not here |
|---|---|
| Events with twelve triggers, and events on the border of an activity | Event sub-processes |
| The plain task and seven typed ones, with markers for loops, repeated work and compensation | Transactions and ad-hoc sub-processes |
| Sub-processes and calls, collapsed or with their contents. Since 0.3.0 also with lanes, and [folded by the reader's level of detail](writing-diagrams.md#levels-of-detail) | Choreography and conversation diagrams |
| Exclusive, parallel, inclusive, event-based and complex gateways | Diagrams that run from top to bottom |
| Sequence, conditional, default, message and data flows | BPMN 2.0 XML in the plugin. [A skill converts files](agents.md#pick-the-task) |
| Pools, one level of lanes, and participants whose process is not shown | Lanes in lanes |
| Data, data stores, notes and groups | Running a process |
| Picture and text output on Mermaid 13 | |

The [coverage page](../../app/docs/conformance.md) compares this with the BPMN
2.0.2 specification, element by element.

## Where things are

| Need | Go to |
|---|---|
| Try it in a browser | [Playground](https://okhp3.github.io/mermaid-diagram-bpmn/playground) |
| See it drawn by Mermaid itself | [Host demo](https://okhp3.github.io/mermaid-diagram-bpmn/mermaid-host-demo) |
| Watch a process go from brief to diagram | [Walkthroughs](https://okhp3.github.io/mermaid-diagram-bpmn/walkthrough) |
| Download the skills | [Skill browser](https://okhp3.github.io/mermaid-diagram-bpmn/skills) |
| Full syntax specification | [`app/docs/dsl-spec.md`](../../app/docs/dsl-spec.md) |
| Machine-readable index for agents | [`llms.txt`](https://okhp3.github.io/mermaid-diagram-bpmn/llms.txt) |
