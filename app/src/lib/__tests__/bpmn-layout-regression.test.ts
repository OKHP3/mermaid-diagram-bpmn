/**
 * bpmn-layout-regression.test.ts
 *
 * Layout regression tests for bpmn-layout.ts (TD-006).
 *
 * These tests call layoutGraph() on known sources and assert the decisions a
 * reader relies on: order in time, sizes by kind, lanes that stack, and where a
 * return path goes. `bpmn-layout-invariants.test.ts` covers what must hold for
 * every diagram. Exact coordinates are left to the snapshots.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { parse } from '../bpmn-parser';
import { layoutGraph } from '../bpmn-layout';
import { buildScene } from '../bpmn-scene';
import { inspect } from './support/layout-checks';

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

  it('keeps the steps of one path on one row, with a straight connector between them', () => {
    expect(new Set(layout.nodes.map(n => n.y)).size).toBe(1);
    for (const edge of layout.edges) expect(edge.points).toHaveLength(2);
  });

  it('assigns correct dimensions by node kind', () => {
    const size = (id: string) => {
      const { width, height } = layout.nodes.find(n => n.id === id)!;
      return { width, height };
    };
    expect(size('s1')).toEqual({ width: 36, height: 36 });
    expect(size('t1')).toEqual({ width: 132, height: 64 });
    expect(size('e1')).toEqual(size('s1'));
  });

  it('layout width is at least the rightmost node x + margin', () => {
    const maxX = Math.max(...layout.nodes.map(n => n.x));
    expect(layout.width).toBeGreaterThan(maxX);
  });
});

describe('layoutGraph — labels', () => {
  it('fits a note to its text and puts it beside what it annotates', () => {
    const layout = layoutGraph(parse(`process-map
start s1 "Start"
note n1 "See SLA policy"
end e1 "Done"
s1 --> e1
s1 --- n1`));
    const note = layout.nodes.find(n => n.id === 'n1')!;
    const start = layout.nodes.find(n => n.id === 's1')!;
    expect(note.label!.lines).toEqual(['See SLA policy']);
    expect(note.width).toBeGreaterThan(note.label!.width);
    expect(note.x).toBe(start.x);
    expect(note.y).toBeLessThan(start.y);
  });

  it('widens and then grows a task instead of cutting its label', () => {
    const [short, long] = ['Check', 'Gather the customer requirements and confirm every product specification with the internationalization team']
      .map(label => layoutGraph(parse(`process-map\ntask t1 "${label}"`)).nodes[0]);
    expect(long.width).toBeGreaterThan(short.width);
    expect(long.height).toBeGreaterThan(short.height);
    expect(long.label!.lines.length).toBeGreaterThan(3);
    expect(long.label!.lines.join(' ')).toBe('Gather the customer requirements and confirm every product specification with the internationalization team');
  });

  it('makes room between columns for the label of a flow', () => {
    const gap = (label: string) => {
      const { nodes } = layoutGraph(parse(`process-map\nxor g "Ok?"\ntask t "Do it"\ng --> t${label}`));
      return nodes[1].x - nodes[0].x;
    };
    expect(gap(': "only when the amount is above the limit"')).toBeGreaterThan(gap('') + 40);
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

  it('gives the pool one name strip, wide enough for its rotated name', () => {
    const [pool] = layout.pools;
    expect(pool.text!.vertical).toBe(true);
    expect(pool.headerWidth).toBeGreaterThan(pool.text!.height);
    for (const lane of layout.lanes) expect(lane.x).toBe(pool.x + pool.headerWidth);
  });

  it('pool height equals the sum of its lane heights', () => {
    const pool = layout.pools[0];
    const totalLaneH = layout.lanes.reduce((sum, l) => sum + l.height, 0);
    expect(pool.height).toBeCloseTo(totalLaneH, 6);
  });

  it('each lane is tall enough for its contents and its name', () => {
    for (const lane of layout.lanes) {
      expect(lane.height).toBeGreaterThanOrEqual(76);
      expect(lane.text!.width).toBeLessThan(lane.height);
      for (const node of db.getNodes().filter(n => n.laneId === lane.id)) {
        const box = layout.nodes.find(n => n.id === node.id)!;
        expect(box.y - box.height / 2).toBeGreaterThan(lane.y);
        expect(box.y + box.height / 2).toBeLessThan(lane.y + lane.height);
      }
    }
  });

  it('reads left to right across lanes: no step stands left of the one before it', () => {
    const x = new Map(layout.nodes.map(n => [n.id, n.x]));
    for (const flow of db.getFlows()) expect(x.get(flow.target)!).toBeGreaterThan(x.get(flow.source)!);
  });

  it('lanes are vertically stacked within the pool (no overlap)', () => {
    const sorted = [...layout.lanes].sort((a, b) => a.y - b.y);
    for (let i = 0; i < sorted.length - 1; i++) {
      const bottom = sorted[i].y + sorted[i].height;
      expect(bottom).toBeCloseTo(sorted[i + 1].y, 6);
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
    const db = parse('process-map\n');
    const layout = layoutGraph(db);
    expect(layout.nodes).toHaveLength(0);
    expect(layout.edges).toHaveLength(0);
    expect(layout.hasPools).toBe(false);
  });

  it('returns a valid layout for a single-node diagram', () => {
    const db = parse('process-map\nstart s1 "Start"\n');
    const layout = layoutGraph(db);
    expect(layout.nodes).toHaveLength(1);
    expect(layout.nodes[0].id).toBe('s1');
    expect(layout.nodes[0].x).toBeGreaterThan(0);
    expect(layout.nodes[0].x).toBeLessThan(layout.width);
  });
});

/** A return path that has to get past an element in the row above it. */
const STACKED = `process-map
start s "Received"
task d "Log request"
task a "Review"
task b "Revise"
s --> d
s --> a
a --> b
b --> a`;

