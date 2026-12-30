/**
 * The marks that BPMN 2.0.2 asks for, one rule at a time.
 *
 * Page numbers are those printed in `app/standards/omg-bpmn-2.0.2-formal-specification.pdf`.
 * The plugin and the playground both draw this scene, so a rule that holds here
 * holds in both.
 *
 * @vitest-environment node
 */

import { describe, expect, it } from 'vitest';
import { layoutGraph } from '../bpmn-layout';
import { EVENT_TRIGGERS, GLOBAL_TASK_TYPES, TASK_TYPES, parse } from '../bpmn-parser';
import { PAINT, buildScene } from '../bpmn-scene';
import type { Prim } from '../bpmn-scene';

const HOST = 'task host "Host"';

function sceneOf(...lines: string[]) {
  const db = parse(`process-map\n${lines.join('\n')}`);
  const scene = buildScene(db, layoutGraph(db));
  const item = (id: string) => scene.items.find(entry => entry.id === id)!;
  const flow = (from: string, to: string) => item(db.getFlows().find(({ source, target }) => source === from && target === to)!.id);
  return { scene, item, flow };
}
/** The shapes of one element, without its label. */
const shapes = (id: string, ...lines: string[]) => sceneOf(...lines).item(id).prims.filter(prim => prim.tag !== 'text');
const marks = (prims: Prim[], cls: string | RegExp) => prims.filter(prim => (typeof cls === 'string' ? prim.cls === cls : cls.test(prim.cls)));
const paint = (prim: Prim) => PAINT[prim.cls];
const only = <T>(list: T[]): T => { expect(list).toHaveLength(1); return list[0]; };

const event = (position: string, trigger?: string, tail = '') => shapes('e',
  HOST, `${position}${trigger ? `:${trigger}` : ''} e "E"${position === 'boundary' ? ` on host${tail}` : ''}`);

describe('events', () => {
  it('start: one thin line, and nothing inside without a trigger (p. 237)', () => {
    const ring = only(event('start'));
    expect(ring).toMatchObject({ tag: 'circle' });
    expect(paint(ring).width).toBeLessThan(2);
  });

  it('end: one thick line, and nothing inside without a trigger (p. 245)', () => {
    const ring = only(event('end'));
    expect(ring).toMatchObject({ tag: 'circle' });
    expect(paint(ring).width).toBeGreaterThanOrEqual(2 * paint(event('start')[0]).width!);
  });

  it('intermediate and boundary: two thin lines (p. 249)', () => {
    for (const rings of [event('intermediate'), event('throw'), event('boundary', 'timer').slice(0, 2)]) {
      expect(rings.map(ring => ring.tag)).toEqual(['circle', 'circle']);
      for (const ring of rings) expect(paint(ring).width).toBeLessThan(2);
      expect(rings.every(ring => paint(ring).dash === undefined)).toBe(true);
    }
  });

  it('a boundary event that does not interrupt: both lines dashed (p. 253)', () => {
    for (const ring of event('boundary', 'timer', ' non-interrupting').slice(0, 2)) expect(paint(ring).dash).toBeTruthy();
  });

  it('a boundary event sits on the border of its activity (p. 249)', () => {
    const { item } = sceneOf(HOST, 'boundary:timer e "E" on host');
    const [box] = item('host').prims as Extract<Prim, { tag: 'rect' }>[];
    const [ring] = item('e').prims as Extract<Prim, { tag: 'circle' }>[];
    expect([box.y, box.y + box.height]).toContain(ring.cy);
    expect(ring.cx).toBeGreaterThan(box.x);
    expect(ring.cx).toBeLessThan(box.x + box.width);
  });

  it('gives every trigger a marker of its own (table 10.93)', () => {
    const seen = new Map<string, string>();
    for (const [trigger, positions] of Object.entries(EVENT_TRIGGERS)) {
      const [ring, ...rest] = event(positions[0], trigger);
      const { cx, cy } = ring as Extract<Prim, { tag: 'circle' }>;
      const inner = rest.filter(prim => !prim.cls.startsWith('bpmn-event'));
      expect(inner.length, trigger).toBeGreaterThan(0);
      const form = JSON.stringify(inner.map(prim => [prim.tag, prim.tag === 'polygon'
        ? prim.points.map((value, i) => Math.round(value - (i % 2 ? cy : cx))) : prim.tag === 'path' ? prim.d.length : '']));
      expect(seen.get(form), `${trigger} looks like ${seen.get(form)}`).toBeUndefined();
      seen.set(form, trigger);
    }
  });

  it('fills the marker of a throwing event and leaves that of a catching one open (p. 39)', () => {
    for (const [trigger, positions] of Object.entries(EVENT_TRIGGERS)) {
      for (const position of positions) {
        const inner = event(position, trigger).slice(position === 'start' || position === 'end' ? 1 : 2);
        const filled = marks(inner, 'bpmn-marker-filled').length > 0;
        expect(filled, `${position}:${trigger}`).toBe(position === 'throw' || position === 'end');
      }
    }
  });
});

