/**
 * bpmn-lint.ts
 *
 * Domain-rule lint pass for bpmn-beta diagrams.
 *
 * The lint pass runs AFTER a successful parse and returns advisory warnings
 * for things the parser accepts but that produce semantically questionable
 * diagrams. Warnings are distinct from ParseErrors:
 *   - They never block rendering — the diagram still appears.
 *   - They carry the label "Warning" (not "Error") in the UI.
 *   - They are shown in a visually separate, amber-tinted panel.
 *
 * Extension point
 * ────────────────
 * To add a new lint rule:
 *   1. Add a new code to `LintWarningCode` (keeps the union exhaustive).
 *   2. Write a rule function with the signature `(db: BpmnDb) => LintWarning[]`.
 *      Return `[]` when the rule finds no violation.  Never throw.  Never
 *      mutate `db`.
 *   3. Register the function in the `RULES` array near the bottom of this
 *      file.  Rules in the array are evaluated in order; that order controls
 *      how warnings appear in the Playground UI.
 *   4. Add at least one fixture test in `__tests__/bpmn-lint.test.ts`.
 */

import type { BpmnDb, BpmnNode } from './bpmn-db';

// ── Warning codes ─────────────────────────────────────────────────────────────

/**
 * Structured codes emitted by the bpmn-beta lint pass.
 * Each code maps to exactly one lint rule.
 */
export type LintWarningCode =
  /** A gateway neither splits nor joins the flow. */
  | 'GATEWAY_SINGLE_OUTFLOW'
  /** The process has tasks or gateways but no start event. */
  | 'NO_START_EVENT'
  /** The process has tasks or gateways but no end event. */
  | 'NO_END_EVENT';

// ── Warning type ──────────────────────────────────────────────────────────────

/**
 * An advisory lint warning for a bpmn-beta diagram.
 *
 * Warnings never block rendering — they are shown alongside the rendered
 * diagram to guide the author towards a semantically correct model.
 *
 * @example
 * ```typescript
 * import { parse } from './bpmn-parser';
 * import { lint } from './bpmn-lint';
 *
 * const db = parse(source);
 * const warnings = lint(db);
 * for (const w of warnings) {
 *   console.warn(`[${w.code}] ${w.message}`);
 * }
 * ```
 */
export interface LintWarning {
  /** Structured code for programmatic handling. */
  readonly code: LintWarningCode;
  /** Human-readable advisory message for display in the Playground UI. */
  readonly message: string;
  /**
   * ID of the node the warning relates to, if applicable.
   * Absent for process-level warnings (e.g. NO_START_EVENT).
   */
  readonly nodeId?: string;
  /**
   * 1-based physical source line of the related node, when available.
   * Absent for process-level warnings and programmatically constructed diagrams.
   */
  readonly sourceLine?: number;
}

// ── Internal rule type ────────────────────────────────────────────────────────

type LintRule = (db: BpmnDb) => LintWarning[];

/** An activity or a gateway: a diagram of nothing but events needs neither a start nor an end. */
const isWork = ({ kind }: BpmnNode) => kind === 'task' || kind === 'subprocess' || kind === 'call' || kind === 'gateway';

// ── Rule implementations ──────────────────────────────────────────────────────

/**
 * GATEWAY_SINGLE_OUTFLOW
 *
 * A gateway splits one path into several, or joins several into one. With one
 * way in and one way out it does neither, and most often a branch is missing.
 * Several ways in and one way out is a join, which is correct.
 */
const ruleGatewaySingleOutflow: LintRule = (db) => {
  const flows = db.getFlows().filter((f) => f.kind === 'sequence' || f.kind === 'conditional' || f.kind === 'default');
  return db.getNodes()
    .filter((n) => n.kind === 'gateway')
    .flatMap((gw) => {
      const outCount = flows.filter((f) => f.source === gw.id).length;
      const inCount = flows.filter((f) => f.target === gw.id).length;
      if (outCount >= 2 || (outCount === 1 && inCount >= 2)) return [];
      return [{
        code: 'GATEWAY_SINGLE_OUTFLOW' as const,
        message: outCount === 0
          ? `Gateway "${gw.label || gw.id}" has no outgoing flow, so the process stops there. Add the paths that leave it.`
          : `Gateway "${gw.label || gw.id}" has one way in and only one outgoing flow, so it decides nothing. Add the other path, or remove the gateway.`,
        nodeId: gw.id,
        sourceLine: gw.sourceLine,
      }];
    });
};

/**
 * NO_START_EVENT
 *
 * BPMN lets an author leave out the start event, but a reader then has to guess
 * what sets the process off.
 */
const ruleNoStartEvent: LintRule = (db) => {
  const nodes = db.getNodes();
  if (!nodes.some(isWork)) return [];
  const hasStart = nodes.some((n) => n.kind === 'event' && n.position === 'start');
  if (hasStart) return [];
  return [{
    code: 'NO_START_EVENT',
    message: 'No start event found. Add a start node (e.g. start s1 "Begin") to mark the process entry point.',
  }];
};

/**
 * NO_END_EVENT
 *
 * BPMN lets an author leave out the end event, but a reader then cannot tell a
 * finished path from an unfinished drawing.
 */
const ruleNoEndEvent: LintRule = (db) => {
  const nodes = db.getNodes();
  if (!nodes.some(isWork)) return [];
  const hasEnd = nodes.some((n) => n.kind === 'event' && n.position === 'end');
  if (hasEnd) return [];
  return [{
    code: 'NO_END_EVENT',
    message: 'No end event found. Add an end node (e.g. end e1 "Done") to mark the process termination.',
  }];
};

// ── Rule registry ─────────────────────────────────────────────────────────────

/**
 * Ordered list of all active lint rules.
 *
 * Higher-signal rules (missing events) come first so they appear at the top
 * of the warning panel.  Add new rules here after implementing them above.
 */
const RULES: LintRule[] = [
  ruleNoStartEvent,
  ruleNoEndEvent,
  ruleGatewaySingleOutflow,
];

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Run all registered lint rules against `db` and return combined advisory
 * warnings.
 *
 * Call this after a successful `parse()`.  If the parse threw a `ParseError`,
 * skip this call entirely — parse errors take precedence in the UI and no
 * lint warnings are shown alongside them.
 *
 * @param db - A `BpmnDb` returned by `parse()`.
 * @returns An array of `LintWarning` objects.  Empty when the diagram is
 *   clean.  This function never throws — a rule that raises an exception is
 *   caught and silently skipped so the diagram always renders.
 */
export function lint(db: BpmnDb): LintWarning[] {
  const warnings: LintWarning[] = [];
  for (const rule of RULES) {
    try {
      warnings.push(...rule(db));
    } catch {
      // A misbehaving rule must never crash the Playground.
      // Swallow the error and continue — warnings are advisory.
    }
  }
  return warnings;
}
