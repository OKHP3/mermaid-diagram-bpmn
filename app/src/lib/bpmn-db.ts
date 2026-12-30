import type { BpmnLink } from './bpmn-links';

/** What makes an event start, continue or stop. Drawn as the marker inside the ring. */
export type EventTrigger =
  | 'message' | 'timer' | 'error' | 'escalation' | 'cancel' | 'compensation'
  | 'conditional' | 'link' | 'signal' | 'terminate' | 'multiple' | 'parallel-multiple';

export interface BpmnNode {
  id: string;
  kind: 'event' | 'task' | 'gateway' | 'subprocess' | 'call' | 'note' | 'data' | 'store';
  /** Task type, gateway type, event trigger or data role, or the global task that a call runs. */
  subtype?: string;
  position?: 'start' | 'end' | 'intermediate';
  label?: string;
  /** The innermost lane around this node. */
  laneId?: string;
  /** The sub-process or call that `laneId` stands in, when it is not a lane of a pool. */
  laneParentId?: string;
  poolId?: string;
  /** The expanded sub-process that contains this node. */
  parentId?: string;
  /** The group drawn around this node. */
  groupId?: string;
  /** Boundary event: the activity it is attached to. */
  attachedTo?: string;
  /** Intermediate event that throws its trigger; the marker is filled. */
  throwing?: boolean;
  /** Boundary event that lets its activity continue; the rings are dashed. */
  nonInterrupting?: boolean;
  /** Sub-process or call written with a block; its contents are drawn inside it. */
  expanded?: boolean;
  /** The activity runs until it is done, or once for each item: all at once, or one after the other. */
  repeat?: 'loop' | 'parallel' | 'sequential';
  /** The activity undoes another one. It stands outside the flow, on an association. */
  compensation?: boolean;
  /** The page behind this step: `click id href "..."`. */
  link?: BpmnLink;
  /** 1-based physical source line where the node was declared, when parsed from DSL. */
  sourceLine?: number;
}

/** A task, a sub-process or a call: what repeats, and what a boundary event sits on. */
export const isActivity = ({ kind }: Pick<BpmnNode, 'kind'>): boolean => kind === 'task' || kind === 'subprocess' || kind === 'call';

/** An event, an activity or a gateway: what a flow runs through, and what can have a link. */
export const isStep = ({ kind }: Pick<BpmnNode, 'kind'>): boolean => kind !== 'note' && kind !== 'data' && kind !== 'store';

/** The marker in the corner of an activity: its task type, or that of the global task it calls (10.3.6). */
export const cornerMarker = ({ kind, subtype }: BpmnNode): string | undefined =>
  (kind === 'task' || (kind === 'call' && subtype !== 'task') ? subtype : undefined);

/** The markers at the lower edge of an activity, from left to right (BPMN 2.0.2, figures 10.9, 10.28 and 10.40). */
export type EdgeMarker = 'loop' | 'parallel' | 'sequential' | 'compensation' | 'collapsed';
export function edgeMarkers(node: BpmnNode): EdgeMarker[] {
  if (!isActivity(node)) return [];
  const collapsed = !node.expanded && (node.kind === 'subprocess' || (node.kind === 'call' && !node.subtype));
  return [...(node.repeat ? [node.repeat] : []), ...(node.compensation ? ['compensation' as const] : []), ...(collapsed ? ['collapsed' as const] : [])];
}

const REPEATS = { loop: 'loop', parallel: 'parallel multi-instance', sequential: 'sequential multi-instance' } as const;
/** What an activity is, in the standard's words: "user task, loop". */
export function activityName(node: BpmnNode): string {
  const type = node.subtype === 'rule' ? 'business rule' : node.subtype;
  const frame = node.expanded ? 'expanded ' : '';
  const what = node.kind === 'task' ? `${type ? `${type} ` : ''}task`
    : node.kind === 'subprocess' ? `${frame}sub-process`
      : type ? `call activity for a global ${type === 'task' ? '' : `${type} `}task` : `${frame}call activity`;
  return [what, node.repeat && REPEATS[node.repeat], node.compensation && 'compensation'].filter(Boolean).join(', ');
}

export interface BpmnFlow {
  id: string;
  source: string;
  target: string;
  kind: 'sequence' | 'conditional' | 'default' | 'message' | 'association';
  label?: string;
  /** Association with a direction, drawn with an open arrowhead. */
  directed?: boolean;
  /** 1-based physical source line where the flow was declared, when parsed from DSL. */
  sourceLine?: number;
}