describe('activities', () => {
  it('task: a rounded rectangle with one thin line (p. 154)', () => {
    const box = only(shapes('host', HOST));
    expect(box).toMatchObject({ tag: 'rect' });
    expect((box as { rx?: number }).rx).toBeGreaterThan(0);
    expect(paint(box).width).toBeLessThan(2);
  });

  it('gives every task type a marker in the upper left corner (p. 156 to 162)', () => {
    for (const type of TASK_TYPES) {
      const { scene, item } = sceneOf(`task:${type} t "T"`);
      const [box, ...marker] = item('t').prims.filter(prim => prim.tag !== 'text') as [Extract<Prim, { tag: 'rect' }>, ...Prim[]];
      expect(marker.length, type).toBeGreaterThan(0);
      for (const prim of marker) {
        const [x, y] = prim.tag === 'circle' ? [prim.cx, prim.cy] : prim.tag === 'rect' ? [prim.x, prim.y]
          : prim.tag === 'polygon' ? prim.points : (prim as { d: number[][] }).d[0].slice(1);
        expect(x, type).toBeLessThan(box.x + box.width / 2);
        expect(y, type).toBeLessThan(box.y + box.height / 2);
      }
      expect(scene.items).toHaveLength(1);
    }
  });

  it('send: a filled envelope. receive: an open one (p. 158, 160)', () => {
    expect(marks(shapes('t', 'task:send t'), 'bpmn-marker-filled')).toHaveLength(1);
    expect(marks(shapes('t', 'task:receive t'), 'bpmn-marker-filled')).toHaveLength(0);
  });

  it('call activity: one thick line, around the marks of what it calls (p. 182, 183)', () => {
    const plain = (prims: Prim[]) => prims.slice(1).map(prim => prim.cls);
    for (const type of GLOBAL_TASK_TYPES) {
      const called = shapes('c', `call:${type} c "C"`);
      expect(paint(called[0]).width).toBeGreaterThanOrEqual(3);
      expect(plain(called), type).toEqual(plain(shapes('c', `${type === 'task' ? 'task' : `task:${type}`} c "C"`)));
    }
    const process = shapes('c', 'call c "C"');
    expect(paint(process[0]).width).toBeGreaterThanOrEqual(3);
    expect(process.slice(1)).toEqual(shapes('c', 'subprocess c "C"').slice(1));
    const [frame] = sceneOf('call c "C" {', '  task a "A"', '}').item('c').prims;
    expect(paint(frame)).toMatchObject({ width: paint(process[0]).width, fill: 'none' });
  });

  /** Left and right edge of every shape a marker is made of, at the lower edge of the activity. */
  const reach = (prims: Prim[]) => {
    const xs = prims.flatMap(prim => (prim.tag === 'rect' ? [prim.x, prim.x + prim.width] : prim.tag === 'polygon' ? prim.points.filter((_, i) => i % 2 === 0) : []));
    return [Math.min(...xs), Math.max(...xs)];
  };

  it('several times: three upright lines for all at once, three level ones for one after the other (p. 190)', () => {
    for (const [word, upright] of [['parallel', true], ['sequential', false]] as const) {
      const [box, ...bars] = shapes('t', `task t "T" ${word}`) as Extract<Prim, { tag: 'rect' }>[];
      expect(bars).toHaveLength(3);
      for (const bar of bars) expect(bar.height > bar.width, word).toBe(upright);
      const [left, right] = reach(bars);
      expect((left + right) / 2).toBeCloseTo(box.x + box.width / 2);
      expect(Math.max(...bars.map(bar => bar.y + bar.height))).toBeLessThan(box.y + box.height);
    }
  });

  it('loop: a line that curls back on itself, with an arrowhead (p. 189)', () => {
    const [, curl, head] = shapes('t', 'task t "T" loop') as Extract<Prim, { tag: 'path' }>[];
    expect(curl.d.map(([command]) => command)).toEqual(['M', 'A']);
    expect(head.d.map(step => step.slice(-2))).toContainEqual(curl.d[1].slice(-2));
  });

  it('compensation: two triangles that point left, beside a loop or several-times marker (p. 155)', () => {
    const [, ...marks] = shapes('t', 'task t "T" parallel compensation');
    expect(marks.map(prim => prim.tag)).toEqual(['rect', 'rect', 'rect', 'polygon', 'polygon']);
    for (const { points } of marks.slice(3) as Extract<Prim, { tag: 'polygon' }>[]) {
      expect(points[4]).toBeLessThan(points[0]);
      expect(points[0]).toBe(points[2]);
    }
    expect(reach(marks.slice(0, 3))[1]).toBeLessThan(reach(marks.slice(3))[0]);
  });

  it('markers of a sub-process stand in one group in the middle, the plus last (p. 173)', () => {
    const [box, ...marks] = shapes('s', 'subprocess s "S" sequential compensation');
    const [left, right] = reach(marks);
    const [start, end] = reach([box]);
    expect((left + right) / 2).toBeCloseTo((start + end) / 2, -1);
    expect(marks.map(prim => prim.cls).lastIndexOf('bpmn-subprocess-marker')).toBe(marks.length - 1);
  });

  it('no boundary event covers the markers of its activity', () => {
    const { item } = sceneOf('subprocess s "S" loop', ...[1, 2, 3].map(n => `boundary:timer b${n} "B" on s`));
    const [left, right] = reach(item('s').prims.filter(prim => prim.cls === 'bpmn-subprocess-marker'));
    for (const n of [1, 2, 3]) {
      const [ring] = item(`b${n}`).prims as Extract<Prim, { tag: 'circle' }>[];
      expect(ring.cx + ring.r < left || ring.cx - ring.r > right, `b${n}`).toBe(true);
    }
  });

  it('collapsed sub-process: a plus in a small square at the bottom center (p. 171)', () => {
    const [box, square, ...plus] = shapes('s', 'subprocess s "S"') as Extract<Prim, { tag: 'rect' }>[];
    expect(square.width).toBe(square.height);
    expect(square.x + square.width / 2).toBeCloseTo(box.x + box.width / 2);
    expect(square.y + square.height).toBeLessThan(box.y + box.height);
    expect(square.y).toBeGreaterThan(box.y + box.height / 2);
    expect(plus).toHaveLength(2);
  });

  it('expanded sub-process: a thin frame around its contents, and no plus (p. 172)', () => {
    const { item } = sceneOf('subprocess s "S" {', '  task a "A"', '}');
    const frame = only(item('s').prims.filter(prim => prim.tag !== 'text')) as Extract<Prim, { tag: 'rect' }>;
    const inner = item('a').prims[0] as Extract<Prim, { tag: 'rect' }>;
    expect(frame.x).toBeLessThan(inner.x);
    expect(frame.x + frame.width).toBeGreaterThan(inner.x + inner.width);
    expect(frame.y).toBeLessThan(inner.y);
    expect(frame.y + frame.height).toBeGreaterThan(inner.y + inner.height);
  });
});

