# Diagram Readiness Checklist

**Worksheet 2 of 4 · Readiness.** BPMN for Mermaid. The worked case is fictional.

Decide whether the evidence supports a diagram **for one stated purpose**. A message log may be enough to show timing while the owner of the work remains uncertain.

**Practice without a source.** Mark a copy **Fictional** and use R17 below. Assess the exchange of messages first. Then start a second copy for the monitoring question. Identify the check that changes your decision. For a real case, confirm permission to use the evidence and to share the draft with the proposed audience.

**Mode and permitted audience** ___

**Case alias** ___ · **Revision** ___ · **Reviewer role** ___ · **Review date** ___

**Reader's question** ___

**Scope of the claim** Choose one. ☐ One case ☐ Current practice across cases ☐ Proposed process

**Start signal** ___ · **End result** ___ · **Relevant roles** ___

For a single case, check the path that occurred. For a general process map, collect evidence for the routine path and the variants the map claims to cover. Label proposed changes separately. A single completed case cannot establish every branch.

**The diagram must show** ___

**The diagram may leave out** ___ · **Why the exclusion does not change the answer** ___

## Walk the proposed diagram

Mark each row **yes**, **no**, or **unknown**. Use **N/A** only with a reason. Give evidence IDs for a pass and question IDs for a gap. If a row covers several checks, a yes requires evidence for every applicable part.

Always check scope, evidence, permission and readability. Never exclude the point the reader needs to verify. A schedule requires timing, a message sequence requires order and handoffs, and a role view requires actions and transfers. A routing view requires outcomes and connected paths. A state view needs connected transitions.

| Check | Result | Evidence or question ID |
|---|---|---|
| Can a reader identify the boundaries and relevant roles for this view? | ___ | ___ |
| Are dates, units, time zones and event order comparable wherever timing matters? | ___ | ___ |
| Does every action have an actor, an input or trigger, and an observable result? | ___ | ___ |
| Does each handoff distinguish sending from acceptance when both matter? | ___ | ___ |
| Does each decision in scope have a stated condition and a destination for each supported outcome? | ___ | ___ |
| Can a reader follow waits, timeouts, retries, exceptions and the route back or out? | ___ | ___ |
| Can you reach every task from the start and leave it without a dangling path? | ___ | ___ |
| Do all claims needed to answer the question have evidence? Are disputed claims marked? | ___ | ___ |
| Have you removed identifying details and checked who may see the draft? | ___ | ___ |
| Can readers follow the whole view at the intended size without losing a handoff? | ___ | ___ |

If the scope is too broad, split the view at a named handoff, reference both views and check that each side describes the same transfer.

## Record a decision

- **Hold** when a required check is no or unknown, a route in scope has no destination, sharing is uncertain or the view needs splitting. Enter a question ID, an investigation owner and a due date. Identify the evidence needed to resume.
- **Draft for review** when all required checks pass and each exclusion has a reason. Label the scope and show any unresolved questions beside the diagram. Keep disputed actions out of the path.
- **Recheck** after a correction, a revised scope, or new evidence. Walk each affected path with the relevant roles. Record the new revision and a fresh hold or draft decision.

**Decision and reason** ___ · **Open IDs** ___ · **Owner role** ___ · **Next check** ___

Use the diagram type picker for a view marked **Draft for review**. This decision concerns evidence for one question. It grants no approval to publish. For a BPMN model, still validate and score the Process Narrative Specification (PNS) before drawing. Never write the worksheet outcome into a computed validation field.

## After drawing

- [ ] Walk the ordinary route and one supported exception, if applicable, with the roles doing the work. Record any correction against the relevant step ID.
- [ ] Render the actual source in the intended viewer. Check readable labels, arrow directions and a matching text alternative.
- [ ] Record the reviewed revision, reviewer role, date and remaining limits. Keep a separate record of any approval to distribute it.

**Review record** ___ · **Changed steps or question IDs** ___ · **Next revision** ___

## Fictional example · Return R17

A damaged drill return generated a ticket. E1 records the desk sending it to the inspection bench at 14:05. E2 records the bench sending acknowledgment back to the desk at 14:17. The desk and bench disagree about who monitored the wait.

| Reader's question | Decision | What happens next? |
|---|---|---|
| Which messages crossed the desk and bench, and when? | Draft for review. | Show E1 and E2. Q1 is disputed. The message times do not depend on who monitored the ticket. |
| Who monitored the ticket before acknowledgment? | Hold. | The shift lead will check for an assignment record before the next shift. |

If a new record arrives, recheck Q1 against the actual event times. Keep the ownership view on hold if the evidence still cannot identify the monitor.

**Practice basis.** The [flowchart guide from the Institute for Healthcare Improvement](https://www.ihi.org/library/tools/flowchart) describes when to choose an overview or a detailed view that exposes rework. The status choices above are working rules for this worksheet.
