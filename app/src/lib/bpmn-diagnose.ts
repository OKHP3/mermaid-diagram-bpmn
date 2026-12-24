/**
 * bpmn-diagnose.ts
 *
 * What the site tells an author about a source. Errors and rule warnings come from
 * the function that the Mermaid plugin and editors use, so a diagram that is fine
 * here is fine there. Advice on style is added, which a host does not show.
 */

import { analyze } from './bpmn-analyze';
import { lint } from './bpmn-lint';
import { STYLE_ADVICE, validate } from './bpmn-validate';

export interface Problem {
  code: string;
  message: string;
  nodeId?: string;
  /** 1-based source line. Absent when the problem is about the whole diagram. */
  line?: number;
  /** What to select in an editor, as offsets into the source. */
  range?: { start: number; end: number };
}

export interface Diagnosis {
  /** They stop the drawing. In source order. */
  errors: Problem[];
  /** Empty while there are errors. */
  warnings: Problem[];
  labels: { id: string; label: string }[];
}

export function diagnose(source: string): Diagnosis {
  const { db, diagnostics } = analyze(source, 0);
  const found = (wanted: 'error' | 'warning'): Problem[] => diagnostics
    .filter(({ severity }) => severity === wanted)
    .map(({ code, message, range }) => ({ code, message, range, line: source.slice(0, range.start).split(/\r\n?|\n/).length }));
  const errors = found('error');
  const nodes = db.getNodes();
  if (!errors.length && !nodes.length && !db.getPools().length && source.trim().length > 10) {
    errors.push({ code: 'NO_NODES', message: 'No nodes found. Put each element on a line of its own, such as: task t1 "Check order"' });
  }
  if (errors.length) return { errors, warnings: [], labels: [] };
  return {
    errors,
    warnings: [
      ...found('warning'),
      ...lint(db).map(({ code, message, nodeId, sourceLine }) => ({ code, message, nodeId, line: sourceLine })),
      ...validate(db).filter(({ code }) => STYLE_ADVICE.has(code)),
    ],
    labels: nodes.map(node => ({ id: node.id, label: node.label || node.id })),
  };
}
