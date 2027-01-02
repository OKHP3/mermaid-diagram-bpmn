/**
 * import.ts
 *
 * Reads a BPMN 2.0 XML file and writes the same process as process-map text.
 *
 * One rule shapes this file: nothing is dropped in silence. Every element of the BPMN namespace is
 * either carried into the text or counted in the report, also those this code has never heard of.
 */

import { DETECTOR_KEY } from '../bpmn-detector';
import { EVENT_TRIGGERS, KEYWORDS, WORD_PATTERN } from '../bpmn-parser';
import type { EventTrigger } from '../bpmn-db';
import { analyze } from '../bpmn-analyze';
import type { XmlElement } from './xml';
import { allText, parseXml } from './xml';

export type IdStyle = 'auto' | 'short' | 'keep';
export interface ImportOptions {
  /** `auto` keeps an id that a person could have written and shortens the rest. */
  ids?: IdStyle;
}

export interface LossItem {
  id?: string;
  name?: string;
  line: number;
  detail?: string;
}
export interface Loss {
  code: string;
  /** `changed`: in the text, but not as it was. `left-out`: not in the text. */
  effect: 'changed' | 'left-out';
  message: string;
  count: number;
  items: LossItem[];
}
export interface ImportReport {
  /** What the text holds, by keyword. */
  carried: Record<string, number>;
  losses: Loss[];
  /** Descriptions in the file, which the text has no place for. */
  documentation: { id?: string; name?: string; text: string }[];
  /** Id in the text to id in the file. Others than elements say what they are: `pool x`, `lane x`, `flow x --> y`. */
  ids: Record<string, string>;
  /** What the plugin itself says about the text. */
  diagnostics: { severity: string; code: string; message: string }[];
}
export interface ImportResult {
  text: string;
  report: ImportReport;
}

export class BpmnFileError extends Error {}

// ── Vocabulary ────────────────────────────────────────────────────────────────

const MODEL = /^http:\/\/(www\.omg\.org\/spec\/BPMN\/20100524\/MODEL|schema\.omg\.org\/spec\/BPMN\/2\.0)$/;
const DIAGRAM = /^http:\/\/(www\.omg\.org\/spec\/BPMN\/20100524\/DI|bpmndi\.org)$/;

const TASKS: Readonly<Record<string, string>> = {
  task: 'task',
  userTask: 'task:user',
  serviceTask: 'task:service',
  scriptTask: 'task:script',
  sendTask: 'task:send',
  receiveTask: 'task:receive',
  manualTask: 'task:manual',
  businessRuleTask: 'task:rule',
};
const SUBPROCESSES = new Set(['subProcess', 'adHocSubProcess', 'transaction']);
const GATEWAYS: Readonly<Record<string, string>> = {
  exclusiveGateway: 'xor',
  parallelGateway: 'and',
  inclusiveGateway: 'or',
  eventBasedGateway: 'event-gateway',
  complexGateway: 'complex',
};
type Place = 'start' | 'intermediate' | 'throw' | 'boundary' | 'end';
const EVENTS: Readonly<Record<string, Place>> = {
  startEvent: 'start',
  intermediateCatchEvent: 'intermediate',
  intermediateThrowEvent: 'throw',
  boundaryEvent: 'boundary',
  endEvent: 'end',
};
const TRIGGERS: Readonly<Record<string, EventTrigger>> = {
  messageEventDefinition: 'message',
  timerEventDefinition: 'timer',
  errorEventDefinition: 'error',
  escalationEventDefinition: 'escalation',
  cancelEventDefinition: 'cancel',
  compensateEventDefinition: 'compensation',
  conditionalEventDefinition: 'conditional',
  linkEventDefinition: 'link',
  signalEventDefinition: 'signal',
  terminateEventDefinition: 'terminate',
};
const GLOBAL_TASKS: Readonly<Record<string, string>> = {
  globalTask: 'call:task',
  globalUserTask: 'call:user',
  globalManualTask: 'call:manual',
  globalScriptTask: 'call:script',
  globalBusinessRuleTask: 'call:rule',
};
const DATA: Readonly<Record<string, string>> = {
  dataObjectReference: 'data',
  dataObject: 'data',
  dataInput: 'data:input',
  dataOutput: 'data:output',
  dataStoreReference: 'store',
};

/** Attributes that say nothing at these values, so leaving them out loses nothing. */
const DEFAULTS: Readonly<Record<string, readonly string[]>> = {
  isForCompensation: ['false', 'true'],
  startQuantity: ['1'],
  completionQuantity: ['1'],
  isClosed: ['false'],
  triggeredByEvent: ['false', 'true'],
  parallelMultiple: ['false', 'true'],
  instantiate: ['false'],
  eventGatewayType: ['Exclusive'],
  processType: ['None', ''],
  isExecutable: ['false'],
  implementation: ['##unspecified', '##WebService', ''],
  isCollection: ['false', 'true'],
  capacity: ['0'],
  isUnlimited: ['false', 'true'],
  textFormat: ['text/plain', ''],
  testBefore: ['false'],
  behavior: ['All'],
  cancelRemainingInstances: ['true'],
  method: ['##Compensate'],
  ordering: ['Parallel'],
};
const hasPicture = (el: XmlElement): boolean =>
  el.children.some(child => /^(img|svg|object)$/i.test(child.name) || hasPicture(child));

/** Read as part of something else, or saying what other parts already say. */
const QUIET = new Set([
  'id',
  'name',
  'sourceRef',
  'targetRef',
  'default',
  'attachedToRef',
  'cancelActivity',
  'gatewayDirection',
  'isInterrupting',
  'isImmediate',
  'processRef',
  'calledElement',
  'dataObjectRef',
  'dataStoreRef',
  'categoryValueRef',
  'associationDirection',
  'isSequential',
  'itemSubjectRef',
  'messageRef',
  'operationRef',
  'definitionalCollaborationRef',
  'exporter',
  'exporterVersion',
  'targetNamespace',
  'expressionLanguage',
  'typeLanguage',
  'value',
  'text',
  'partitionElementRef',
]);

/** The report's words for elements the text has no place for. */
const LEFT_OUT: Readonly<Record<string, string>> = {
  documentation: 'descriptions. The full texts are in the report',
  extensionElements: "blocks of settings that belong to one vendor's tool",
  ioSpecification: 'lists of the data a step takes and gives, for execution',
  dataInputAssociation: 'data mappings that the original does not draw',
  dataOutputAssociation: 'data mappings that the original does not draw',
  conditionExpression: 'condition formulas. The branch keeps its name',
  potentialOwner: 'assignments of a person or role to a step',
  performer: 'assignments of a person or role to a step',
  humanPerformer: 'assignments of a person or role to a step',
  resourceRole: 'assignments of a person or role to a step',
  timeDate: 'timer settings',
  timeDuration: 'timer settings',
  timeCycle: 'timer settings',
  condition: 'event conditions',
  timerEventDefinition: 'timer settings',
  loopCondition: 'loop settings',
  loopCardinality: 'loop settings',
  completionCondition: 'loop settings',
  inputDataItem: 'loop settings',
  outputDataItem: 'loop settings',
  dataInput: 'lists of the data a step takes and gives, for execution',
  dataOutput: 'lists of the data a step takes and gives, for execution',
  inputSet: 'lists of the data a step takes and gives, for execution',
  outputSet: 'lists of the data a step takes and gives, for execution',
  dataObject: 'process variables',
  dataStore: 'definitions of data stores that nothing uses',
  category: 'categories',
  categoryValueRef: 'categories',
  extension: 'links to vendor formats',
  script: 'scripts',
  itemDefinition: 'data types',
  message: 'message definitions',
  error: 'error definitions',
  signal: 'signal definitions',
  escalation: 'escalation definitions',
  interface: 'service interfaces',
  resource: 'role definitions',
  import: 'links to other files',
  endPoint: 'service addresses',
  relationship: 'relationships to other models',
  correlationSubscription: 'message correlation settings',
  property: 'process variables',
  monitoring: 'monitoring settings',
  auditing: 'auditing settings',
  participantMultiplicity: 'marks for several participants of one kind',
};