describe('layoutGraph — messages between the same two ends', () => {
  const SHOP = 'process-map\npool shop "Shop" {\ntask t "Check stock"\n}\n';
  const talk = (...lines: string[]) => {
    const db = parse(SHOP + lines.join('\n'));
    return { db, layout: layoutGraph(db) };
  };

  it.each([
    ['a pool', ['pool s "Supplier"', 't ~~> s: "availability?"', 's ~~> t: "stock level"']],
    ['a step', ['pool s "Supplier" {', 'task u "Look it up"', '}', 't ~~> u: "availability?"', 'u ~~> t: "stock level"']],
    ['a step with a deadline', ['pool s "Supplier"', 'pool x {', 'task w', 'boundary:timer late "2 days" on w', '}', 'w ~~> s: "availability?"', 's ~~> w: "stock level"']],
  ])('draws a question to %s and its answer side by side', (_, lines) => {
    const { db, layout } = talk(...lines);
    const [ask, reply] = layout.edges;
    expect([ask.points.length, reply.points.length]).toEqual([2, 2]);
    expect(Math.abs(ask.points[0].x - reply.points[0].x)).toBeCloseTo(14, 1);
    // Each name stands outside its own line, so no line, arrowhead or name is covered.
    expect(inspect(db, layout)).toEqual({ defects: [], flaws: [] });
  });

  it('ends a message on the boundary event it goes to, also from a narrow shape below', () => {
    const { db, layout } = talk('pool x "Desk" {', 'task w "Wait"', 'boundary:message reply "Reply" on w', 'task next', 'reply --> next', '}', 'pool s "Supplier" {', 'throw:message answer', '}', 'answer ~~> reply: "yes"');
    const at = layout.nodes.find(node => node.id === 'reply')!;
    const end = layout.edges.find(edge => edge.to === 'reply')!.points.at(-1)!;
    expect(Math.hypot(end.x - at.x, end.y - at.y)).toBeCloseTo(at.width / 2, 1);
    expect(inspect(db, layout)).toEqual({ defects: [], flaws: [] });
  });

  it('spreads three messages over the width of the step', () => {
    const { db, layout } = talk('pool s "Supplier"', 't ~~> s: "availability?"', 's ~~> t: "stock level"', 't ~~> s: "a thank you note for the quick reply"');
    expect(inspect(db, layout)).toEqual({ defects: [], flaws: [] });
  });

  it('takes turns with the names of four and more messages', () => {
    const { db, layout } = talk('pool s "Supplier" {', 'task u "Answer"', '}', 't ~~> u: "offer"', 'u ~~> t: "counter offer"', 't ~~> u: "second offer"', 'u ~~> t: "acceptance"', 't ~~> u: "signature"');
    expect(new Set(layout.edges.map(edge => edge.points[0].x)).size).toBe(5);
    expect(inspect(db, layout)).toEqual({ defects: [], flaws: [] });
  });

  it('keeps a message to the pool in between off the one that goes past it', () => {
    const { db, layout } = talk('pool m "Broker"', 'pool s "Supplier" {', 'task u "Answer"', '}', 't ~~> m: "one"', 'm ~~> t: "two"', 't ~~> u: "three"');
    const at = layout.edges.map(edge => edge.points[0].x).sort((a, b) => a - b);
    expect(Math.min(at[1] - at[0], at[2] - at[1])).toBeGreaterThan(10);
    expect(inspect(db, layout)).toEqual({ defects: [], flaws: [] });
  });

  it('keeps the messages of two steps apart that face each other', () => {
    const { db, layout } = talk('pool m "Broker"', 'pool n "Bank"', 'pool s "Supplier" {', 'task u "Answer"', '}', 't ~~> n: "one"', 'n ~~> t: "two"', 'm ~~> u: "three"', 'u ~~> m: "four"');
    const [t, u] = ['t', 'u'].map(id => layout.nodes.find(node => node.id === id)!.x);
    expect(t).toBe(u);
    expect(new Set(layout.edges.map(edge => edge.points[0].x.toFixed(0))).size).toBe(4);
    expect(inspect(db, layout)).toEqual({ defects: [], flaws: [] });
  });

  it('keeps messages past another pool apart all the way', () => {
    const { db, layout } = talk('pool m "Middle" {', 'task a', 'task b', 'a --> b', '}', 'pool s "Supplier"', 't ~~> s: "order"', 's ~~> t: "invoice"');
    const ends = layout.edges.filter(edge => edge.from === 's' || edge.to === 's').map(edge => (edge.to === 's' ? edge.points[edge.points.length - 1] : edge.points[0]));
    expect(Math.abs(ends[0].x - ends[1].x)).toBeGreaterThan(8);
    expect(inspect(db, layout)).toEqual({ defects: [], flaws: [] });
  });
});

