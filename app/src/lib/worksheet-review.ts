// Evidence for one view is separate from PIR completeness and PNS validation.
export const checks = [
  "Are the boundaries and relevant roles clear?",
  "Are times, units and event order comparable?",
  "Does each action have an actor, a trigger and a result?",
  "Can you distinguish sending from acceptance?",
  "Does each decision outcome have a destination?",
  "Can readers trace waits, retries and exceptions?",
  "Can you reach and leave every step?",
  "Are required claims supported and disputes labeled?",
  "Are identities protected and the audience confirmed?",
  "Can readers follow the handoffs at the intended size?",
];

export type Check = { result: string; note: string };
export const blankChecks = () => checks.map(() => ({ result: "", note: "" }));

// Scope, evidence, permission and readability apply to every view. Other
// rows can be out of scope unless they answer the chosen question.
export function canExclude(index: number, focus: View | "") {
  switch (index) {
    case 1:
      return focus !== "schedule" && focus !== "messages";
    case 2:
      return focus !== "roles";
    case 3:
      return focus !== "roles" && focus !== "messages";
    case 4:
      return focus !== "routing";
    case 5:
      return true;
    case 6:
      return focus !== "states" && focus !== "routing";
    default:
      return false;
  }
}

export function supportedView(
  question: string,
  answers: Check[],
  focus: View | "",
) {
  return (
    focus !== "" &&
    focus !== "unknown" &&
    Boolean(question.trim()) &&
    checks.every((_, i) => {
      const answer = answers[i];
      return (
        answer?.note.trim() &&
        (answer.result === "Yes" ||
          (answer.result === "N/A" && canExclude(i, focus)))
      );
    })
  );
}

export const views = {
  routing: [
    "Conditions and outcomes",
    "Flowchart",
    "Label each outcome and its destination.",
  ],
  roles: [
    "Responsibilities and handoffs",
    "BPMN swimlanes",
    "Verify each role and the evidence for acceptance. Use a grouped flowchart if the viewer lacks the plugin.",
  ],
  messages: [
    "Messages in order",
    "Sequence diagram",
    "Identify the sender, recipient and acknowledgment.",
  ],
  states: [
    "Changes to one item",
    "State diagram",
    "Identify the event that causes each transition.",
  ],
  schedule: [
    "Schedules and dependencies",
    "Gantt chart",
    "Check dates and durations. Separate plans from actual times.",
  ],
  unknown: [
    "An unresolved claim",
    "Evidence table",
    "Keep each account separate and open a question before drawing.",
  ],
} as const;

export type View = keyof typeof views;
