/**
 * bpmn-layout-regression.test.ts
 *
 * Regression tests for the lane-aware layered layout in bpmn-layout.ts.
 *
 * The suite asserts what a reader relies on, for every canonical example and
 * a set of harder cases, instead of pinning pixel positions:
 *
 *   - every flow runs on horizontal and vertical lines and never through a node
 *   - two unrelated flows never share a stretch of line
 *   - shapes do not overlap, lanes fill their pool and pools share one width
 *   - labels are wrapped, never truncated
 *   - the result is deterministic
 *
 * A small number of exact values guard the documented shape sizes.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { parse } from '../bpmn-parser';
import type { BpmnDb } from '../bpmn-db';
import { layoutGraph, wrapText, estimateTextWidth, CELL_METRICS, PIXEL_METRICS } from '../bpmn-layout';
import type { BpmnLayout, BpmnLayoutEdge, Point } from '../bpmn-layout';

const __dirname = dirname(fileURLToPath(import.meta.url));
const EXAMPLES = resolve(__dirname, '../../../examples');

function fixture(name: string): string {
  return readFileSync(resolve(EXAMPLES, name), 'utf-8');
}

const REWORK = `bpmn-beta
start s "Draft received"
task:user review "Review the draft against the style guide"
xor ok "Acceptable?"
task:user revise "Revise the draft"
task:script publish "Publish"
end done "Published"
note n1 "Editors follow the house style guide v4"
s --> review
review --> ok
ok --> publish: "yes"
ok --> revise: "no"
revise --> review
publish --> done
publish --> publish: "retry"
review --- n1`;

const COLLABORATION = `bpmn-beta
pool shop "Web Shop" {
  lane sales "Sales" {
    start s1 "Order placed"
    task:user t1 "Check order"
    xor g1 "In stock?"
    task:send t2 "Request stock"
    task:receive t3 "Receive stock notice"
    and j1 "Ready"
  }
  lane wh "Warehouse" {
    task:user t4 "Pick and pack"
    task:send t5 "Book carrier"
    end e1 "Shipped"
  }
  s1 --> t1
  t1 --> g1
  g1 --> j1: "yes"
  g1 --> t2: "no"
  t2 --> t3
  t3 --> j1
  j1 --> t4
  t4 --> t5
  t5 --> e1
}
pool supplier "Supplier" {
  task:receive u1 "Receive stock request"
  task:service u2 "Allocate stock"
  task:send u3 "Confirm allocation"
  u1 --> u2
  u2 --> u3
}
pool carrier "Carrier" {
  task:receive c1 "Receive booking"
  end c2 "Pickup scheduled"
  c1 --> c2
}
t2 ~~> u1
u3 ~~> t3
t5 ~~> c1`;

const CROSS_LANE_LOOPS = `bpmn-beta
pool p "Claims" {
  lane a "Adjuster" {
    start s "Claim filed"
    task:user t1 "Assess claim"
    xor g1 "Complete?"
    task:user t2 "Decide payout"
    end e "Closed"
  }
  lane b "Claimant" {
    task:user t3 "Provide missing documents"
    intermediate i1 "Documents sent"
  }
  lane c "Supervisor" {
    task:user t4 "Approve large payout"
    xor g2 "Approved?"
  }
  s --> t1
  t1 --> g1
  g1 --> t2: "yes"
  g1 --> t3: "no"
  t3 --> i1
  i1 --> t1
  t2 --> t4
  t4 --> g2
  g2 --> e: "yes"
  g2 --> t2: "rework"
}`;

const SKIPS = `bpmn-beta
start s "Start"
and f "Fork"
task a "Alpha"
task b "Beta"
task c "Gamma"
subprocess d "Delta subprocess with a long descriptive name"
or j "Join"
task z "Finish"
end e "End"
s --> f
f --> a
f --> b
f --> c
a --> d
d --> j
b --> j
c --> j
j --> z
s --> z
z --> e
a --> z`;

const TWO_WAY_MESSAGES = `bpmn-beta
accTitle: Vendor Onboarding - New Supplier Qualification
accDescr: Procurement, Legal, and the vendor coordinate to qualify and activate a new supplier.

pool procurement "Procurement" {
  lane proc_officer "Procurement Officer" {
    start s1 "Vendor Nominated"
    task:user t1 "Capture Requirements"
    task:user t2 "Send RFI to Vendor"
    task:user t3 "Score Vendor Response"
    task:user t7 "Issue Purchase Order"
    end e1 "Vendor Active"
  }
  lane proc_mgr "Procurement Manager" {
    task:user t6 "Review & Approve"
  }
  s1 --> t1
  t1 --> t2
  t2 --> t3
  t3 --> t6
  t7 --> e1
}

pool legal "Legal & Compliance" {
  task:user t4 "Verify Compliance"
  task:user t8 "Draft Supplier Agreement"
}

pool vendor "Vendor" {
  task:user t5 "Submit RFI Response"
  task:user t9 "Sign Agreement"
}

t1 ~~> t4
t2 ~~> t5
t5 ~~> t3
t4 ~~> t6
t6 ~~> t8
t8 ~~> t9
t9 ~~> t7`;

// Two handoffs that cross between the same pair of rows ask for opposite track orders.
const CROSSING_HANDOFFS = `bpmn-beta
task a "A"
task b "B"
task c "C"
task d "D"
a --> c
a --> d
b --> c`;

const LONG_FLOW_LABELS = `bpmn-beta
start s "Request received"
task a "Check"
xor g "Approved?"
task b "Pay"
task c "Return to the requester"
end e "Done"
s --> a
a --> g: "The request is approved only after the reviewer has checked all supporting documents and confirmed that the required budget is available"
g --> b: "Yes, and the amount is inside the limit that the reviewer may approve alone"
g --> c: "No, or the amount is above the limit and needs a second approval first"
b --> e
c --> a: "Resubmitted with the missing documents attached to the request"
a --> a: "Ask for one more document before deciding"`;

// Return flows from two rows of one column that meet in the channel between those rows.
const RETURNS_IN_ONE_CHANNEL = `bpmn-beta
task n1 "n1"
task n2 "n2"
task n3 "n3"
task n4 "n4"
task n5 "n5"
task n6 "n6"
task n8 "n8"
n1 --> n6
n2 --> n3
n3 --> n2
n3 --> n4
n4 --> n5
n5 --> n3
n5 --> n4
n5 --> n6
n6 --> n5
n8 --> n3`;

// A gateway that sends a branch down and receives the return, and a pair of gateways that exchange messages.
const GATEWAY_ROUND_TRIPS = `bpmn-beta
pool p0 "Front office" {
  start s "Start"
  and g0 "Split"
  and g1 "Again?"
  xor g4 "Ask"
  g0 --> g1
  g1 --> g0
  s --> g0
  g0 --> g4
}
pool p1 "Back office" {
  xor g5 "Answer"
  task t "Record"
  g5 --> t
}
g4 ~~> g5
g5 ~~> g4`;

// Two flows that cross inside one row channel between the same two columns.
const CROSSING_RETURNS = `bpmn-beta
xor n0 "Node 0"
start n1 "Node 1"
task n2 "Node 2"
task n3 "Node 3"
intermediate n4 "Node 4"
xor n5 "Node 5"
task:user n6 "Node 6"
n2 --> n0
n0 --> n4
n3 --> n5
n6 --> n4
n1 --> n4: "c4"
n5 --> n3: "c5"
n4 --> n1
n3 --> n0: "c7"
n1 --> n1
n3 --> n6
n0 --> n2`;

const CASES: [string, string][] = [
  ...readdirSync(EXAMPLES).filter(name => name.endsWith('.mmd')).sort().map(name => [name, fixture(name)] as [string, string]),
  ['rework loop with annotation', REWORK],
  ['three-pool collaboration', COLLABORATION],
  ['loops across lanes', CROSS_LANE_LOOPS],
  ['skip flows around a fork', SKIPS],
  ['messages in both directions on one task', TWO_WAY_MESSAGES],
  ['handoffs that cross each other', CROSSING_HANDOFFS],
  ['long wrapped flow labels', LONG_FLOW_LABELS],
  ['return flows that meet in one channel', RETURNS_IN_ONE_CHANNEL],
  ['gateways that send and receive through one corner', GATEWAY_ROUND_TRIPS],
  ['return flows that cross in one channel', CROSSING_RETURNS],
];

interface Box { id: string; left: number; right: number; top: number; bottom: number }

function boxes(layout: BpmnLayout): Box[] {
  return layout.nodes.map(node => ({
    id: node.id, left: node.x - node.width / 2, right: node.x + node.width / 2,
    top: node.y - node.height / 2, bottom: node.y + node.height / 2,
  }));
}

function segments(edge: BpmnLayoutEdge): [Point, Point][] {
  return edge.points.slice(1).map((point, i) => [edge.points[i], point]);
}

/** True when an axis-aligned segment passes through the inside of a box. */
function crosses([a, b]: [Point, Point], box: Box): boolean {
  const inset = 0.5;
  const left = Math.min(a.x, b.x), right = Math.max(a.x, b.x), top = Math.min(a.y, b.y), bottom = Math.max(a.y, b.y);
  return left < box.right - inset && right > box.left + inset && top < box.bottom - inset && bottom > box.top + inset;
}

