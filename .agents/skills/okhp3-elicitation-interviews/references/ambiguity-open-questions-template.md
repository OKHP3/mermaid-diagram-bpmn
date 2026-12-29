# Ambiguity / Open Questions Template

**Worksheet 3 of 4 · Open questions.** BPMN for Mermaid. The worked case is fictional.

Use one card per uncertainty. Ask a question that a named role can investigate. Keep the owner of the investigation separate from the person who may have performed the disputed work.

**Practice without a source.** Mark the card **Fictional**. Using only E1 and E2 from R17, identify the missing fact. Add E3 and E4 and decide what changed. Explain why two additional accounts still cannot settle Q1. For a real case, confirm permission to record each account and to share the resulting card.

**With Guided intake.** Record each unresolved question as plain text in `pir.open_questions`. Keep the ID in the text when available. Store the full card and its history in your interview notes, outside the process bundle. Add a summary to `scope.evidence` only with permission.

## Keep a short register

Use the same question ID on the card, in interview notes and beside any affected diagram. Give each question one next action. If a question splits into two, retain the original ID and link both new IDs.

| ID | Question | Effect on this view | Status | Owner role | Next action and date |
|---|---|---|---|---|---|
| ___ | ___ | Blocks / can proceed with limits | ___ | ___ | ___ |

## Copy this card

| Field | Entry |
|---|---|
| Mode and permitted audience | ___ |
| Case alias, revision, and question ID | ___ |
| Date raised and source role, if known | ___ |
| Exact question, including the time or boundary in dispute | ___ |
| Affected step, decision, or handoff | ___ |
| Consequence of guessing | ___ |
| What can still be drawn or stated? | ___ |
| What must wait? | ___ |
| Evidence needed to settle this question | ___ |
| Who can confirm the finding? | ___ |
| Investigation owner role and due date | ___ |
| Escalation role and trigger if the check cannot be completed | ___ |
| Status and next check | ___ |

### Evidence to compare

Give each account its own row. Record the limits of each source. Avoid copying personal details or restricted links. If no source is available, write **unknown**, name the evidence to seek and keep the question open. An anonymous account may identify a point to check. Keep any unverified assignment out of the diagram.

| Evidence ID | Source kind and role | Claim or observation | What this cannot establish |
|---|---|---|---|
| ___ | ___ | ___ | ___ |
| ___ | ___ | ___ | ___ |

### Resolution history

Append a row each time the evidence changes. Keep earlier accounts visible.

| Status | Use it when |
|---|---|
| Open | A needed fact is missing. |
| Disputed | Sources disagree and the difference matters to the finding. |
| Resolved | The evidence answers the exact question and a reviewer has verified the affected update or documented why no change is needed. |
| Reopened | New evidence challenges a resolved finding. Record which revision is affected and repeat the readiness check. |

A missed date triggers follow-up. It never establishes an answer.

| Date | Status | New evidence IDs | Finding and remaining uncertainty | Reviewer role and affected revision |
|---|---|---|---|---|
| ___ | ___ | ___ | ___ | ___ |

### Verify the correction before closing

- [ ] Cite the evidence that answers the original question and explain how any contrary account was handled.
- [ ] Update the affected record and diagram, or explain why the finding requires no change.
- [ ] Ask a reviewer to walk the changed route and check that the diagram and its text agree.

**Previous revision** ___ · **Verified revision or no-change reason** ___

**Reviewer role** ___ · **Verification date** ___ · **Remaining or linked questions** ___

## Fictional example · Return R17, revision 1, Q1

**Guided intake.** In **Open questions**, paste this line into **Question ID and question**.

```text
Q1 Who monitored the damaged drill ticket between 14:05 and 14:17?
```

Select **Disputed** in **Question status**. Keep the ID and question wording unchanged when updating the status.

**Stand-alone interview record only.** When there is no status selector, include the status in the record.

> Q1 (disputed) | Who monitored the damaged drill ticket between 14:05 and 14:17?

| ID | Source | Account | Limit |
|---|---|---|---|
| E1 | Dispatch log | The returns desk sent the ticket at 14:05. | Sending does not establish acceptance. |
| E2 | Acknowledgment log | The inspection bench sent acknowledgment back to the returns desk at 14:17. | The log does not identify who watched the queue before then. |
| E3 | Desk attendant | The bench monitors a ticket from the time it is sent. | This describes the attendant's expectation. |
| E4 | Bench technician | The desk monitors the ticket until acknowledgment. | This describes the technician's expectation. |

**Status.** Disputed. Drawing an owner now could send follow-up requests to the wrong role. The two messages can appear in the draft. The monitoring assignment stays out.

**Next check.** Before the next shift, the shift lead will seek a timestamped assignment or activity record for R17 and ask both roles to review it. Ask each person what they actually did during the wait. A written duty rule can establish who was expected to monitor the ticket. Resolving who did so requires evidence tied to this case.

**Close or carry forward.** Record the supported finding, evidence ID, reviewer, and diagram revision. If the records show only that the ticket was sent and acknowledged, keep Q1 disputed and set another review date.

**Practice basis.** The [Department of Finance guidance on issue management](https://www.finance-ni.gov.uk/articles/programme-and-project-issues-management) describes recording issues, assessing their impact and tracking resolution. The four statuses above define how this worksheet records progress.
