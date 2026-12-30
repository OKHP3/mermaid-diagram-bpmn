/**
 * bpmn-validate.ts
 *
 * Post-parse semantic validation pass for process-map diagrams.
 *
 * Runs AFTER a successful parse() and detects structural violations that
 * the parser accepts but that produce diagrams that are semantically incorrect
 * in BPMN 2.0 terms. Unlike advisory lint warnings (bpmn-lint.ts), validation
 * errors flag definite structural problems — references to undeclared nodes,
 * sequence flows crossing pool boundaries, disconnected nodes, and gateways
 * acting simultaneously as split and join.
 *
 * Violations are surfaced in the Playground warning panel alongside the
 * rendered diagram. They do not block rendering.
 *
 * Extension point
 * ────────────────
 * To add a new validation rule:
 *   1. Add a code to ValidationErrorCode.
 *   2. Write a rule function: (db: BpmnDb) => ValidationError[].
 *   3. Register it in RULES at the bottom of this file.
 *   4. Add a fixture test in __tests__/bpmn-validate.test.ts.
 */

import type { BpmnDb, BpmnFlow, BpmnNode } from './bpmn-db';

// ── Error codes ───────────────────────────────────────────────────────────────

/**
 * Structured codes for each class of semantic validation violation.
 * These are distinct from ParseErrorCode (structural parse failures) and
 * LintWarningCode (advisory domain-rule warnings).
 */
export type ValidationErrorCode =
  /** A flow references a source or target node ID that was never declared. */
  | 'UNDEFINED_NODE_REF'
  /** A node has no incoming AND no outgoing flows — it is unreachable and leads nowhere. */
  | 'ORPHAN_NODE'
  /** A sequence/conditional/default flow connects nodes that belong to different pools. */
  | 'CROSS_POOL_SEQUENCE_FLOW'
  /** A gateway simultaneously acts as a split (>1 out) and a join (>1 in). */
  | 'UNBALANCED_GATEWAY'
  /** A message flow connects two elements of one participant (BPMN 2.0.2, 9.4). */
  | 'MESSAGE_FLOW_SAME_POOL'
  /** A message flow starts or ends at a gateway (BPMN 2.0.2, table 7.4). */
  | 'MESSAGE_FLOW_ON_GATEWAY'
  /** A message flow touches an event that cannot send or receive one (BPMN 2.0.2, table 7.4). */
  | 'MESSAGE_FLOW_ON_EVENT'
  /** A sequence or message flow touches a data object, a data store or a note (BPMN 2.0.2, 7.6). */
  | 'FLOW_ON_ARTIFACT'
  /** A sequence flow crosses the border of an expanded sub-process (BPMN 2.0.2, 7.6.1). */
  | 'FLOW_CROSSES_SUBPROCESS'
  /** A sequence flow enters a start event or a boundary event. */
  | 'START_EVENT_INFLOW'
  /** A sequence flow leaves an end event. */
  | 'END_EVENT_OUTFLOW'
  /** Nothing follows a boundary event (BPMN 2.0.2, 10.5.4). */
  | 'BOUNDARY_EVENT_NO_OUTFLOW'
  /** A boundary event that BPMN does not allow there (BPMN 2.0.2, table 10.90 and 10.5.6). */
  | 'BOUNDARY_EVENT_MISUSED'
  /** A compensation activity takes part in the flow (BPMN 2.0.2, 10.7.1). */
  | 'COMPENSATION_IN_FLOW'
  /** An event-based gateway leads to something that does not wait for an event (BPMN 2.0.2, 10.6.6). */
  | 'EVENT_GATEWAY_TARGET'
  /** A default flow is the only way out of its source (BPMN 2.0.2, 8.4.13). */
  | 'DEFAULT_FLOW_ALONE'
  /** A default flow leaves an element that does not choose between paths. */
  | 'DEFAULT_FLOW_NOT_ALLOWED'
  /** An element has more than one default flow (BPMN 2.0.2, 8.4.13). */
  | 'DEFAULT_FLOW_TWICE'
  /** A parallel gateway waits for two paths of which a choice before it takes only one. */
  | 'JOIN_NEVER_COMPLETES';