/** Length two segments share along one line. */
function sharedLength([a, b]: [Point, Point], [c, d]: [Point, Point]): number {
  const horizontal = a.y === b.y && c.y === d.y && a.y === c.y;
  const vertical = a.x === b.x && c.x === d.x && a.x === c.x;
  if (!horizontal && !vertical) return 0;
  const pick = (p: Point) => (horizontal ? p.x : p.y);
  const lo = Math.max(Math.min(pick(a), pick(b)), Math.min(pick(c), pick(d)));
  const hi = Math.min(Math.max(pick(a), pick(b)), Math.max(pick(c), pick(d)));
  return Math.max(0, hi - lo);
}

function routed(db: BpmnDb, layout: BpmnLayout) {
  const kinds = new Map(db.getFlows().map(flow => [flow.id, flow.kind]));
  return layout.edges.filter(edge => kinds.get(edge.id) !== 'association' && edge.from !== edge.to);
}

describe.each(CASES)('layoutGraph invariants: %s', (_name, source) => {
  const db = parse(source);
  const layout = layoutGraph(db);

  it('lays out every node and every flow exactly once', () => {
    expect(layout.nodes.map(node => node.id).sort()).toEqual(db.getNodes().map(node => node.id).sort());
    expect(layout.edges.map(edge => edge.id)).toEqual(db.getFlows().map(flow => flow.id));
  });

  it('is deterministic', () => {
    expect(layoutGraph(parse(source))).toEqual(layout);
  });

  it('keeps every coordinate finite and inside the drawing', () => {
    for (const box of boxes(layout)) {
      for (const value of [box.left, box.right, box.top, box.bottom]) expect(Number.isFinite(value)).toBe(true);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(layout.width);
      expect(box.bottom).toBeLessThanOrEqual(layout.height);
    }
    for (const edge of layout.edges) {
      for (const point of edge.points) {
        expect(point.x).toBeGreaterThanOrEqual(0);
        expect(point.y).toBeGreaterThanOrEqual(0);
        expect(point.x).toBeLessThanOrEqual(layout.width);
        expect(point.y).toBeLessThanOrEqual(layout.height);
      }
    }
  });

  it('routes every sequence and message flow on horizontal and vertical lines', () => {
    for (const edge of routed(db, layout)) {
      expect(edge.points.length).toBeGreaterThanOrEqual(2);
      for (const [a, b] of segments(edge)) expect(a.x === b.x || a.y === b.y, `${edge.id} ${edge.from} -> ${edge.to}`).toBe(true);
    }
  });

  it('never routes a flow through a node', () => {
    const all = boxes(layout);
    for (const edge of routed(db, layout)) {
      for (const segment of segments(edge)) {
        for (const box of all) {
          if (box.id === edge.from || box.id === edge.to) continue;
          expect(crosses(segment, box), `${edge.from} -> ${edge.to} crosses ${box.id}`).toBe(false);
        }
      }
    }
  });

  it('never lets two unrelated flows share a stretch of line', () => {
    const edges = routed(db, layout);
    for (let i = 0; i < edges.length; i++) {
      for (let j = i + 1; j < edges.length; j++) {
        const a = edges[i], b = edges[j];
        // Flows that fork from one source or join into one target may run together.
        if (a.from === b.from || a.to === b.to) continue;
        for (const s of segments(a)) for (const t of segments(b)) {
          expect(sharedLength(s, t), `${a.from} -> ${a.to} overlaps ${b.from} -> ${b.to}`).toBeLessThanOrEqual(0.01);
        }
      }
    }
  });

  it('keeps shapes apart', () => {
    const all = boxes(layout);
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i], b = all[j];
        const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
        expect(apart, `${a.id} overlaps ${b.id}`).toBe(true);
      }
    }
  });

  it('wraps labels without dropping or truncating words', () => {
    const squash = (text: string | undefined) => (text ?? '').replace(/\s+/g, '');
    for (const node of db.getNodes()) {
      const box = layout.nodes.find(candidate => candidate.id === node.id)!;
      expect(squash(box.label.lines.join(''))).toBe(squash(node.label));
      expect(box.label.lines.join(' ')).not.toContain('\u2026');
    }
    for (const flow of db.getFlows()) {
      if (!flow.label) continue;
      const edge = layout.edges.find(candidate => candidate.id === flow.id)!;
      expect(squash(edge.label?.lines.join('')), `label of ${flow.source} -> ${flow.target}`).toBe(squash(flow.label));
    }
  });

  it('keeps every label inside the drawing', () => {
    const blocks = [
      ...layout.nodes.map(node => ({ block: node.label, size: 12 })),
      ...layout.edges.flatMap(edge => edge.label ? [{ block: edge.label, size: 11 }] : []),
    ];
    for (const { block, size } of blocks) {
      if (block.lines.length === 0) continue;
      const half = (block.lines.length * block.lineHeight) / 2;
      expect(block.y - half, block.lines.join(' ')).toBeGreaterThanOrEqual(0);
      expect(block.y + half, block.lines.join(' ')).toBeLessThanOrEqual(layout.height);
      const width = Math.max(...block.lines.map(line => estimateTextWidth(line, size)));
      const left = block.anchor === 'start' ? block.x : block.anchor === 'end' ? block.x - width : block.x - width / 2;
      expect(left, block.lines.join(' ')).toBeGreaterThanOrEqual(0);
      expect(left + width, block.lines.join(' ')).toBeLessThanOrEqual(layout.width);
    }
  });

  it('gives all pools one width and fills each pool with its lanes', () => {
    expect(layout.hasPools).toBe(db.getPools().length > 0);
    expect(new Set(layout.pools.map(pool => `${pool.x}:${pool.width}`)).size).toBeLessThanOrEqual(1);
    for (const pool of layout.pools) {
      const lanes = layout.lanes.filter(lane => lane.poolId === pool.id).sort((a, b) => a.y - b.y);
      if (lanes.length === 0) continue;
      expect(lanes[0].y).toBe(pool.y);
      expect(lanes.reduce((sum, lane) => sum + lane.height, 0)).toBeCloseTo(pool.height, 6);
      for (let i = 0; i < lanes.length; i++) {
        expect(lanes[i].x).toBe(pool.x + pool.headerWidth);
        expect(lanes[i].x + lanes[i].width).toBeCloseTo(pool.x + pool.width, 6);
        if (i > 0) expect(lanes[i].y).toBeCloseTo(lanes[i - 1].y + lanes[i - 1].height, 6);
      }
    }
  });

  it('keeps every node inside its own lane or pool', () => {
    for (const node of db.getNodes()) {
      const band = layout.lanes.find(lane => lane.poolId === node.poolId && lane.id === node.laneId)
        ?? layout.pools.find(pool => pool.id === node.poolId && !layout.lanes.some(lane => lane.poolId === pool.id));
      if (!band) continue;
      const box = boxes(layout).find(candidate => candidate.id === node.id)!;
      expect(box.top).toBeGreaterThan(band.y);
      expect(box.bottom).toBeLessThan(band.y + band.height);
      expect(box.left).toBeGreaterThan(band.x + band.headerWidth);
      expect(box.right).toBeLessThan(band.x + band.width);
    }
  });
});

