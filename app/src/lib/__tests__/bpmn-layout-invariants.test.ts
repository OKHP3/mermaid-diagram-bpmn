/**
 * What must hold for the drawing of every diagram: nothing is lost, cut off, or
 * drawn over something else.
 *
 * To look at a failing seed: `parseSource(randomDiagram(seed))`.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { fold } from '../bpmn-fold';
import { layoutGraph } from '../bpmn-layout';
import { parseSource } from '../bpmn-parser';
import { buildScene } from '../bpmn-scene';
import { inspect } from './support/layout-checks';
import { randomConversation, randomDiagram } from './support/random-diagram';

const EXAMPLES = resolve(dirname(fileURLToPath(import.meta.url)), '../../../examples');
const examples = readdirSync(EXAMPLES).filter(file => file.endsWith('.mmd')).sort();
const SEEDS = 400;

function draw(source: string, options = {}) {
  const { db, issues } = parseSource(source);
  expect(issues.filter(issue => issue.severity === 'error')).toEqual([]);
  const layout = layoutGraph(db, options);
  return { db, layout, scene: buildScene(db, layout) };
}

describe('layout invariants on the shipped examples', () => {
  it.each(examples)('%s has no defect and no flaw', (file) => {
    const { db, layout } = draw(readFileSync(resolve(EXAMPLES, file), 'utf-8'));
    expect(inspect(db, layout)).toEqual({ defects: [], flaws: [] });
  });

  it('holds for what a reader sees first, and for every sub-process on a page of its own', () => {
    for (const file of examples) {
      const { db } = parseSource(readFileSync(resolve(EXAMPLES, file), 'utf-8'));
      const pages = db.getNodes().filter(node => node.expanded).map(node => node.id);
      for (const focus of [undefined, ...pages]) {
        const shown = fold(db, { focus });
        expect(inspect(shown, layoutGraph(shown)), `${file} ${focus}`).toEqual({ defects: [], flaws: [] });
      }
    }
  });

  it.each([8, 20, 32])('holds at a font size of %i', (fontSize) => {
    for (const file of examples) {
      const { db, layout } = draw(readFileSync(resolve(EXAMPLES, file), 'utf-8'), { fontSize });
      expect(inspect(db, layout, fontSize).defects, file).toEqual([]);
    }
  });
});

describe('layout invariants on random diagrams', () => {
  it(`draws ${SEEDS} random diagrams without a defect, and nearly all without a flaw`, () => {
    const untidy: string[] = [];
    let elements = 0;
    for (let seed = 0; seed < SEEDS; seed++) {
      const { db, layout, scene } = draw(randomDiagram(seed));
      const { defects, flaws } = inspect(db, layout);
      expect(defects, `seed ${seed}`).toEqual([]);
      if (flaws.length) untidy.push(`seed ${seed}: ${flaws[0]}`);
      elements += db.getNodes().length;
      expect(scene.items.filter(item => item.kind === 'node')).toHaveLength(db.getNodes().length);
    }
    expect(elements).toBeGreaterThan(SEEDS * 5);
    expect(untidy.length / SEEDS, untidy.join('\n')).toBeLessThan(0.06);
  });

  it(`draws ${SEEDS} random conversations between pools without a defect, and nearly all without a flaw`, () => {
    const untidy: string[] = [];
    for (let seed = 0; seed < SEEDS; seed++) {
      const { db, layout } = draw(randomConversation(seed));
      const { defects, flaws } = inspect(db, layout);
      expect(defects, `seed ${seed}`).toEqual([]);
      if (flaws.length) untidy.push(`seed ${seed}: ${flaws[0]}`);
    }
    expect(untidy.length / SEEDS, untidy.join('\n')).toBeLessThan(0.05);
  });

  it('loses nothing when it may not search for the best paths', () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      for (const source of [randomDiagram(seed), randomConversation(seed)]) {
        const { db, layout } = draw(source, { maxWork: 0 });
        expect(inspect(db, layout).defects, `seed ${seed}`).toEqual([]);
      }
    }
  });

  it('gives the same drawing for the same source', () => {
    for (let seed = 0; seed < 60; seed++) {
      const source = randomDiagram(seed);
      expect(JSON.stringify(draw(source).layout)).toBe(JSON.stringify(draw(source).layout));
    }
  });

  it('lays out a thousand elements in reasonable time', () => {
    const lines = ['process-map', 'pool p "Process" {'];
    const flows: string[] = [];
    for (let lane = 0; lane < 10; lane++) {
      lines.push(`lane l${lane} "Lane ${lane}" {`);
      for (let i = 0; i < 100; i++) {
        lines.push(`${i % 6 === 3 ? 'xor' : 'task:user'} n${lane}_${i} "Step ${lane} ${i}"`);
        if (i) flows.push(`n${lane}_${i - 1} --> n${lane}_${i}`);
        if (i % 6 === 3 && i + 4 < 100) flows.push(`n${lane}_${i} --> n${(lane + 1) % 10}_${i + 4}: "branch"`);
      }
      lines.push('}');
    }
    const started = performance.now();
    const { layout } = draw([...lines, '}', ...flows].join('\n'));
    expect(layout.nodes).toHaveLength(1000);
    // About 0.3 s on a small machine. The limit only catches a change in complexity.
    expect(performance.now() - started).toBeLessThan(5000);
  });

  it.each([
    ['40 steps that all lead to each other', () => {
      const ids = Array.from({ length: 40 }, (_, i) => `t${i}`);
      return [...ids.map(id => `task ${id}`), ...ids.flatMap((a, i) => ids.slice(i + 1).map(b => `${a} --> ${b}`))];
    }],
    ['300 branches and their join', () => ['and split', 'and join', ...Array.from({ length: 300 }, (_, i) => `task t${i}\nsplit --> t${i}\nt${i} --> join`)]],
    ['2,000 named flows', () => [...Array.from({ length: 100 }, (_, i) => `task t${i}`), ...Array.from({ length: 2000 }, (_, i) => `t${i % 100} --> t${(i * 37 + 11) % 100}: "go"`)]],
  ])('does not freeze on %s', (_, lines) => {
    const started = performance.now();
    draw(['process-map', ...lines()].join('\n'));
    // Each takes about a second. Before the search had a budget, they took up to half a minute.
    expect(performance.now() - started).toBeLessThan(10000);
  });
});
