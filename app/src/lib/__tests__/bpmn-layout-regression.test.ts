/**
 * bpmn-layout-regression.test.ts
 *
 * Layout regression tests for bpmn-layout.ts (TD-006).
 *
 * These tests call layoutGraph() on real corpus fixtures and assert specific
 * node positions and pool/lane dimensions. The goal is to detect layout engine
 * regressions without pinning so tightly that intentional improvements always
 * fail.
 *
 * Design choices:
 *   - Assert positions and sizes derived from the layout algorithm constants
 *     (NODE_W=120, PAD_X=80, NODE_H=60, PAD_Y=50) so failures point clearly
 *     to a constant change.
 *   - Assert structural properties (node count, pool count, lane count) so
 *     any corpus file edit that adds/removes elements fails visibly.
 *   - For pool/lane layouts, assert dimensional constraints (min lane height,
 *     pool width ≥ content) rather than exact positions, since exact values
 *     depend on which nodes fall in which lane.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { parse } from '../bpmn-parser';
import { layoutGraph } from '../bpmn-layout';

const __dirname = dirname(fileURLToPath(import.meta.url));

function fixture(name: string): string {
  return readFileSync(resolve(__dirname, '../../../examples', name), 'utf-8');
}

// ---------------------------------------------------------------------------
// Flat layout: 01-linear-process.mmd
// Nodes: start s1, task:user t1, end e1
// Flows: s1 → t1 → e1  (linear chain, each node at a unique level)
// ---------------------------------------------------------------------------
describe('layoutGraph — flat: 01-linear-process', () => {
  const db = parse(fixture('01-linear-process.mmd'));
  const layout = layoutGraph(db);

  it('is a flat layout (no pools)', () => {
    expect(layout.hasPools).toBe(false);
    expect(layout.pools).toHaveLength(0);
    expect(layout.lanes).toHaveLength(0);
  });

  it('produces one layout node per db node', () => {
    expect(layout.nodes).toHaveLength(db.getNodes().length);
    expect(layout.nodes).toHaveLength(3);
  });

  it('produces one layout edge per db flow', () => {
    expect(layout.edges).toHaveLength(db.getFlows().length);
    expect(layout.edges).toHaveLength(2);
  });

  it('assigns each node to a unique x column (left-to-right order)', () => {
    const s1 = layout.nodes.find(n => n.id === 's1')!;
    const t1 = layout.nodes.find(n => n.id === 't1')!;
    const e1 = layout.nodes.find(n => n.id === 'e1')!;

    expect(s1).toBeDefined();
    expect(t1).toBeDefined();
    expect(e1).toBeDefined();

    // Each node should be in a strictly increasing x column
    expect(s1.x).toBeLessThan(t1.x);
    expect(t1.x).toBeLessThan(e1.x);
  });

  it('x positions match the layout formula (level * 200 + 110)', () => {
    // Formula: cx = level * (NODE_W + PAD_X) + NODE_W/2 + 50
    //                     = level * 200 + 60 + 50 = level * 200 + 110
    const s1 = layout.nodes.find(n => n.id === 's1')!;
    const t1 = layout.nodes.find(n => n.id === 't1')!;
    const e1 = layout.nodes.find(n => n.id === 'e1')!;

    expect(s1.x).toBe(110); // level 0: 0*200+110 = 110
    expect(t1.x).toBe(310); // level 1: 1*200+110 = 310
    expect(e1.x).toBe(510); // level 2: 2*200+110 = 510
  });

  it('assigns correct dimensions by node kind', () => {
    const s1 = layout.nodes.find(n => n.id === 's1')!; // event
    const t1 = layout.nodes.find(n => n.id === 't1')!; // task
    const e1 = layout.nodes.find(n => n.id === 'e1')!; // event

    // Events: 40×40; Tasks: 120×60; Gateways: 50×50
    expect(s1.width).toBe(40);
    expect(s1.height).toBe(40);
    expect(t1.width).toBe(120);
    expect(t1.height).toBe(60);
    expect(e1.width).toBe(40);
    expect(e1.height).toBe(40);
  });

  it('layout width is at least the rightmost node x + margin', () => {
    const maxX = Math.max(...layout.nodes.map(n => n.x));
    expect(layout.width).toBeGreaterThan(maxX);
  });
});

describe('layoutGraph — annotation nodes', () => {
  it('allocates compact dimensions for note shapes', () => {
    const db = parse(`bpmn-beta
start s1 "Start"
note n1 "See SLA policy"
end e1 "Done"
s1 --> e1
s1 --- n1`);
    const note = layoutGraph(db).nodes.find(n => n.id === 'n1');

    expect(note).toMatchObject({ width: 100, height: 60 });
  });
});

// ---------------------------------------------------------------------------
// Flat layout: 02-gateway-decision.mmd
// ---------------------------------------------------------------------------
describe('layoutGraph — flat with gateway: 02-gateway-decision', () => {
  const db = parse(fixture('02-gateway-decision.mmd'));
  const layout = layoutGraph(db);

  it('is a flat layout', () => {
    expect(layout.hasPools).toBe(false);
  });

  it('assigns gateway nodes 50×50 dimensions', () => {
    const gateways = layout.nodes.filter(n => {
      const dbNode = db.getNodes().find(d => d.id === n.id);
      return dbNode?.kind === 'gateway';
    });
    expect(gateways.length).toBeGreaterThanOrEqual(1);
    for (const g of gateways) {
      expect(g.width).toBe(50);
      expect(g.height).toBe(50);
    }
  });
});

// ---------------------------------------------------------------------------
// Pool/lane layout: 08-purchase-order-approval.mmd
// Pools: 1 (po_process), Lanes: 3 (requester, manager, procurement)
// ---------------------------------------------------------------------------
describe('layoutGraph — pool/lane: 08-purchase-order-approval', () => {
  const db = parse(fixture('08-purchase-order-approval.mmd'));
  const layout = layoutGraph(db);

  it('is a pool layout', () => {
    expect(layout.hasPools).toBe(true);
  });

  it('produces exactly 1 pool and 3 lanes', () => {
    expect(layout.pools).toHaveLength(1);
    expect(layout.lanes).toHaveLength(3);
  });

  it('produces a layout node for every db node', () => {
    expect(layout.nodes).toHaveLength(db.getNodes().length);
  });

  it('pool x starts at 0', () => {
    expect(layout.pools[0].x).toBe(0);
    expect(layout.pools[0].y).toBe(0);
  });

  it('pool header width is a positive value (POOL_HEADER_W = 30)', () => {
    expect(layout.pools[0].headerWidth).toBe(30);
  });

  it('pool height equals the sum of its lane heights', () => {
    const pool = layout.pools[0];
    const totalLaneH = layout.lanes.reduce((sum, l) => sum + l.height, 0);
    expect(pool.height).toBe(totalLaneH);
  });

  it('each lane has a minimum height (MIN_LANE_H = 100)', () => {
    for (const lane of layout.lanes) {
      expect(lane.height).toBeGreaterThanOrEqual(100);
    }
  });

  it('each lane header width is 80 (LANE_HEADER_W)', () => {
    for (const lane of layout.lanes) {
      expect(lane.headerWidth).toBe(80);
    }
  });

  it('lanes are vertically stacked within the pool (no overlap)', () => {
    const sorted = [...layout.lanes].sort((a, b) => a.y - b.y);
    for (let i = 0; i < sorted.length - 1; i++) {
      const bottom = sorted[i].y + sorted[i].height;
      expect(bottom).toBe(sorted[i + 1].y);
    }
  });

  it('all nodes are within their pool x/width bounds', () => {
    const pool = layout.pools[0];
    for (const node of layout.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(pool.x);
      expect(node.x).toBeLessThanOrEqual(pool.x + pool.width);
    }
  });

  it('all edges connect nodes that exist in the layout', () => {
    const nodeIds = new Set(layout.nodes.map(n => n.id));
    for (const edge of layout.edges) {
      expect(nodeIds.has(edge.from)).toBe(true);
      expect(nodeIds.has(edge.to)).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// Edge cases
// ---------------------------------------------------------------------------
describe('layoutGraph — edge cases', () => {
  it('returns a valid layout for an empty diagram', () => {
    const db = parse('bpmn-beta\n');
    const layout = layoutGraph(db);
    expect(layout.nodes).toHaveLength(0);
    expect(layout.edges).toHaveLength(0);
    expect(layout.hasPools).toBe(false);
  });

  it('returns a valid layout for a single-node diagram', () => {
    const db = parse('bpmn-beta\nstart s1 "Start"\n');
    const layout = layoutGraph(db);
    expect(layout.nodes).toHaveLength(1);
    expect(layout.nodes[0].id).toBe('s1');
    expect(layout.nodes[0].x).toBe(110); // single node at level 0
  });
});

describe('layoutGraph with rework loops', () => {
  it('ranks the forward path and routes the labeled return above it', () => {
    const db = parse(`bpmn-beta
xor decision "Approved?"
task:user review "Review"
start request "Received"
end approved "Approved"
decision --> review: "Revise"
decision --> approved: "Approve"
request --> review
review --> decision`);

    const layout = layoutGraph(db);
    expect(layoutGraph(db)).toEqual(layout);
    expect(layout.nodes.map(({ id, x }) => [id, x])).toEqual([
      ['request', 110],
      ['review', 310],
      ['decision', 510],
      ['approved', 710],
    ]);
    expect(layout.edges).toHaveLength(4);
    const [feedback, , , forward] = layout.edges;
    expect(feedback).toMatchObject({ from: 'decision', to: 'review' });
    expect(feedback.points).toHaveLength(4);
    expect(feedback.points[1].y).toBeLessThan(-30);
    expect(forward.points).toHaveLength(2);

    const stacked = layoutGraph(parse(`bpmn-beta
start s "Received"
task d "Log request"
task a "Review"
task b "Revise"
s --> d
s --> a
a --> b
b --> a`));
    const obstacle = stacked.nodes.find(node => node.id === 'd')!;
    const returnPath = stacked.edges.find(edge => edge.from === 'b' && edge.to === 'a')!.points;
    expect(returnPath).toHaveLength(8);
    expect(returnPath[3].y).toBe(returnPath[4].y);
    for (let index = 1; index < returnPath.length; index++) {
      const start = returnPath[index - 1];
      const end = returnPath[index];
      const crossesObstacle =
        Math.min(start.x, end.x) < obstacle.x + obstacle.width / 2 &&
        Math.max(start.x, end.x) > obstacle.x - obstacle.width / 2 &&
        Math.min(start.y, end.y) < obstacle.y + obstacle.height / 2 &&
        Math.max(start.y, end.y) > obstacle.y - obstacle.height / 2;
      expect(crossesObstacle).toBe(false);
    }
  });

  it('keeps a lane cycle without an entry and its self loop inside the lane', () => {
    const layout = layoutGraph(parse(`bpmn-beta
pool p "Process" {
  lane l "Review" {
    task check "Check"
    task retry "Retry"
    check --> retry
    retry --> check
    retry ==> retry
  }
}`));
    expect(layout.nodes[0].x).toBeLessThan(layout.nodes[1].x);
    const [, feedback, self] = layout.edges;
    expect(feedback.points).toHaveLength(4);
    expect(self.points).toHaveLength(4);
    expect(self.points[0]).not.toEqual(self.points[3]);
    const [lane] = layout.lanes;
    for (const { x, y } of [...feedback.points, ...self.points]) {
      expect(x).toBeGreaterThan(lane.x + lane.headerWidth);
      expect(x).toBeLessThan(lane.x + lane.width);
      expect(y).toBeGreaterThan(lane.y);
      expect(y).toBeLessThan(lane.y + lane.height);
    }
  });

  it('uses valid node identifiers as data and ignores flows with missing endpoints', () => {
    const layout = layoutGraph(parse(`bpmn-beta
start __proto__ "Start"
task constructor "Review"
end toString "End"
__proto__ --> constructor
constructor --> toString
constructor --> valueOf`));
    expect(layout.nodes.map(({ id, x }) => [id, x])).toEqual([
      ['__proto__', 110],
      ['constructor', 310],
      ['toString', 510],
    ]);
    expect(layout.edges).toHaveLength(2);
    expect(layout.edges.every(({ points }) => points.every(({ x, y }) =>
      Number.isFinite(x) && Number.isFinite(y),
    ))).toBe(true);
  });
});
