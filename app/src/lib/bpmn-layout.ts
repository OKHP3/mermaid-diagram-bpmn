import { BpmnDb, BpmnNode, BpmnFlow } from './bpmn-db';

export interface Point {
  x: number;
  y: number;
}

export interface BpmnLayoutNode {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BpmnLayoutEdge {
  from: string;
  to: string;
  // Routed edges use a border-to-border path with the label along its center segment.
  // Straight edges use two node centers.
  points: Point[];
}

export interface PoolLayout {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  headerWidth: number;
}

export interface LaneLayout {
  id: string;
  label: string;
  poolId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  headerWidth: number;
}

export interface BpmnLayout {
  nodes: BpmnLayoutNode[];
  edges: BpmnLayoutEdge[];
  pools: PoolLayout[];
  lanes: LaneLayout[];
  width: number;
  height: number;
  hasPools: boolean;
}

const NODE_W = 120;
const NODE_H = 60;
const PAD_X = 80;
const PAD_Y = 50;
const POOL_HEADER_W = 30;
const LANE_HEADER_W = 80;
const LANE_PAD_X = 24;
const LANE_PAD_Y = 20;
const MIN_LANE_H = 100;
const POOL_GAP = 24;
const LOOP_CLEARANCE = 18;

function nodeDimensions(node: BpmnNode): { w: number; h: number } {
  if (node.kind === 'event') return { w: 40, h: 40 };
  if (node.kind === 'gateway') return { w: 50, h: 50 };
  if (node.kind === 'note') return { w: 100, h: 60 };
  return { w: NODE_W, h: NODE_H };
}

interface RankVertex {
  level: number;
  hasIncoming: boolean;
  state?: 'active' | 'complete';
  outgoing: { flow: BpmnFlow; target: RankVertex }[];
}

function indexOutgoingFlows(flows: BpmnFlow[]): Map<string, BpmnFlow[]> {
  const result = new Map<string, BpmnFlow[]>();
  for (const flow of flows) {
    const outgoing = result.get(flow.source);
    if (outgoing) outgoing.push(flow);
    else result.set(flow.source, [flow]);
  }
  return result;
}

function assignLevels(nodes: BpmnNode[], outgoingFlows: Map<string, BpmnFlow[]>) {
  const vertices = new Map<string, RankVertex>(
    nodes.map(node => [node.id, { level: 0, hasIncoming: false, outgoing: [] }]),
  );
  for (const [id, vertex] of vertices) {
    for (const flow of outgoingFlows.get(id) ?? []) {
      const target = vertices.get(flow.target);
      if (!target || target === vertex) continue;
      vertex.outgoing.push({ flow, target });
      target.hasIncoming = true;
    }
  }

  const feedbackFlows = new Set<BpmnFlow>();
  const postorder: RankVertex[] = [];
  // Start with entries so rework paths point back toward the start of the process.
  const entries = [...vertices.values()].filter(vertex => !vertex.hasIncoming);
  for (const root of [...entries, ...vertices.values()]) {
    if (root.state) continue;
    const stack = [{ vertex: root, nextEdge: 0 }];
    root.state = 'active';
    while (stack.length > 0) {
      const frame = stack[stack.length - 1];
      const edge = frame.vertex.outgoing[frame.nextEdge++];
      if (!edge) {
        frame.vertex.state = 'complete';
        postorder.push(frame.vertex);
        stack.pop();
      } else if (edge.target.state === 'active') {
        feedbackFlows.add(edge.flow);
      } else if (!edge.target.state) {
        edge.target.state = 'active';
        stack.push({ vertex: edge.target, nextEdge: 0 });
      }
    }
  }

  // Removing feedback edges for ranking leaves a DAG in reverse postorder.
  for (const vertex of postorder.reverse()) {
    for (const { flow, target } of vertex.outgoing) {
      if (!feedbackFlows.has(flow)) target.level = Math.max(target.level, vertex.level + 1);
    }
  }

  const nodesByLevel: BpmnNode[][] = [];
  for (const node of nodes) {
    const level = vertices.get(node.id)!.level;
    (nodesByLevel[level] ??= []).push(node);
  }
  return { nodesByLevel, feedbackFlows };
}

function createLayoutEdges(
  nodes: BpmnLayoutNode[],
  flows: BpmnFlow[],
  feedbackTracks: Map<BpmnFlow, number>,
  stackedNodes: Set<string>,
): BpmnLayoutEdge[] {
  const positions = new Map(nodes.map(node => [node.id, node]));
  return flows.flatMap(flow => {
    const from = positions.get(flow.source);
    const to = positions.get(flow.target);
    if (!from || !to) return [];

    const trackY = feedbackTracks.get(flow);
    let points: Point[];
    if (from === to) {
      const right = from.x + from.width / 2;
      const top = from.y - from.height / 2;
      points = [
        { x: right, y: from.y },
        { x: right + LOOP_CLEARANCE, y: top - LOOP_CLEARANCE },
        { x: from.x, y: top - LOOP_CLEARANCE },
        { x: from.x, y: top },
      ];
    } else if (trackY !== undefined) {
      const fromTop = from.y - from.height / 2;
      const toTop = to.y - to.height / 2;
      if (stackedNodes.has(from.id) || stackedNodes.has(to.id)) {
        // Turn into the gutter before the next node in the column.
        const gutterOffset = NODE_W / 2 + LOOP_CLEARANCE;
        const fromGutterX = from.x - gutterOffset;
        const toGutterX = to.x - gutterOffset;
        const leaveY = fromTop - LOOP_CLEARANCE;
        const arriveY = toTop - LOOP_CLEARANCE;
        points = [
          { x: from.x, y: fromTop },
          { x: from.x, y: leaveY },
          { x: fromGutterX, y: leaveY },
          { x: fromGutterX, y: trackY },
          { x: toGutterX, y: trackY },
          { x: toGutterX, y: arriveY },
          { x: to.x, y: arriveY },
          { x: to.x, y: toTop },
        ];
      } else {
        points = [
          { x: from.x, y: fromTop },
          { x: from.x, y: trackY },
          { x: to.x, y: trackY },
          { x: to.x, y: toTop },
        ];
      }
    } else {
      points = [{ x: from.x, y: from.y }, { x: to.x, y: to.y }];
    }
    return [{ from: flow.source, to: flow.target, points }];
  });
}

export function layoutGraph(db: BpmnDb): BpmnLayout {
  if (db.getPools().length > 0) return layoutWithPools(db);
  return layoutFlat(db);
}

function layoutFlat(db: BpmnDb): BpmnLayout {
  const nodes = db.getNodes();
  const flows = db.getFlows();
  const layoutNodes: BpmnLayoutNode[] = [];
  const stackedNodes = new Set<string>();
  const { nodesByLevel, feedbackFlows } = assignLevels(nodes, indexOutgoingFlows(flows));
  let top = 0;
  nodesByLevel.forEach((nodesInLevel, level) => {
    const cx = level * (NODE_W + PAD_X) + NODE_W / 2 + 50;
    const totalH = nodesInLevel.length * NODE_H + (nodesInLevel.length - 1) * PAD_Y;
    let startY = -totalH / 2 + NODE_H / 2;

    nodesInLevel.forEach((node, index) => {
      const { w, h } = nodeDimensions(node);
      layoutNodes.push({ id: node.id, x: cx, y: startY, width: w, height: h });
      if (index > 0) stackedNodes.add(node.id);
      top = Math.min(top, startY - h / 2);
      startY += NODE_H + PAD_Y;
    });
  });

  const feedbackTracks = new Map([...feedbackFlows].map(flow => [flow, top - LOOP_CLEARANCE]));
  const layoutEdges = createLayoutEdges(layoutNodes, flows, feedbackTracks, stackedNodes);

  return {
    nodes: layoutNodes, edges: layoutEdges,
    pools: [], lanes: [], hasPools: false,
    width: Math.max(1, nodesByLevel.length) * (NODE_W + PAD_X) + 100,
    height: Math.max(600, 2 * (-top + LOOP_CLEARANCE)),
  };
}

function layoutWithPools(db: BpmnDb): BpmnLayout {
  const layoutNodes: BpmnLayoutNode[] = [];
  const stackedNodes = new Set<string>();
  const poolLayouts: PoolLayout[] = [];
  const laneLayouts: LaneLayout[] = [];
  const allFlows = db.getFlows();
  const outgoingFlows = indexOutgoingFlows(allFlows);
  const feedbackTracks = new Map<BpmnFlow, number>();

  let poolY = 0;
  let maxWidth = 0;

  for (const pool of db.getPools()) {
    const poolLanes = db.getLanes().filter(l => l.poolId === pool.id);
    const poolNodes = db.getNodes().filter(n => n.poolId === pool.id);

    const groups = poolLanes.length > 0
      ? poolLanes.map(lane => ({
          id: lane.id,
          label: lane.label,
          nodes: poolNodes.filter(n => n.laneId === lane.id),
          isLane: true,
        }))
      : [{ id: '__flat__', label: '', nodes: poolNodes, isLane: false }];

    let laneY = poolY;
    let poolContentW = 0;

    for (const group of groups) {
      const { nodesByLevel, feedbackFlows } = assignLevels(group.nodes, outgoingFlows);
      for (const flow of feedbackFlows) feedbackTracks.set(flow, laneY + LANE_PAD_Y - LOOP_CLEARANCE);

      const contentX = POOL_HEADER_W + (poolLanes.length > 0 ? LANE_HEADER_W : 0) + LANE_PAD_X;
      let maxContentX = contentX;
      let maxContentY = laneY + LANE_PAD_Y;

      nodesByLevel.forEach((nodesInLevel, level) => {
        const cx = contentX + level * (NODE_W + PAD_X) + NODE_W / 2;
        let ny = laneY + LANE_PAD_Y;

        nodesInLevel.forEach((node, index) => {
          const { w, h } = nodeDimensions(node);
          layoutNodes.push({ id: node.id, x: cx, y: ny + h / 2, width: w, height: h });
          if (index > 0) stackedNodes.add(node.id);
          maxContentX = Math.max(maxContentX, cx + w / 2);
          maxContentY = Math.max(maxContentY, ny + h + LANE_PAD_Y);
          ny += NODE_H + PAD_Y;
        });
      });

      const laneHeight = Math.max(maxContentY - laneY, MIN_LANE_H);
      const laneWidth = Math.max(maxContentX - POOL_HEADER_W + LANE_PAD_X, 300);

      if (group.isLane) {
        laneLayouts.push({
          id: group.id, label: group.label, poolId: pool.id,
          x: POOL_HEADER_W, y: laneY,
          width: laneWidth, height: laneHeight,
          headerWidth: LANE_HEADER_W,
        });
      }

      poolContentW = Math.max(poolContentW, POOL_HEADER_W + laneWidth);
      laneY += laneHeight;
    }

    const poolHeight = laneY - poolY;
    const poolWidth = Math.max(poolContentW, POOL_HEADER_W + 320);

    poolLayouts.push({
      id: pool.id, label: pool.label,
      x: 0, y: poolY, width: poolWidth, height: poolHeight,
      headerWidth: POOL_HEADER_W,
    });

    maxWidth = Math.max(maxWidth, poolWidth);
    poolY += poolHeight + POOL_GAP;
  }

  const layoutEdges = createLayoutEdges(layoutNodes, allFlows, feedbackTracks, stackedNodes);

  return {
    nodes: layoutNodes, edges: layoutEdges,
    pools: poolLayouts, lanes: laneLayouts,
    width: maxWidth + 60, height: poolY > 0 ? poolY - POOL_GAP : 0,
    hasPools: true,
  };
}