// ---------------------------------------------------------------------------
// Seeded random diagrams: flat, with lanes, with several pools, with return
// flows, self loops and messages. The generator is deterministic, so a failure
// names a seed that reproduces it.
// ---------------------------------------------------------------------------
function randomDiagram(seed: number): string {
  let state = seed;
  const next = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  const pick = (n: number) => Math.floor(next() * n);
  const count = 3 + pick(seed % 3 === 0 ? 16 : 8);
  const kinds = ['task', 'task', 'task:user', 'xor', 'and', 'start', 'end', 'intermediate'];
  const lanes = next() < 0.5 ? 0 : 1 + pick(3);
  const pools = lanes ? 1 + pick(2) : 0;
  const groups: string[][] = Array.from({ length: Math.max(1, pools * Math.max(1, lanes)) }, () => []);
  for (let i = 0; i < count; i++) groups[pick(groups.length)].push(`${kinds[pick(kinds.length)]} n${i} "Node ${i}"`);
  const lines = ['bpmn-beta'];
  let group = 0;
  if (!pools) lines.push(...groups[0]);
  for (let p = 0; p < pools; p++) {
    lines.push(`pool p${p} "Pool ${p}" {`);
    for (let l = 0; l < lanes; l++) lines.push(`lane l${p}_${l} "Lane ${l}" {`, ...groups[group++], '}');
    lines.push('}');
  }
  const seen = new Set<string>();
  const messages: string[] = [];
  const flows = count - 1 + pick(count);
  for (let i = 0; i < flows; i++) {
    const a = pick(count), b = pick(count);
    if (seen.has(`${a}:${b}`)) continue;
    seen.add(`${a}:${b}`);
    const roll = next();
    if (roll < 0.12 && pools > 1) messages.push(`n${a} ~~> n${b}`);
    else lines.push(roll < 0.3 ? `n${a} --> n${b}: "c${i}"` : `n${a} --> n${b}`);
  }
  return [...lines, ...messages].join('\n');
}