/** Codes that are advice on style. The diagram is correct BPMN without following them. */
export const STYLE_ADVICE: ReadonlySet<ValidationErrorCode> = new Set(['ORPHAN_NODE', 'UNBALANCED_GATEWAY']);

// ── Error type ────────────────────────────────────────────────────────────────

export interface ValidationError {
  /** Structured code for programmatic handling and test assertions. */
  readonly code: ValidationErrorCode;
  /** Human-readable message suitable for display in the Playground. */
  readonly message: string;
  /** ID of the offending node, when the error is node-scoped. */
  readonly nodeId?: string;
  /** ID of the offending flow, when the error is flow-scoped. */
  readonly flowId?: string;
  /** The id that nothing declares, for UNDEFINED_NODE_REF. */
  readonly missingId?: string;
  /**
   * 1-based physical source line where the offending node or flow was declared.
   * Populated whenever the underlying `BpmnNode` or `BpmnFlow` carries a
   * `sourceLine` (i.e. the diagram was parsed from DSL text).  Absent when the
   * db was constructed programmatically.  Used by the Playground to render a
   * "Line N" navigation button alongside the error message.
   */
  readonly line?: number;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** The flow kinds that form the primary process sequence. Message flows cross
 *  pool boundaries by design and are excluded from connectivity and pool checks. */
const SEQUENCE_KINDS: ReadonlySet<BpmnFlow['kind']> = new Set([
  'sequence', 'conditional', 'default',
]);

// ── Validation rules ──────────────────────────────────────────────────────────

type ValidationRule = (db: BpmnDb) => ValidationError[];

/**
 * UNDEFINED_NODE_REF
 *
 * A flow whose source or target ID does not correspond to any declared node.
 * The renderer cannot draw an arrow to a ghost element, producing a broken
 * diagram silently. The parser accepts these because flow lines are parsed
 * independently of node declarations.
 */
const ruleUndefinedNodeRef: ValidationRule = (db) => {
  const nodeIds = new Set(db.getNodes().map(n => n.id));
  const poolIds = new Set(db.getPools().filter(pool => !pool.implicit).map(pool => pool.id));
  const errors: ValidationError[] = [];

  for (const flow of db.getFlows()) {
    // A message may be addressed to a participant as a whole.
    const known = (id: string) => nodeIds.has(id) || (flow.kind === 'message' && poolIds.has(id));
    for (const [role, id] of [['source', flow.source], ['target', flow.target]] as const) {
      if (known(id)) continue;
      errors.push({
        code: 'UNDEFINED_NODE_REF',
        message: `Flow references undefined ${role} node "${id}". Check that every node ID in a flow line is declared before use.`,
        flowId: flow.id,
        missingId: id,
        line: flow.sourceLine,
      });
    }
  }

  return errors;
};

/**
 * ORPHAN_NODE
 *
 * An element that no connector touches floats beside the process, and a reader
 * cannot tell what it belongs to. Every kind of connector counts: a participant
 * that is drawn as one task and its messages is a normal picture. A note may stand
 * on its own (BPMN 2.0.2, 8.4.1).
 *
 * Note: a start event with no incoming flows is normal (start events have no
 * predecessors). Likewise, an end event with no outgoing flows is normal. A
 * node is flagged only when BOTH incoming and outgoing counts are zero.
 */
const ruleOrphanNode: ValidationRule = (db) => {
  const connected = new Set(db.getFlows().flatMap(f => [f.source, f.target]));

  return db.getNodes()
    // A boundary event is connected by the activity it sits on.
    .filter(n => n.kind !== 'note' && n.attachedTo === undefined && !connected.has(n.id))
    .map(n => ({
      code: 'ORPHAN_NODE' as const,
      message: `Node "${n.label || n.id}" (${n.kind}) has no incoming or outgoing flows and is disconnected from the process. Connect it to the flow or remove it.`,
      nodeId: n.id,
      line: n.sourceLine,
    }));
};

/**
 * CROSS_POOL_SEQUENCE_FLOW
 *
 * A sequence, conditional, or default flow that connects nodes in different
 * pools violates BPMN 2.0 semantics. Cross-pool communication must use message
 * flows (~~>). Using a sequence flow across pool boundaries is a common
 * authoring error that produces a structurally incorrect model.
 *
 * Nodes outside every pool belong to a process of their own, whose pool is not
 * drawn, so a flow between them and a pool counts too.
 */
const ruleCrossPoolSequenceFlow: ValidationRule = (db) => {
  const nodeById = new Map(db.getNodes().map(n => [n.id, n]));
  const errors: ValidationError[] = [];

  for (const flow of db.getFlows()) {
    if (!SEQUENCE_KINDS.has(flow.kind)) continue;

    const src = nodeById.get(flow.source);
    const tgt = nodeById.get(flow.target);

    if (!src || !tgt || src.poolId === tgt.poolId) continue;
    const place = ({ poolId }: BpmnNode) => (poolId === undefined ? 'outside every pool' : `pool "${poolId}"`);

    errors.push({
      code: 'CROSS_POOL_SEQUENCE_FLOW',
      message: `Sequence flow from "${src.label || src.id}" (${place(src)}) to "${tgt.label || tgt.id}" (${place(tgt)}) crosses pool boundaries. Use a message flow (~~>) for cross-pool communication.`,
      flowId: flow.id,
      line: flow.sourceLine,
    });
  }

  return errors;
};

/**
 * UNBALANCED_GATEWAY
 *
 * A gateway with more than one incoming flow AND more than one outgoing flow is
 * acting simultaneously as a join and a split — a "complex" or "mixed" gateway.
 * This pattern is almost always an authoring error: the author intended a join
 * gateway (N → 1) followed by a separate split gateway (1 → M), not a single
 * node doing both.
 *
 * Only sequence/conditional/default flows are counted. Message flows entering
 * a gateway (unusual but valid for event-based gateways) are excluded to avoid
 * false positives on cross-pool patterns.
 */
const ruleUnbalancedGateway: ValidationRule = (db) => {
  const processFlows = db.getFlows().filter(f => SEQUENCE_KINDS.has(f.kind));
  const errors: ValidationError[] = [];

  for (const node of db.getNodes()) {
    if (node.kind !== 'gateway') continue;

    const inCount = processFlows.filter(f => f.target === node.id).length;
    const outCount = processFlows.filter(f => f.source === node.id).length;

    if (inCount > 1 && outCount > 1) {
      errors.push({
        code: 'UNBALANCED_GATEWAY',
        message: `Gateway "${node.label || node.id}" has ${inCount} incoming and ${outCount} outgoing flows, acting as both a join and a split. Separate this into a join gateway followed by a distinct split gateway.`,
        nodeId: node.id,
        line: node.sourceLine,
      });
    }
  }

  return errors;
};

const ARTIFACTS: ReadonlySet<BpmnNode['kind']> = new Set(['data', 'store', 'note']);

/** Throwing events send, catching ones receive, and both need a trigger that says so. */
function carriesMessage({ position, throwing, subtype }: BpmnNode, way: 'in' | 'out'): boolean {
  const throws = position === 'end' || (position === 'intermediate' && !!throwing);
  return throws === (way === 'out') && (subtype === 'message' || subtype === 'multiple' || subtype === 'parallel-multiple');
}

/**
 * Where BPMN allows connectors to start and end.
 *
 * Each of these draws, but a BPMN reader or tool would reject it, so the author
 * should know. Section numbers refer to the OMG specification in `standards/`.
 */
const ruleConnections: ValidationRule = (db) => {
  const byId = new Map(db.getNodes().map(n => [n.id, n]));
  const errors: ValidationError[] = [];
  const name = (id: string) => byId.get(id)?.label || id;

  for (const flow of db.getFlows()) {
    const src = byId.get(flow.source);
    const tgt = byId.get(flow.target);
    const add = (code: ValidationErrorCode, message: string) =>
      errors.push({ code, message, flowId: flow.id, line: flow.sourceLine });

    const artifact = [src, tgt].find(n => n && ARTIFACTS.has(n.kind));
    if (artifact && flow.kind !== 'association') {
      add('FLOW_ON_ARTIFACT', artifact.kind === 'note'
        ? `Note "${name(artifact.id)}" is not a step of the process. Connect it with ---.`
        : `Data "${name(artifact.id)}" is not a step of the process. Connect it with ..> in the direction it moves.`);
      continue;
    }
    if (flow.kind === 'message') {
      // Elements outside every pool belong to one process, whose pool is not drawn.
      const from = src ? src.poolId : flow.source;
      const to = tgt ? tgt.poolId : flow.target;
      if (from === to) {
        add('MESSAGE_FLOW_SAME_POOL', `Message flow from "${name(flow.source)}" to "${name(flow.target)}" stays inside one ${from === undefined ? 'process. A message goes from one pool to another' : 'pool'}. Use a sequence flow (-->) within a participant.`);
      }
      const gateway = [src, tgt].find(n => n?.kind === 'gateway');
      if (gateway) {
        add('MESSAGE_FLOW_ON_GATEWAY', `Message flows cannot connect to gateway "${name(gateway.id)}". Send or receive the message with a task or an event.`);
      }
      if (src?.kind === 'event' && !carriesMessage(src, 'out')) {
        add('MESSAGE_FLOW_ON_EVENT', `Event "${name(flow.source)}" cannot send a message. Only throw:message and end:message can.`);
      }
      if (tgt?.kind === 'event' && !carriesMessage(tgt, 'in')) {
        add('MESSAGE_FLOW_ON_EVENT', `Event "${name(flow.target)}" cannot receive a message. Only start:message, intermediate:message and boundary:message can.`);
      }
      continue;
    }
    if (!SEQUENCE_KINDS.has(flow.kind) || !src || !tgt) continue;
    if (src.parentId !== tgt.parentId) {
      const border = byId.get(src.parentId ?? tgt.parentId!)?.kind === 'call' ? 'call' : 'sub-process';
      add('FLOW_CROSSES_SUBPROCESS', `Sequence flow from "${name(flow.source)}" to "${name(flow.target)}" crosses a ${border} border. Connect the ${border} itself.`);
    }
    const handler = [src, tgt].find(n => n.compensation);
    if (handler) {
      add('COMPENSATION_IN_FLOW', `"${name(handler.id)}" undoes another activity, so it stands outside the flow. Lead to it from a boundary:compensation event with ..>.`);
    }
    if (tgt.kind === 'event' && (tgt.position === 'start' || tgt.attachedTo !== undefined)) {
      add('START_EVENT_INFLOW', `${tgt.position === 'start' ? 'Start' : 'Boundary'} event "${name(flow.target)}" has an incoming sequence flow. Nothing can flow into it.`);
    }
    if (src.kind === 'event' && src.position === 'end') {
      add('END_EVENT_OUTFLOW', `End event "${name(flow.source)}" has an outgoing sequence flow. Use an intermediate event if the process continues.`);
    }
  }

  return errors;
};

/** Two elements whose only purpose is what comes after them. */
const ruleWaiting: ValidationRule = (db) => {
  const byId = new Map(db.getNodes().map(n => [n.id, n]));
  const flows = db.getFlows();
  return db.getNodes().flatMap((node): ValidationError[] => {
    const out = flows.filter(f => f.source === node.id && f.kind !== 'message');
    const name = node.label || node.id;
    if (node.attachedTo !== undefined) {
      const host = byId.get(node.attachedTo);
      const wrong = !node.subtype ? 'needs a trigger, such as boundary:timer. Without one nothing sets it off.'
        : node.subtype === 'cancel' && host?.kind !== 'subprocess' ? 'can only sit on a sub-process.'
          : node.subtype === 'compensation' && out.some(f => SEQUENCE_KINDS.has(f.kind)) ? 'leads to its handler with ---, not with a sequence flow.' : undefined;
      if (wrong) return [{ code: 'BOUNDARY_EVENT_MISUSED', message: `${node.subtype ? `The ${node.subtype} boundary event` : 'Boundary event'} "${name}" ${wrong}`, nodeId: node.id, line: node.sourceLine }];
    }
    // Compensation leads to its handler by an association, or stands alone.
    if (node.attachedTo !== undefined && node.subtype !== 'compensation' && out.length === 0) {
      return [{ code: 'BOUNDARY_EVENT_NO_OUTFLOW', message: `Nothing follows boundary event "${name}". Add the flow for what happens then.`, nodeId: node.id, line: node.sourceLine }];
    }
    if (node.kind !== 'gateway' || node.subtype !== 'event') return [];
    return out.filter(f => SEQUENCE_KINDS.has(f.kind)).flatMap((flow): ValidationError[] => {
      const target = byId.get(flow.target);
      if (!target || (target.kind === 'event' && target.position === 'intermediate' && !target.throwing) || (target.kind === 'task' && target.subtype === 'receive')) return [];
      return [{ code: 'EVENT_GATEWAY_TARGET', message: `Event-based gateway "${name}" waits for an event, and "${target.label || target.id}" is not one. Put an intermediate event or a task:receive between them.`, flowId: flow.id, line: flow.sourceLine }];
    });
  });
};

/** A default flow is the path taken when no condition on the others holds. */
const ruleDefaultFlow: ValidationRule = (db) => {
  const byId = new Map(db.getNodes().map(n => [n.id, n]));
  const flows = db.getFlows().filter(f => SEQUENCE_KINDS.has(f.kind));
  return flows.filter(f => f.kind === 'default').flatMap((flow): ValidationError[] => {
    const source = byId.get(flow.source);
    if (!source) return [];
    const name = source.label || source.id;
    const at = { flowId: flow.id, line: flow.sourceLine };
    if (source.kind === 'event' || (source.kind === 'gateway' && (source.subtype === 'and' || source.subtype === 'event'))) {
      return [{ ...at, code: 'DEFAULT_FLOW_NOT_ALLOWED', message: `"${name}" cannot have a default flow, because it does not choose a path by condition. Use -->.` }];
    }
    const first = flows.find(other => other.kind === 'default' && other.source === flow.source)!;
    if (first !== flow) {
      return [{ ...at, code: 'DEFAULT_FLOW_TWICE', message: `"${name}" already has a default flow, to "${byId.get(first.target)?.label || first.target}". Keep ==> on one of them, and write the others as --> with a label.` }];
    }
    if (flows.some(other => other !== flow && other.source === flow.source)) return [];
    return [{ ...at, code: 'DEFAULT_FLOW_ALONE', message: `The default flow is the only way out of "${name}", so there is nothing to choose. Use --> or add the other paths.` }];
  });
};

/**
 * A choice takes one of its paths, so a gateway that waits for two of them never goes on.
 *
 * A path into the join depends on a way out of the choice when it can't be reached without that way
 * out. Two paths that depend on two ways out of one choice never arrive together. Paths that can also
 * be reached another way are left alone, and so is a choice that parallel work can come to more than once.
 */
const ruleJoinAfterChoice: ValidationRule = (db) => {
  const nodes = db.getNodes();
  const flows = db.getFlows().filter(f => SEQUENCE_KINDS.has(f.kind));
  const into = (id: string) => flows.filter(f => f.target === id);
  const joins = nodes.filter(n => n.kind === 'gateway' && n.subtype === 'and' && into(n.id).length > 1);
  if (!joins.length) return [];

  const next = new Map<string, { flow?: BpmnFlow; to: string }[]>(nodes.map(n => [n.id, []]));
  for (const flow of flows) next.get(flow.source)?.push({ flow, to: flow.target });
  for (const n of nodes) if (n.attachedTo !== undefined) next.get(n.attachedTo)?.push({ to: n.id });
  const starts = nodes.filter(n => n.attachedTo === undefined && !into(n.id).length).map(n => n.id);
  /** Every element the work can reach, with or without one flow. */
  const reach = (without?: BpmnFlow): Set<string> => {
    const seen = new Set(starts);
    for (const id of seen) {
      for (const { flow, to } of next.get(id) ?? []) if (!flow || flow !== without) seen.add(to);
    }
    return seen;
  };
  const all = reach();
  const choices = nodes
    .filter(n => n.kind === 'gateway' && (n.subtype === 'xor' || n.subtype === 'event'))
    .map(node => ({ node, ways: flows.filter(f => f.source === node.id).map(way => ({ way, left: reach(way) })) }));

  /** Every element the work can come to from one element, before a join brings parallel work together. */
  const onward = (id: string): Set<string> => {
    const seen = new Set([id]);
    for (const at of seen) if (!joins.some(j => j.id === at)) for (const { to } of next.get(at) ?? []) seen.add(to);
    return seen;
  };
  const splits = nodes
    .filter(n => all.has(n.id) && !choices.some(({ node }) => node === n))
    .map(({ id }) => ({ id, ways: next.get(id)!.filter(({ flow, to }) => flow || nodes.some(n => n.id === to && n.nonInterrupting)) }))
    .filter(({ ways }) => ways.length > 1);
  const repeats = (choice: string): boolean => splits.some(({ id, ways }) => {
    const back = ways.filter(({ to }) => onward(to).has(choice)).length;
    return back > 1 || (back === 1 && onward(choice).has(id));
  });

  return joins.flatMap((join): ValidationError[] => {
    const paths = into(join.id).filter(f => all.has(f.source));
    const choice = choices.find(({ node, ways }) =>
      ways.filter(({ way, left }) => paths.some(path => path === way || !left.has(path.source))).length > 1 && !repeats(node.id));
    if (!choice) return [];
    return [{
      code: 'JOIN_NEVER_COMPLETES',
      message: `Gateway "${join.label || join.id}" waits for every path into it, but "${choice.node.label || choice.node.id}" takes only one of them, so it waits forever. Join the paths with xor.`,
      nodeId: join.id,
      line: join.sourceLine,
    }];
  });
};

// ── Rule registry ─────────────────────────────────────────────────────────────

const RULES: ValidationRule[] = [
  ruleUndefinedNodeRef,
  ruleOrphanNode,
  ruleCrossPoolSequenceFlow,
  ruleUnbalancedGateway,
  ruleConnections,
  ruleWaiting,
  ruleDefaultFlow,
  ruleJoinAfterChoice,
];

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Run all semantic validation rules against `db` and return combined errors.
 *
 * Call after a successful `parse()`. If the parse threw, skip this — parse
 * errors already surface in the Playground error panel and the db is incomplete.
 *
 * @returns An array of `ValidationError` objects. Empty array when the diagram
 *   is structurally valid. Never throws — a misbehaving rule is caught and
 *   skipped so one bad rule cannot crash the Playground.
 */
export function validate(db: BpmnDb): ValidationError[] {
  const errors: ValidationError[] = [];
  for (const rule of RULES) {
    try {
      errors.push(...rule(db));
    } catch {
      // A rule that throws must never crash the Playground rendering cycle.
    }
  }
  return errors;
}
