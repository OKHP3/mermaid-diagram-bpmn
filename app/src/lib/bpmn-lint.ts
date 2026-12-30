/**
 * bpmn-lint.ts
 *
 * Domain-rule lint pass for process-map diagrams.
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

import { isActivity } from './bpmn-db';
import type { BpmnDb, BpmnNode } from './bpmn-db';

// ── Warning codes ─────────────────────────────────────────────────────────────

/**
 * Structured codes emitted by the process-map lint pass.
 * Each code maps to exactly one lint rule.
 */
export type LintWarningCode =
  /** A gateway neither splits nor joins the flow. */
  | 'GATEWAY_SINGLE_OUTFLOW'
  /** The process has tasks or gateways but no start event. */
  | 'NO_START_EVENT'
  /** The process has tasks or gateways but no end event. */
  | 'NO_END_EVENT'
  /** A sub-process ends in different ways, and the process around it goes on as if there were one. */
  | 'OUTCOME_NOT_USED'
  /** A question follows a sub-process, and only some of the ends inside that answer it have a name. */
  | 'OUTCOME_NOT_NAMED';

// ── Warning type ──────────────────────────────────────────────────────────────

/**
 * An advisory lint warning for a process-map diagram.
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
const isWork = (node: BpmnNode) => isActivity(node) || node.kind === 'gateway';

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

/** Ends that do not hand over to the next step: something else catches them, or everything stops. */
const LEAVES_THE_PATH = new Set(['error', 'escalation', 'cancel', 'terminate']);

/**
 * OUTCOME_NOT_USED and OUTCOME_NOT_NAMED
 *
 * A reader who opens a sub-process and one who sees only its box have to read the
 * same story. When the inside ends as "Credit approved" or "Credit refused", the
 * process around it has to ask which one it was, and the ends need names, or
 * nobody can tell which end leads to which answer. Bruce Silver's Method and Style
 * asks for the same match.
 *
 * Only ends that exclude each other count. Two ends of parallel paths are both
 * reached, and a sub-process with one end, or with one name for all of them, has
 * one outcome. A question about something else, such as an amount, needs no ends
 * of its own, so a decision after a sub-process with one outcome is not reported.
 */
const ruleOutcomes: LintRule = (db) => {
  const nodes = new Map(db.getNodes().map((n) => [n.id, n]));
  const leaving = new Map<string, string[]>();
  const conditional = new Set<string>();
  for (const { kind, source, target } of db.getFlows()) {
    if (kind === 'message' || kind === 'association') continue;
    leaving.set(source, [...(leaving.get(source) ?? []), target]);
    if (kind === 'conditional') conditional.add(source);
  }
  const next = (id: string) => leaving.get(id) ?? [];
  const decides = (id: string) => next(id).length > 1
    && (nodes.get(id)?.kind === 'gateway' ? nodes.get(id)?.subtype !== 'and' : conditional.has(id));
  const reach = (from: string): Set<string> => {
    const seen = new Set([from]);
    for (const id of seen) next(id).forEach((target) => seen.add(target));
    return seen;
  };

  return [...nodes.values()].filter((n) => n.expanded).flatMap((activity): LintWarning[] => {
    const inside = [...nodes.values()].filter((n) => n.parentId === activity.id);
    const ends = inside.filter((n) => n.kind === 'event' && n.position === 'end' && !LEAVES_THE_PATH.has(n.subtype ?? ''));
    if (ends.length < 2 || next(activity.id).length !== 1) return [];

    // An end that one way out of a decision reaches and another does not is an outcome of its own.
    const branches = inside.filter((n) => decides(n.id)).map((n) => next(n.id).map(reach));
    const outcomes = ends.filter((end) => branches.some((ways) => ways.some((way) => way.has(end.id)) && !ways.every((way) => way.has(end.id))));
    const names = new Set(outcomes.map((end) => end.label ?? ''));
    if (outcomes.length < 2) return [];

    // The next place where the path parts. Steps on the way there, such as a note in a log, change nothing.
    const passed = new Set<string>();
    let at = next(activity.id)[0];
    while (next(at).length === 1 && !passed.has(at)) { passed.add(at); at = next(at)[0]; }
    const name = `"${activity.label || activity.id}"`;
    const about = { nodeId: activity.id, sourceLine: activity.sourceLine };
    if (decides(at)) {
      // Ends that all go without a name are one outcome to their author.
      if (names.size < 2 || !names.has('')) return [];
      return [{
        code: 'OUTCOME_NOT_NAMED',
        message: `${name} can end in ${outcomes.length} ways, and not every end inside it has a name. Name them all, so that a reader can tell which one leads to which answer of "${nodes.get(at)?.label || at}".`,
        ...about,
      }];
    }
    names.delete('');
    if (names.size < 2) return [];
    return [{
      code: 'OUTCOME_NOT_USED',
      message: `${name} can end as ${[...names].map((end) => `"${end}"`).join(' or ')}, but what follows is the same for each. Add a decision after it, or give the ends one name.`,
      ...about,
    }];
  });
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
  ruleOutcomes,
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
