/**
 * Role types come from the PIR. A title or a step description cannot grant authority.
 * Ask a human operator about a system. A system is never an interview participant.
 */
const prompts = {
  initiator: {
    section: 'trigger',
    question: 'Think of the last case you started. What told you it was time to act?',
    probe: 'What information was available then, and what was still missing?',
    followUp: 'What, if anything, shows how much time passed between the trigger and your first action?',
    step: 'How did you know the next person had received what they needed?',
    evidence: 'trigger and required inputs',
  },
  performer: {
    section: 'steps',
    question: 'Walk me through the work you actually did on the last case.',
    probe: 'Where did you have to wait, repeat a task, or ask for help?',
    followUp: 'How could we tell when you started work on that case, apart from when it reached you?',
    step: 'What did you receive, what did you change, and how did you pass the result on?',
    evidence: 'work sequence and handoffs',
  },
  reviewer: {
    section: 'controls',
    question: 'What do you check before you pass work along?',
    probe: 'Think of a case you questioned. What evidence helped you decide what to do next?',
    followUp: 'How could we identify the version you actually checked in that case?',
    step: 'How would someone tell that you checked this step, and where would a concern go?',
    evidence: 'review criteria, evidence and escalation',
  },
  approver: {
    section: 'business_rules',
    question: 'Which decisions can you make yourself, and where does your authority end?',
    probe: 'What guides a borderline decision, and where can we verify that rule?',
    followUp: 'For the last decision, what could confirm who had authority at the time?',
    step: 'What outcomes are available here, and how is each decision recorded?',
    evidence: 'decision authority, rules and outcomes',
  },
  notified: {
    section: 'outputs',
    question: 'How do you learn the outcome, and what do you need to know at that point?',
    probe: 'What do you do if the update is late, incomplete, or never arrives?',
    followUp: 'What, if anything, shows when you first saw the update, apart from when it was sent?',
    step: 'What action, if any, does the information from this step prompt you to take?',
    evidence: 'notification content, timing and response',
  },
  system: {
    section: 'systems',
    question: 'As the operator, how do you tell whether the system completed its work?',
    probe: 'What evidence distinguishes a successful run from a partial or failed one?',
    followUp: 'If there was a retry, how could you tell whether it affected the same case twice?',
    step: 'How do you detect a failure here, and who can safely retry the work?',
    evidence: 'system behavior, failure signals and recovery',
  },
};

const ownerPrompts = {
  section: 'actors',
  question: 'What outcome are you accountable for, and where does that responsibility begin and end?',
  probe: 'When two teams disagree about a handoff, how is ownership settled?',
  followUp: 'On a recent case, what evidence would tell you whether that outcome was reached?',
  evidence: 'process boundaries, accountability and escalation',
};

const hasText = value => typeof value === 'string' && value.trim().length > 0;

/** Resolve one explicit interview request, retaining the original PIR references. */
export function interviewTarget(pir, { roleId, owner }) {
  if (owner && roleId !== undefined) return { error: 'Choose either --owner or --role, not both.' };
  if (owner) {
    if (!hasText(pir.process_owner)) return { error: 'The PIR must name a process_owner for --owner.' };
    return {
      fields: { target_role: pir.process_owner, target_type: 'process_owner' },
      source: 'process_owner',
      prompts: ownerPrompts,
    };
  }
  if (roleId === undefined) return null;
  if (!hasText(roleId)) return { error: 'Supply a nonempty PIR role_id for --role.' };
  const actors = Array.isArray(pir.actors) ? pir.actors : [];
  const matches = actors.filter(actor => actor?.role_id === roleId);
  if (matches.length !== 1) return { error: 'The selected role_id must match exactly one PIR actor.' };
  const [actor] = matches;
  if (typeof actor.type !== 'string' || !Object.hasOwn(prompts, actor.type)) {
    return { error: 'The selected actor needs a recognized PIR type.' };
  }
  return {
    fields: { target_role_id: roleId, target_role: hasText(actor.role_name) ? actor.role_name : roleId, target_type: actor.type },
    source: `actors[${actors.indexOf(actor)}]`,
    prompts: prompts[actor.type],
  };
}