describe('gateways', () => {
  const inside = (keyword: string) => {
    const [diamond, ...marker] = shapes('g', `${keyword} g "G"`);
    expect(diamond).toMatchObject({ tag: 'polygon' });
    expect(paint(diamond).width).toBeLessThan(2);
    return marker;
  };
  const ends = (prim: Prim) => (prim as { d: [string, number, number][] }).d.map(([, x, y]) => [x, y]);

  it('exclusive: an X (p. 289)', () => {
    const lines = inside('xor').map(ends);
    expect(lines).toHaveLength(2);
    for (const [[x1, y1], [x2, y2]] of lines) expect(x1 !== x2 && y1 !== y2).toBe(true);
  });

  it('parallel: a plus (p. 292)', () => {
    const lines = inside('and').map(ends);
    expect(lines).toHaveLength(2);
    for (const [[x1, y1], [x2, y2]] of lines) expect(x1 === x2 || y1 === y2).toBe(true);
  });

  it('inclusive: a circle and nothing else (p. 291)', () => {
    expect(only(inside('or'))).toMatchObject({ tag: 'circle' });
  });

  it('complex: an asterisk (p. 294)', () => {
    expect(inside('complex')).toHaveLength(4);
  });

  it('event-based: the marker of an intermediate event with several triggers (p. 296)', () => {
    expect(inside('event-gateway').map(prim => prim.tag)).toEqual(['circle', 'circle', 'polygon']);
  });
});