describe('layoutGraph: a message past another pool', () => {
  const draw = (...messages: string[]) => {
    const db = parse(['process-map', 'pool a "Customer" {', 'task t "Order"', '}', 'pool b "Shop" {', 'task u "Pack"', '}', 'pool c "Bank" {', 'task v "Book"', '}', 'pool d "Carrier"', ...messages].join('\n'));
    const layout = layoutGraph(db);
    expect(inspect(db, layout)).toEqual({ defects: [], flaws: [] });
    return { layout, side: layout.pools[0].width, far: layout.edges.map(edge => Math.max(...edge.points.map(point => point.x))) };
  };

  it.each([
    ['a step to a step', 't ~~> v: "payment"'],
    ['a step to a pool', 't ~~> d: "address"'],
    ['a pool to a step', 'd ~~> t: "parcel"'],
    ['a pool to a pool', 'a ~~> d: "complaint"'],
  ])('goes around it to the right, from %s', (_, message) => {
    const { layout, side, far } = draw(message);
    expect(far[0]).toBeGreaterThan(side);
    expect(layout.width).toBeGreaterThan(far[0]);
  });

  it('leaves the others straight, and adds no room without one', () => {
    const { layout, side, far } = draw('t ~~> u: "order"', 'v ~~> d: "label"');
    expect(layout.edges.map(edge => edge.points.length)).toEqual([2, 2]);
    expect(Math.max(...far)).toBeLessThan(side);
    expect(layout.width).toBe(side);
  });

  it('keeps several apart, in both directions', () => {
    draw('t ~~> v: "payment"', 'v ~~> t: "receipt"', 't ~~> d: "address"', 'd ~~> t: "parcel"', 'a ~~> d: "complaint"', 'd ~~> a: "answer"', 't ~~> u: "order"');
  });
});

describe('layoutGraph: many messages from one step to a pool with another between them', () => {
  it('ends all of them on the pool, apart from each other', () => {
    const messages = Array.from({ length: 20 }, () => 't ~~> c');
    const layout = layoutGraph(parse(['process-map', 'pool a "A" {', 'task t "T"', '}', 'pool b "B"', 'pool c "C"', ...messages].join('\n')));
    const ends = layout.edges.map(edge => edge.points[edge.points.length - 1].x).sort((p, q) => p - q);
    expect(ends[0]).toBeGreaterThanOrEqual(13.9);
    expect(ends[19]).toBeLessThanOrEqual(layout.pools[2].width - 13.9);
    for (let i = 1; i < 20; i++) expect(ends[i] - ends[i - 1]).toBeGreaterThanOrEqual(13.9);
  });
});

