/**
 * How much of BPMN the language covers, measured on models it did not write.
 *
 * `corpus/miwg` has the reference models of the BPMN Model Interchange Working Group as text, and what each
 * one draws according to its own XML. The rows of `docs/conformance.md` are read from the page itself, so
 * the page cannot claim an element that does not draw.
 *
 * @vitest-environment node
 */

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { layoutGraph } from '../bpmn-layout';
import { parseSource } from '../bpmn-parser';
import type { BpmnDb, BpmnNode } from '../bpmn-parser';
import { validate } from '../bpmn-validate';
import { buildScene } from '../bpmn-scene';
import { inspect } from './support/layout-checks';

const HERE = dirname(fileURLToPath(import.meta.url));
const MODELS = resolve(HERE, 'corpus/miwg');
const PAGE = readFileSync(resolve(HERE, '../../../docs/conformance.md'), 'utf-8').replace(/\r\n/g, '\n');
interface Expected { counts: Record<string, number>; names: string[]; missing?: string[] }
const expected = JSON.parse(readFileSync(resolve(MODELS, 'expected.json'), 'utf-8')) as Record<string, Expected>;
const models = readdirSync(MODELS).filter(file => file.endsWith('.mmd')).map(file => file.slice(0, -4)).sort();
const read = (model: string) => parseSource(readFileSync(resolve(MODELS, `${model}.mmd`), 'utf-8'));

const words = (label: string | undefined) => (label ?? '').replace(/\\n/g, ' ').replace(/\s+/g, ' ').trim();

function kindOf(node: BpmnNode): string {
  const type = node.subtype ? `:${node.subtype}` : '';
  if (node.kind === 'event') {
    const place = node.attachedTo ? 'boundary' : node.throwing ? 'throw' : node.position;
    return `${place} ${node.subtype ?? 'none'}${node.nonInterrupting ? ' non-interrupting' : ''}`;
  }
  if (node.kind === 'gateway') return node.subtype === 'event' ? 'event-gateway' : node.subtype!;
  return node.kind === 'task' || node.kind === 'call' ? node.kind + type : node.kind;
}

function contentsOf(db: BpmnDb) {
  const counts: Record<string, number> = {};
  const count = (kind: string | undefined) => { if (kind) counts[kind] = (counts[kind] ?? 0) + 1; };
  for (const node of db.getNodes()) {
    count(kindOf(node));
    count(node.repeat);
    if (node.compensation) count('compensation');
  }
  for (const { kind } of db.getFlows()) {
    count(kind === 'message' ? 'message flow' : kind === 'association' ? kind : 'sequence flow');
    if (kind === 'default') count('default flow');
  }
  const pools = db.getPools().filter(pool => !pool.implicit);
  pools.forEach(() => count('pool'));
  db.getLanes().forEach(() => count('lane'));
  db.getGroups().forEach(() => count('group'));
  const named = [...db.getNodes(), ...db.getFlows(), ...pools, ...db.getLanes(), ...db.getGroups()];
  return { counts, names: named.filter(({ id, label }) => words(label) && words(label) !== id).map(({ label }) => words(label)).sort() };
}

describe('the reference models of the BPMN Model Interchange Working Group', () => {
  it('are all here', () => {
    expect(models).toHaveLength(22);
    expect(models).toEqual(Object.keys(expected).sort());
  });

  it.each(models)('%s holds what the published model draws', (model) => {
    const { db, issues } = read(model);
    expect(issues).toEqual([]);
    const { counts, names } = contentsOf(db);
    const want = { ...expected[model].counts };
    // Only an event sub-process starts with these. The text has a plain start in their place.
    for (const kind of ['start error', 'start compensation']) {
      if (!want[kind]) continue;
      expect(expected[model].missing?.join()).toContain('event sub-process');
      want['start none'] = (want['start none'] ?? 0) + want[kind];
      delete want[kind];
    }
    expect(counts).toEqual(want);
    expect(names).toEqual([...expected[model].names].sort());
  });

  it.each(models)('%s is drawn without a defect', (model) => {
    const { db } = read(model);
    expect(inspect(db, layoutGraph(db)).defects).toEqual([]);
  });

  it('the models of the Descriptive and the Analytic class are complete', () => {
    expect([expected['B.1.0'].missing, expected['B.2.0'].missing]).toEqual([undefined, undefined]);
    const { db } = read('B.2.0');
    expect(validate(db).filter(({ code }) => code !== 'ORPHAN_NODE' && code !== 'UNBALANCED_GATEWAY')).toEqual([]);
  });
});

describe('docs/conformance.md', () => {
  /** The rows of the table under a heading, as cells. */
  const table = (heading: string) => PAGE.split(`\n## ${heading}`)[1].split('\n## ')[0].split('\n')
    .filter(line => line.startsWith('| ')).slice(1).map(line => line.split('|').slice(1, -1).map(cell => cell.trim()));

  it.each(['Table 2.1', 'Table 2.2'])('%s: the syntax in every row draws', (heading) => {
    const rows = table(heading).filter(([, drawn]) => drawn === 'Yes');
    expect(rows.length).toBeGreaterThan(20);
    // The placeholders of the page: a and b are any two elements, t is the activity an event sits on.
    const given = ['task a', 'task b', 'task t'];
    const items = (db: BpmnDb) => buildScene(db, layoutGraph(db)).items.length;
    for (const [element, , syntax] of rows) {
      const codes = [...syntax.matchAll(/`([^`]+)`/g)].map(([, code]) => code);
      expect(codes.length, element).toBeGreaterThan(0);
      for (const code of codes) {
        const { db, issues } = parseSource(['process-map', ...given, code.replace('{ }', '{\ntask inner\n}')].join('\n'));
        expect(issues, `${element}: ${code}`).toEqual([]);
        expect(items(db), `${element}: ${code}`).toBeGreaterThan(items(parseSource(['process-map', ...given].join('\n')).db) + (code.includes('{ }') ? 1 : 0));
      }
    }
  });

  it('lists every reference model with what it lacks', () => {
    const rows = table('Reference models');
    expect(rows.map(([model]) => model)).toEqual(models);
    /** What `counts` adds about an element that it has counted already. */
    const extra = ['loop', 'parallel', 'sequential', 'compensation', 'default flow'];
    let all = 0;
    for (const [model, , total, missing] of rows) {
      const drawn = Object.entries(expected[model].counts).reduce((sum, [kind, value]) => sum + (extra.includes(kind) ? 0 : value), 0);
      expect(Number(total), model).toBe(drawn);
      expect(missing, model).toBe(expected[model].missing?.join('; ') ?? '');
      all += drawn;
    }
    expect(PAGE).toContain(`${all.toLocaleString('en-US')} of them`);
  });
});
