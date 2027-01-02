#!/usr/bin/env node
/**
 * generate-question-plan.mjs
 * Generates a structured elicitation question plan from a PIR.
 * Targets known gaps and open_questions with typed, section-mapped questions.
 *
 * Usage: node generate-question-plan.mjs <pir.yaml> [--role <role_id> | --owner]
 */

import { interviewTarget } from './interview-roles.mjs';
import { loadDocument } from './parse-yaml-minimal.mjs';
import { toYaml } from './write-yaml-minimal.mjs';

/**
 * @param {object} pir - Parsed PIR object (from pir.yaml)
 * @param {{roleId?: string, owner?: boolean}} [options] - Optional interview focus.
 * @returns {{ valid: boolean, errors: string[], warnings: string[], plan: object }}
 */
export function generateQuestionPlan(pir, options = {}) {
  const errors = [];
  const warnings = [];

  if (!pir || typeof pir !== 'object') {
    errors.push('pir must be a non-null object');
    return { valid: false, errors, warnings, plan: null };
  }

  const target = interviewTarget(pir, options);
  if (target?.error) return { valid: false, errors: [target.error], warnings, plan: null };

  const processId = pir.process_id || '';
  if (!processId) warnings.push('pir.process_id is empty');

  const questions = [];
  let qIndex = 1;

  function addQ(section, type, question, probe, expectedOutput, source) {
    questions.push({
      id: `q-${String(qIndex++).padStart(3, '0')}`,
      section,
      type,
      question,
      probe,
      expected_output: expectedOutput,
      ...source,
    });
  }

  const steps = Array.isArray(pir.steps) ? pir.steps : [];
  if (target) {
    const { section, question, probe, followUp, evidence, step: stepProbe } = target.prompts;
    // Keep the optional question in the role probe so existing question IDs stay stable.
    const roleProbe = `${probe} Optional follow-up: ${followUp}`;
    addQ(section, 'role', question, roleProbe, evidence, { source_field: target.source });

    // An owner may also appear in actors. Only an explicit actor ID can link a step.
    if (stepProbe) {
      steps.forEach((item, index) => {
        if (item?.actor_role_id !== target.fields.target_role_id) return;
        const source = { source_field: `steps[${index}]` };
        if (typeof item.id === 'string' && item.id.trim()) source.step_id = item.id;
        if (typeof item.description === 'string' && item.description.trim()) source.step_description = item.description;
        const prompt = target.fields.target_type === 'system'
          ? 'What does the system actually do at this step?'
          : 'What part, if any, do you play in this step?';
        addQ('steps', 'sequence', prompt, stepProbe, evidence, source);
      });
    }
  }

  // Keep the ordinary gap checks and outstanding questions in every plan.
  if (!pir.trigger?.description) {
    addQ(
      'trigger',
      'context',
      'What causes this process to start: a person doing something, a scheduled date, an incoming message, or a system event?',
      "What is the observable event that makes you say 'the process has started'?",
      'trigger.description and trigger.event_type'
    );
  }

  // Actors
  const actors = Array.isArray(pir.actors) ? pir.actors : [];
  const hasInitiator = actors.some(a => a?.type === 'initiator');
  const hasPerformerOrApprover = actors.some(a => a?.type === 'performer' || a?.type === 'approver');

  if (!hasInitiator || !hasPerformerOrApprover) {
    addQ(
      'actors',
      'role',
      'Who is involved: who does work, makes decisions, or needs to know the outcome?',
      'For each person: what do they do, what decisions do they make, and do they need to approve anything?',
      'actors[] entries'
    );
  }

  // Inputs
  const inputs = Array.isArray(pir.inputs) ? pir.inputs : [];
  if (inputs.length === 0) {
    addQ(
      'inputs',
      'artefact',
      'What does this process need to begin: what document, data, or signal must be in hand before the first step?',
      'What happens if that input arrives late or incomplete?',
      'inputs[] entries'
    );
  }

  // Outputs
  if (!Array.isArray(pir.outputs) || pir.outputs.length === 0) {
    addQ(
      'outputs',
      'artefact',
      'What does this process produce, and who receives it?',
      'What does the person receiving it actually do with it?',
      'outputs[] entries'
    );
  }

  // Steps
  if (steps.length < 3) {
    addQ(
      'steps',
      'sequence',
      'Walk me through what happens, step by step, from the moment the process starts to when it is complete.',
      'After each step: who does this, what system do they use, and what do they hand off?',
      'steps[] entries (minimum 3)'
    );
  }

  // Exceptions
  const exceptions = Array.isArray(pir.exceptions) ? pir.exceptions : [];
  if (exceptions.length === 0) {
    addQ(
      'exceptions',
      'edge-case',
      'What can go wrong? Tell me about the last time this process did not run smoothly.',
      'What triggered the problem, and what did you have to do to recover?',
      'exceptions[] entries'
    );
  }

  // Business rules
  const rules = Array.isArray(pir.business_rules) ? pir.business_rules : [];
  if (rules.length === 0) {
    addQ(
      'business_rules',
      'constraint',
      'Are there any rules, policies, or regulations that govern how this process must be done?',
      "Is there a written policy, a regulation, or a contract clause that forces you to do it this way?",
      'business_rules[] entries'
    );
  }

  // Open questions from PIR
  const openQs = Array.isArray(pir.open_questions) ? pir.open_questions : [];
  for (const [index, oq] of openQs.entries()) {
    // The web intake writes plain strings; a PIR may also write { id, question }.
    const question = typeof oq === 'string' ? oq : oq?.question;
    if (typeof question !== 'string' || !question.trim()) {
      warnings.push(`open_questions[${index}] has no question text.`);
      continue;
    }
    const source = target ? { source_field: `open_questions[${index}]` } : undefined;
    if (source && oq.id) source.open_question_id = oq.id;
    addQ('open_question', 'follow-up', question, '', `resolution of ${oq.id || 'open question'}`, source);
  }

  if (questions.length === 0) {
    warnings.push('No gap-targeted questions generated: PIR appears complete');
  }

  const plan = {
    question_plan_version: '0.1',
    process_id: processId,
    generated_from: 'pir.yaml',
    ...target?.fields,
    question_count: questions.length,
    questions,
  };

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    plan,
  };
}

// ─── CLI entrypoint ──────────────────────────────────────────────────────────
if (process.argv[1]?.endsWith('generate-question-plan.mjs')) {
  const [filePath, ...args] = process.argv.slice(2);
  const owner = args.length === 1 && args[0] === '--owner';
  const role = args.length === 2 && args[0] === '--role' && !args[1].startsWith('--');
  if (!filePath || filePath.startsWith('--') || (args.length && !owner && !role)) {
    console.error('Usage: node generate-question-plan.mjs <pir.yaml> [--role <role_id> | --owner]');
    process.exit(1);
  }
  try {
    const pir = await loadDocument(filePath, ['pir_version', 'process_id', 'process_name', 'trigger', 'actors', 'steps']);
    const result = generateQuestionPlan(pir, { owner, roleId: args[1] });
    if (!result.valid) throw new Error(result.errors.join('; '));
    for (const w of result.warnings) console.warn('WARN:', w);
    process.stdout.write(toYaml(result.plan));
  } catch (error) {
    console.error('ERROR:', error.message);
    process.exit(1);
  }
}
