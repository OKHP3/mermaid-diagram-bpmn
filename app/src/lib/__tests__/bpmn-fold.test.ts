/**
 * One text at several levels of detail. What must hold: folding only changes what is
 * drawn, nothing in the text is lost between the pages, and every page draws as well
 * as a diagram that was written on its own.
 */

import { describe, expect, it } from 'vitest';
import { drawInCells } from '../bpmn-ascii';
import type { BpmnDb } from '../bpmn-db';
import { canFold, fold, foldLevels } from '../bpmn-fold';
import { layoutGraph } from '../bpmn-layout';
import { parse, parseSource } from '../bpmn-parser';
import { buildScene } from '../bpmn-scene';
import { inspect } from './support/layout-checks';
import { randomDiagram, randomLevels } from './support/random-diagram';

const ids = (db: BpmnDb) => db.getNodes().map(node => node.id);
const links = (db: BpmnDb) => db.getFlows().map(({ source, target, label }) => `${source} ${target}${label ? ` ${label}` : ''}`);

const ORDER = `process-map
title Order to cash
accTitle: Order to cash
accDescr: Everything from the order to the money.
start s "Order"
subprocess credit "Check credit" {
  lane clerk "Credit clerk" {
    start c1
    subprocess review "Review the account" {
      start r1
      task:user r2 "Open the account"
      r1 --> r2
    }
  }
  lane boss "Credit manager" {
    task:user c2 "Decide"
  }
  c1 --> review --> c2
}
subprocess ship "Ship" {
  task t1 "Pack"
}
end e "Cash"
s --> credit --> ship --> e
`;

describe('folding', () => {
  it('lets the reader decide over the text and the depth, one sub-process at a time', () => {
    const db = parse(`${ORDER}credit@{ view: collapsed }`);
    const drawn = (options: Parameters<typeof fold>[1]) => ids(fold(db, options)).join(' ');
    expect(drawn({ reader: new Map([['credit', 'expanded'], ['ship', 'collapsed']]) })).toBe('s credit c1 review r1 r2 c2 ship e');
    expect(drawn({ depth: 0, views: false, reader: new Map([['credit', 'expanded']]) })).toBe('s credit c1 review c2 ship e');
    expect(ids(fold(parse(ORDER), { reader: new Map([['review', 'collapsed']]) }))).not.toContain('r2');
  });

  it('leaves a diagram alone that has nothing to fold', () => {
    const db = parse(ORDER);
    expect(fold(db)).toBe(db);
    expect(fold(db, { focus: 'nowhere' })).toBe(db);
    expect(fold(db, { depth: -1 })).toBe(db);
    expect(fold(db, { depth: 0.5 })).toBe(db);
    expect(ids(fold(db, { depth: 9 }))).toEqual(ids(db));
  });

  it('draws as many levels as asked for', () => {
    const db = parse(ORDER);
    expect(foldLevels(db)).toBe(2);
    const [stages, workflows] = [0, 1].map(depth => fold(db, { depth }));
    expect(ids(stages)).toEqual(['s', 'credit', 'ship', 'e']);
    expect(stages.getLanes()).toEqual([]);
    expect(links(stages)).toEqual(links(parse('process-map\nstart s\nsubprocess credit\nsubprocess ship\nend e\ns --> credit --> ship --> e')));
    expect(ids(workflows)).toEqual(['s', 'credit', 'c1', 'review', 'c2', 'ship', 't1', 'e']);
    expect(workflows.getNodes().filter(node => node.expanded).map(node => node.id)).toEqual(['credit', 'ship']);
  });

  it('keeps the text it was made from', () => {
    const db = parse(ORDER);
    const before = JSON.stringify([db.getNodes(), db.getFlows(), db.getLanes(), db.getPools()]);
    fold(db, { depth: 0 });
    fold(db, { focus: 'credit' });
    expect(JSON.stringify([db.getNodes(), db.getFlows(), db.getLanes(), db.getPools()])).toBe(before);
  });

  it('puts what the text says about one sub-process before the depth, unless a reader asks for a level', () => {
    const db = parse(`${ORDER}credit@{ view: expanded }\nreview@{ view: collapsed }`);
    expect(ids(fold(db))).not.toContain('r2');
    expect(ids(fold(db))).toContain('t1');
    expect(ids(fold(db, { depth: 0 }))).toEqual(['s', 'credit', 'c1', 'review', 'c2', 'ship', 'e']);
    expect(ids(fold(db, { depth: 0, views: false }))).toEqual(['s', 'credit', 'ship', 'e']);
    expect(ids(fold(db, { views: false }))).toEqual(ids(db));
  });

  it('goes by the last view of an id, as a flowchart does', () => {
    expect(ids(fold(parse(`${ORDER}ship@{ view: collapsed }\nship@{ view: expanded }`)))).toContain('t1');
    expect(ids(fold(parse(`${ORDER}ship@{ view: expanded }\nship@{ view: collapsed }`)))).not.toContain('t1');
  });

  it('ends a connector at the folded sub-process that holds its end, once for each thing it says', () => {
    const db = parse(`process-map
pool p "Company" {
  subprocess a "A" {
    task a1
    task a2
    a1 --> a2
  }
}
pool q "Customer"
note n "Why"
a1 ~~> q: "invoice"
a2 ~~> q: "invoice"
a2 ~~> q: "reminder"
q ~~> a1
n --- a1
n --- a2`);
    expect(links(fold(db, { depth: 0 }))).toEqual(['a q invoice', 'a q reminder', 'q a', 'n a']);
  });

  it('keeps a boundary event with its host, and a group only while something in it is drawn', () => {
    const db = parse(`process-map
subprocess a "A" {
  group g "G" {
    task a1
  }
  boundary:timer in "1 h" on a1
}
boundary:timer out "1 day" on a
task b
out --> b
in --> b`);
    const folded = fold(db, { depth: 0 });
    expect(ids(folded)).toEqual(['a', 'out', 'b']);
    expect(folded.getGroups()).toEqual([]);
    expect(links(folded)).toEqual(['out b', 'a b']);
    expect(fold(db, { focus: 'a' }).getGroups()).toMatchObject([{ id: 'g', parentId: undefined }]);
  });
});

