/**
 * Nothing that turns a diagram into something else may change or drop what the author wrote
 * without saying so. One file holds every converter to that rule, on random diagrams that use
 * the whole language: the readers of the skills, the layout script, the repair script, the
 * BPMN 2.0 file, the drafted process record, the numbered steps and the drawing in cells.
 *
 * The parser is the yardstick. A new kind of element belongs in `support/random-vocabulary.ts`, and the
 * first test fails until it is there.
 *
 * For a longer run: KEPT_SEEDS=5000 pnpm --filter @workspace/mermaid-diagram-bpmn exec vitest run content-kept
 */
import { describe, expect, it } from 'vitest';
import { drawInCells } from '../bpmn-ascii';
import type { BpmnDb, BpmnFlow, BpmnNode } from '../bpmn-db';
import { fold } from '../bpmn-fold';
import { labelRect, layoutGraph } from '../bpmn-layout';
import { ACTIVITY_MARKERS, DATA_ROLES, EVENT_TRIGGERS, GLOBAL_TASK_TYPES, KEYWORDS, TASK_TYPES, parseSource } from '../bpmn-parser';
import { bpmnSteps, stepsText } from '../bpmn-steps';
import { validate } from '../bpmn-validate';
import { exportBpmn } from '../exchange/export';
import { importBpmn } from '../exchange/import';
import { randomVocabulary } from './support/random-vocabulary';
// @ts-expect-error plain JavaScript shipped inside a portable skill
import { readBpmnBeta } from '../../../../skills/okhp3-visual-process-modeling/scripts/bpmn-beta-reader.mjs';
// @ts-expect-error plain JavaScript shipped inside a portable skill
import { normalizeBpmnBeta } from '../../../../skills/okhp3-visual-process-modeling/scripts/normalize-bpmn-beta.mjs';
// @ts-expect-error plain JavaScript shipped inside a portable skill
import { repairBpmnBeta } from '../../../../skills/okhp3-visual-process-modeling/scripts/repair-bpmn-beta.mjs';
// @ts-expect-error plain JavaScript shipped inside a portable skill
import { reverseBpmnBeta, toMarkdown, toYaml } from '../../../../skills/okhp3-bpmn-to-process-narrative/scripts/reverse-bpmn-beta.mjs';
// @ts-expect-error plain JavaScript shipped inside a portable skill
import { parseYaml } from '../../../../skills/okhp3-process-narrative-authoring/scripts/parse-yaml-minimal.mjs';

const SEEDS = Number(process.env.KEPT_SEEDS ?? 300);
const diagrams = Array.from({ length: SEEDS }, (_, seed) => {
  const text = randomVocabulary(seed);
  return { seed, text, db: parseSource(text).db };
});

/** A name as it reads: `\n` and `<br>` both break a line. */
const words = (label: string | null | undefined) => (label ?? '').replace(/\\n|<br\s*\/?>/gi, '\n');
const onOneLine = (label: string | null | undefined) => words(label).replace(/\s+/g, ' ').trim();

