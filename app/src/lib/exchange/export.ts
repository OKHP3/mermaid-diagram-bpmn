/**
 * export.ts
 *
 * Writes process-map text as a BPMN 2.0 XML file, with the drawing that other tools need to show it.
 *
 * The plugin's own parser reads the text and its own layout places it, so a file opens in another
 * tool with the picture that Mermaid draws. What the text cannot say is not made up: where the
 * standard demands a value, the report names it.
 */

import { isActivity } from '../bpmn-db';
import type { BpmnDb, BpmnFlow, BpmnLane, BpmnNode } from '../bpmn-db';
import { fold } from '../bpmn-fold';
import { conditionsOf, labelRect, layoutGraph } from '../bpmn-layout';
import type { BpmnLayout, BpmnLayoutEdge, LabelBox } from '../bpmn-layout';
import { parseSource } from '../bpmn-parser';
import { validate } from '../bpmn-validate';
import { EXPORTER, NAMESPACE, mostly } from './import';
import { escapeXml } from './xml';

export interface ExportOptions {
  /** Ids to write in place of those in the text, as an import reported them. */
  ids?: Readonly<Record<string, string>>;
}
export interface ExportReport {
  written: Record<string, number>;
  notes: { code: string; message: string; ids: string[] }[];
  warnings: { code: string; message: string; line?: number }[];
}
export interface ExportResult {
  xml: string;
  report: ExportReport;
}

export class BpmnTextError extends Error {
  constructor(readonly problems: { line: number; code: string; message: string }[]) {
    super(problems.map(({ line, message }) => `Line ${line}: ${message}`).join('\n'));
  }
}

const TASKS: Readonly<Record<string, string>> = {
  user: 'userTask',
  service: 'serviceTask',
  script: 'scriptTask',
  send: 'sendTask',
  receive: 'receiveTask',
  manual: 'manualTask',
  rule: 'businessRuleTask',
};
const GLOBALS: Readonly<Record<string, string>> = {
  task: 'globalTask',
  user: 'globalUserTask',
  manual: 'globalManualTask',
  script: 'globalScriptTask',
  rule: 'globalBusinessRuleTask',
};
const GATEWAYS: Readonly<Record<string, string>> = {
  xor: 'exclusiveGateway',
  and: 'parallelGateway',
  or: 'inclusiveGateway',
  event: 'eventBasedGateway',
  complex: 'complexGateway',
};
const DEFINITIONS: Readonly<Record<string, string>> = {
  message: 'messageEventDefinition',
  timer: 'timerEventDefinition',
  error: 'errorEventDefinition',
  escalation: 'escalationEventDefinition',
  cancel: 'cancelEventDefinition',
  compensation: 'compensateEventDefinition',
  conditional: 'conditionalEventDefinition',
  link: 'linkEventDefinition',
  signal: 'signalEventDefinition',
  terminate: 'terminateEventDefinition',
};
const eventTag = (node: BpmnNode) =>
  node.attachedTo
    ? 'boundaryEvent'
    : node.position === 'start'
      ? 'startEvent'
      : node.position === 'end'
        ? 'endEvent'
        : node.throwing
          ? 'intermediateThrowEvent'
          : 'intermediateCatchEvent';
const isData = ({ kind }: BpmnNode) => kind === 'data' || kind === 'store';
/** A sequence flow can start or end here. */
const isFlowNode = (node: BpmnNode) => node.kind !== 'note' && !isData(node);

// ── Writing XML ───────────────────────────────────────────────────────────────

type Value = string | number | boolean | undefined;
interface Tag {
  name: string;
  attrs: Record<string, Value>;
  children: Tag[];
  text?: string;
}
const tag = (
  name: string,
  attrs: Record<string, Value> = {},
  children: (Tag | undefined | false)[] = [],
  text?: string,
): Tag => ({ name, attrs, children: children.filter((child): child is Tag => !!child), text });

function print({ name, attrs, children, text }: Tag, depth: number): string {
  const pad = '  '.repeat(depth);
  const head = `${pad}<${name}${Object.entries(attrs)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => ` ${key}="${escapeXml(String(value))}"`)
    .join('')}`;
  if (text !== undefined)
    return `${head}>${escapeXml(text)
      .replace(/&#10;/g, '\n')
      .replace(/&quot;/g, '"')}</${name}>\n`;
  if (!children.length) return `${head} />\n`;
  return `${head}>\n${children.map(child => print(child, depth + 1)).join('')}${pad}</${name}>\n`;
}

const named = (label: string | undefined) => {
  const text = (label ?? '').replace(/\\n|<br\s*\/?>/gi, '\n').trim();
  return text || undefined;
};
const round = (value: number) => Math.round(value * 100) / 100;

// ── Export ────────────────────────────────────────────────────────────────────