describe('one sub-process as a page', () => {
  it('draws its lanes as those of a pool with its name', () => {
    const page = fold(parse(ORDER), { focus: 'credit', depth: 0 });
    expect(ids(page)).toEqual(['c1', 'review', 'c2']);
    expect(page.getPools()).toMatchObject([{ id: 'credit', label: 'Check credit', laneIds: ['clerk', 'boss'] }]);
    expect(page.getLanes()).toMatchObject([{ id: 'clerk', poolId: 'credit' }, { id: 'boss', poolId: 'credit' }]);
    expect(page.getNodes().map(node => [node.poolId, node.laneId, node.parentId])).toEqual([['credit', 'clerk', undefined], ['credit', 'clerk', undefined], ['credit', 'boss', undefined]]);
    expect([page.getDiagramTitle(), page.getAccTitle(), page.getAccDescription()]).toEqual(['Check credit', 'Check credit', undefined]);
  });

  it('draws one without lanes with no pool, and counts its levels from there', () => {
    const db = parse(ORDER);
    const page = fold(db, { focus: 'review' });
    expect(ids(page)).toEqual(['r1', 'r2']);
    expect(page.getPools()).toEqual([]);
    expect(page.getNodes().every(node => node.poolId === undefined && node.laneId === undefined)).toBe(true);
    expect([foldLevels(db, 'credit'), foldLevels(db, 'review')]).toEqual([1, 0]);
    expect([canFold(db, 'credit'), canFold(db, 's'), canFold(db, 'nowhere')]).toEqual([true, false, false]);
  });

  it('opens a sub-process that the text folds', () => {
    expect(ids(fold(parse(`${ORDER}credit@{ view: collapsed }`), { focus: 'credit' }))).toContain('c1');
  });
});