describe('layoutGraph: seeded random diagrams', () => {
  it('keeps 400 random diagrams orthogonal, clear of nodes and free of shared lines', () => {
    const failures: string[] = [];
    for (let seed = 1; seed <= 400; seed++) {
      const db = parse(randomDiagram(seed));
      const layout = layoutGraph(db);
      const all = boxes(layout);
      const edges = routed(db, layout);
      const problems = new Set<string>();
      if (/NaN|null/.test(JSON.stringify(layout))) problems.add('not a number');
      for (const edge of edges) {
        for (const segment of segments(edge)) {
          if (segment[0].x !== segment[1].x && segment[0].y !== segment[1].y) problems.add('diagonal');
          if (all.some(box => box.id !== edge.from && box.id !== edge.to && crosses(segment, box))) problems.add('through a node');
        }
      }
      for (let i = 0; i < edges.length; i++) {
        for (let j = i + 1; j < edges.length; j++) {
          const a = edges[i], b = edges[j];
          if (a.from === b.from || a.to === b.to) continue;
          if (segments(a).some(s => segments(b).some(t => sharedLength(s, t) > 0.01))) problems.add('shared line');
        }
      }
      if (problems.size) failures.push(`seed ${seed}: ${[...problems].join(', ')}`);
    }
    expect(failures).toEqual([]);
  });
});

