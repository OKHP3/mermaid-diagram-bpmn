/**
 * validate-bpmn-beta.mjs
 * Syntax, connection and modeling checks for bpmn-beta diagrams.
 * No external dependencies. Run with: node scripts/validate-bpmn-beta.mjs <file.mmd>
 *
 * Errors mean the diagram will not draw. Warnings mean it draws, but a BPMN
 * reader would question it. This is not a BPMN conformance check.
 */

import { readBpmnBeta } from './bpmn-beta-reader.mjs';

/** Advice that goes beyond what the diagram needs in order to draw. */
function modelingAdvice({ nodes, flows }) {
  const advice = [];
  const add = (code, message, element) => advice.push({ code, message, element });
  if (nodes.some((n) => ['task', 'subprocess', 'call', 'gateway'].includes(n.kind))) {
    if (!nodes.some((n) => n.position === 'start')) add('NO_START_EVENT', 'No start event. Add one, for example: start s1 "Request received".');
    if (!nodes.some((n) => n.position === 'end')) add('NO_END_EVENT', 'No end event. Add one, for example: end e1 "Done".');
  }
  for (const gateway of nodes.filter((n) => n.kind === 'gateway')) {
    const out = flows.filter((f) => f.source === gateway.id && ['sequence', 'conditional', 'default'].includes(f.kind));
    const into = flows.filter((f) => f.target === gateway.id && ['sequence', 'conditional', 'default'].includes(f.kind));
    const name = gateway.label || gateway.id;
    // Several ways in and one way out is a join, which is correct.
    if (out.length < 2 && !(out.length === 1 && into.length >= 2)) add('GATEWAY_SINGLE_PATH', `Gateway "${name}" neither splits nor joins.`, gateway.id);
    if (['xor', 'or'].includes(gateway.subtype) && out.length > 1 && out.some((f) => !f.label && f.kind !== 'default')) {
      add('UNLABELED_BRANCH', `Every branch of gateway "${name}" needs a condition label or the default operator (==>).`, gateway.id);
    }
  }
  return advice;
}

/**
 * @param {string} bpmnBetaCode
 * @returns {{ valid: boolean, errors: Array<{ruleId: string, message: string, element?: string}>, warnings: Array<{ruleId: string, message: string, element?: string}> }}
 */
export function validateBpmnBeta(bpmnBetaCode) {
  const model = readBpmnBeta(bpmnBetaCode);
  const entry = (issue) => ({
    ruleId: issue.code,
    message: issue.line ? `Line ${issue.line}: ${issue.message}` : issue.message,
    element: issue.element,
  });
  const errors = model.issues.filter((i) => i.severity === 'error').map(entry);
  const warnings = model.issues.filter((i) => i.severity === 'warning').map(entry);
  if (!errors.length) warnings.push(...modelingAdvice(model).map(entry));
  return { valid: errors.length === 0, errors, warnings };
}

// ─── CLI runner ───────────────────────────────────────────────────────────────

if (process.argv[1] && process.argv[1].endsWith('validate-bpmn-beta.mjs')) {
  import('node:fs').then(({ readFileSync }) => {
    const file = process.argv[2];
    if (!file) {
      console.log('Usage: node scripts/validate-bpmn-beta.mjs <file.mmd>');
      process.exit(0);
    }
    try {
      const result = validateBpmnBeta(readFileSync(file, 'utf8'));
      if (result.valid) {
        console.log('bpmn-beta check: PASS');
      } else {
        console.log(`bpmn-beta check: FAIL (${result.errors.length} error(s))`);
        result.errors.forEach((e, i) => console.log(`  [Error ${i + 1}] [${e.ruleId}] ${e.message}`));
      }
      if (result.warnings.length > 0) {
        console.log(`Warnings: ${result.warnings.length}`);
        result.warnings.forEach((w) => console.log(`  [WARN] [${w.ruleId}] ${w.message}`));
      }
      process.exit(result.valid ? 0 : 1);
    } catch (err) {
      console.error(`Error reading file: ${err.message}`);
      process.exit(1);
    }
  });
}