describe('lanes in a sub-process', () => {
  it('stand in its frame, and in no pool', () => {
    const db = parse(ORDER);
    const layout = layoutGraph(db);
    expect(layout.pools).toEqual([]);
    expect(layout.lanes.map(lane => [lane.id, lane.parentId, lane.depth])).toEqual([['clerk', 'credit', 1], ['boss', 'credit', 1]]);
    expect(inspect(db, layout)).toEqual({ defects: [], flaws: [] });
  });

  it('are lines across the frame in the text drawing', () => {
    const db = parse(ORDER);
    const text = drawInCells(db, layoutGraph(db))!;
    for (const part of ['╭─ Check credit ─', '├─ Credit clerk ─', '├─ Credit manager ─', '╭─ Review the account ─']) expect(text).toContain(part);
  });

  it('may repeat the id of a lane elsewhere, but not in the same sub-process', () => {
    const lanes = 'lane l "L" {\ntask A\n}';
    const nested = (more: string) => parseSource(`process-map\npool p {\nlane l {\nsubprocess s {\n${lanes.replace('A', 'a')}\n${more}\n}\n}\n}`).issues.map(issue => issue.code);
    expect(nested('')).toEqual([]);
    expect(nested(lanes.replace('A', 'b'))).toEqual(['DUPLICATE_ID']);
  });
});

describe('random processes in several levels', () => {
  const SEEDS = 150;

  it('are drawn without a defect at every depth and on every page', () => {
    const untidy: string[] = [];
    let [drawings, lanes] = [0, 0];
    for (let seed = 0; seed < SEEDS; seed++) {
      const { db, issues } = parseSource(randomLevels(seed));
      expect(issues.filter(issue => issue.severity === 'error'), `seed ${seed}`).toEqual([]);
      const pages = db.getNodes().filter(node => node.expanded).map(node => node.id);
      const shown = [fold(db, { views: false }), fold(db), fold(db, { depth: 0, views: false }), fold(db, { depth: 1, views: false }), ...pages.map(focus => fold(db, { focus, depth: 0, views: false }))];
      for (const [i, page] of shown.entries()) {
        const layout = layoutGraph(page);
        const { defects, flaws } = inspect(page, layout);
        expect(defects, `seed ${seed}, drawing ${i}`).toEqual([]);
        expect(layout.lanes, `seed ${seed}, drawing ${i}`).toHaveLength(page.getLanes().length);
        expect(buildScene(page, layout).items.filter(item => item.kind === 'node')).toHaveLength(page.getNodes().length);
        if (flaws.length) untidy.push(`seed ${seed}, drawing ${i}: ${flaws[0]}`);
        drawings++;
        lanes += layout.lanes.length;
      }
    }
    expect(lanes).toBeGreaterThan(SEEDS);
    expect(untidy.length / drawings, untidy.join('\n')).toBeLessThan(0.05);
  });

  it('have every element on exactly one page, and every flow on one or across a border', () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const db = parse(randomLevels(seed));
      const pages = [undefined, ...db.getNodes().filter(node => node.expanded).map(node => node.id)].map(focus => fold(db, { focus, depth: 0, views: false }));
      expect(pages.flatMap(ids).sort(), `seed ${seed}`).toEqual(ids(db).sort());
      const parents = new Map(db.getNodes().map(node => [node.id, node.parentId]));
      const level = db.getFlows().filter(flow => parents.has(flow.source) && parents.has(flow.target) && parents.get(flow.source) === parents.get(flow.target));
      const drawn = pages.flatMap(page => page.getFlows().map(flow => flow.id));
      for (const flow of level) expect(drawn.filter(id => id === flow.id), `seed ${seed}: ${flow.source} to ${flow.target}`).toHaveLength(1);
    }
  });

  it('come out in character cells too', () => {
    for (let seed = 0; seed < 60; seed++) {
      const db = parse(randomLevels(seed));
      for (const page of [fold(db, { views: false }), fold(db)]) {
        const text = drawInCells(page, layoutGraph(page));
        expect(text, `seed ${seed}`).toBeDefined();
        for (const lane of page.getLanes()) expect(text, `seed ${seed}`).toContain(lane.label.split(' ')[0]);
      }
    }
  });

  it('are the same store when nothing is folded', () => {
    for (let seed = 0; seed < 100; seed++) {
      const db = parse(randomDiagram(seed));
      expect(fold(db)).toBe(db);
      const open = fold(db, { depth: 20 });
      expect(JSON.stringify(layoutGraph(open)), `seed ${seed}`).toBe(JSON.stringify(layoutGraph(db)));
    }
  });
});