// ── Model of the text ─────────────────────────────────────────────────────────

interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface Shape {
  bounds: Bounds;
  plane: number;
  expanded?: boolean;
  horizontal?: boolean;
}
interface Lane {
  el: XmlElement;
  id: string;
  label: string;
  refs: Set<string>;
  shape?: Shape;
  order: number;
}
interface Group {
  el: XmlElement;
  id: string;
  label: string;
}
interface Node {
  el: XmlElement;
  id: string;
  word: string;
  prefix: string;
  label: string;
  markers: string[];
  /** Data, stores and notes. */
  artifact: boolean;
  shape?: Shape;
  order: number;
  host?: Node;
  hostRef?: string;
  loose?: boolean;
  block?: Block;
  folded?: boolean;
  lane?: Lane;
  group?: Group;
  parent?: Node;
  /** Block the node stands in. */
  home: Block;
}
interface Flow {
  el: XmlElement;
  from: string;
  arrow: string;
  to: string;
  label: string;
}
interface Block {
  nodes: Node[];
  lanes: Lane[];
  flows: Flow[];
}
interface Pool {
  el: XmlElement;
  id: string;
  label: string;
  block?: Block;
  shape?: Shape;
  order: number;
}

const newBlock = (): Block => ({ nodes: [], lanes: [], flows: [] });
const center = ({ x, y, width, height }: Bounds) => ({ x: x + width / 2, y: y + height / 2 });
const holds = (outer: Bounds, inner: Bounds) => {
  const { x, y } = center(inner);
  return x >= outer.x && x <= outer.x + outer.width && y >= outer.y && y <= outer.y + outer.height;
};
/** Whether a shape belongs to a frame: more than half of it lies inside. Its center alone would put a large sub-process in a group that stands in it. */
export const mostly = (outer: Bounds, inner: Bounds) => {
  const over = (a: number, size: number, b: number, other: number) =>
    Math.max(0, Math.min(a + size, b + other) - Math.max(a, b));
  return (
    2 * over(outer.x, outer.width, inner.x, inner.width) * over(outer.y, outer.height, inner.y, inner.height) >
    area(inner)
  );
};
const area = ({ width, height }: Bounds) => width * height;

/** What `export.ts` calls itself in the files it writes. */
export const EXPORTER = 'BPMN for Mermaid';
/** The namespace of those files. Camunda Modeler puts its own name in place of ours, and keeps this. */
export const NAMESPACE = 'https://overkillhill.com/bpmn-for-mermaid';
/** Elements that BPMN gives no category. */
const UNNAMED: ReadonlySet<string> = new Set(['textAnnotation', 'dataInput', 'dataOutput']);