export interface BpmnPool {
  id: string;
  label: string;
  laneIds: string[];
  /** Holds lanes written without a pool. Its border and name are not drawn. */
  implicit?: boolean;
  /** 1-based physical source line where the pool was declared, when parsed from DSL. */
  sourceLine?: number;
}

export interface BpmnLane {
  id: string;
  label: string;
  /** The pool around it. Empty for a lane in a sub-process that stands in no pool. */
  poolId: string;
  /** The sub-process or call that the lane divides, when it is not a lane of the pool itself. */
  parentId?: string;
  sourceLine?: number;
}

/** A dash-dot box around related elements. It has no effect on the flow. */
export interface BpmnGroup {
  id: string;
  label: string;
  parentId?: string;
  sourceLine?: number;
}

/** How a sub-process or call with contents is drawn: `id@{ view: collapsed }`. */
export type BpmnView = 'collapsed' | 'expanded';

/**
 * Typed diagram store for process-map diagrams.
 *
 * Shared by the React workbench and the Mermaid 13 adapter. The adapter
 * serializes this data into a plain model for the host pipeline.
 */
export class BpmnDb {
  private _nodes: BpmnNode[] = [];
  private _flows: BpmnFlow[] = [];
  private _pools: BpmnPool[] = [];
  private _lanes: BpmnLane[] = [];
  private _groups: BpmnGroup[] = [];
  private _views = new Map<string, BpmnView>();
  private _accTitle?: string;
  private _accDescription?: string;
  private _diagramTitle?: string;
  private _diagramId?: string;

  // ---- BPMN-specific mutators ------------------------------------------------

  addNode(node: BpmnNode): void { this._nodes.push(node); }
  addFlow(flow: BpmnFlow): void { this._flows.push(flow); }
  addPool(pool: BpmnPool): void { this._pools.push(pool); }
  addLane(lane: BpmnLane): void { this._lanes.push(lane); }
  addGroup(group: BpmnGroup): void { this._groups.push(group); }
  /** The last word on an id counts, as in Mermaid's flowcharts. */
  setView(id: string, view: BpmnView): void { this._views.set(id, view); }

  // ---- BPMN-specific accessors -----------------------------------------------

  getNodes(): BpmnNode[] { return this._nodes; }
  getFlows(): BpmnFlow[] { return this._flows; }
  getPools(): BpmnPool[] { return this._pools; }
  getLanes(): BpmnLane[] { return this._lanes; }
  getGroups(): BpmnGroup[] { return this._groups; }
  getViews(): ReadonlyMap<string, BpmnView> { return this._views; }

  // ---- Mermaid DiagramDB interface -------------------------------------------
  // These match the optional fields of DiagramDB in mermaid/src/diagram-api/types.ts.

  /** Accessibility title — emitted as <title> in SVG. */
  setAccTitle(title: string): void { this._accTitle = title; }
  getAccTitle(): string | undefined { return this._accTitle; }

  /** Accessibility description — emitted as <desc> in SVG. */
  setAccDescription(desc: string): void { this._accDescription = desc; }
  getAccDescription(): string | undefined { return this._accDescription; }

  /** Human-readable diagram title (separate from accessibility title). */
  setDiagramTitle(title: string): void { this._diagramTitle = title; }
  getDiagramTitle(): string { return this._diagramTitle ?? ''; }

  /** Called by Mermaid to inject the SVG element id so the db can store it. */
  setDiagramId(id: string): void { this._diagramId = id; }
  getDiagramId(): string | undefined { return this._diagramId; }

  /**
   * Called by Mermaid after rendering to bind interactive event handlers.
   * No-op for process-map (read-only SVG; no interactive bindings in v1).
   */
  bindFunctions(_element: Element): void { /* no-op */ }

  /**
   * Returns the diagram config subset.
   * process-map has no per-diagram config overrides in v1.
   */
  getConfig(): undefined { return undefined; }

  /** Reset all state. Called by the parser before each new parse. */
  clear(): void {
    this._nodes = [];
    this._flows = [];
    this._pools = [];
    this._lanes = [];
    this._groups = [];
    this._views = new Map();
    this._accTitle = undefined;
    this._accDescription = undefined;
    this._diagramTitle = undefined;
    this._diagramId = undefined;
  }
}