type Readable = Pick<BpmnDb, 'getNodes' | 'getFlows' | 'getPools' | 'getLanes' | 'getGroups'>;
/** Everything that a diagram says, apart from where its lines stand. */
function facts(db: Readable) {
  const lane = (node: BpmnNode) => db.getLanes().find(({ id, parentId, poolId }) =>
    id === node.laneId && (parentId === undefined ? node.laneParentId === undefined && poolId === node.poolId : parentId === node.laneParentId));
  return {
    nodes: db.getNodes().map(node => ({
      id: node.id, kind: node.kind, type: node.subtype ?? '', position: node.position ?? '', label: words(node.label),
      on: node.attachedTo ?? '', throws: !!node.throwing, goesOn: !!node.nonInterrupting, open: !!node.expanded,
      repeats: node.repeat ?? '', undoes: !!node.compensation, link: node.link?.href ?? '', tip: node.link?.tip ?? '',
      parent: node.parentId ?? '', pool: node.poolId ?? '', lane: words(lane(node)?.label),
      group: words(db.getGroups().find(({ id }) => id === node.groupId)?.label),
    })),
    flows: db.getFlows().map(({ source, target, kind, label, directed }) => ({ source, target, kind, label: words(label), directed: !!directed })),
    pools: db.getPools().filter(({ implicit }) => !implicit).map(({ id, label }) => ({ id, label: words(label) })),
    lanes: db.getLanes().map(({ label, poolId, parentId }) => [parentId ?? poolId, words(label)].join(': ')).sort(),
    groups: db.getGroups().map(({ label }) => words(label)).sort(),
  };
}
const views = (db: BpmnDb) => [...db.getViews()].sort();
/** The id in the process record that a `%% pns:` line gives an element. */
const traces = (text: string): Record<string, string> =>
  Object.fromEntries(readBpmnBeta(text).nodes.filter((node: { trace?: string }) => node.trace).map((node: { id: string; trace: string }) => [node.id, node.trace]));
const names = (db: BpmnDb) => [db.getDiagramTitle(), db.getAccTitle() ?? '', db.getAccDescription() ?? ''];