describe('layoutGraph: many messages between whole pools with others between them', () => {
  it('keeps their ends apart, and lets none cross', () => {
    const pools = ['a', 'b', 'c', 'd'].map(id => `pool ${id} "Pool ${id}"`);
    const messages = Array.from({ length: 12 }, (_, i) => ['a ~~> c', 'c ~~> a', 'a ~~> d'][i % 3]);
    const layout = layoutGraph(parse(['process-map', ...pools, ...messages].join('\n')));
    const lines = layout.edges.map(({ points }) => ({ x: points[1].x, ends: [points[0].y, points[3].y].sort((p, q) => p - q) }));
    for (const line of lines) {
      for (const other of lines) {
        if (line === other) continue;
        for (const y of other.ends) {
          for (const end of line.ends) expect(Math.abs(y - end)).toBeGreaterThanOrEqual(13.9);
          if (other.x > line.x) expect(y < line.ends[0] || y > line.ends[1]).toBe(true);
        }
      }
    }
  });
});

describe('layoutGraph — a gateway with many branches', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  const db = parse(['process-map', 'xor g "Which?"', ...ids.map(id => `task ${id}`), ...ids.map(id => (id === 'e' ? 'g ==> e: "otherwise"' : `g --> ${id}: "${id}"`))].join('\n'));
  const layout = layoutGraph(db);
  const edge = (to: string) => layout.edges.find(entry => entry.to === to)!;
  const row = (id: string) => layout.nodes.find(node => node.id === id)!.y;

  it('hangs them all on one trunk', () => {
    const gateway = layout.nodes.find(node => node.id === 'g')!;
    for (const id of ids.slice(1)) expect(edge(id).points.map(point => [point.x, point.y]).slice(0, 2)).toEqual([[gateway.x, gateway.y + 25], [gateway.x, row(id)]]);
    expect(inspect(db, layout)).toEqual({ defects: [], flaws: [] });
  });

  it('marks and names the default on the part that is its own', () => {
    const slash = buildScene(db, layout).items.flatMap(item => item.prims).find(prim => prim.cls === 'bpmn-slash');
    const heights = (slash as { d: (string | number)[][] }).d.map(step => step[2] as number);
    expect(Math.min(...heights)).toBeGreaterThan(row('d'));
    expect(edge('e').label!.y).toBeGreaterThan(row('d'));
  });
});

describe('layoutGraph — the name of a branch', () => {
  const branches = (...flows: string[]) => ['process-map', 'start s', 'xor g "Which channel?"', ...['a', 'b', 'c', 'd', 'f'].map(id => `task ${id}`), 'xor j', 's --> g', ...flows, ...['a', 'b', 'c', 'd', 'f'].map(id => `${id} --> j`)].join('\n');

  it('stands on the part that is only its own', () => {
    const db = parse(branches('g --> a: "email"', 'g --> b: "phone call during business hours"', 'g --> c: "chat"', 'g --> d: "post"', 'g ==> f: "otherwise"'));
    const layout = layoutGraph(db);
    const [gateway, target] = ['g', 'b'].map(id => layout.nodes.find(node => node.id === id)!);
    const { label } = layout.edges.find(edge => edge.to === 'b')!;
    expect(label!.lines.length).toBeGreaterThan(1);
    expect(label!.y).toBe(target.y);
    expect(label!.x - label!.width / 2).toBeGreaterThan(gateway.x);
    expect(inspect(db, layout)).toEqual({ defects: [], flaws: [] });
  });

  it.each([
    ['a default in the middle', branches('g --> a: "short"', 'g ==> b: "nothing else applies here"', 'g --> c: "long enough to wrap in two"', 'g --> d', 'g --> f')],
    ['conditions of two rows on a task', 'process-map\ntask t "Check the invoice"\ntask a\ntask b\ntask c\nt --> a: "amount and date are right"\nt --> b: "something is missing on it"\nt ==> c: "neither of the two"'],
    ['a retry on the same side as the way on', 'process-map\nstart s "Wait"\ntask t\ns --> s: "not yet"\ns --> t: "as soon as the payment is there"'],
    ['three ways past each other', 'process-map\npool p {\nlane l "One" {\ntask a\nxor x "OK?"\ntask b\n}\nlane m "Two" {\ntask c\ntask d\n}\n}\na --> x\nx --> b: "everything in order"\nx --> d: "ask the other team"\na --> c: "in parallel, for the record"\nc --> d'],
  ])('is clear of every line and name with %s', (_, source) => {
    const db = parse(source);
    expect(inspect(db, layoutGraph(db))).toEqual({ defects: [], flaws: [] });
  });
});