export function exportBpmn(source: string, options: ExportOptions = {}): ExportResult {
  const { db, issues, tokens } = parseSource(source);
  const errors = issues.filter(issue => issue.severity === 'error');
  if (errors.length) throw new BpmnTextError(errors.map(({ line, code, message }) => ({ line, code, message })));
  const problems = validate(db);
  const missing = problems.filter(problem => problem.missingId !== undefined);
  if (missing.length)
    throw new BpmnTextError(missing.map(({ line, code, message }) => ({ line: line ?? 0, code, message })));
  if (!db.getNodes().length && !db.getPools().length)
    throw new BpmnTextError([
      { line: 1, code: 'EMPTY', message: 'The diagram has no elements, so there is nothing to write.' },
    ]);

  const notes = new Map<string, ExportReport['notes'][number]>();
  const note = (code: string, message: string, id: string) => {
    const found = notes.get(code);
    if (found) found.ids.push(id);
    else notes.set(code, { code, message, ids: [id] });
  };
  const written: Record<string, number> = {};
  const count = (what: string) => {
    written[what] = (written[what] ?? 0) + 1;
  };

  // ── Ids ─────────────────────────────────────────────────────────────────────

  const taken = new Set<string>();
  const unique = (wanted: string) => {
    const base = /^[\p{L}_]/u.test(wanted)
      ? wanted.replace(/[^\p{L}\p{M}\p{N}_.-]/gu, '_')
      : `_${wanted.replace(/[^\p{L}\p{M}\p{N}_.-]/gu, '_')}`;
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}_${n}`;
    taken.add(id);
    return id;
  };
  const original = (key: string) => (options.ids && Object.hasOwn(options.ids, key) ? options.ids[key] : undefined);
  const nodes = db.getNodes();
  const nodeById = new Map(nodes.map(node => [node.id, node]));
  // Ids from a file first, so a generated one never takes their place.
  const idOf = new Map<string, string>();
  const giveIds = (space: string, entries: readonly { key: string; id: string }[]) => {
    for (const known of [true, false]) {
      for (const { key, id } of entries) {
        const old = original(`${space}${id}`);
        if ((old !== undefined) === known) idOf.set(key, unique(old ?? id));
      }
    }
  };
  const laneKey = (lane: BpmnLane) =>
    `lane\0${lane.parentId === undefined ? `pool ${lane.poolId}` : `in ${lane.parentId}`}\0${lane.id}`;
  giveIds(
    '',
    nodes.map(({ id }) => ({ key: `node\0${id}`, id })),
  );
  giveIds(
    '',
    db.getGroups().map(({ id }) => ({ key: `group\0${id}`, id })),
  );
  giveIds(
    'pool ',
    db
      .getPools()
      .filter(pool => !pool.implicit)
      .map(({ id }) => ({ key: `pool\0${id}`, id })),
  );
  giveIds(
    'lane ',
    db.getLanes().map(lane => ({ key: laneKey(lane), id: lane.id })),
  );
  const ref = (node: BpmnNode) => idOf.get(`node\0${node.id}`)!;
  const groupRef = (id: string) => idOf.get(`group\0${id}`)!;
  const arrow = (flow: BpmnFlow) =>
    flow.kind === 'message'
      ? '~~>'
      : flow.kind === 'default'
        ? '==>'
        : flow.kind === 'association'
          ? flow.directed
            ? '..>'
            : '---'
          : '-->';
  const seen = new Map<string, number>();
  const flowIds = new Map<string, string>();
  const unnamed: BpmnFlow[] = [];
  for (const flow of db.getFlows()) {
    const words = `flow ${flow.source} ${arrow(flow)} ${flow.target}`;
    const n = (seen.get(words) ?? 0) + 1;
    seen.set(words, n);
    const old = original(n === 1 ? words : `${words} #${n}`);
    if (old === undefined) unnamed.push(flow);
    else flowIds.set(flow.id, unique(old));
  }
  unnamed.forEach((flow, place) => flowIds.set(flow.id, unique(`Flow_${place + 1}`)));

  // ── Where things stand ──────────────────────────────────────────────────────

  /** A process or sub-process: `in x` for a node with contents, `pool x`, or `` outside all pools. */
  const scopeOf = (node: BpmnNode) =>
    node.parentId !== undefined
      ? `in ${node.parentId}`
      : node.poolId !== undefined && !db.getPools().find(pool => pool.id === node.poolId)?.implicit
        ? `pool ${node.poolId}`
        : '';
  const outerScope = (scope: string) => (scope.startsWith('in ') ? scopeOf(nodeById.get(scope.slice(3))!) : undefined);
  const trail = (scope: string | undefined): string[] =>
    scope === undefined ? [] : [scope, ...trail(outerScope(scope))];
  const shared = (flow: BpmnFlow) => {
    const [from, to] = [nodeById.get(flow.source), nodeById.get(flow.target)];
    if (!from || !to) return undefined;
    const outer = trail(scopeOf(to));
    return trail(scopeOf(from)).find(scope => outer.includes(scope));
  };

  const processOf = (scope: string): string => (scope.startsWith('in ') ? processOf(outerScope(scope)!) : scope);
  /** Where a sequence flow is written. One between two processes is not BPMN, but it is not lost either. */
  const homeOf = (flow: BpmnFlow) => shared(flow) ?? processOf(scopeOf(nodeById.get(flow.source)!));

  const flows = db.getFlows();
  const sequence = flows.filter(({ kind }) => kind === 'sequence' || kind === 'conditional' || kind === 'default');
  const conditional = conditionsOf(db);
  const roots: Tag[] = [];
  /** Processes that a call holds, written next to the one that calls them. */
  const called: Tag[] = [];

  // ── Data connectors ─────────────────────────────────────────────────────────

  const inputs = new Map<string, BpmnFlow[]>();
  const outputs = new Map<string, BpmnFlow[]>();
  const associations: BpmnFlow[] = [];
  for (const flow of flows.filter(({ kind }) => kind === 'association')) {
    const [from, to] = [nodeById.get(flow.source)!, nodeById.get(flow.target)!];
    const add = (map: Map<string, BpmnFlow[]>, id: string) => map.set(id, [...(map.get(id) ?? []), flow]);
    const throws = (node: BpmnNode) => node.kind === 'event' && (node.position === 'end' || !!node.throwing);
    const catches = (node: BpmnNode) => node.kind === 'event' && !throws(node);
    if (flow.directed && isData(from) && (isActivity(to) || throws(to))) add(inputs, to.id);
    else if (flow.directed && isData(to) && (isActivity(from) || catches(from))) add(outputs, from.id);
    else associations.push(flow);
    if (flow.label) note('link-label', 'BPMN has no name for an association, so these labels are left out.', flow.id);
  }

  function dataLinks(node: BpmnNode): Tag[] {
    const [ins, outs] = [inputs.get(node.id) ?? [], outputs.get(node.id) ?? []];
    if (!ins.length && !outs.length) return [];
    const id = ref(node);
    const input = ins.map(() => unique(`${id}_input`));
    const output = outs.map(() => unique(`${id}_output`));
    const dataInputs = input.map(item => tag('dataInput', { id: item }));
    const dataOutputs = output.map(item => tag('dataOutput', { id: item }));
    const inputSet = tag(
      'inputSet',
      {},
      input.map(item => tag('dataInputRefs', {}, [], item)),
    );
    const outputSet = tag(
      'outputSet',
      {},
      output.map(item => tag('dataOutputRefs', {}, [], item)),
    );
    const into = ins.map((flow, i) =>
      tag('dataInputAssociation', { id: flowIds.get(flow.id) }, [
        tag('sourceRef', {}, [], ref(nodeById.get(flow.source)!)),
        tag('targetRef', {}, [], input[i]),
      ]),
    );
    const outof = outs.map((flow, i) =>
      tag('dataOutputAssociation', { id: flowIds.get(flow.id) }, [
        tag('sourceRef', {}, [], output[i]),
        tag('targetRef', {}, [], ref(nodeById.get(flow.target)!)),
      ]),
    );
    ins.concat(outs).forEach(() => count('data link'));
    if (isActivity(node))
      return [tag('ioSpecification', {}, [...dataInputs, ...dataOutputs, inputSet, outputSet]), ...into, ...outof];
    return ins.length ? [...dataInputs, ...into, inputSet] : [...dataOutputs, ...outof, outputSet];
  }

  // ── Elements ────────────────────────────────────────────────────────────────

  const categories = new Map(db.getGroups().map(group => [group.id, unique(`${groupRef(group.id)}_value`)]));

  function flowNode(node: BpmnNode): Tag[] {
    const id = ref(node);
    const name = named(node.label);
    const common = [
      ...(node.groupId !== undefined && categories.has(node.groupId)
        ? [tag('categoryValueRef', {}, [], categories.get(node.groupId))]
        : []),
      ...sequence.filter(flow => flow.target === node.id).map(flow => tag('incoming', {}, [], flowIds.get(flow.id))),
      ...sequence.filter(flow => flow.source === node.id).map(flow => tag('outgoing', {}, [], flowIds.get(flow.id))),
    ];
    const start = sequence.find(flow => flow.source === node.id && flow.kind === 'default');
    const chooses =
      isActivity(node) || (node.kind === 'gateway' && ['xor', 'or', 'complex'].includes(node.subtype ?? ''));
    if (start && !chooses)
      for (const flow of sequence)
        if (flow.source === node.id && flow.kind === 'default')
          note(
            'default-not-allowed',
            'BPMN allows a default path only out of a choice or an activity. These are written as ordinary paths.',
            flow.id,
          );
    if (start && chooses)
      for (const flow of sequence)
        if (flow !== start && flow.source === node.id && flow.kind === 'default')
          note(
            'second-default',
            'BPMN allows one default path out of a step. The first one is kept, and these are written as ordinary paths.',
            flow.id,
          );
    const attrs: Record<string, Value> = { id, name, default: start && chooses ? flowIds.get(start.id) : undefined };

    if (node.kind === 'gateway') {
      count('gateway');
      return [tag(GATEWAYS[node.subtype ?? 'xor'], attrs, common)];
    }
    if (node.kind === 'event') {
      count('event');
      const several = node.subtype === 'multiple' || node.subtype === 'parallel-multiple';
      if (several)
        note(
          'several-triggers',
          'The text does not say which triggers these events have, and BPMN needs at least two. A message and a signal stand in for them.',
          node.id,
        );
      const triggers = several ? ['message', 'signal'] : node.subtype ? [node.subtype] : [];
      const definitions = triggers.map(trigger => {
        const own = unique(`${id}_${trigger}`);
        // A link needs a name. Its own id stands in, so that it pairs with no other link.
        return tag(
          DEFINITIONS[trigger],
          { id: own, name: trigger === 'link' ? (name ?? own) : undefined },
          trigger === 'conditional' ? [tag('condition', {}, [], name ?? '')] : [],
        );
      });
      return [
        tag(
          eventTag(node),
          {
            ...attrs,
            default: undefined,
            parallelMultiple: node.subtype === 'parallel-multiple' ? true : undefined,
            attachedToRef: node.attachedTo ? ref(nodeById.get(node.attachedTo)!) : undefined,
            cancelActivity: node.nonInterrupting ? false : undefined,
          },
          [...common, ...dataLinks(node), ...definitions],
        ),
      ];
    }

    const marks =
      node.repeat === 'loop'
        ? [tag('standardLoopCharacteristics')]
        : node.repeat
          ? [tag('multiInstanceLoopCharacteristics', { isSequential: node.repeat === 'sequential' })]
          : [];
    const activity = { ...attrs, isForCompensation: node.compensation ? true : undefined };
    const body = [...common, ...dataLinks(node), ...marks];
    if (node.kind === 'task') {
      count('task');
      return [tag(TASKS[node.subtype ?? ''] ?? 'task', activity, body)];
    }
    if (node.kind === 'subprocess') {
      count('sub-process');
      return [tag('subProcess', activity, [...body, ...(node.expanded ? contents(`in ${node.id}`) : [])])];
    }
    count('call');
    let target: string | undefined;
    if (node.subtype) {
      target = unique(`${id}_${node.subtype}`);
      roots.push(tag(GLOBALS[node.subtype], { id: target, name }));
    } else if (node.expanded) {
      target = calledIds.get(node.id)!;
      called.push(tag('process', { id: target, name, isExecutable: false }, contents(`in ${node.id}`, true)));
    }
    return [tag('callActivity', { ...activity, calledElement: target }, body)];
  }

  function dataElement(node: BpmnNode): Tag[] {
    const id = ref(node);
    const [, plain, state] = /^([\s\S]*)\n\[([^\]\n]+)\]$/.exec(named(node.label) ?? '') ?? [
      undefined,
      named(node.label),
      undefined,
    ];
    const group =
      node.groupId !== undefined &&
      categories.has(node.groupId) &&
      tag('categoryValueRef', {}, [], categories.get(node.groupId));
    const mark = state !== undefined && tag('dataState', { name: state });
    count('data');
    if (node.kind === 'store') {
      const store = unique(`${id}_store`);
      roots.push(tag('dataStore', { id: store, name: plain }));
      return [tag('dataStoreReference', { id, name: plain, dataStoreRef: store }, [group, mark])];
    }
    const object = unique(`${id}_object`);
    return [
      tag('dataObject', { id: object, name: plain, isCollection: node.subtype === 'collection' ? true : undefined }),
      tag('dataObjectReference', { id, name: plain, dataObjectRef: object }, [group, mark]),
    ];
  }

  const isPort = (node: BpmnNode) => node.kind === 'data' && (node.subtype === 'input' || node.subtype === 'output');
  /** The process around a scope: BPMN gives inputs and outputs to a process, not to a sub-process in it. */
  const processScope = (scope: string): string =>
    scope.startsWith('in ') && nodeById.get(scope.slice(3))!.kind !== 'call' ? processScope(outerScope(scope)!) : scope;

  function ports(scope: string): Tag[] {
    const mine = nodes.filter(node => isPort(node) && processScope(scopeOf(node)) === scope);
    if (!mine.length) return [];
    for (const node of mine) {
      count('data');
      if (scopeOf(node) !== scope)
        note(
          'process-data',
          'BPMN gives inputs and outputs to a whole process. These stand in a sub-process and are written outside it, and outside a group in it.',
          node.id,
        );
    }
    const list = (role: string) => mine.filter(node => node.subtype === role);
    return [
      tag('ioSpecification', {}, [
        ...list('input').map(node => tag('dataInput', { id: ref(node), name: named(node.label) })),
        ...list('output').map(node => tag('dataOutput', { id: ref(node), name: named(node.label) })),
        tag(
          'inputSet',
          {},
          list('input').map(node => tag('dataInputRefs', {}, [], ref(node))),
        ),
        tag(
          'outputSet',
          {},
          list('output').map(node => tag('dataOutputRefs', {}, [], ref(node))),
        ),
      ]),
    ];
  }

  const textNote = (node: BpmnNode) => {
    count('note');
    return tag('textAnnotation', { id: ref(node) }, [tag('text', {}, [], named(node.label) ?? '')]);
  };
  const link = (flow: BpmnFlow) => {
    count('link');
    return tag('association', {
      id: flowIds.get(flow.id),
      associationDirection: flow.directed ? 'One' : 'None',
      sourceRef: ref(nodeById.get(flow.source)!),
      targetRef: ref(nodeById.get(flow.target)!),
    });
  };
  /** Where a group is written. An input or output that moves out of its sub-process leaves its group behind. */
  const groupScope = (id: string) => {
    const member = nodes.find(
      node => node.groupId === id && !node.attachedTo && !(isPort(node) && processScope(scopeOf(node)) !== scopeOf(node)),
    );
    return member && scopeOf(member);
  };
  const groupTag = (id: string) => {
    count('group');
    return tag('group', { id: groupRef(id), categoryValueRef: categories.get(id) });
  };

  function contents(scope: string, isProcess = false): Tag[] {
    const members = nodes.filter(node => scopeOf(node) === scope);
    const lanes = db
      .getLanes()
      .filter(
        lane =>
          (lane.parentId !== undefined
            ? `in ${lane.parentId}`
            : db.getPools().find(pool => pool.id === lane.poolId)?.implicit
              ? ''
              : `pool ${lane.poolId}`) === scope,
      );
    const parent = scope.startsWith('in ') ? scope.slice(3) : undefined;
    lanes.forEach(() => count('lane'));
    return [
      ...(isProcess ? ports(scope) : []),
      ...(lanes.length
        ? [
            tag(
              'laneSet',
              { id: unique('LaneSet') },
              lanes.map(lane =>
                tag(
                  'lane',
                  { id: idOf.get(laneKey(lane)), name: named(lane.label) },
                  members
                    .filter(node => isFlowNode(node) && node.laneId === lane.id && node.laneParentId === parent)
                    .map(node => tag('flowNodeRef', {}, [], ref(node))),
                ),
              ),
            ),
          ]
        : []),
      ...members.filter(isFlowNode).flatMap(flowNode),
      ...members.filter(node => isData(node) && !isPort(node)).flatMap(dataElement),
      ...sequence
        .filter(flow => homeOf(flow) === scope)
        .map(flow => {
          count('sequence flow');
          return tag(
            'sequenceFlow',
            {
              id: flowIds.get(flow.id),
              name: named(flow.label),
              sourceRef: ref(nodeById.get(flow.source)!),
              targetRef: ref(nodeById.get(flow.target)!),
            },
            conditional.has(flow.id) ? [tag('conditionExpression', {}, [], named(flow.label))] : [],
          );
        }),
      ...members.filter(node => node.kind === 'note' && !(scope === '' && collaborates)).map(textNote),
      ...associations.filter(flow => shared(flow) === scope && !(scope === '' && collaborates)).map(link),
      ...db
        .getGroups()
        .filter(({ id }) => groupScope(id) === scope && !(scope === '' && collaborates))
        .map(({ id }) => groupTag(id)),
    ];
  }

  // ── Processes ───────────────────────────────────────────────────────────────

  const pools = db.getPools().filter(pool => !pool.implicit);
  const messages = flows.filter(({ kind }) => kind === 'message');
  const collaborates = pools.length > 0 || messages.length > 0;
  const collaborationId = collaborates ? unique('Collaboration_1') : undefined;
  const processIds = new Map<string, string>();
  const calledIds = new Map(
    nodes.filter(node => node.kind === 'call' && node.expanded).map(node => [node.id, unique(`${ref(node)}_process`)]),
  );
  const title = named(db.getDiagramTitle()) ?? named(db.getAccTitle());
  const description = named(db.getAccDescription());
  if (db.getDiagramTitle() && db.getAccTitle() && db.getDiagramTitle() !== db.getAccTitle())
    note('second-title', 'BPMN has one name for a diagram. The title is kept, and accTitle is left out.', 'accTitle');
  const about = description ? [tag('documentation', {}, [], description)] : [];

  const processes: Tag[] = [];
  for (const pool of pools) {
    const scope = `pool ${pool.id}`;
    if (!nodes.some(node => scopeOf(node) === scope) && !db.getLanes().some(lane => lane.poolId === pool.id)) continue;
    const id = unique(`Process_${idOf.get(`pool\0${pool.id}`)}`);
    processIds.set(pool.id, id);
    processes.push(tag('process', { id, name: named(pool.label), isExecutable: false }, contents(scope, true)));
  }
  const loose = nodes.filter(node => scopeOf(node) === '');
  let looseId: string | undefined;
  if (loose.some(node => node.kind !== 'note') || db.getPools().some(pool => pool.implicit) || !collaborates) {
    looseId = unique('Process_1');
    processes.push(
      tag('process', { id: looseId, name: collaborates ? undefined : title, isExecutable: false }, [
        ...(collaborates ? [] : about),
        ...contents('', true),
      ]),
    );
  }

  const endRef = (id: string) => {
    const node = nodeById.get(id);
    return node ? ref(node) : idOf.get(`pool\0${id}`);
  };
  const collaboration =
    collaborates &&
    tag('collaboration', { id: collaborationId, name: title }, [
      ...about,
      // The process outside every pool is a participant too. BPMN lets one pool go without a border (BPMN 2.0.2, clause 9), and tools look for its steps here.
      ...(looseId === undefined ? [] : [tag('participant', { id: unique('Participant_1'), processRef: looseId })]),
      ...pools.map(pool => {
        count('pool');
        return tag('participant', {
          id: idOf.get(`pool\0${pool.id}`),
          name: named(pool.label),
          processRef: processIds.get(pool.id),
        });
      }),
      ...messages.map(flow => {
        count('message flow');
        return tag('messageFlow', {
          id: flowIds.get(flow.id),
          name: named(flow.label),
          sourceRef: endRef(flow.source),
          targetRef: endRef(flow.target),
        });
      }),
      ...loose.filter(node => node.kind === 'note').map(textNote),
      ...associations.filter(flow => !shared(flow)).map(link),
      ...db
        .getGroups()
        .filter(({ id }) => groupScope(id) === '')
        .map(({ id }) => groupTag(id)),
    ]);

  const groups = db.getGroups().filter(({ id }) => groupScope(id) !== undefined);
  for (const { id } of db.getGroups())
    if (groupScope(id) === undefined && nodes.some(node => node.groupId === id))
      note('group-left-out', 'Nothing is left in these groups once their data is written outside, so they are left out.', id);
  if (groups.length)
    roots.push(
      tag(
        'category',
        { id: unique('Category_1') },
        groups.map(group => tag('categoryValue', { id: categories.get(group.id), value: named(group.label) })),
      ),
    );

  // ── Drawing ─────────────────────────────────────────────────────────────────

  const outside = (box: LabelBox | undefined) =>
    box &&
    box.lines.length > 0 &&
    tag('bpmndi:BPMNLabel', {}, [
      tag('dc:Bounds', {
        x: round(box.anchor === 'start' ? box.x : box.anchor === 'end' ? box.x - box.width : box.x - box.width / 2),
        y: round(box.y - box.height / 2),
        width: round(box.width),
        height: round(box.height),
      }),
    ]);

  /**
   * A call runs a process of its own, which gets its own drawing. Inside the frame of the call, bpmn-js draws nothing of it
   * and saves the file without the places of its steps.
   */
  const apart = (id: string) => calledIds.has(id);
  const closed = new Map([...calledIds.keys()].map(id => [id, 'collapsed' as const]));

  /** The ids that each drawing shows. */
  const pages: ReadonlySet<string>[] = [];

  function plane(page: BpmnDb, element: string, focus?: string): Tag {
    const layout: BpmnLayout = layoutGraph(page);
    const drawn = new Map(page.getNodes().map(node => [node.id, node]));
    const bounds = (x: number, y: number, width: number, height: number) =>
      tag('dc:Bounds', { x: round(x), y: round(y), width: round(width), height: round(height) });
    const shape = (id: string, box: Tag, attrs: Record<string, Value> = {}, label?: Tag | false) =>
      tag('bpmndi:BPMNShape', { id: unique(`${id}_di`), bpmnElement: id, ...attrs }, [box, label]);
    /** What a name of a connector should not cover: shapes, other names and lines. */
    const taken: ReturnType<typeof labelRect>[] = [
      ...layout.nodes
        .filter(({ id }) => !drawn.get(id)?.expanded)
        .map(({ x, y, width, height }) => ({ x1: x - width / 2, y1: y - height / 2, x2: x + width / 2, y2: y + height / 2 })),
      ...layout.nodes.flatMap(({ label }) => (label ? labelRect(label) : [])),
      ...layout.edges.flatMap(({ points }) =>
        points.slice(1).map((to, i) => ({
          x1: Math.min(points[i].x, to.x),
          y1: Math.min(points[i].y, to.y),
          x2: Math.max(points[i].x, to.x),
          y2: Math.max(points[i].y, to.y),
        })),
      ),
    ];
    /** Our renderers break the line behind a name. Other tools draw the line through it, so there the name stands beside it. */
    const besideLine = ({ points }: BpmnLayoutEdge, label: LabelBox): LabelBox => {
      const { x1, y1, x2, y2 } = labelRect(label);
      const [width, height] = [x2 - x1, y2 - y1];
      const middle = (x1 + x2) / 2;
      const under = points.findIndex((to, i) => {
        const from = points[i - 1];
        return (
          from !== undefined &&
          Math.max(Math.min(from.x, to.x), x1) <= Math.min(Math.max(from.x, to.x), x2) &&
          Math.max(Math.min(from.y, to.y), y1) <= Math.min(Math.max(from.y, to.y), y2)
        );
      });
      if (under < 0) return label;
      const line = points[under];
      const level = Math.abs(line.y - points[under - 1].y) < Math.abs(line.x - points[under - 1].x);
      const places = [-1, 1].map(side => {
        const place = level
          ? { x: middle, y: line.y + side * (height / 2 + 2) }
          : { x: line.x - side * (width / 2 + 4), y: label.y };
        const box = { x1: place.x - width / 2, y1: place.y - height / 2, x2: place.x + width / 2, y2: place.y + height / 2 };
        const hits = taken.filter(other => other.x1 < box.x2 && other.x2 > box.x1 && other.y1 < box.y2 && other.y2 > box.y1);
        return { place, box, hits: hits.length };
      });
      const best = places[1].hits < places[0].hits ? places[1] : places[0];
      taken.push(best.box);
      return { ...label, ...best.place, anchor: 'middle' };
    };
    pages.push(new Set([...page.getNodes(), ...page.getPools()].map(({ id }) => id).filter(id => id !== focus)));
    const items: Tag[] = [];
    for (const pool of layout.pools) {
      if (page.getPools().find(({ id }) => id === pool.id)?.implicit || pool.id === focus) continue;
      items.push(
        shape(idOf.get(`pool\0${pool.id}`)!, bounds(pool.x, pool.y, pool.width, pool.height), { isHorizontal: true }),
      );
    }
    const laneShapes = (parent: string | undefined) =>
      layout.lanes
        .filter(lane => lane.parentId === parent)
        .map(lane => {
          // On its own page, a sub-process with lanes stands in as a pool of the same id.
          const key =
            focus !== undefined && lane.poolId === focus && lane.parentId === undefined
              ? `lane\0in ${focus}\0${lane.id}`
              : `lane\0${lane.parentId === undefined ? `pool ${lane.poolId}` : `in ${lane.parentId}`}\0${lane.id}`;
          return shape(idOf.get(key)!, bounds(lane.x, lane.y, lane.width, lane.height), { isHorizontal: true });
        });
    items.push(...laneShapes(undefined));
    // Outer shapes before what stands in them, so a tool that draws in order hides nothing.
    for (const placed of [...layout.nodes].sort(
      (a, b) => a.depth - b.depth || Number(!!drawn.get(a.id)?.attachedTo) - Number(!!drawn.get(b.id)?.attachedTo),
    )) {
      const node = drawn.get(placed.id)!;
      const box = bounds(placed.x - placed.width / 2, placed.y - placed.height / 2, placed.width, placed.height);
      const open =
        node.kind === 'subprocess' || (node.kind === 'call' && !node.subtype)
          ? { isExpanded: !!node.expanded || (apart(node.id) && db.getViews().get(node.id) !== 'collapsed') }
          : {};
      const mark = node.kind === 'gateway' && node.subtype === 'xor' ? { isMarkerVisible: true } : {};
      const label = (node.kind === 'event' || node.kind === 'gateway' || isData(node)) && outside(placed.label);
      items.push(shape(ref(nodeById.get(node.id)!), box, { ...open, ...mark }, label));
      const around = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }) =>
        placed.x >= x && placed.x <= x + width && placed.y >= y && placed.y <= y + height;
      const isIn = (lane: { id: string; poolId: string }) =>
        lane.id === node.laneId && lane.poolId === (node.poolId ?? '') && node.laneParentId === node.parentId;
      const elsewhere =
        !isFlowNode(node) &&
        (layout.lanes.some(lane => lane.parentId === node.parentId && around(lane) && !isIn(lane)) ||
          (node.poolId === undefined && node.parentId === undefined && layout.pools.some(around)));
      if (elsewhere)
        note(
          'drawn-in-lane',
          'Notes and data are drawn beside what they are connected to. These stand in a lane or pool that the text does not put them in, and a tool can read them as part of it.',
          node.id,
        );
      const hasSteps = (id: string) => nodes.some(member => member.groupId === id && member.kind !== 'note' && !isPort(member));
      const moves = isPort(node) && processScope(scopeOf(node)) !== scopeOf(node);
      if (!moves && (node.kind === 'note' || isPort(node) || node.groupId === undefined)) {
        const top = { x: placed.x - placed.width / 2, y: placed.y - placed.height / 2, width: placed.width, height: placed.height };
        // A group of notes alone has no step that names it, so there even a step goes by the frame.
        const frames = layout.groups.filter(
          group =>
            (node.kind === 'note' || isPort(node) || !hasSteps(group.id)) &&
            groupScope(group.id) === scopeOf(node) &&
            mostly(group, top),
        );
        if (frames.some(({ id }) => id !== node.groupId) || (node.groupId !== undefined && (elsewhere || !frames.length)))
          note(
            'drawn-in-group',
            'BPMN does not say which group a note, an input or an output belongs to. Here the frame of a group is drawn over an element from outside it, or not over one of its own, so a tool can read it as part of another group or of none.',
            node.id,
          );
      }
      if (node.expanded) items.push(...laneShapes(node.id));
    }
    for (const group of layout.groups.filter(({ id }) => groupScope(id) !== undefined))
      items.push(shape(groupRef(group.id), bounds(group.x, group.y, group.width, group.height)));
    for (const edge of layout.edges) {
      const id = flowIds.get(edge.id)!;
      items.push(
        tag('bpmndi:BPMNEdge', { id: unique(`${id}_di`), bpmnElement: id }, [
          ...edge.points.map(({ x, y }) => tag('di:waypoint', { x: round(x), y: round(y) })),
          outside(edge.label && besideLine(edge, edge.label)),
        ]),
      );
    }
    return tag('bpmndi:BPMNPlane', { id: unique(`${element}_plane`), bpmnElement: element }, items);
  }

  const first = fold(db, { reader: closed });
  const diagrams = [
    // Only a title that is shown names the drawing, so `import.ts` can tell it from accTitle.
    tag('bpmndi:BPMNDiagram', { id: unique('BPMNDiagram_1'), name: named(db.getDiagramTitle()) }, [
      plane(first, collaborationId ?? looseId!),
    ]),
  ];
  // What is folded gets a drawing of its own, so nothing in the file is without a place.
  for (const node of nodes.filter(({ id, expanded }) => expanded && (apart(id) || db.getViews().get(id) === 'collapsed'))) {
    diagrams.push(
      tag('bpmndi:BPMNDiagram', { id: unique('BPMNDiagram_1'), name: named(node.label) }, [
        plane(fold(db, { focus: node.id, reader: closed }), node.kind === 'call' ? calledIds.get(node.id)! : ref(node), node.id),
      ]),
    );
  }
  for (const { id, source, target } of db.getFlows())
    if (!pages.some(page => page.has(source) && page.has(target)))
      note(
        'ends-inside',
        'These connectors lead into a folded sub-process or a call, so no drawing holds both ends. They stay in the file, but bpmn.io and Camunda Modeler do not show them.',
        id,
      );
  for (const { id, link } of db.getNodes())
    if (link) note('links', 'BPMN has no standard place for the link of a step, so these are left out.', id);
  if (tokens.some(token => token.kind === 'comment' && !/^%%\s*(\{|$)/.test(source.slice(token.start, token.end)))) {
    note('comments', 'Comments in the text have no place in a BPMN file and are left out.', '%%');
  }

  const definitions = tag(
    'definitions',
    {
      xmlns: 'http://www.omg.org/spec/BPMN/20100524/MODEL',
      'xmlns:bpmndi': 'http://www.omg.org/spec/BPMN/20100524/DI',
      'xmlns:dc': 'http://www.omg.org/spec/DD/20100524/DC',
      'xmlns:di': 'http://www.omg.org/spec/DD/20100524/DI',
      id: unique('Definitions_1'),
      name: title,
      targetNamespace: NAMESPACE,
      exporter: EXPORTER,
    },
    [collaboration, ...processes, ...called, ...roots, ...diagrams],
  );
  return {
    xml: `<?xml version="1.0" encoding="UTF-8"?>\n${print(definitions, 0)}`,
    report: {
      written: Object.fromEntries(Object.entries(written).sort(([a], [b]) => a.localeCompare(b))),
      notes: [...notes.values()],
      warnings: [
        ...issues.map(({ line, code, message }) => ({ line, code: code as string, message })),
        ...problems.map(({ line, code, message }) => ({ line, code: code as string, message })),
      ],
    },
  };
}