describe('the random diagrams', () => {
  it('have no errors, and use every keyword, type, trigger, marker and arrow', () => {
    const used = new Set<string>();
    for (const { seed, text, db } of diagrams) {
      const errors = [...parseSource(text).issues.filter(({ severity }) => severity === 'error'), ...validate(db).filter(({ code }) => code === 'UNDEFINED_NODE_REF')];
      expect(errors, `seed ${seed}`).toEqual([]);
      for (const [, head, marker] of text.matchAll(/^\s*([a-z-]+(?::[a-z-]+)?) .*?( [a-z]+)?(?: \{)?$/gm)) used.add(head).add((marker ?? '').trim());
      for (const [arrow] of text.matchAll(/-->|==>|~~>|---|\.\.>/g)) used.add(arrow);
    }
    const events = Object.entries(EVENT_TRIGGERS).flatMap(([trigger, places]) => places.map(place => `${place}:${trigger}`));
    const wanted = [
      // The other spelling of data has no place in a file of this project.
      ...Object.keys(KEYWORDS).filter(word => !word.startsWith('data-') && word !== 'boundary'), ...events, ...ACTIVITY_MARKERS,
      ...TASK_TYPES.map(type => `task:${type}`), ...GLOBAL_TASK_TYPES.map(type => `call:${type}`), ...DATA_ROLES.map(role => `data:${role}`),
      'click', '-->', '==>', '~~>', '---', '..>',
    ];
    expect(wanted.filter(word => !used.has(word))).toEqual([]);
  });
});

describe('content is kept by', { timeout: 30_000 + 20 * SEEDS }, () => {
  it('the reader that the skills share', () => {
    for (const { seed, text, db } of diagrams) {
      const model = readBpmnBeta(text);
      const nodes = model.nodes.map((node: BpmnNode) => ({ ...node, link: model.links.findLast((link: { id: string }) => link.id === node.id) }));
      const read = facts({ getNodes: () => nodes, getFlows: () => model.flows, getPools: () => model.pools, getLanes: () => model.lanes, getGroups: () => model.groups });
      expect(read, `seed ${seed}`).toEqual(facts(db));
    }
  });

  it('the layout script, which changes nothing the second time', () => {
    for (const { seed, text, db } of diagrams) {
      const { normalized } = normalizeBpmnBeta(text);
      const after = parseSource(normalized).db;
      expect([facts(after), names(after), views(after), traces(normalized)], `seed ${seed}`).toEqual([facts(db), names(db), views(db), traces(text)]);
      expect(normalizeBpmnBeta(normalized).normalized, `seed ${seed}`).toBe(normalized);
    }
  });

  it('the repair script: it leaves a good diagram alone, and a repaired one says what it said before', () => {
    /** A name without quotes that reads as a marker or a comment is a different diagram, not a damaged one. */
    const ambiguous = /^(loop|%%.*)$/;
    const damage: [string, (line: string) => string][] = [
      ['a name without quotes', line => line.replace(/^(\s*(?!click)[a-z][\w:-]* \S+) "([^"]*)"/, (all, head, name) => (ambiguous.test(name) ? all : `${head} ${name}`))],
      ['three dots', line => line.replace(/^(\s*\S+) --- /, '$1 ... ')],
      ['a dashed arrow', line => line.replace(/^(\S+) ~~> /, '$1 -.-> ')],
      ['event as a keyword', line => line.replace(/^(\s*)intermediate:(message|timer)\b/, '$1event:$2')],
      ['a trace without %%', line => line.replace(/^(\s*)%% pns:/, '$1# pns:')],
      ['no header', line => (line === 'process-map' ? '%% no header' : line)],
    ];
    const repaired = new Set<string>();
    for (const { seed, text, db } of diagrams) {
      expect(repairBpmnBeta(text), `seed ${seed}`).toMatchObject({ repaired: text, repairs_applied: [] });
      for (const [what, harm] of damage) {
        const harmed = text.split('\n').map(harm).join('\n');
        if (harmed === text) continue;
        const result = repairBpmnBeta(harmed);
        // It may leave a line to a person. It may not guess wrong.
        if (!result.valid) continue;
        repaired.add(what);
        const after = parseSource(result.repaired).db;
        expect([facts(after), names(after), views(after), traces(result.repaired)], `seed ${seed}, ${what}`).toEqual([facts(db), names(db), views(db), traces(text)]);
      }
    }
    expect([...repaired].sort()).toEqual(damage.map(([what]) => what).sort());
  });

  it('a BPMN 2.0 file, there and back, apart from what the report names', () => {
    for (const { seed, text, db } of diagrams) {
      const at = `seed ${seed}`;
      const { xml, report } = exportBpmn(text);
      const said = (code: string) => new Set(report.notes.filter(note => note.code === code).flatMap(({ ids }) => ids));
      const [moved, beside, second, plain, unnamed, unlinked, dissolved, framed] =
        ['process-data', 'drawn-in-lane', 'second-default', 'default-not-allowed', 'link-label', 'links', 'group-left-out', 'drawn-in-group'].map(said);
      const opened = importBpmn(xml, { ids: 'keep' });
      const back = parseSource(opened.text);
      expect(back.issues.filter(({ severity }) => severity === 'error'), at).toEqual([]);
      const [before, after] = [facts(db), facts(back.db)];

      /** What the report says about an element, done to the original. */
      const expected = before.nodes.map(node => {
        const now = after.nodes.find(({ id }) => id === node.id);
        const unlink = unlinked.has(node.id) ? { link: '', tip: '' } : {};
        if (moved.has(node.id)) return { ...node, ...unlink, parent: now?.parent, lane: now?.lane, group: now?.group };
        // A sub-process whose only contents were inputs and outputs has nothing left to open.
        const emptied = node.open && db.getNodes().filter(({ parentId }) => parentId === node.id).every(({ id }) => moved.has(id))
          && !db.getLanes().some(({ parentId }) => parentId === node.id);
        return { ...node, ...unlink, ...(beside.has(node.id) ? { lane: now?.lane, pool: now?.pool } : {}), ...(framed.has(node.id) ? { group: now?.group } : {}), ...(emptied ? { open: false } : {}) };
      });
      const flat = (name: string) => name.replace(/\s+/g, ' ').trim();
      // One name fits in the file, and the report says so when there are two.
      expect(names(back.db).map(flat), at).toEqual([db.getDiagramTitle(), db.getDiagramTitle() ? '' : db.getAccTitle() ?? '', db.getAccDescription() ?? ''].map(flat));
      const closed = (from: BpmnDb) => views(from).filter(([id, view]) => view === 'collapsed' && from.getNodes().some(node => node.id === id && node.expanded)).map(([id]) => id);
      expect(closed(back.db), at).toEqual(closed(db).filter(id => after.nodes.some(node => node.id === id && node.open)));
      const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);
      expect([...after.nodes].sort(byId), at).toEqual([...expected].sort(byId));

      const sequence = (kind: BpmnFlow['kind']) => (kind === 'conditional' ? 'sequence' : kind);
      const line = ({ source, target, kind, label, directed }: (typeof before.flows)[number]) => [source, target, sequence(kind), label.trim(), directed].join(' | ');
      const flows = before.flows.map((flow, i) => {
        const { id } = db.getFlows()[i];
        return line({ ...flow, ...(second.has(id) || plain.has(id) ? { kind: 'sequence' as const } : {}), ...(unnamed.has(id) ? { label: '' } : {}) });
      });
      expect(after.flows.map(line).sort(), at).toEqual(flows.sort());
      expect([...after.pools].sort(byId), at).toEqual([...before.pools].sort(byId));
      expect(after.lanes, at).toEqual(before.lanes);
      // A group of notes alone can lose all of them to the frames over it. The report on opening names it.
      const overlapped = opened.report.losses.filter(({ code }) => code === 'group-overlap' || code === 'group-empty').flatMap(({ items }) => items.map(({ id }) => id));
      const gone = db.getGroups().filter(({ id }) => dissolved.has(id) || overlapped.includes(id));
      expect(db.getNodes().filter(({ id, groupId }) => gone.some(group => group.id === groupId) && !framed.has(id) && !moved.has(id)), at).toEqual([]);
      const leftOut = gone.map(({ label }) => words(label));
      expect([...after.groups, ...leftOut].sort(), at).toEqual(before.groups);
    }
  });

  it('the drafted process record, in YAML and in Markdown', () => {
    for (const { seed, text, db } of diagrams) {
      const at = `seed ${seed}`;
      const { pns } = reverseBpmnBeta(text, { date: '2027-01-01' });
      expect(parseYaml(toYaml(pns)), at).toEqual(pns);
      const markdown = onOneLine(toMarkdown(pns));
      const traced = traces(text);
      const ref = (id: string) => traced[id] ?? id;
      const { activities, events, structural_gateways, data_objects, annotations, groups, flows } = pns.activity_sequence;
      const entries = [...activities, ...events, ...structural_gateways, ...data_objects, ...annotations, ...pns.decision_points, ...pns.exception_paths];
      const roles = new Map<string, { role_name: string }>(pns.roles_and_raci.roles.map((role: { role_id: string }) => [role.role_id, role]));

      const missing: string[] = [];
      const need = (what: string, there: unknown) => { if (!there) missing.push(what); };
      for (const node of facts(db).nodes) {
        const own = entries.filter(({ id }) => id === ref(node.id));
        need(`element ${node.id}`, own.length);
        if (!own.length) continue;
        const says = (test: (entry: Record<string, unknown>) => unknown) => own.some(test);
        need(`name of ${node.id}`, !node.label || says(entry => [entry.description, entry.label, entry.name, entry.text].some(name => words(name as string) === node.label)));
        need(`name of ${node.id} in Markdown`, markdown.includes(onOneLine(node.label)));
        need(`link of ${node.id}`, !node.link || says(entry => (entry.link as { href?: string } | undefined)?.href === node.link));
        need(`sub-process around ${node.id}`, !node.parent || node.on || says(entry => entry.part_of === ref(node.parent)));
        need(`sub-process around ${node.id} in Markdown`, !node.parent || node.on || markdown.includes(`part of \`${ref(node.parent)}\``));
        need(`group around ${node.id}`, !node.group || groups.some((group: { name: string; members: string[] }) => words(group.name) === node.group && group.members.includes(ref(node.id))));
        if (['task', 'call', 'subprocess'].includes(node.kind)) {
          need(`type of ${node.id}`, says(entry => (entry.task_type ?? '') === node.type));
          need(`markers of ${node.id}`, says(entry => !!entry.repeats === !!node.repeats && !!entry.compensation === node.undoes));
          const role = onOneLine(roles.get(own[0].actor_role_id)?.role_name);
          const place = onOneLine(node.lane || facts(db).pools.find(({ id }) => id === node.pool)?.label);
          need(`role of ${node.id}`, !place || role.startsWith(place));
        }
        if (node.kind === 'event') need(`trigger of ${node.id}`, says(entry => (entry.trigger ?? '') === node.type));
        if (node.on) need(`host of ${node.id}`, says(entry => entry.attached_to === ref(node.on) && (node.type === 'compensation' || entry.interrupting === !node.goesOn)));
        else if (node.position === 'intermediate') need(`direction of ${node.id}`, says(entry => entry.behavior === (node.throws ? 'emits' : 'waits_for')));
        if (node.kind === 'data') need(`role of ${node.id}`, says(entry => (entry.role ?? '') === node.type));
      }
      for (const { id, label } of facts(db).pools) need(`pool ${id}`, db.getNodes().some(node => node.poolId === id) || [...roles.values()].some(role => role.role_name.startsWith(words(label))));
      expect(missing, at).toEqual([]);
      expect(flows.map((flow: { from: string; to: string; kind: string; label: string; directed?: boolean }) => [flow.from, flow.to, flow.kind, words(flow.label), !!flow.directed]), at)
        .toEqual(facts(db).flows.map(({ source, target, kind, label, directed }) => [ref(source), ref(target), kind, label, directed]));
    }
  });

  it('the numbered steps, which leave out groups and the kind of a task', () => {
    for (const { seed, text, db } of diagrams) {
      const result = bpmnSteps(text, { views: false });
      const written = onOneLine(stepsText(result));
      const ids = new Set<string>();
      const collect = (steps: typeof result.steps) => steps.forEach(step => { ids.add(step.id); collect(step.steps); });
      collect(result.steps);
      const said = written.toLowerCase();
      const missing = [
        ...facts(db).nodes.flatMap(({ id, label, link }) => [...(written.includes(onOneLine(label)) ? [] : [`name of ${id}`]), ...(written.includes(link) ? [] : [`link of ${id}`])]),
        ...facts(db).flows.filter(({ label }) => !said.includes(onOneLine(label).toLowerCase())).map(({ source, target }) => `name of ${source} to ${target}`),
        ...facts(db).nodes.filter(({ id, lane }) => ids.has(id) && !written.includes(onOneLine(lane))).map(({ id }) => `lane of ${id}`),
      ];
      expect(missing, `seed ${seed}`).toEqual([]);
    }
  });

  it('the layout and the drawing in cells', () => {
    for (const { seed, db } of diagrams) {
      const shown = fold(db, { views: false });
      const layout = layoutGraph(shown);
      expect(layout.nodes.map(({ id }) => id).sort(), `seed ${seed}`).toEqual(db.getNodes().map(({ id }) => id).sort());
      expect(layout.edges.map(({ id }) => id).sort(), `seed ${seed}`).toEqual(db.getFlows().map(({ id }) => id).sort());
      const drawn = drawInCells(shown, layout)!;
      // About one diagram in 1,500 puts the name of a short connector a few pixels over a step or its name. Cells are coarser, so there it can hide a name.
      const crowded = (node: (typeof layout.nodes)[number]) => layout.edges.some(({ label }) => {
        if (!label) return false;
        const { x1, y1, x2, y2 } = labelRect(label);
        const box = { x1: node.x - node.width / 2, y1: node.y - node.height / 2, x2: node.x + node.width / 2, y2: node.y + node.height / 2 };
        return [box, ...(node.label ? [labelRect(node.label)] : [])].some(own => x1 < own.x2 && x2 > own.x1 && y1 < own.y2 && y2 > own.y1);
      });
      const missing = layout.nodes.filter(node => !crowded(node)).flatMap(({ id, label }) => (label?.lines ?? []).filter(line => !drawn.includes(line.trim())).map(line => `${id}: ${line}`));
      expect(missing, `seed ${seed}`).toEqual([]);
    }
  });
});
