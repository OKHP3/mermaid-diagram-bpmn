# Capturing a process

A diagram is only as good as the understanding behind it. The BP-SKILL suite is
fifteen agent skills that take a process from a one-paragraph brief to a
reviewed record, and produce the diagram as one output among several.

An agent skill is a folder with a `SKILL.md` file: instructions an AI agent
loads when a task matches. The skills follow the open
[Agent Skills](https://agentskills.io) format and work with any agent that
reads it.

## Choose a route

```mermaid
flowchart TD
  have{"What do you have?"}
  have -->|Interview plan| skills["Process intake skill"]
  have -->|Brief| intake["Guided intake"]
  have -->|Transcript| sessions["Review cited changes"]
  have -->|Validated record| visual["Visual modeling skill"]
  skills --> record["Reviewed narrative"]
  intake --> bundle["Process bundle"]
  sessions --> bundle
  visual --> diagram["process-map diagram"]
  record --> diagram
  bundle -->|Supported BPMN view| diagram
  bundle -->|Missing evidence| ask["Ask the next question"]
  bundle -->|Another notation| recommend["Explain the alternative"]
```

The browser tools prepare and review files. Guided intake does not run the
downloaded skills or create a diagram from prose. Transcript sessions accept
transcript text or excerpts and review proposed fact changes against cited
source passages. They do not record or transcribe meetings. The full skill
suite runs in an agent environment and can carry a process through elicitation,
recording, validation and selected outputs. It does not require every skill for
every request.

For an unvalidated PNS, complete narrative authoring and validation before
asking the visual modeling skill to draw it.

## Use the worksheets

In [Guided intake](https://okhp3.github.io/mermaid-diagram-bpmn/intake), open
**Worksheets**. Use the interview prompt for a single case and record gaps
in **Open questions**. The interview skill includes both templates. Give
each question an ID and keep its history with the interview notes.

The visual modeling skill pairs the readiness checklist with the diagram
type picker. A message log may show when a ticket went out and when the
recipient acknowledged it. Before assigning the wait to a lane, ask who
monitored the ticket in between. A worksheet decision cannot stand in for
process validation, review or permission to publish.

See the [four worksheet downloads and storage rules](../guided-process-intake.md#process-worksheets)
and the [workbench guide](workbench.md) for handoffs.

## The idea

```mermaid
flowchart LR
  people["People who do the work"] -->|"interviews, corrections"| record["Process record<br/>pns.yaml"]
  record --> diagram["BPMN diagram"]
  record --> sop["SOPs and work instructions"]
  record --> raci["RACI and SIPOC"]
  record --> score["Quality scorecard"]
  diagram -.->|"questions it raises"| people
```

The process record is the source. The diagram is a view of it. When the process
changes, you change the record and regenerate the views.

## The process record

The [Process Narrative Specification](../pns-schema.md) records steps, roles,
decisions, rules, exceptions and evidence in `pns.yaml`. A Markdown narrative
can accompany it for human review. Keep both alongside the intake bundle.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> draft_intake
  draft_intake --> scoped
  scoped --> elicited
  elicited --> documented_as_is
  documented_as_is --> modeled
  modeled --> analyzed
  analyzed --> validated
  validated --> packaged
  packaged --> published
  published --> deprecated
  deprecated --> [*]
```

| State | Set by | What is true when you reach it |
|---|---|---|
| `draft-intake` | Process intake and scope | The process has an owner, a trigger, an end condition and a boundary |
| `scoped` | Stakeholder and role mapping | Every role is named and has a responsibility |
| `elicited` | Elicitation interviews | Evidence is attributed to sources, contradictions are logged |
| `documented-as-is` | As-is process capture | Steps have stable ids, systems and exceptions are placed |
| `modeled` | Process narrative authoring | All thirteen sections are complete and versioned |
| `analyzed` | Gap and exception analysis | Gaps, issues and exception paths are registered |
| `validated` | Validation and scoring | The record passes nine checks and has a score from 0 to 100 |
| `packaged`, `published` | Publication handoff packaging | The bundle has a manifest, approvals and a changelog |
| `deprecated` | An authorized person | The record is retired |

## The fifteen skills

```mermaid
flowchart TD
  s1["1 Intake and scope"] --> s2["2 Stakeholders and roles"]
  s1 --> s3["3 Elicitation interviews"]
  s1 --> s4["4 As-is capture"]
  s1 --> s5["5 Narrative authoring"]
  s2 --> s5
  s4 --> s7["7 Gap and exception analysis"]
  s7 --> s8["8 Future state and change"]
  s5 --> s6["6 Visual process modeling"]
  s5 --> s9["9 Decision models"]
  s5 --> s10["10 Validation and scoring"]
  s5 --> s11["11 Measures and controls"]
  s5 --> s12["12 SOPs and work instructions"]
  s5 --> s13["13 RACI matrix"]
  s5 --> s14["14 SIPOC"]
  s5 --> s15["15 Publication packaging"]
  s6 --> s15
  s12 --> s15
```

An arrow means the skill at its head needs the output of the skill at its
tail. The arrows come from each skill's declared dependencies. The numbers give
the usual order of work.

| # | Skill folder | Reads | Produces |
|---|---|---|---|
| 1 | `okhp3-process-intake-and-scope` | A request brief | Process Intake Record (`pir.yaml`) and `scope-statement.md` |
| 2 | `okhp3-stakeholder-and-role-mapping` | `pir.yaml` | Stakeholder register |
| 3 | `okhp3-elicitation-interviews` | `pir.yaml` and the scope statement | Question plan and interview notes with disputed facts and open questions |
| 4 | `okhp3-as-is-process-capture` | `pir.yaml` | Current steps, exceptions and systems in `as-is-process.yaml` |
| 5 | `okhp3-process-narrative-authoring` | `pir.yaml` and the stakeholder register | `pns.yaml` and a Markdown narrative |
| 6 | `okhp3-visual-process-modeling` | Validated `pns.yaml` | The `process-map` diagram when evidence supports the view |
| 7 | `okhp3-process-gap-exception-analysis` | `as-is-process.yaml` | Gap analysis and exception catalog |
| 8 | `okhp3-future-state-change-strategy` | PNS at `analyzed` | Target state and change strategy |
| 9 | `okhp3-decision-model-authoring` | PNS at `modeled` or later | Decision tables with stable ids |
| 10 | `okhp3-process-validation-scoring` | PNS at `modeled` or later | Scorecard, defect list, PNS at `validated` |
| 11 | `okhp3-process-measures-controls` | PNS at `validated` | Metrics and controls |
| 12 | `okhp3-sop-work-instructions` | PNS at `validated` | SOPs, role-level work instructions, a page with the story behind each step, and [an agent skill](#turn-the-record-into-an-agent-skill) |
| 13 | `okhp3-raci-governance-matrix` | PNS at `modeled` | RACI matrix |
| 14 | `okhp3-sipoc-generation` | PNS at `modeled` | SIPOC summary |
| 15 | `okhp3-publication-handoff-packaging` | PNS at `validated` and all outputs | The publication bundle |

You do not have to run all fifteen. With a validated narrative, you can start
at skill 6 to check whether a BPMN diagram answers your reader's question.

## Turn the record into an agent skill

A finished record can also become a skill of its own, which an AI agent loads to help people carry out the process.
With Node.js and a copy of this repository:

```bash
node skills/okhp3-sop-work-instructions/scripts/generate-agent-skill.mjs pns.yaml --out my-skills
```

This writes `my-skills/<process-name>/SKILL.md` and a copy of the record beside it, without the
stories people told. [This example](../../skills/okhp3-sop-work-instructions/assets/fixtures/agent-skill-example.md) comes from the purchase
approval record, which is invented. A real one is [the release of this project's npm package](../release-process/README.md). The agent works for one role at a time, leaves each decision to the role that owns it, and is
told to stop where the record has no answer. A record is refused if it is not validated,
has a validation error or has a blocking question open. Weak wording, missing controls and a step that
nothing leads to only give a warning, so read the warnings too.

When the record changes, the skill doesn't change with it. This tells whether the two still match, and which steps differ:

```bash
node skills/okhp3-sop-work-instructions/scripts/check-agent-skill.mjs pns.yaml my-skills/<process-name>
```

If all you have is a `process-map` diagram, `okhp3-bpmn-to-process-narrative` makes a draft record from it. Fill the gaps
it lists and validate the record before you rely on the skill.

Read the skill before you install it, and try it with a few real questions. An agent follows a mistake in the record as
faithfully as the rest. A question that it can't answer from the skill usually shows a gap in the record. The skill can't
check who somebody is, so keep approvals in the system that can.

## Get the skills

| Way | How |
|---|---|
| First use | Open the [skill browser](https://okhp3.github.io/mermaid-diagram-bpmn/skills). **Download Starter Pack** includes the whole intake skill folder, organization profile, process taxonomy and setup notes. |
| Browser | Choose **Download the Suite** for the listed skill instructions, four Markdown worksheets, context templates and PNS template. **Download SKILL.md** saves only one skill's instructions. |
| One skill's instructions | `curl --create-dirs -o <agent-folder>/<name>/SKILL.md https://okhp3.github.io/mermaid-diagram-bpmn/skills/<name>/SKILL.md` |
| Skills with their scripts | Clone this repository and copy the folders you need from `skills/` |

You can download individual worksheets from the interview and visual modeling
skill pages. Save them in the corresponding skill's `references/` folder.
For the full scripts and other references, use the repository or the five
skills included in the Guided intake handoff.

Put the folders where your agent looks for skills, such as `.claude/skills/` for
Claude Code or `.agents/skills/` for Codex. The full list is in [`docs/agent-skills-install.md`](../agent-skills-install.md).

## Give the skills your organization's vocabulary

Nine context files in [`context/`](../../context) hold your role names, process
taxonomy, glossary, compliance controls and notation preferences. Fill in
the ones you need and tell your agent to read them. The guide is
[`docs/variable-layer-guide.md`](../variable-layer-guide.md).

## Start a capture

For a short first pass with an installed skill, give the agent a brief and ask
it to use Process Intake and Scope.

```text
Map this process: <one paragraph on what happens, who asked for it, and why>.
```

The intake skill asks for what it needs and writes `pir.yaml` and
`scope-statement.md`. Each later skill names the next one in its handoff.
To see a full run with inputs and outputs at each step, open a walkthrough:

- [Purchase approval](https://okhp3.github.io/mermaid-diagram-bpmn/walkthrough/purchase-approval)
- [Employee offboarding](https://okhp3.github.io/mermaid-diagram-bpmn/walkthrough/employee-offboarding)
- [Vendor onboarding](https://okhp3.github.io/mermaid-diagram-bpmn/walkthrough/vendor-onboarding)

Or use the guided form on the [intake page](https://okhp3.github.io/mermaid-diagram-bpmn/intake).
If you have a photo or sketch, enter labeled notes there or give a redacted
copy to an image-capable agent using the [visual intake procedure](../../skills/okhp3-process-intake-and-scope/references/visual-intake.md).
Keep unclear arrows as open questions.

With an existing PIR, [plan an interview](../../skills/okhp3-elicitation-interviews/README.md#try-a-role-interview)
for one recorded actor with `--role` and their ID, or the process owner
with `--owner`. The plan includes the record's unanswered questions. Ask a
human operator about any automated step.

## What the skills do not do

- They do not replace talking to the people who do the work. They structure it.
- They do not certify a process against any standard.
- They do not execute a process or publish anything on their own.

Background: [`docs/bp-skill-overview.md`](../bp-skill-overview.md) and the full
record format in [`docs/pns-schema.md`](../pns-schema.md).