describe('layoutGraph: reading direction', () => {
  it.each(['01-linear-process.mmd', '02-gateway-decision.mmd', '04-multi-event.mmd', '07-employee-onboarding.mmd', '09-quote-to-order.mmd'])(
    'moves every sequence flow of %s to the right', name => {
      const db = parse(fixture(name));
      const layout = layoutGraph(db);
      const x = new Map(layout.nodes.map(node => [node.id, node.x]));
      for (const flow of db.getFlows()) expect(x.get(flow.target)!, `${flow.source} -> ${flow.target}`).toBeGreaterThan(x.get(flow.source)!);
    });

  it('aligns columns across lanes, so a handoff never points backward', () => {
    const db = parse(fixture('08-purchase-order-approval.mmd'));
    const layout = layoutGraph(db);
    const at = (id: string) => layout.nodes.find(node => node.id === id)!;
    expect(at('t1').x).toBeLessThan(at('t2').x);
    expect(at('t2').x).toBeLessThan(at('g1').x);
    // Both branches of the decision sit in the same column, one lane apart.
    expect(at('t3').x).toBe(at('t4').x);
    expect(at('t3').y).not.toBe(at('t4').y);
  });

  it('keeps a message receiver at or after its sender and draws the message straight down when it can', () => {
    const db = parse(fixture('06-cross-pool-collaboration.mmd'));
    const layout = layoutGraph(db);
    const at = (id: string) => layout.nodes.find(node => node.id === id)!;
    expect(at('t3').x).toBe(at('t2').x);
    expect(at('t7').x).toBeGreaterThanOrEqual(at('t5').x);
    const message = layout.edges.find(edge => edge.from === 't2' && edge.to === 't3')!;
    expect(message.kind).toBe('message');
    expect(message.points).toHaveLength(2);
    expect(message.points[0].x).toBe(message.points[1].x);
  });

  it('continues the longest branch straight and steps shorter branches down', () => {
    const layout = layoutGraph(parse(fixture('02-gateway-decision.mmd')));
    const at = (id: string) => layout.nodes.find(node => node.id === id)!;
    expect(at('t2').y).toBe(at('g1').y);
    expect(at('t3').y).toBeGreaterThan(at('g1').y);
    // The lower branch leaves the gateway through its bottom corner.
    const lower = layout.edges.find(edge => edge.from === 'g1' && edge.to === 't3')!;
    expect(lower.points[0]).toEqual({ x: at('g1').x, y: at('g1').y + at('g1').height / 2 });
  });
});