/** Diagrams that once came out with flows on each other's lines, from pull requests #126 and #127. */
const KNOWN_HARD: [string, string][] = [
  ['handoffs that cross each other', `process-map
task a "A"
task b "B"
task c "C"
task d "D"
a --> c
a --> d
b --> c`],
  ['long wrapped flow names', `process-map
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
a --> a: "Ask for one more document before deciding"`],
  ['return flows that meet in one channel', `process-map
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
n8 --> n3`],
  ['gateways that send and receive on one side', `process-map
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
g5 ~~> g4`],
  ['return flows that cross in one channel', `process-map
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
n0 --> n2`],
  ['loops across lanes', `process-map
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
}`],
  ['skip flows around a fork', `process-map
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
a --> z`],
  ['messages in both directions on one task', `process-map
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
t9 ~~> t7`],
  ['a collaboration of three pools', `process-map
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
t5 ~~> c1`],
];

describe('layoutGraph — diagrams that once went wrong', () => {
  it.each(KNOWN_HARD)('%s', (_, source) => {
    const db = parse(source);
    expect(inspect(db, layoutGraph(db))).toEqual({ defects: [], flaws: [] });
  });
});

describe('layoutGraph — settings', () => {
  it('puts a limit on spacing that would make the drawing unusable', () => {
    const db = parse(fixture('01-linear-process.mmd'));
    expect(layoutGraph(db, { rankSpacing: 1e9, nodeSpacing: 1e9 }).width).toBeLessThan(5000);
  });
});

