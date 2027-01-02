# Notation review: 20 minutes for someone who reads BPMN

BPMN for Mermaid turns a few lines of text into a BPMN diagram. Automated tests check that every element is drawn,
but no BPMN practitioner has checked that the drawings are right. That is what this page asks you to do.

You don't need to install anything, know Mermaid or write the text yourself. Look at the eight drawings and answer the
ten questions.

- **About the drawings, not the processes.** The processes are made up. Say what is wrong, misleading or unusual in
  how they are drawn.
- **"Looks right" is an answer.** So is "I don't know this one".
- **Note the sheet and the name** when something is wrong, for example "sheet 2, Escalation".
- **Colors and fonts don't count.** People choose their own theme.

Before you start, please write one line on how you use BPMN: how many years, for what, and in which tool.

## Sheet 1: events (2 minutes)

![Eight rows of start, intermediate and end events, with their triggers as names](sheets/1-events.svg)

**Question 1.** Does each event have the right border and the right sign for its name? Look at the single, double and
thick borders, and at the signs that are filled or only outlined.

## Sheet 2: events on the border of an activity (2 minutes)

![Two tasks with three events each on their border, and a payment with a compensation event](sheets/2-boundary-events.svg)

**Question 2.** Can you tell which events stop the task and which let it go on? Is the compensation on the right drawn
the way you expect?

## Sheet 3: activities (2 minutes)

![Eight kinds of task, and sub-processes, calls and repeated activities](sheets/3-activities.svg)

**Question 3.** Does each activity have the right border and the right signs for its name, in the right place?

## Sheet 4: gateways (2 minutes)

![Four pools with an exclusive and parallel, an inclusive, an event-based and a complex gateway](sheets/4-gateways-and-flows.svg)

The four pools only keep the cases apart.

**Question 4.** Are the gateways and the default flow right? Is each way of splitting and joining correct BPMN?

## Sheet 5: pools, lanes and messages (2 minutes)

![A customer, a shop with two lanes and a carrier, with three messages between them](sheets/5-pools-lanes-messages.svg)

**Question 5.** Are the pools, the lanes and the message flows right, and can you follow each message from end to end?

## Sheet 6: data, notes and groups (2 minutes)

![A claim process with five data elements, a note and a group](sheets/6-data-and-notes.svg)

**Question 6.** Are the data elements, the note and the group right? Is it clear what goes into a step and what comes
out?

## Sheet 7: levels (2 minutes)

![An open sub-process with two lanes, a closed one, and one that can be canceled](sheets/7-levels.svg)

The language has no double border for a transaction yet, so the cancel events here sit in an ordinary sub-process.

**Question 7.** Are the open and the closed sub-process right? Would you accept the cancel events without the double
border, or should the tool refuse them?

## Sheet 8: a whole process (3 minutes)

![A refund handled by an AI agent and a team lead, with a customer as a closed pool](sheets/8-whole-process.svg)

**Question 8.** Tell the process in your own words, from the request to the reply. What happens when the team lead
doesn't answer for a day? Was anything hard to follow?

## The whole set (3 minutes)

These are not drawn: event sub-processes, transactions, ad-hoc sub-processes, lanes inside lanes, vertical pools,
choreography and conversation diagrams.

**Question 9.** Which missing element, if any, would keep you from using this in your own work?

**Question 10.** The project calls this "a documented BPMN 2.0 descriptive subset". Is that fair? If not, what would
you call it?

## For the person who runs the review

Two reviews make the set complete. Choose people who have drawn or read BPMN at work and have not worked on this
project. Two different tools or fields are better than two colleagues.

1. Send this page, or a PDF of it. Agree whether you may name the person. If they say nothing, don't.
2. Let them answer alone, in writing or in a call. Don't explain a drawing before they have answered.
3. Keep names, contact details and raw answers out of this repository.
4. Check each finding against the BPMN 2.0.2 specification. A reviewer can be wrong, and so can the drawing.
5. Open an issue for every drawing that is wrong, with the sheet, the element and the clause of the specification.
6. Add a line to the table below. Then replace the sentence "None is recorded" in
   [`conformance.md`](../../app/docs/conformance.md), and say how many reviews there were and what they found.

| Date | Version | Experience, without a name | Wrong drawings found | Issues |
|---|---|---|---|---|
| None yet | | | | |

A review of these sheets is not a certification, and the public claim stays the same after it.

The pictures come from the `.mmd` files in [`sheets/`](sheets). A test draws them again on every change and fails when
one differs, or when the language gets an element that no sheet shows. If a drawing changes after a review, that part of
the review is out of date.