describe('layoutGraph: shape sizes', () => {
  const db = parse(`bpmn-beta
start s1 "Start"
task t1 "Review"
xor g1 "OK?"
subprocess p1 "Fulfil"
note n1 "See SLA policy"
end e1 "Done"
s1 --> t1
t1 --> g1
g1 --> p1
p1 --> e1
t1 --- n1`);
  const layout = layoutGraph(db);
  const at = (id: string) => layout.nodes.find(node => node.id === id)!;

  it('uses the documented default sizes', () => {
    expect(at('s1')).toMatchObject({ width: PIXEL_METRICS.eventSize, height: PIXEL_METRICS.eventSize });
    expect(at('g1')).toMatchObject({ width: PIXEL_METRICS.gatewaySize, height: PIXEL_METRICS.gatewaySize });
    expect(at('t1')).toMatchObject({ width: 132, height: 64 });
    expect(at('p1')).toMatchObject({ width: 132, height: 64 });
    expect(at('n1')).toMatchObject({ width: 132, height: 44 });
  });

  it('grows a task to fit its wrapped label', () => {
    const tall = layoutGraph(parse(`bpmn-beta
task:user t1 "Gather customer requirements and confirm product specifications with the account team"`)).nodes[0];
    expect(tall.label.lines.length).toBeGreaterThan(3);
    expect(tall.height).toBeGreaterThan(64);
    expect(tall.height).toBeGreaterThanOrEqual(tall.label.lines.length * tall.label.lineHeight);
  });

  it('places an annotation in the column of the element it describes', () => {
    expect(at('n1').x).toBe(at('t1').x);
    expect(at('n1').y).not.toBe(at('t1').y);
  });

  it('labels events below and gateways above their shape by default', () => {
    expect(at('s1').label.y).toBeGreaterThan(at('s1').y);
    expect(at('g1').label.y).toBeLessThan(at('g1').y);
  });
});

