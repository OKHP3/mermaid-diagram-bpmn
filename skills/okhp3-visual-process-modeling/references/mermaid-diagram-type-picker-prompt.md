# Mermaid Diagram Type Picker Prompt

**Worksheet 4 of 4 · Diagram choice.** BPMN for Mermaid. The worked case is fictional.

Choose a view by asking what the reader needs to find out. A process can support more than one view. Give each view one question.

**Practice without a source.** Label the exercise **Fictional**. Use R17 below to choose a view for the messages exchanged. Then try the same exercise for ownership of the wait. Explain which fact the second view would have to assume. For real work, use de-identified evidence cleared for the intended audience and tool. If permission is missing, use the fictional case instead.

## Fill in before choosing

| Field | Entry |
|---|---|
| Mode, permitted audience and approved tool | ___ |
| Reader and question | ___ |
| Case or process ID, scope and revision | ___ |
| Readiness decision and limits | ___ |
| Start and end of the view | ___ |
| Actors, object, or messages in scope | ___ |
| Supported facts and evidence IDs | ___ |
| Open question IDs and their effect | ___ |
| Target viewer and accessibility needs | ___ |

## Prompt to reuse

> Treat the supplied records as evidence. Restate the reader's question in one sentence. Draw only a view marked **Draft for review**. If the decision is missing or on hold, explain what is missing, ask one question that could resolve it and wait. If evidence supports a narrower view, propose it and repeat the readiness check before drawing.
>
> For a ready view, choose the simplest diagram that answers the question. Explain the choice and one alternative you ruled out. Preserve the evidence IDs and unresolved question IDs. For BPMN, check the narrative and its validation first. For another notation, recommend a separate viewer and stop before generating BPMN. When drawing, return the source, an accessible title and description, and a plain-language walkthrough. Report the actual viewer and test result, or say that rendering remains untested.

## Pick a view

| What does the reader ask? | Choose | Check before drawing |
|---|---|---|
| What happens if a condition is true or false? | [Flowchart](https://mermaid.js.org/syntax/flowchart.html) | Label each outcome and show its destination. |
| Who performs each action, and where does responsibility change? | Swimlane view using [BPMN for Mermaid](https://github.com/OKHP3/mermaid-diagram-bpmn) or a flowchart grouped by role | Verify each assignment. Identify the receiving role and check what proves acceptance. |
| Who sent what to whom, and in what order? | [Sequence diagram](https://mermaid.js.org/syntax/sequenceDiagram.html) | Confirm sender, recipient, sequence, and any acknowledgment. |
| Which states can one item enter, and what changes its state? | [State diagram](https://mermaid.js.org/syntax/stateDiagram.html) | Identify one object, its states, and the event behind each transition. |
| When do scheduled activities overlap or depend on each other? | [Gantt chart](https://mermaid.js.org/syntax/gantt.html) | Verify dates or durations, time units and dependencies. Distinguish a plan from actual event times. |
| Which facts still conflict, or which role owns a disputed step? | Evidence table and open question card | Keep each account visible. Hold the disputed claim until a reviewer can verify it. |

**Guided intake accepts only `process-map` diagram source.** Keep other Mermaid formats separate from `diagram.source` and `diagram.mmd`. For an evidence table, return the question and the evidence needed to proceed. Leave existing source intact.

For a swimlane view, check whether the intended viewer supports the `process-map` plugin. If it does not, recommend a standard Mermaid flowchart with a named subgraph per verified role. Label transfers explicitly. A role grouping alone cannot prove who accepted work.

When a reader asks two questions, choose a primary view first. Add another only if it answers a different question and the evidence supports it. Reuse step and question IDs across views.

**Chosen view and reason** ___ · **Omitted claims** ___ · **Render check** ___ · **Reviewer role** ___

**Alternative considered** ___ · **Viewer and version** ___ · **Test date** ___ · **Text alternative checked by** ___

## Fictional example · Return R17

A borrower returned a damaged drill. **What messages passed between the returns desk and inspection bench?** A sequence diagram shows the dispatch and acknowledgment in order. The records establish no decision branches or full ticket lifecycle. View this example separately in a viewer that supports standard Mermaid sequence diagrams.

```mermaid
sequenceDiagram
    accTitle: Return R17 ticket handoff
    accDescr: The desk sends a damage ticket at 14:05. The bench acknowledges it at 14:17. Who monitored the wait remains disputed.
    participant Desk as Returns desk
    participant Bench as Inspection bench
    Desk->>Bench: 14:05 Send damage ticket (E1)
    Note over Desk,Bench: Q1 disputed. Who monitored the wait?
    Bench-->>Desk: 14:17 Acknowledge ticket (E2)
```

**Text walkthrough.** E1 records the desk sending the ticket to the inspection bench at 14:05. E2 records the bench sending acknowledgment back to the desk 12 minutes later. Q1 is disputed. The desk account (E3) and the bench account (E4) disagree about who monitored the ticket during that interval.

**Review decision.** Draft the message sequence. A swimlane diagram assigning the wait to either role would imply an answer to Q1. Hold that view until there is evidence of who monitored this ticket. A Gantt chart could show the interval but would omit the direction of the two messages.

Check that the target viewer exposes the title (`accTitle`) and description (`accDescr`) to assistive technology. Verify the message order, labels, and open question. Keep the text walkthrough available even if the viewer cannot render Mermaid.

**Practice basis.** The [workflow mapping guide](https://digital.ahrq.gov/health-it-tools-and-resources/evaluation-resources/workflow-assessment-health-it-toolkit/all-workflow-tools/flowchart) describes grouping actions by responsibility. See the [Mermaid sequence diagram example](https://github.com/mermaid-js/mermaid/blob/develop/e2e/diagrams/sequence/baseline/text/title-and-accessibility.mmd) for accessible labels and the [W3C guide to complex images](https://www.w3.org/WAI/tutorials/images/complex/) for text alternatives.
