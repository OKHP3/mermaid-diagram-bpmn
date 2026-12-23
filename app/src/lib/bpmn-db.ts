/** What makes an event start, continue or stop. Drawn as the marker inside the ring. */
export type EventTrigger =
  | 'message' | 'timer' | 'error' | 'escalation' | 'cancel' | 'compensation'
  | 'conditional' | 'link' | 'signal' | 'terminate' | 'multiple' | 'parallel-multiple';

export interface BpmnNode {
  id: string;
  kind: 'event' | 'task' | 'gateway' | 'subprocess' | 'call' | 'note' | 'data' | 'store';
  /** Task type, gateway type, event trigger, or data role, depending on `kind`. */
  subtype?: string;
  position?: 'start' | 'end' | 'intermediate';
  label?: string;
  laneId?: string;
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
  /** Sub-process written with a block; its contents are drawn inside it. */
  expanded?: boolean;
  /** 1-based physical source line where the node was declared, when parsed from DSL. */
  sourceLine?: number;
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
  poolId: string;
  sourceLine?: number;
}

/** A dash-dot box around related elements. It has no effect on the flow. */
export interface BpmnGroup {
  id: string;
  label: string;
  parentId?: string;
  sourceLine?: number;
}

/**
 * Typed diagram store for bpmn-beta diagrams.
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

  // ---- BPMN-specific accessors -----------------------------------------------

  getNodes(): BpmnNode[] { return this._nodes; }
  getFlows(): BpmnFlow[] { return this._flows; }
  getPools(): BpmnPool[] { return this._pools; }
  getLanes(): BpmnLane[] { return this._lanes; }
  getGroups(): BpmnGroup[] { return this._groups; }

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
   * No-op for bpmn-beta (read-only SVG; no interactive bindings in v1).
   */
  bindFunctions(_element: Element): void { /* no-op */ }

  /**
   * Returns the diagram config subset.
   * bpmn-beta has no per-diagram config overrides in v1.
   */
  getConfig(): undefined { return undefined; }

  /** Reset all state. Called by the parser before each new parse. */
  clear(): void {
    this._nodes = [];
    this._flows = [];
    this._pools = [];
    this._lanes = [];
    this._groups = [];
    this._accTitle = undefined;
    this._accDescription = undefined;
    this._diagramTitle = undefined;
    this._diagramId = undefined;
  }
}