describe('layoutGraph with rework loops', () => {
  it('ranks the forward path and routes the labeled return above it', () => {
    const db = parse(`process-map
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
    const byX = [...layout.nodes].sort((a, b) => a.x - b.x).map(({ id }) => id);
    expect(byX).toEqual(['request', 'review', 'decision', 'approved']);
    // The drawing keeps the order of declaration, whatever the columns say.
    expect(layout.nodes.map(({ id }) => id)).toEqual(['decision', 'review', 'request', 'approved']);
    expect(layout.edges).toHaveLength(4);
    const [feedback, forward] = layout.edges;
    const top = Math.min(...layout.nodes.map(n => n.y - n.height / 2));
    expect(feedback).toMatchObject({ from: 'decision', to: 'review' });
    expect(feedback.points).toHaveLength(4);
    expect(feedback.points[1].y).toBeLessThan(top);
    expect(feedback.label!.lines).toEqual(['Revise']);
    expect(forward.points).toHaveLength(2);

    const stacked = layoutGraph(parse(STACKED));
    expect(inspect(parse(STACKED), stacked)).toEqual({ defects: [], flaws: [] });
  });

  it('keeps a lane cycle without an entry and its self loop inside the lane', () => {
    const layout = layoutGraph(parse(`process-map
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
    expect(self.points.length).toBeGreaterThanOrEqual(4);
    expect(self.points[0]).not.toEqual(self.points[self.points.length - 1]);
    const [lane] = layout.lanes;
    for (const { x, y } of [...feedback.points, ...self.points]) {
      expect(x).toBeGreaterThan(lane.x);
      expect(x).toBeLessThan(lane.x + lane.width);
      expect(y).toBeGreaterThan(lane.y);
      expect(y).toBeLessThan(lane.y + lane.height);
    }
  });

  it('uses valid node identifiers as data and ignores flows with missing endpoints', () => {
    const layout = layoutGraph(parse(`process-map
start __proto__ "Start"
task constructor "Review"
end toString "End"
__proto__ --> constructor
constructor --> toString
constructor --> valueOf`));
    expect(layout.nodes.map(({ id }) => id)).toEqual(['__proto__', 'constructor', 'toString']);
    const [first, second, third] = layout.nodes.map(({ x }) => x);
    expect(first).toBeLessThan(second);
    expect(second).toBeLessThan(third);
    expect(layout.edges).toHaveLength(2);
    expect(layout.edges.every(({ points }) => points.every(({ x, y }) =>
      Number.isFinite(x) && Number.isFinite(y),
    ))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// What the reference models of the BPMN MIWG uncovered (DEC-031)
// ---------------------------------------------------------------------------
describe('layoutGraph — connectors that reach into a sub-process', () => {
  const draw = (...lines: string[]) => {
    const db = parse(['process-map', ...lines].join('\n'));
    const layout = layoutGraph(db);
    expect(inspect(db, layout)).toEqual({ defects: [], flaws: [] });
    const node = (id: string) => layout.nodes.find(entry => entry.id === id)!;
    const edge = (from: string, to: string) => layout.edges.find(entry => entry.from === from && entry.to === to)!;
    return { layout, node, edge };
  };
  const SHOP = ['pool shop "Shop" {', '  subprocess sp "Check Out" {', '    task pay "Pay"', '    task thank "Thank"', '    pay --> thank', '  }', '}'];

  it('draws a message from an element inside to a whole pool', () => {
    const { layout, node, edge } = draw(...SHOP, 'pool bank "Bank"', 'pay ~~> bank: "payment"');
    const points = edge('pay', 'bank').points;
    expect(points[0].y).toBeCloseTo(node('pay').y + node('pay').height / 2);
    expect(points[points.length - 1].y).toBeCloseTo(layout.pools[1].y);
  });

  it('starts and ends a message at the elements, not at the border around them', () => {
    const { node, edge } = draw(...SHOP, 'pool bank "Bank" {', '  subprocess inner "Clear" {', '    subprocess deep "Post" {', '      task book "Book"', '    }', '  }', '}', 'pay ~~> book');
    const points = edge('pay', 'book').points;
    expect(points[0].y).toBeCloseTo(node('pay').y + node('pay').height / 2);
    expect(points[points.length - 1].y).toBeCloseTo(node('book').y - node('book').height / 2);
  });

  it('leads a note and data to the element inside, and a sequence flow to the border', () => {
    const lines = ['subprocess sp "Check Out" {', '  task pay "Pay"', '}', 'note n "Cards only"', 'data d "Bill"', 'end e', 'sp --> e', 'n --- pay', 'pay ..> d'];
    const { node, edge } = draw(...lines);
    expect(edge('n', 'pay').points.at(-1)!.y).toBeCloseTo(node('pay').y - node('pay').height / 2);
    expect(edge('pay', 'd').points[0].y).toBeCloseTo(node('pay').y + node('pay').height / 2);
    const across = layoutGraph(parse(['process-map', ...lines.filter(line => line !== 'sp --> e'), 'pay --> e'].join('\n')));
    const sp = across.nodes.find(({ id }) => id === 'sp')!;
    expect(across.edges.find(({ from, to }) => from === 'pay' && to === 'e')!.points[0].x).toBeCloseTo(sp.x + sp.width / 2);
  });

  it('keeps boundary events and the name of the sub-process clear of such a connector', () => {
    const { node, edge } = draw('pool a "Buyer"', ...SHOP.slice(0, 1), '  subprocess sp "Check Out and Send the Receipt by Mail" {', '    task pay "Pay"', '  }', '  boundary:timer b "1 day" on sp', '  task late "Remind"', '  b --> late', '}', 'pool bank "Bank"', 'a ~~> pay', 'pay ~~> bank');
    const { label } = node('sp');
    const inwards = edge('a', 'pay').points.at(-1)!.x;
    expect(inwards < label!.x || inwards > label!.x + label!.width).toBe(true);
    expect(Math.abs(edge('pay', 'bank').points[0].x - node('b').x)).toBeGreaterThan(node('b').width / 2);
  });
});

describe('layoutGraph — notes and data without a lane', () => {
  it('stand with the element they are connected to', () => {
    const db = parse(['process-map', 'pool p "Shop" {', '  lane a "Sales" {', '    task t1 "Sell"', '  }', '  lane b "Stock" {', '    task t2 "Pick"', '  }', '  data d "Order"', '  data loose "Unused"', '}', 'note n "Fragile"', 't1 --> t2', 't1 ..> d', 'n --- t2'].join('\n'));
    const layout = layoutGraph(db);
    const inside = (id: string, laneId: string) => {
      const [{ y }, lane] = [layout.nodes.find(node => node.id === id)!, layout.lanes.find(entry => entry.id === laneId)!];
      return y > lane.y && y < lane.y + lane.height;
    };
    expect([inside('d', 'a'), inside('n', 'b')]).toEqual([true, true]);
    // Without a connection nothing says where it belongs.
    expect([inside('loose', 'a'), inside('loose', 'b')]).toEqual([false, false]);
  });
});

describe('layoutGraph — long words', () => {
  it('break after a hyphen or a slash before they break anywhere else', () => {
    const [node] = layoutGraph(parse('process-map\ntask t "Start Non-Interrupting-Notifications/Reminders"')).nodes;
    for (const line of node.label!.lines.slice(0, -1)) expect(line).toMatch(/[-/]$|^Start$/);
  });
});