describe('layoutGraph: edge cases', () => {
  it('returns a valid layout for an empty diagram', () => {
    const layout = layoutGraph(parse('bpmn-beta\n'));
    expect(layout.nodes).toHaveLength(0);
    expect(layout.edges).toHaveLength(0);
    expect(layout.hasPools).toBe(false);
    expect(layout.width).toBeGreaterThan(0);
    expect(layout.height).toBeGreaterThan(0);
  });

  it('returns a valid layout for a single-node diagram', () => {
    const layout = layoutGraph(parse('bpmn-beta\nstart s1 "Start"\n'));
    expect(layout.nodes).toHaveLength(1);
    expect(layout.nodes[0].id).toBe('s1');
    expect(layout.nodes[0].x).toBeGreaterThan(0);
  });

  it('ignores flows whose endpoints do not exist', () => {
    const layout = layoutGraph(parse('bpmn-beta\ntask t1 "Only"\nt1 --> missing\nghost --> t1'));
    expect(layout.nodes).toHaveLength(1);
    expect(layout.edges).toHaveLength(0);
  });

  it('keeps empty lanes and nodes declared outside every pool', () => {
    const db = parse(`bpmn-beta
pool p "Pool" {
  lane a "Busy" {
    task t1 "Work"
  }
  lane b "Idle" {
  }
}
task t2 "Outside"
t1 --> t2`);
    const layout = layoutGraph(db);
    expect(layout.lanes).toHaveLength(2);
    expect(layout.lanes[1].height).toBeGreaterThan(0);
    const outside = layout.nodes.find(node => node.id === 't2')!;
    expect(outside.y).toBeGreaterThan(layout.pools[0].y + layout.pools[0].height);
  });

  it('routes a rework loop back under the row with its label on the return leg', () => {
    const db = parse(REWORK);
    const layout = layoutGraph(db);
    const at = (id: string) => layout.nodes.find(node => node.id === id)!;
    expect(at('s').x).toBeLessThan(at('review').x);
    expect(at('review').x).toBeLessThan(at('ok').x);
    const back = layout.edges.find(edge => edge.from === 'revise' && edge.to === 'review')!;
    // The return enters the review task from below.
    expect(back.points[back.points.length - 1]).toEqual({ x: at('review').x, y: at('review').y + at('review').height / 2 });
    const loop = layout.edges.find(edge => edge.from === 'publish' && edge.to === 'publish')!;
    expect(loop.points.length).toBe(4);
    expect(loop.label?.lines).toEqual(['retry']);
    expect(Math.min(...loop.points.map(point => point.y))).toBeLessThan(at('publish').y - at('publish').height / 2);
  });

  it('separates a message that arrives at a task from one that leaves through the same edge', () => {
    const db = parse(TWO_WAY_MESSAGES);
    const layout = layoutGraph(db);
    const review = layout.nodes.find(node => node.id === 't6')!;
    const arriving = layout.edges.find(edge => edge.from === 't4' && edge.to === 't6')!;
    const leaving = layout.edges.find(edge => edge.from === 't6' && edge.to === 't8')!;
    const bottom = review.y + review.height / 2;
    const into = arriving.points[arriving.points.length - 1], out = leaving.points[0];
    expect(into.y).toBe(bottom);
    expect(out.y).toBe(bottom);
    expect(into.x).toBeLessThan(review.x);
    expect(out.x).toBeGreaterThan(review.x);
  });

  it('lets two handoffs that cross each other cross once instead of running together', () => {
    const layout = layoutGraph(parse(CROSSING_HANDOFFS));
    const down = layout.edges.find(edge => edge.from === 'a' && edge.to === 'd')!;
    const up = layout.edges.find(edge => edge.from === 'b' && edge.to === 'c')!;
    // One of the two steps through the channel between the rows, so it turns three or four times.
    expect(Math.max(down.points.length, up.points.length)).toBeGreaterThan(4);
    const at = (id: string) => layout.nodes.find(node => node.id === id)!;
    expect(down.points[down.points.length - 1]).toEqual({ x: at('d').x - at('d').width / 2, y: at('d').y });
    expect(up.points[up.points.length - 1]).toEqual({ x: at('c').x - at('c').width / 2, y: at('c').y });
  });

  it('reserves room above a row for a flow label that wraps to several lines', () => {
    const layout = layoutGraph(parse(`bpmn-beta
task a "A"
task b "B"
a --> b: "The request is approved only after the reviewer has checked all supporting documents and confirmed that the required budget is available"`));
    const label = layout.edges[0].label!;
    expect(label.lines.length).toBeGreaterThan(3);
    expect(label.y - (label.lines.length * label.lineHeight) / 2).toBeGreaterThanOrEqual(0);
    // The label ends above the line it describes.
    expect(label.y + (label.lines.length * label.lineHeight) / 2).toBeLessThanOrEqual(layout.edges[0].points[0].y);
  });

  it('runs opposite messages between two shapes as two parallel lines', () => {
    const layout = layoutGraph(parse(`bpmn-beta
pool p0 "Front office" {
  xor g4 "Ask"
}
pool p1 "Back office" {
  xor g5 "Answer"
}
g4 ~~> g5
g5 ~~> g4`));
    const ask = layout.edges.find(edge => edge.from === 'g4' && edge.to === 'g5')!;
    const answer = layout.edges.find(edge => edge.from === 'g5' && edge.to === 'g4')!;
    expect(ask.points).toHaveLength(2);
    expect(answer.points).toHaveLength(2);
    // The message that travels down runs right of center, the one that travels up left of it.
    expect(ask.points[0].x).toBe(ask.points[1].x);
    expect(answer.points[0].x).toBe(answer.points[1].x);
    expect(ask.points[0].x).toBeGreaterThan(answer.points[0].x);
  });

  it('sends a gateway branch out through the side when the corner below receives a return', () => {
    const layout = layoutGraph(parse(`bpmn-beta
and g0 "Split"
and g1 "Join"
task t "Work"
g0 --> t
g0 --> g1
g1 --> g0`));
    const gateway = layout.nodes.find(node => node.id === 'g0')!;
    const leaving = layout.edges.filter(edge => edge.from === 'g0');
    for (const edge of leaving) expect(edge.points[0]).toEqual({ x: gateway.x + gateway.width / 2, y: gateway.y });
  });

  it('tolerates a diagram that is one cycle with no entry', () => {
    const db = parse('bpmn-beta\ntask a "A"\ntask b "B"\ntask c "C"\na --> b\nb --> c\nc --> a');
    const layout = layoutGraph(db);
    expect(layout.edges).toHaveLength(3);
    expect(JSON.stringify(layout)).not.toMatch(/NaN|Infinity|null/);
  });

  it('stays fast on a long process with many return flows', () => {
    const lines = ['bpmn-beta', 'start n0 "Start"'];
    for (let i = 1; i < 1500; i++) lines.push(`task n${i} "Task number ${i}"`);
    for (let i = 1; i < 1500; i++) lines.push(`n${i - 1} --> n${i}`);
    for (let i = 0; i < 200; i++) lines.push(`n${i * 7 + 5} --> n${i * 3}`);
    const db = parse(lines.join('\n'));
    const started = performance.now();
    const layout = layoutGraph(db);
    expect(layout.nodes).toHaveLength(1500);
    expect(performance.now() - started).toBeLessThan(5000);
  });
});