/** A label as a quoted string of the language, on one line, that reads back as the same text. */
export function quote(text: string): string {
  const safe = text
    .replace(/\r\n?/g, '\n')
    .trim()
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0009\u000b-\u001f\u2028\u2029]+/g, ' ')
    .replace(/[#&](?=(?:quot|amp|lt|gt|apos|\d{1,6});)/g, char => `#${char.charCodeAt(0)};`)
    .replace(/"/g, '#quot;')
    .replace(/%(?=[%{])|(?<=\})%/g, '#37;')
    .replace(/\\(?=["']|$)/g, '#92;')
    .replace(/[ \t]*\n[ \t]*/g, '\\n');
  return `"${safe}"`;
}

/** Ids that a program made: a GUID, a time stamp, or the random ending that bpmn.io gives. */
const GENERATED_ID = /[0-9a-f]{8}-?[0-9a-f]{4}|\d{5,}|[0-9A-F]{8,}|_(?=[a-z]*\d)[0-9a-z]{7}$/i;
const WORD = new RegExp(`^${WORD_PATTERN}$`, 'u');
/** Words that would read as something else where an id stands. */
const RESERVED = new Set([
  'on',
  'title',
  'accTitle',
  'accDescr',
  'none',
  'non-interrupting',
  'click',
  ...Object.keys(EVENT_TRIGGERS),
  ...Object.keys(KEYWORDS),
]);

// ── Import ────────────────────────────────────────────────────────────────────

export function importBpmn(source: string, options: ImportOptions = {}): ImportResult {
  const root = parseXml(source);
  if (root.name !== 'definitions' || !MODEL.test(root.ns)) {
    throw new BpmnFileError(
      /XPDL/i.test(root.ns)
        ? 'This is an XPDL file. Export the model as "BPMN 2.0 XML" instead.'
        : `This is XML, but not a BPMN 2.0 file: its outer element is <${root.name}>.`,
    );
  }

  // ── Report ──────────────────────────────────────────────────────────────────

  const losses = new Map<string, Loss>();
  const lose = (code: string, effect: Loss['effect'], message: string, el?: XmlElement, detail?: string) => {
    let loss = losses.get(code);
    if (!loss) losses.set(code, (loss = { code, effect, message, count: 0, items: [] }));
    loss.count++;
    loss.items.push({
      id: el?.attrs.get('id'),
      name: el && (nameOf(el) || undefined),
      line: el?.line ?? 1,
      ...(detail ? { detail } : {}),
    });
  };
  const flat = (name: string) => name.replace(/\s+/g, ' ').trim();
  const checkBreak = (name: string, el?: XmlElement) => {
    if (/\\n|<br\s*\/?>/i.test(name))
      lose('literal-break', 'changed', 'names hold the characters \\n or <br>, which the text reads as a line break', el);
  };
  const used = new Set<XmlElement>([root]);
  const use = <T extends XmlElement | undefined>(el: T): T => {
    if (el) used.add(el);
    return el;
  };

  // ── Index ───────────────────────────────────────────────────────────────────

  const byId = new Map<string, XmlElement>();
  const parentOf = new Map<XmlElement, XmlElement>();
  const orderOf = new Map<XmlElement, number>();
  const index = (el: XmlElement) => {
    orderOf.set(el, orderOf.size);
    const id = el.attrs.get('id');
    if (id && MODEL.test(el.ns)) {
      if (byId.has(id))
        lose('duplicate-id', 'changed', 'ids are used twice in the file. References go to the first one', el);
      else byId.set(id, el);
    }
    for (const child of el.children) {
      parentOf.set(child, el);
      index(child);
    }
  };
  index(root);
  /** A reference may carry a namespace prefix. */
  const find = (ref: string | undefined) =>
    ref === undefined ? undefined : (byId.get(ref.trim()) ?? byId.get(ref.trim().replace(/^[^:]*:/, '')));
  const kids = (el: XmlElement, name: string) =>
    el.children.filter(child => child.name === name && MODEL.test(child.ns));
  const kid = (el: XmlElement, name: string) => kids(el, name)[0];
  const refs = (el: XmlElement, name: string) =>
    kids(el, name)
      .map(child => use(child)!.text.trim())
      .filter(Boolean);
  const attr = (el: XmlElement, name: string) => el.attrs.get(name)?.trim() || undefined;
  const flag = (el: XmlElement, name: string) => {
    const value = el.attrs.get(name)?.trim();
    return value === undefined ? undefined : value === 'true' || value === '1';
  };
  function nameOf(el: XmlElement): string {
    return (el.attrs.get('name') ?? '').trim();
  }

  const shapes = new Map<string, Shape>();
  const edges = new Set<string>();
  /** Every drawing that an element is in. */
  const drawnIn = new Map<string, Set<number>>();
  let planes = 0;
  let colored = 0;
  const number = (el: XmlElement | undefined, name: string) => {
    const value = Number(el?.attrs.get(name));
    return Number.isFinite(value) ? value : 0;
  };
  for (const diagram of root.children.filter(child => child.name === 'BPMNDiagram' && DIAGRAM.test(child.ns))) {
    for (const plane of diagram.children.filter(child => child.name === 'BPMNPlane')) {
      planes++;
      for (const item of plane.children) {
        if ([...item.attrs.keys()].some(key => /(stroke|fill|color)$/i.test(key))) colored++;
        const target = find(item.attrs.get('bpmnElement'))?.attrs.get('id');
        if (target === undefined) continue;
        if (item.name === 'BPMNEdge') edges.add(target);
        if (item.name !== 'BPMNShape') continue;
        drawnIn.set(target, (drawnIn.get(target) ?? new Set()).add(planes));
        if (shapes.has(target)) continue;
        const box = item.children.find(child => child.name === 'Bounds');
        shapes.set(target, {
          bounds: {
            x: number(box, 'x'),
            y: number(box, 'y'),
            width: number(box, 'width'),
            height: number(box, 'height'),
          },
          plane: planes,
          expanded: flag(item, 'isExpanded'),
          horizontal: flag(item, 'isHorizontal'),
        });
      }
    }
  }
  const drawing = shapes.size > 0;
  /** Written by `export.ts`. A tool that changed the file since may have left this name in it, so differences are reported. */
  const ours = attr(root, 'exporter') === EXPORTER || attr(root, 'targetNamespace') === NAMESPACE;
  /**
   * Whether something without a place in the drawing was left out of it on purpose. `export.ts` draws every element. Where
   * that is gone, a tool could not draw it and saved the file without its place, so it is kept and reported.
   */
  const onPurpose = drawing && !ours;
  const keepUndrawn = (el: XmlElement, name: string) => {
    if (drawing && ours && !shapeOf(el))
      lose(
        'kept-undrawn',
        'changed',
        'notes and data have no place in the drawing. A tool could not draw them, or deleted the step they belonged to. The text shows them',
        el,
        name,
      );
  };
  const shapeOf = (el: XmlElement) => shapes.get(el.attrs.get('id') ?? '');
  const hasEdge = (el: XmlElement) => edges.has(el.attrs.get('id') ?? '');
  /** No drawing can hold a link between elements that never stand in one together, so a missing line there hides nothing. */
  const apart = (from: string | undefined, to: string | undefined) => {
    const [a, b] = [from, to].map(ref => drawnIn.get(find(ref)?.attrs.get('id') ?? ''));
    return !!a && !!b && ![...a].some(plane => b.has(plane));
  };

  // ── Reading a process ───────────────────────────────────────────────────────

  const nodes = new Map<string, Node>();
  const allNodes: Node[] = [];
  const remember = (node: Node) => {
    const id = node.el.attrs.get('id');
    if (id && !nodes.has(id)) nodes.set(id, node);
    allNodes.push(node);
    node.home.nodes.push(node);
    return node;
  };
  const allGroups: { el: XmlElement; home?: Block }[] = [];

  const processes = kids(root, 'process');
  const collaborations = [...kids(root, 'collaboration')];
  const participants = collaborations.flatMap(entry => kids(entry, 'participant'));
  const owned = new Map<XmlElement, XmlElement>();
  for (const participant of participants) {
    const target = find(attr(participant, 'processRef') ?? kid(participant, 'processRef')?.text);
    if (target?.name === 'process' && !owned.has(target)) owned.set(target, participant);
  }
  const callers = new Map<XmlElement, number>();
  const calledBy = (el: XmlElement) => find(attr(el, 'calledElement') ?? kid(el, 'calledElement')?.text);
  for (const el of orderOf.keys()) {
    if (el.name !== 'callActivity' || !MODEL.test(el.ns)) continue;
    const target = calledBy(el);
    if (target?.name === 'process') callers.set(target, (callers.get(target) ?? 0) + 1);
  }
  const written = new Set<XmlElement>();
  // A label belongs to one process. Another pool or call can have the same words.
  const namedProcesses = new Set<XmlElement>();
  const keepName = (process: XmlElement, label: string) => {
    if (label && label === nameOf(process)) namedProcesses.add(process);
  };

  function eventWord(el: XmlElement, place: Place): string {
    const definitions = [
      ...el.children.filter(child => MODEL.test(child.ns) && Object.hasOwn(TRIGGERS, child.name)),
      ...refs(el, 'eventDefinitionRef')
        .map(ref => find(ref))
        .filter((found): found is XmlElement => !!found && Object.hasOwn(TRIGGERS, found.name)),
    ];
    definitions.forEach(use);
    if (!definitions.length) return place;
    if (definitions.length > 1) {
      lose(
        'several-triggers',
        'changed',
        'events have several triggers. The text says "multiple" and does not list them',
        el,
        definitions.map(({ name }) => TRIGGERS[name]).join(', '),
      );
      const word = flag(el, 'parallelMultiple') ? 'parallel-multiple' : 'multiple';
      return (EVENT_TRIGGERS[word] as readonly string[]).includes(place) ? `${place}:${word}` : `${place}:multiple`;
    }
    const trigger = TRIGGERS[definitions[0].name];
    if ((EVENT_TRIGGERS[trigger] as readonly string[]).includes(place)) return `${place}:${trigger}`;
    lose(
      'trigger-not-in-language',
      'changed',
      'events have a trigger that the language does not allow there. They are written without it',
      el,
      `${trigger} on ${place}`,
    );
    return place;
  }

  function markersOf(el: XmlElement): string[] {
    const out: string[] = [];
    const loop = use(kid(el, 'standardLoopCharacteristics'));
    const many = use(kid(el, 'multiInstanceLoopCharacteristics'));
    if (many) out.push(flag(many, 'isSequential') ? 'sequential' : 'parallel');
    else if (loop) out.push('loop');
    if (flag(el, 'isForCompensation')) out.push('compensation');
    return out;
  }

  /** Adds the steps, data and notes of a process or sub-process to `block`. */
  function readInto(block: Block, el: XmlElement, parent: Node | undefined, trail: ReadonlySet<XmlElement>) {
    const before = block.nodes.length;
    const base = (item: XmlElement) => ({
      el: item,
      id: '',
      markers: [] as string[],
      artifact: false,
      shape: shapeOf(item),
      order: orderOf.get(item)!,
      parent,
      home: block,
    });

    for (const item of el.children) {
      if (!MODEL.test(item.ns)) continue;
      const label = nameOf(item);
      if (Object.hasOwn(TASKS, item.name)) {
        use(item);
        remember({ ...base(item), word: TASKS[item.name], prefix: 't', label, markers: markersOf(item) });
        readDataLinks(block, item);
      } else if (Object.hasOwn(GATEWAYS, item.name)) {
        use(item);
        remember({ ...base(item), word: GATEWAYS[item.name], prefix: 'g', label });
        if (flag(item, 'instantiate'))
          lose(
            'gateway-starts',
            'changed',
            'event gateways start the process. The text shows them as ordinary ones',
            item,
          );
      } else if (Object.hasOwn(EVENTS, item.name)) {
        use(item);
        const place = EVENTS[item.name];
        const link = kid(item, 'linkEventDefinition');
        const target = link ? nameOf(link) : '';
        if (label && target && flat(target) !== flat(label))
          lose('link-name', 'left-out', 'link events have a name of their own and another one for the link', item, target);
        const node = remember({
          ...base(item),
          word: eventWord(item, place),
          prefix: { start: 's', intermediate: 'i', throw: 'i', boundary: 'b', end: 'e' }[place],
          // A link needs a name in BPMN. The export writes the id of the link for one that nobody named.
          label: label || (target !== link?.attrs.get('id') ? target : ''),
        });
        if (place === 'boundary') {
          node.hostRef = attr(item, 'attachedToRef') ?? '';
          node.loose = flag(item, 'cancelActivity') === false;
        }
        if (place === 'start' && flag(item, 'isInterrupting') === false) {
          lose(
            'start-does-not-interrupt',
            'changed',
            'start events of an event sub-process let the rest go on. The text shows ordinary start events',
            item,
          );
        }
        readDataLinks(block, item);
      } else if (SUBPROCESSES.has(item.name)) {
        use(item);
        const node = remember({ ...base(item), word: 'subprocess', prefix: 'sp', label, markers: markersOf(item) });
        if (flag(item, 'triggeredByEvent'))
          lose(
            'event-subprocess',
            'changed',
            'event sub-processes are written as ordinary sub-processes that nothing leads to',
            item,
          );
        else if (item.name === 'transaction')
          lose('transaction', 'changed', 'transactions are written as ordinary sub-processes', item);
        else if (item.name === 'adHocSubProcess')
          lose('ad-hoc', 'changed', 'ad-hoc sub-processes are written as ordinary ones', item);
        fill(node, item, trail);
        readDataLinks(block, item);
      } else if (item.name === 'callActivity') {
        use(item);
        const target = calledBy(item);
        const global = target && Object.hasOwn(GLOBAL_TASKS, target.name) ? GLOBAL_TASKS[target.name] : undefined;
        const node = remember({ ...base(item), word: global ?? 'call', prefix: 'c', label, markers: markersOf(item) });
        if (global) use(target);
        else if (target?.name === 'process') {
          if (callers.get(target) === 1 && !owned.has(target) && !trail.has(target) && !written.has(target)) {
            written.add(target);
            keepName(target, label);
            use(target);
            fill(node, target, new Set([...trail, target]));
          } else
            lose(
              'call-target',
              'changed',
              'calls run a process that stands elsewhere in the text. The text does not say which',
              item,
              nameOf(target) || target.attrs.get('id'),
            );
        } else if (attr(item, 'calledElement'))
          lose(
            'call-target-outside',
            'left-out',
            'references to a process in another file',
            item,
            attr(item, 'calledElement'),
          );
        readDataLinks(block, item);
      } else if (Object.hasOwn(DATA, item.name) && item.name !== 'dataInput' && item.name !== 'dataOutput') {
        readData(block, item, base(item));
      } else if (item.name === 'ioSpecification' && el.name === 'process') {
        const drawn = [...kids(item, 'dataInput'), ...kids(item, 'dataOutput')].filter(entry => ours || shapeOf(entry));
        if (drawn.length) use(item);
        for (const entry of drawn) readData(block, entry, base(entry));
        for (const set of drawn.length ? [...kids(item, 'inputSet'), ...kids(item, 'outputSet')] : []) {
          use(set);
          set.children.forEach(use);
        }
      } else if (item.name === 'sequenceFlow') {
        readSequenceFlow(block, item, el);
      }
    }
    readArtifacts(block, el, parent);
    readLanes(block, el, block.nodes.slice(before));
  }

  /** Contents of a sub-process or a called process. */
  function fill(node: Node, el: XmlElement, trail: ReadonlySet<XmlElement>) {
    const block = newBlock();
    readInto(block, el, node, trail);
    if (!block.nodes.length && !block.lanes.length) return;
    node.block = block;
    if (!drawing) return;
    const inside =
      node.shape &&
      block.nodes.some(
        inner =>
          inner.shape && inner.shape.plane === node.shape!.plane && holds(node.shape!.bounds, inner.shape.bounds),
      );
    node.folded = !(node.shape?.expanded ?? inside);
    // Some tools leave "expanded" off, or say it of a shape whose contents they never drew.
    if (!node.folded && !inside && block.nodes.length && block.nodes.every(inner => !inner.shape)) node.folded = true;
    if (node.folded && inside) node.folded = false;
  }

  function readData(block: Block, item: XmlElement, base: Omit<Node, 'word' | 'prefix' | 'label'>) {
    const object =
      item.name === 'dataObjectReference'
        ? find(attr(item, 'dataObjectRef'))
        : item.name === 'dataStoreReference'
          ? find(attr(item, 'dataStoreRef'))
          : item;
    if (onPurpose && !base.shape) {
      // A data object as such is only the thing that its references, which are drawn, point at.
      if (item.name === 'dataObject') return;
      use(item);
      use(object);
      lose('data-not-drawn', 'left-out', 'data objects and stores that the original does not draw', item);
      return;
    }
    if (
      item.name === 'dataObject' &&
      !base.shape &&
      [...byId.values()].some(
        other => other.name === 'dataObjectReference' && find(attr(other, 'dataObjectRef')) === item,
      )
    )
      return;
    use(item);
    use(object);
    const state = use(kid(item, 'dataState') ?? (object && kid(object, 'dataState')));
    const collection = object && flag(object, 'isCollection');
    const word = DATA[item.name] === 'data' && collection ? 'data:collection' : DATA[item.name];
    if (collection && word !== 'data:collection' && word !== 'store')
      lose('collection-mark', 'changed', 'data inputs and outputs lose the mark for a collection', item);
    const name = nameOf(item) || (object ? nameOf(object) : '');
    if (object && nameOf(object) && flat(nameOf(object)) !== flat(name).replace(/ ?\[[^\]]*\]$/, '') && flat(nameOf(object)) !== flat(name))
      lose('data-name', 'left-out', 'data objects have a name that differs from the one drawn', object, nameOf(object));
    // BPMN draws the state under the name, in brackets. Some tools have put it in the name as well.
    keepUndrawn(item, name);
    const mark = state && nameOf(state) ? `[${nameOf(state).replace(/^\[|\]$/g, '')}]` : '';
    remember({
      ...base,
      artifact: true,
      word,
      prefix: word === 'store' ? 'st' : 'd',
      label: mark && !name.replace(/\s+/g, ' ').endsWith(mark.replace(/\s+/g, ' ')) ? `${name}\n${mark}` : name,
    });
  }

  function readSequenceFlow(block: Block, item: XmlElement, el: XmlElement) {
    use(item);
    const [from, to] = [attr(item, 'sourceRef') ?? '', attr(item, 'targetRef') ?? ''];
    const isDefault = el.children.some(other => {
      const ref = attr(other, 'default');
      return ref !== undefined && other.attrs.get('id') === from && find(ref) === item;
    });
    let label = nameOf(item);
    const condition = kid(item, 'conditionExpression');
    const formula = condition?.text.replace(/\s+/g, ' ').trim();
    if (condition && !formula) use(condition);
    else if (condition && !label && formula!.length <= 60) {
      use(condition);
      label = formula!;
      lose(
        'formula-as-label',
        'changed',
        'branches have a formula and no name. The formula is written as the label',
        item,
      );
    } else if (condition && formula === label.replace(/\s+/g, ' ')) use(condition);
    block.flows.push({ el: item, from, arrow: isDefault ? '==>' : '-->', to, label });
  }

  /** Drawn arrows between a step or event and data. */
  function readDataLinks(block: Block, item: XmlElement) {
    const links = [...kids(item, 'dataInputAssociation'), ...kids(item, 'dataOutputAssociation')];
    let drawn = false;
    for (const link of links) {
      if (
        drawing
          ? onPurpose &&
            !hasEdge(link) &&
            ![...kids(link, 'sourceRef'), ...kids(link, 'targetRef')].some(ref => apart(item.attrs.get('id'), ref.text))
          : ![...kids(link, 'sourceRef'), ...kids(link, 'targetRef')].some(ref =>
              /^data(Object|Store)/.test(find(ref.text)?.name ?? ''),
            )
      )
        continue;
      use(link);
      drawn = true;
      const own = item.attrs.get('id') ?? '';
      const inward = link.name === 'dataInputAssociation';
      const ends = inward ? refs(link, 'sourceRef') : refs(link, 'targetRef');
      refs(link, inward ? 'targetRef' : 'sourceRef');
      if (!ends.length) lose('connector-without-end', 'left-out', 'connectors that do not say what they connect', link);
      for (const end of ends)
        block.flows.push({ el: link, from: inward ? end : own, arrow: '..>', to: inward ? own : end, label: '' });
    }
    // The list of inputs and outputs is only the plumbing of these arrows, when nothing in it has a name.
    const spec = kid(item, 'ioSpecification');
    const plain = (el: XmlElement): boolean => !nameOf(el) && !attr(el, 'itemSubjectRef') && el.children.every(plain);
    if (drawn && spec && plain(spec)) {
      const all = (el: XmlElement) => {
        use(el);
        el.children.forEach(all);
      };
      all(spec);
    }
    if (drawn)
      for (const part of ['dataInput', 'dataOutput', 'inputSet', 'outputSet'])
        for (const el of kids(item, part))
          if (plain(el)) {
            use(el);
            el.children.forEach(use);
          }
  }

  /** Notes, their connectors, and groups. `el` is a process, a sub-process or a collaboration. */
  function readArtifacts(block: Block, el: XmlElement, parent?: Node) {
    for (const item of [...el.children, ...kids(el, 'artifact').flatMap(entry => entry.children)]) {
      if (!MODEL.test(item.ns)) continue;
      if (item.name === 'textAnnotation') {
        use(item);
        const written = use(kid(item, 'text'));
        const text = written ? allText(written) : (item.attrs.get('text') ?? '');
        if (onPurpose && !shapeOf(item)) {
          lose('note-not-drawn', 'left-out', 'notes that the original does not draw', item, text.trim());
          continue;
        }
        keepUndrawn(item, text.trim());
        remember({
          el: item,
          id: '',
          word: 'note',
          prefix: 'n',
          label: text,
          markers: [],
          artifact: true,
          shape: shapeOf(item),
          order: orderOf.get(item)!,
          parent,
          home: block,
        });
      } else if (item.name === 'association') {
        use(item);
        if (onPurpose && !hasEdge(item) && !apart(attr(item, 'sourceRef'), attr(item, 'targetRef'))) {
          lose('link-not-drawn', 'left-out', 'links between elements that the original does not draw', item);
          continue;
        }
        const direction = attr(item, 'associationDirection') ?? 'None';
        if (direction === 'Both')
          lose('two-way-link', 'changed', 'links point both ways. The text shows no direction', item);
        block.flows.push({
          el: item,
          from: attr(item, 'sourceRef') ?? '',
          arrow: direction === 'One' ? '..>' : '---',
          to: attr(item, 'targetRef') ?? '',
          label: '',
        });
      } else if (item.name === 'group') {
        use(item);
        allGroups.push({ el: item });
      }
    }
  }

  function readLanes(block: Block, el: XmlElement, members: Node[]) {
    const found: Lane[] = [];
    /** Lanes that hold other lanes, with the elements they name. */
    const outer: Lane[] = [];
    const walk = (set: XmlElement, path: string[]) => {
      use(set);
      for (const item of kids(set, 'lane')) {
        use(item);
        const lane: Lane = {
          el: item,
          id: '',
          label: [...path, nameOf(item)].filter(Boolean).join(' / '),
          refs: new Set(refs(item, 'flowNodeRef')),
          shape: shapeOf(item),
          order: orderOf.get(item)!,
        };
        const inner = kids(item, 'childLaneSet').filter(child => kids(child, 'lane').length);
        if (inner.length) {
          outer.push(lane);
          lose(
            'lanes-in-lanes',
            'changed',
            'lanes hold other lanes. The text has only the inner ones, with both names',
            item,
          );
          inner.forEach(child => walk(child, [...path, nameOf(item)]));
        } else {
          kids(item, 'childLaneSet').forEach(use);
          if (drawing && !lane.shape && members.some(node => node.shape)) {
            if (nameOf(item)) lose('lane-not-drawn', 'left-out', 'lanes that the original does not draw', item);
          } else found.push(lane);
        }
      }
    };
    kids(el, 'laneSet').forEach(set => walk(set, []));
    if (!found.length) return;
    const across = (shape: Shape | undefined) =>
      shape ? (shape.horizontal === false ? shape.bounds.x : shape.bounds.y) : 0;
    found.sort((a, b) => across(a.shape) - across(b.shape) || a.order - b.order);
    block.lanes.push(...found);
    for (const node of members) {
      const id = node.el.attrs.get('id') ?? '';
      node.lane =
        found.find(lane => lane.refs.has(id)) ??
        found.find(
          lane =>
            lane.shape &&
            node.shape &&
            lane.shape.plane === node.shape.plane &&
            holds(lane.shape.bounds, node.shape.bounds),
        );
    }
  }

  // ── Pools and processes ─────────────────────────────────────────────────────

  /** The box around what a process draws, for a process that has no pool to say where it stands. */
  const around = (members: Node[]): Shape | undefined => {
    const drawn = members.flatMap(({ shape }) => shape ?? []);
    if (!drawn.length) return undefined;
    const { plane } = drawn[0];
    const boxes = drawn.filter(shape => shape.plane === plane).map(({ bounds }) => bounds);
    const x = Math.min(...boxes.map(box => box.x));
    const y = Math.min(...boxes.map(box => box.y));
    const width = Math.max(...boxes.map(box => box.x + box.width)) - x;
    const height = Math.max(...boxes.map(box => box.y + box.height)) - y;
    return { plane, bounds: { x, y, width, height } };
  };

  /** Some tools hang the shape of a pool on its process. */
  const poolShape = (participant: XmlElement, mine?: XmlElement) => shapeOf(participant) ?? (mine && shapeOf(mine));

  /** Processes that stand in no pool. A participant says that the original has the pool and does not draw it. */
  const loose: { el: XmlElement; block: Block; participant?: XmlElement }[] = [];
  const pools: Pool[] = [];
  const poolOf = new Map<string, Pool>();
  const hasShapes = (el: XmlElement): boolean =>
    el.children.some(
      child => (MODEL.test(child.ns) && child.name !== 'laneSet' && !!shapeOf(child)) || hasShapes(child),
    );

  collaborations.forEach(use);
  for (const participant of participants) {
    use(participant);
    use(kid(participant, 'processRef'));
    const target = find(attr(participant, 'processRef') ?? kid(participant, 'processRef')?.text);
    const mine = target && owned.get(target) === participant ? target : undefined;
    if (target && !mine)
      lose(
        'process-of-two-pools',
        'changed',
        'pools show a process that another pool already holds. They are written without contents',
        participant,
      );
    if (mine) {
      use(mine);
      written.add(mine);
    }
    if (drawing && !poolShape(participant, mine) && mine && hasShapes(mine)) {
      const block = newBlock();
      readInto(block, mine, undefined, new Set([mine]));
      loose.push({ el: mine, block, participant });
      continue;
    }
    if (
      drawing &&
      !poolShape(participant, mine) &&
      !(mine && mine.children.some(child => MODEL.test(child.ns) && child.name !== 'laneSet'))
    ) {
      lose('participant-not-drawn', 'left-out', 'participants that the original does not draw', participant);
      continue;
    }
    const pool: Pool = {
      el: participant,
      id: '',
      label: nameOf(participant) || (mine ? nameOf(mine) : ''),
      shape: poolShape(participant, mine),
      order: orderOf.get(participant)!,
    };
    if (pool.shape?.horizontal === false)
      lose(
        'vertical-pool',
        'changed',
        'pools run from top to bottom. The text always draws from left to right',
        participant,
      );
    if (mine) {
      keepName(mine, pool.label);
      const block = newBlock();
      readInto(block, mine, undefined, new Set([mine]));
      if (block.nodes.length || block.lanes.length) pool.block = block;
      if (drawing && pool.shape && block.nodes.length && !hasShapes(mine))
        lose(
          'hidden-pool-contents',
          'changed',
          'pools have contents that the original does not draw. The text shows them',
          participant,
        );
    }
    pools.push(pool);
    poolOf.set(participant.attrs.get('id') ?? '', pool);
  }
  const firstPlane = root.children
    .find(child => child.name === 'BPMNDiagram' && DIAGRAM.test(child.ns))
    ?.children.find(child => child.name === 'BPMNPlane');
  const firstDrawn = find(firstPlane?.attrs.get('bpmnElement'));
  const readTop = (el: XmlElement) => {
    written.add(el);
    use(el);
    const block = newBlock();
    readInto(block, el, undefined, new Set([el]));
    loose.push({ el, block });
    if (
      drawing &&
      !hasShapes(el) &&
      el.children.some(child => Object.hasOwn(TASKS, child.name) || Object.hasOwn(EVENTS, child.name))
    ) {
      lose('hidden-process', 'changed', 'processes are in the file and not in its drawing. The text shows them', el);
    } else if (ours && drawing && !callers.get(el) && el !== firstDrawn) {
      // `export.ts` writes a process in no pool either as the first drawing, or for a call.
      lose(
        'call-gone',
        'changed',
        'processes belonged to a call that is no longer there. The text shows them. Take them out if the call was deleted on purpose',
        el,
      );
    }
  };
  processes
    .filter(el => !written.has(el) && callers.get(el) !== 1)
    .forEach(el => {
      if (!written.has(el)) readTop(el);
    });
  // What only another such process calls, in a circle.
  processes.forEach(el => {
    if (!written.has(el)) readTop(el);
  });
  // One process can stand outside every pool. Several would become one, so each gets a pool with its name.
  const full = loose.filter(({ block }) => block.nodes.length || block.lanes.length);
  const top = full.length === 1 ? full[0].block : newBlock();
  for (const { el, block, participant } of loose) {
    if (full.length > 1 && (block.nodes.length || block.lanes.length)) {
      const label = (participant && nameOf(participant)) || nameOf(el) || 'Process';
      const pool: Pool = {
        // Without the id of the process, which is not the id of a pool.
        el: participant ?? { ...el, attrs: new Map() },
        id: '',
        label,
        shape: around(block.nodes),
        block,
        order: orderOf.get(el)!,
      };
      pools.push(pool);
      keepName(el, label);
      if (participant) poolOf.set(participant.attrs.get('id') ?? '', pool);
      lose('pool-added', 'changed', 'processes stand in no pool. The text puts a pool around each', el, label);
      continue;
    }
    if (participant && nameOf(participant))
      lose(
        'pool-not-drawn',
        'left-out',
        'pools that the original does not draw. What they hold stands outside every pool',
        participant,
      );
    if (block !== top) top.flows.push(...block.flows);
  }
  pools.sort(
    (a, b) =>
      (a.shape?.plane ?? 0) - (b.shape?.plane ?? 0) ||
      (a.shape?.bounds.y ?? 0) - (b.shape?.bounds.y ?? 0) ||
      a.order - b.order,
  );
  for (const entry of collaborations) {
    readArtifacts(top, entry);
  }
  // A note of the whole collaboration that is drawn inside a pool belongs there.
  for (const node of [...top.nodes]) {
    if (parentOf.get(node.el)?.name !== 'collaboration' || !node.shape) continue;
    const pool = pools.find(
      entry =>
        entry.block &&
        entry.shape &&
        entry.shape.plane === node.shape!.plane &&
        holds(entry.shape.bounds, node.shape!.bounds),
    );
    if (!pool) continue;
    top.nodes.splice(top.nodes.indexOf(node), 1);
    pool.block!.nodes.push(node);
    node.home = pool.block!;
    node.lane = pool.block!.lanes.find(lane => lane.shape && holds(lane.shape.bounds, node.shape!.bounds));
  }
  if (!allNodes.length && !pools.length) {
    const other = root.children.find(child =>
      /^(choreography|globalChoreography|conversation|globalConversation|decision)/i.test(child.name),
    );
    throw new BpmnFileError(
      other
        ? `This file holds a ${other.name} and no process, and the language has no way to write one.`
        : 'This file holds no steps, events or pools.',
    );
  }

  // ── Boundary events, groups ─────────────────────────────────────────────────

  for (const node of allNodes) {
    if (node.hostRef === undefined) continue;
    const host = nodes.get(find(node.hostRef)?.attrs.get('id') ?? '');
    if (host && /^(task|subprocess|call)/.test(host.word)) {
      if (host.home !== node.home) {
        // Where an event sits says more than which process a tool filed it under.
        lose(
          'boundary-elsewhere',
          'changed',
          'boundary events are filed in another process than the activity they sit on. They are written with the activity',
          node.el,
        );
        node.home.nodes.splice(node.home.nodes.indexOf(node), 1);
        host.home.nodes.push(node);
        node.home = host.home;
        node.parent = host.parent;
      }
      node.host = host;
      node.lane = host.lane;
      if (node.loose && /:(error|cancel|compensation)$/.test(node.word)) {
        if (!/compensation/.test(node.word))
          lose(
            'always-interrupts',
            'changed',
            'error or cancel events are marked as not interrupting, which BPMN does not have',
            node.el,
          );
        node.loose = false;
      }
      continue;
    }
    node.loose = false;
    const trigger = node.word.split(':')[1];
    node.word =
      trigger && (EVENT_TRIGGERS[trigger as EventTrigger] as readonly string[]).includes('intermediate')
        ? `intermediate:${trigger}`
        : 'intermediate';
    lose(
      'boundary-without-host',
      'changed',
      'boundary events do not say which activity they sit on. They are written as events in the flow',
      node.el,
    );
  }

  const boxed = allGroups
    .map(({ el }) => ({ el, shape: shapeOf(el) }))
    .sort((a, b) => (b.shape ? area(b.shape.bounds) : 0) - (a.shape ? area(a.shape.bounds) : 0));
  const placedGroups: Group[] = [];
  /** The sub-processes and calls that an element is written in. They are never in a group of their own contents. */
  const holders = (el: XmlElement) => {
    const found = new Set<Node>();
    for (let at = parentOf.get(el); at; at = parentOf.get(at))
      for (const node of allNodes)
        if (node.el === at || (at.name === 'process' && node.block && calledBy(node.el) === at))
          for (let outer: Node | undefined = node; outer; outer = outer.parent) found.add(outer);
    return found;
  };
  /** The process, sub-process or collaboration around an element. */
  const holder = (el: XmlElement) => {
    const parent = parentOf.get(el);
    return parent?.name === 'ioSpecification' ? parentOf.get(parent) : parent;
  };
  for (const { el, shape } of boxed) {
    const value = find(attr(el, 'categoryValueRef'));
    if (value) {
      use(value);
      use(parentOf.get(value)!);
    }
    const label = (value?.attrs.get('value') ?? '').trim() || nameOf(el);
    const id = value?.attrs.get('id');
    const around = holders(el);
    const names = (node: Node) =>
      id !== undefined && kids(node.el, 'categoryValueRef').some(ref => find(ref.text)?.attrs.get('id') === id);
    const drawnIn = (node: Node) =>
      shape &&
      node.shape &&
      node.shape.plane === shape.plane &&
      !around.has(node) &&
      mostly(shape.bounds, node.shape.bounds);
    // In a file of our own every step names its group, so a frame that is drawn over another step takes nothing in.
    // A group that nothing names was added or renamed in another tool.
    // Files from elsewhere can have names that went stale when a step was moved, so there the drawing decides.
    const top = allNodes.find(node => names(node) && !(node.parent && names(node.parent)));
    const namesOther = (node: Node) =>
      kids(node.el, 'categoryValueRef').some(ref => boxed.some(other => other.el !== el && find(attr(other.el, 'categoryValueRef')) === find(ref.text)));
    const byName = ours && !!shape && (!!top || allNodes.filter(drawnIn).every(node => UNNAMED.has(node.el.name) || namesOther(node)));
    const free = (node: Node) => !!drawnIn(node) && !node.group;
    const first =
      top ??
      allNodes.find(node => free(node) && holder(node.el) === holder(el)) ??
      allNodes.find(node => free(node) && !node.parent);
    let members = allNodes.filter(node =>
      !shape
        ? names(node)
        : !byName
          ? drawnIn(node)
          : UNNAMED.has(node.el.name)
            ? free(node) && node.home === first?.home && node.lane === first.lane
            : names(node),
    );
    const chosen = new Set(members);
    const within = (node: Node) => {
      for (let at = node.parent; at; at = at.parent) if (chosen.has(at)) return true;
      return false;
    };
    members = members.filter(node => !within(node) && !node.host);
    if (byName)
      for (const node of allNodes)
        if (node.shape && !node.host && !UNNAMED.has(node.el.name) && !within(node) && !!drawnIn(node) !== chosen.has(node))
          lose(
            'group-frame',
            'changed',
            'elements stand in the frame of a group that they do not name, or name one from outside its frame. The text goes by the name',
            node.el,
            label,
          );
    if (!members.length) {
      lose('group-empty', 'left-out', 'groups with nothing in them', el, label);
      continue;
    }
    if (members.some(node => node.group)) {
      lose('group-overlap', 'left-out', 'groups that share elements with another group', el, label);
      continue;
    }
    if (members.some(node => node.home !== members[0].home || node.lane !== members[0].lane)) {
      lose('group-across', 'left-out', 'groups that reach across lanes, pools or sub-processes', el, label);
      continue;
    }
    const group: Group = { el, id: '', label };
    placedGroups.push(group);
    for (const node of members) node.group = group;
    const held = (node: Node): boolean =>
      node.group === group || (!!node.host && held(node.host)) || (!!node.parent && held(node.parent));
    if (id !== undefined)
      for (const node of allNodes.filter(held))
        for (const entry of kids(node.el, 'categoryValueRef'))
          if (find(entry.text)?.attrs.get('id') === id) use(entry);
  }
  for (const node of allNodes) if (node.host) node.group = node.host.group;

  // ── Ids ─────────────────────────────────────────────────────────────────────

  const style = options.ids ?? 'auto';
  const ids: Record<string, string> = {};
  const counters = new Map<string, number>();
  function naming(space: string) {
    const taken = new Set<string>();
    return (el: XmlElement, prefix: string): string => {
      const old = el.attrs.get('id') ?? '';
      let id = '';
      if (
        style !== 'short' &&
        WORD.test(old) &&
        !RESERVED.has(old) &&
        (style === 'keep' || (old.length <= 24 && !GENERATED_ID.test(old)))
      )
        id = old;
      else if (style === 'keep') id = old.replace(/[^\p{L}\p{N}_-]+/gu, '_').replace(/-+(?!\p{L}|\p{N}|_)|^-+/gu, '');
      while (!id || taken.has(id) || RESERVED.has(id) || !WORD.test(id) || (id !== old && byId.has(id))) {
        const next = (counters.get(prefix) ?? 0) + 1;
        counters.set(prefix, next);
        id = `${prefix}${next}`;
      }
      taken.add(id);
      if (old) ids[`${space}${id}`] = old;
      return id;
    };
  }
  const nameNode = naming('');
  const namePool = naming('pool ');
  const nameLane = naming('lane ');
  const upright = new Set(pools.filter(pool => pool.shape?.horizontal === false).map(pool => pool.block));
  const arrangeBlock = (block: Block, down: boolean) => {
    const place = (node: Node) => {
      if (!node.shape) return [Infinity, Infinity];
      const { x, y } = center(node.shape.bounds);
      return down ? [y, x] : [x, y];
    };
    const compare = (a: Node, b: Node) => {
      const [p, q] = [place(a), place(b)];
      return (
        Number(a.artifact) - Number(b.artifact) ||
        (a.shape?.plane ?? 0) - (b.shape?.plane ?? 0) ||
        (p[0] === q[0] ? 0 : p[0] - q[0]) ||
        (p[1] === q[1] ? 0 : p[1] - q[1]) ||
        a.order - b.order
      );
    };
    block.nodes.sort(compare);
    block.lanes.forEach(lane => {
      lane.id = nameLane(lane.el, 'l');
    });
    // A boundary event follows its host.
    const own = block.nodes.filter(node => !node.host);
    block.nodes = own.flatMap(node => [node, ...block.nodes.filter(other => other.host === node)]);
    for (const node of block.nodes) {
      node.id = nameNode(node.el, node.prefix);
      if (node.block) arrangeBlock(node.block, down);
    }
  };
  for (const pool of pools) {
    pool.id = namePool(pool.el, 'p');
    if (pool.block) arrangeBlock(pool.block, upright.has(pool.block));
  }
  arrangeBlock(top, false);
  /** Lanes need a pool in this spelling of the language. A file may have them without one. */
  const frame = top.lanes.length ? namePool({ ...root, attrs: new Map() }, 'p') : undefined;
  placedGroups.forEach(group => {
    group.id = nameNode(group.el, 'gr');
  });

  // ── Connectors ──────────────────────────────────────────────────────────────

  /** Connectors have no id in the text, so what they connect names them; `#2` is a second one between the same two. */
  const nameFlow = (el: XmlElement, words: string) => {
    const id = el.attrs.get('id');
    let key = `flow ${words}`;
    for (let n = 2; Object.hasOwn(ids, key); n++) key = `flow ${words} #${n}`;
    if (id) ids[key] = id;
  };

  const carried: Record<string, number> = {};
  const tally = (what: string) => {
    carried[what] = (carried[what] ?? 0) + 1;
  };
  const position = new Map<Node, number>();
  const list = (block: Block) => {
    for (const node of block.nodes) {
      position.set(node, position.size);
      if (node.block) list(node.block);
    }
  };
  pools.forEach(pool => pool.block && list(pool.block));
  list(top);

  function nodeAt(ref: string): Node | undefined {
    const el = find(ref);
    const id = el?.attrs.get('id') ?? '';
    const direct = nodes.get(id);
    if (direct || el?.name !== 'dataObject') return direct;
    const references = allNodes.filter(
      node => node.el.name === 'dataObjectReference' && find(attr(node.el, 'dataObjectRef')) === el,
    );
    return references.length === 1 ? references[0] : undefined;
  }

  function flowLines(block: Block): string[] {
    const lines: { el: XmlElement; from: Node; to: Node; words: string; text: string }[] = [];
    for (const { el, from, arrow, to, label } of block.flows) {
      const [source, target] = [nodeAt(from), nodeAt(to)];
      if (!source || !target) {
        const end = find(source ? to : from);
        if (el.name === 'sequenceFlow' || !end)
          lose('connector-without-end', 'left-out', 'connectors that do not say what they connect', el);
        else if (/Flow$|Association$|^association$/i.test(end.name))
          lose(
            'link-to-connector',
            'left-out',
            'links from a note to a connector. The note stays, without the link',
            el,
            nameOf(end),
          );
        else if (/^data(Input|Output|Object)$|^property$/.test(end.name))
          lose('data-link-inside', 'left-out', 'links to data that is not drawn', el);
        else
          lose(
            'link-to-container',
            'left-out',
            'links to a pool, a lane or a group',
            el,
            `${end.name} ${nameOf(end)}`.trim(),
          );
        continue;
      }
      tally(arrow === '-->' ? 'sequence flow' : arrow === '==>' ? 'default flow' : 'link');
      const words = `${source.id} ${arrow} ${target.id}`;
      checkBreak(label, el);
      lines.push({ el, from: source, to: target, words, text: `${words}${label ? `: ${quote(label)}` : ''}` });
    }
    const at = (node: Node) => position.get(node)!;
    const high = (node: Node) => (node.shape ? center(node.shape.bounds).y : 0);
    lines.sort((a, b) => at(a.from) - at(b.from) || high(a.to) - high(b.to) || at(a.to) - at(b.to));
    lines.forEach(({ el, words }) => nameFlow(el, words));
    return lines.map(({ text }) => text);
  }

  // ── Text ────────────────────────────────────────────────────────────────────

  const lines: string[] = [DETECTOR_KEY];
  const put = (depth: number, text: string) => lines.push(text ? '  '.repeat(depth) + text : '');

  function writeNode(node: Node, depth: number) {
    tally(node.word);
    node.markers.forEach(marker => tally(marker));
    const silent =
      /^(start|end|intermediate|throw|boundary)(:|$)/.test(node.word) || Object.values(GATEWAYS).includes(node.word);
    const label = node.label.trim() || !silent ? ` ${quote(node.label)}` : '';
    checkBreak(node.label, node.el);
    const host = node.host ? ` on ${node.host.id}${node.loose ? ' non-interrupting' : ''}` : '';
    const head = `${node.word} ${node.id}${label}${host}${node.markers.length ? ` ${node.markers.join(' ')}` : ''}`;
    if (!node.block) {
      put(depth, head);
      return;
    }
    put(depth, `${head} {`);
    writeBlock(node.block, depth + 1);
    put(depth, '}');
    if (node.folded) {
      put(depth, `${node.id}@{ view: collapsed }`);
      tally('folded');
    }
  }
  function writeNodes(members: Node[], depth: number) {
    const done = new Set<Group>();
    for (const node of members) {
      if (!node.group) {
        writeNode(node, depth);
        continue;
      }
      if (done.has(node.group)) continue;
      done.add(node.group);
      tally('group');
      checkBreak(node.group.label, node.group.el);
      put(depth, `group ${node.group.id} ${quote(node.group.label)} {`);
      members.filter(other => other.group === node.group).forEach(other => writeNode(other, depth + 1));
      put(depth, '}');
    }
  }
  function writeBlock(block: Block, depth: number) {
    for (const lane of block.lanes) {
      tally('lane');
      checkBreak(lane.label, lane.el);
      put(depth, `lane ${lane.id} ${quote(lane.label)} {`);
      writeNodes(
        block.nodes.filter(node => node.lane === lane),
        depth + 1,
      );
      put(depth, '}');
    }
    writeNodes(
      block.nodes.filter(node => !node.lane),
      depth,
    );
    flowLines(block).forEach(text => put(depth, text));
  }

  /** The processes that no call opens. A called one is written inside its call. */
  const main = loose.map(({ el }) => el);
  const only = main.length === 1 && !participants.length ? nameOf(main[0]) : '';
  const title = (collaborations.length === 1 && nameOf(collaborations[0])) || only || nameOf(root);
  if (only) keepName(main[0], title);
  if (title) checkBreak(title, main[0]);
  // `export.ts` names the drawing only after a title that is shown.
  const diagram = root.children.find(child => child.name === 'BPMNDiagram' && DIAGRAM.test(child.ns));
  const shown = ours && !!diagram && nameOf(diagram) === title;
  const heading = quote(title).replace(/\\n/g, ' ');
  // Without quotes, a title such as "--> x" would be a flow.
  if (title) lines.push(shown ? `title ${heading}` : `accTitle: ${heading.slice(1, -1)}`);
  // What the file says of the whole diagram. Every other description is in the report.
  const whole = collaborations.length === 1 ? collaborations[0] : !collaborations.length && main.length === 1 ? main[0] : undefined;
  const about = whole && kids(whole, 'documentation').length === 1 ? kids(whole, 'documentation')[0] : undefined;
  const words = about ? allText(about) : '';
  // Tags written as text would be read out, and Mermaid draws no text of more than 50,000 characters.
  if (about && !hasPicture(about) && !about.children.length && words.length <= 2000 && !/<\/?[a-z][^>]*>|\\n/i.test(words)) {
    const said = words
      .split('\n')
      .map(line => quote(line).slice(1, -1).replace(/\}/g, '#125;'))
      .filter(Boolean);
    if (said.length) use(about);
    if (said.length === 1) lines.push(`accDescr: ${said[0]}`);
    else if (said.length) lines.push('accDescr {', ...said.map(line => `  ${line}`), '}');
  }
  for (const pool of pools) {
    tally('pool');
    put(0, '');
    checkBreak(pool.label, pool.el);
    put(0, `pool ${pool.id} ${quote(pool.label)}${pool.block ? ' {' : ''}`);
    if (!pool.block) continue;
    writeBlock(pool.block, 1);
    put(0, '}');
  }
  if (top.nodes.length || top.lanes.length || top.flows.length) {
    if (lines.length > 1) put(0, '');
    if (frame === undefined) writeBlock(top, 0);
    else {
      let owner = parentOf.get(top.lanes[0].el);
      while (owner && owner.name !== 'process') owner = parentOf.get(owner);
      const label = (owner && nameOf(owner)) || title || 'Process';
      if (owner) keepName(owner, label);
      lose('lanes-without-pool', 'changed', 'lanes stand in no pool. The text puts a pool around them', owner, label);
      tally('pool');
      put(0, `pool ${frame} ${quote(label)} {`);
      writeBlock(top, 1);
      put(0, '}');
    }
  }

  const messages: string[] = [];
  for (const item of collaborations.flatMap(entry => kids(entry, 'messageFlow'))) {
    use(item);
    const end = (ref: string | undefined) => {
      const el = find(ref);
      const id = el?.attrs.get('id') ?? '';
      return nodes.get(id)?.id ?? poolOf.get(id)?.id;
    };
    const [from, to] = [end(attr(item, 'sourceRef')), end(attr(item, 'targetRef'))];
    if (from === undefined || to === undefined) {
      lose('connector-without-end', 'left-out', 'connectors that do not say what they connect', item);
      continue;
    }
    const message = use(find(attr(item, 'messageRef')));
    let label = nameOf(item);
    if (!label && message && nameOf(message)) {
      label = nameOf(message);
      lose(
        'message-as-label',
        'changed',
        'message flows have no name. The name of the message is written on them',
        item,
      );
    }
    tally('message flow');
    nameFlow(item, `${from} ~~> ${to}`);
    checkBreak(label, item);
    messages.push(`${from} ~~> ${to}${label ? `: ${quote(label)}` : ''}`);
  }
  if (messages.length) lines.push('', ...messages);
  const text = `${lines.join('\n')}\n`;

  // ── What was never read ─────────────────────────────────────────────────────

  const documentation: ImportReport['documentation'] = [];
  const sweep = (el: XmlElement) => {
    for (const child of el.children) {
      if (DIAGRAM.test(child.ns)) continue;
      if (MODEL.test(child.ns) && (child.name === 'incoming' || child.name === 'outgoing')) continue;
      if (used.has(child)) {
        sweep(child);
        continue;
      }
      if (!MODEL.test(child.ns)) {
        lose('foreign', 'left-out', 'elements of another format', child, child.name);
        continue;
      }
      const holder = child.attrs.has('id') && child.name !== 'documentation' ? child : el;
      const description = child.name === 'documentation' ? allText(child) : undefined;
      if (description === '' && !hasPicture(child)) continue;
      if (description) documentation.push({ id: el.attrs.get('id'), name: nameOf(el) || undefined, text: description });
      else if (!child.children.length && !child.attrs.size && !child.text.trim()) continue;
      const what =
        description === ''
          ? 'pictures in descriptions'
          : Object.hasOwn(LEFT_OUT, child.name)
            ? LEFT_OUT[child.name]
            : `"${child.name}" elements`;
      lose(
        `left-out-${what}`,
        'left-out',
        what,
        holder,
        description?.slice(0, 200) ||
          (child.children.length ? undefined : child.text.trim().slice(0, 200) || nameOf(child) || undefined),
      );
    }
    if (!MODEL.test(el.ns)) return;
    for (const [key, value] of el.attrs) {
      if (QUIET.has(key) || DEFAULTS[key]?.includes(value)) continue;
      if (key.startsWith('{')) {
        lose(
          'left-out-vendor-attributes',
          'left-out',
          "settings that belong to one vendor's tool",
          el,
          `${key.replace(/^\{.*\}/, '')}=${value}`.slice(0, 200),
        );
        continue;
      }
      if (key === 'isExecutable')
        lose('executable', 'changed', 'processes are marked as ready to run on an engine. The text is a drawing', el);
      else lose(`attribute-${key}`, 'left-out', `"${key}" settings`, el, value.slice(0, 200));
    }
  };
  sweep(root);
  for (const el of processes)
    if (nameOf(el) && !namedProcesses.has(el))
      lose('process-name', 'left-out', 'process names missing from their own pool, call or title', el);
  if (planes > 1)
    lose('several-diagrams', 'changed', `the file has ${planes} drawings. The text holds everything in one`, root);
  if (drawing)
    lose('positions', 'changed', 'the drawing is laid out again by the plugin. Positions and sizes are not kept', root);
  if (colored) lose('colors', 'left-out', 'colors', root, `${colored} shapes and connectors`);

  const { diagnostics } = analyze(text, 0);
  return {
    text,
    report: {
      carried: Object.fromEntries(Object.entries(carried).sort(([a], [b]) => a.localeCompare(b))),
      losses: [...losses.values()].sort(
        (a, b) => Number(a.effect === 'left-out') - Number(b.effect === 'left-out') || b.count - a.count,
      ),
      documentation,
      ids,
      diagnostics: diagnostics.map(({ severity, code, message }) => ({ severity, code, message })),
    },
  };
}
