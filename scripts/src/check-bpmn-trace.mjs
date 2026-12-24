/**
 * The bpmn-traceability eval's check, over the reading that the skills use.
 *
 * Every process element needs `%% pns:<id>` on the line above its declaration.
 * A diagram that does not parse is an error, not a failed trace check, so an
 * expected-fail fixture cannot pass by being unreadable.
 */

import { readBpmnBeta } from '../../skills/okhp3-visual-process-modeling/scripts/bpmn-beta-reader.mjs';

/** Data, stores and notes are not PNS activities, events or decisions. */
const EXEMPT = ['data', 'store', 'note'];

export function checkBpmnTraceability(source) {
  const model = readBpmnBeta(source);
  const unreadable = model.issues.filter((issue) => issue.severity === 'error');
  if (unreadable.length) {
    throw new Error(`Diagram does not parse: line ${unreadable[0].line}: ${unreadable[0].message}`);
  }
  const lines = source.split(/\r\n?|\n/);
  const errors = model.nodes
    .filter((node) => !EXEMPT.includes(node.kind) && !/^\s*%%\s*pns:\S+\s*$/.test(lines[node.line - 2] ?? ''))
    .map((node) => `Element "${node.id}" (${node.kind}) at line ${node.line} has no "%% pns:<activity-id>" trace comment on the preceding line`);
  return { valid: errors.length === 0, errors, warnings: [] };
}