describe('layoutGraph: character-cell metrics', () => {
  it.each(CASES)('puts every coordinate of %s on a whole cell', (_name, source) => {
    const db = parse(source);
    const layout = layoutGraph(db, CELL_METRICS);
    const whole = (value: number) => expect(Number.isInteger(value), String(value)).toBe(true);
    for (const node of layout.nodes) { whole(node.x); whole(node.y); whole(node.width / 2); whole(node.height / 2); }
    const kinds = new Map(db.getFlows().map(flow => [flow.id, flow.kind]));
    for (const edge of layout.edges) {
      if (kinds.get(edge.id) === 'association') continue;
      for (const point of edge.points) { whole(point.x); whole(point.y); }
    }
    for (const band of [...layout.pools, ...layout.lanes]) { whole(band.x); whole(band.y); whole(band.width); whole(band.height); }
  });
});

describe('wrapText', () => {
  const measure = (text: string) => estimateTextWidth(text, 12);

  it('keeps short text on one line and wraps at word boundaries', () => {
    expect(wrapText('Review', 100, measure)).toEqual(['Review']);
    const lines = wrapText('Gather customer requirements and confirm product specifications', 110, measure);
    expect(lines.length).toBeGreaterThan(2);
    expect(lines.join(' ')).toBe('Gather customer requirements and confirm product specifications');
    for (const line of lines) expect(measure(line)).toBeLessThanOrEqual(110);
  });

  it('splits a word that is wider than the line', () => {
    const lines = wrapText('Supercalifragilisticexpialidocious', 60, measure);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join('')).toBe('Supercalifragilisticexpialidocious');
  });

  it('returns no lines for empty text', () => {
    expect(wrapText('', 100, measure)).toEqual([]);
    expect(wrapText(undefined, 100, measure)).toEqual([]);
  });
});