describe('connectors', () => {
  const drawn = (...lines: string[]) => sceneOf('task a', 'task b', 'task c', ...lines);

  it('sequence flow: a solid line with a filled arrowhead (p. 95)', () => {
    const [line, head, ...rest] = drawn('a --> b').flow('a', 'b').prims;
    expect(paint(line).dash).toBeUndefined();
    expect(paint(head).fill).toBe('line');
    expect(rest).toEqual([]);
  });

  it('default flow: a slash at its start (p. 96)', () => {
    expect(marks(drawn('a ==> b', 'a --> c: "no"').flow('a', 'b').prims, 'bpmn-slash')).toHaveLength(1);
  });

  it('condition out of an activity: a small diamond, if there is another way out (p. 95)', () => {
    const { flow } = drawn('a --> b: "large"', 'a ==> c');
    expect(marks(flow('a', 'b').prims, 'bpmn-condition')).toHaveLength(1);
    expect(marks(flow('a', 'c').prims, 'bpmn-condition')).toHaveLength(0);
  });

  it('a name on the only way out is not a condition (p. 95)', () => {
    expect(marks(drawn('a --> b: "order"', 'a ~~> c').flow('a', 'b').prims, 'bpmn-condition')).toHaveLength(0);
  });

  it('condition out of a gateway: no diamond (p. 95)', () => {
    expect(marks(drawn('xor g', 'g --> a: "yes"', 'g --> b: "no"').flow('g', 'a').prims, 'bpmn-condition')).toHaveLength(0);
  });

  it('message flow: a dashed line, an open circle at its start and an open arrowhead (p. 119)', () => {
    const prims = sceneOf('pool p {', '  task a', '}', 'pool q {', '  task b', '}', 'a ~~> b').flow('a', 'b').prims;
    expect(paint(prims[0]).dash).toBeTruthy();
    expect(paint(only(marks(prims, 'bpmn-message-start'))).fill).toBe('node');
    expect(paint(only(marks(prims, 'bpmn-arrow-open'))).fill).toBe('node');
  });

  it('association: a dotted line without an arrowhead, or with an open one for a direction (p. 65)', () => {
    const plain = sceneOf('task a', 'note n "N"', 'a --- n').flow('a', 'n').prims;
    expect(plain).toHaveLength(1);
    expect(paint(plain[0]).dash?.split(' ')[0]).toBe('1');
    const directed = sceneOf('task a', 'data d "D"', 'a ..> d').flow('a', 'd').prims;
    expect(paint(directed[1])).toMatchObject({ fill: 'none', stroke: 'line' });
  });
});

describe('data, notes and participants', () => {
  it('data object: a page with a folded corner. A collection has three lines (p. 205)', () => {
    expect(shapes('d', 'data d "D"')).toHaveLength(2);
    expect(shapes('d', 'data:collection d "D"')).toHaveLength(5);
  });

  it('data input: an open arrow. Data output: a filled one (p. 213, 215)', () => {
    expect(marks(shapes('d', 'data:input d "D"'), 'bpmn-marker-filled')).toHaveLength(0);
    expect(marks(shapes('d', 'data:output d "D"'), 'bpmn-marker-filled')).toHaveLength(1);
  });

  it('annotation: a bracket that is open on one side (p. 69)', () => {
    const bracket = only(shapes('n', 'note n "N"')) as { d: [string, number, number][] };
    const [first, , , last] = bracket.d;
    expect(bracket.d).toHaveLength(4);
    expect(first[1]).toBe(last[1]);
    expect(first[2]).not.toBe(last[2]);
  });

  it('group: a rounded frame with dashes and dots (p. 67)', () => {
    const frame = only(marks(sceneOf('group g "G" {', '  task a', '}').item('g').prims, 'bpmn-group'));
    expect((frame as { rx?: number }).rx).toBeGreaterThan(0);
    expect(paint(frame).dash?.split(' ')).toHaveLength(4);
  });

  it('pool: its name behind a line. Lane: its name without one (p. 111, 304)', () => {
    const { item } = sceneOf('pool p "P" {', '  lane l "L" {', '    task a', '  }', '  lane m "M" {', '    task b', '  }', '}');
    expect(marks(item('p').prims, 'bpmn-pool-header')).toHaveLength(1);
    expect(only(item('l').prims.filter(prim => prim.tag !== 'text'))).toMatchObject({ tag: 'rect' });
  });

  it('lanes reach over the whole length of their pool (p. 304)', () => {
    const { item } = sceneOf('pool p "P" {', '  lane l "L" {', '    task a', '    task b', '    a --> b', '  }', '  lane m "M" {', '    task c', '  }', '}');
    const [pool, l, m] = ['p', 'l', 'm'].map(id => item(id).prims[0] as Extract<Prim, { tag: 'rect' }>);
    expect(l.x).toBe(m.x);
    expect(l.x + l.width).toBeCloseTo(pool.x + pool.width);
    expect(m.x + m.width).toBeCloseTo(pool.x + pool.width);
  });
});
