/**
 * Opening and saving BPMN 2.0 files, which only the skills do (DEC-037). The plugin and the site do not import
 * this code. `corpus/miwg/published` holds four files of the BPMN Model Interchange Working Group as published.
 *
 * @vitest-environment node
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import type { BpmnDb } from '../bpmn-db';
import { fold } from '../bpmn-fold';
import { parseSource } from '../bpmn-parser';
import { exportBpmn } from '../exchange/export';
import { importBpmn, quote } from '../exchange/import';
import { findDiagrams } from '../exchange/markdown';
import { decodeXml, parseXml } from '../exchange/xml';
import type { XmlElement } from '../exchange/xml';
import { randomDiagram, randomLevels } from './support/random-diagram';
// @ts-expect-error plain JavaScript shipped inside a portable skill
import { validateBpmnBeta } from '../../../../skills/okhp3-visual-process-modeling/scripts/validate-bpmn-beta.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../../..');
const MIWG = resolve(HERE, 'corpus/miwg');
const EXAMPLES = resolve(ROOT, 'app/examples');
const SCRIPT = resolve(ROOT, 'skills/okhp3-visual-process-modeling/scripts/bpmn-exchange.mjs');

const wrap = (body: string) =>
  `<?xml version="1.0"?><definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" targetNamespace="x">${body}</definitions>`;
const words = (label: string | undefined) => (label ?? '').replace(/\\n/g, ' ').replace(/\s+/g, ' ').trim();
const count = (list: (string | undefined)[]) => {
  const counts: Record<string, number> = {};
  for (const item of list) if (item) counts[item] = (counts[item] ?? 0) + 1;
  return counts;
};
const everyTag = (el: XmlElement): XmlElement[] => [el, ...el.children.flatMap(everyTag)];

/** What a text says, without its ids, which an import writes anew. */
function meaning(text: string) {
  const { db, issues } = parseSource(text);
  expect(issues.filter(({ severity }) => severity === 'error')).toEqual([]);
  const pools = db.getPools();
  const names = new Map<string, string>([
    // Lanes without a pool come back in a pool, since the skills write only one spelling.
    ...pools.map(pool => [pool.id, `pool ${pool.implicit ? (pool.laneIds.length ? 'Process' : '') : words(pool.label)}`] as const),
    ...db.getNodes().map(node => [node.id, [node.kind, node.subtype, node.position, words(node.label), node.throwing,
      node.nonInterrupting, node.repeat, node.compensation, node.expanded].join('|')] as const),
  ]);
  const at = (id: string | undefined) => (id === undefined ? '' : names.get(id));
  return {
    nodes: db.getNodes().map(node => [at(node.id), at(node.parentId), at(node.attachedTo), db.getViews().get(node.id)].join(' @ ')).sort(),
    flows: db.getFlows().map(flow => [flow.kind, words(flow.label), at(flow.source), at(flow.target)].join(' > ')).sort(),
    pools: pools.map(pool => at(pool.id)).sort(),
    lanes: db.getLanes().map(lane => words(lane.label)).sort(),
  };
}

describe('a file that a BPMN tool wrote', () => {
  const answers = JSON.parse(readFileSync(join(MIWG, 'expected.json'), 'utf8')) as Record<string, { counts: Record<string, number>; names: string[] }>;
  const contents = (db: BpmnDb) => count([
    ...db.getNodes().flatMap(node => [
      node.kind === 'event'
        ? `${node.attachedTo ? 'boundary' : node.throwing ? 'throw' : node.position} ${node.subtype ?? 'none'}${node.nonInterrupting ? ' non-interrupting' : ''}`
        : node.kind === 'gateway' ? (node.subtype === 'event' ? 'event-gateway' : node.subtype)
        : (node.kind === 'task' || node.kind === 'call') && node.subtype ? `${node.kind}:${node.subtype}` : node.kind,
      node.repeat, node.compensation ? 'compensation' : undefined]),
    ...db.getFlows().flatMap(({ kind }) => [
      kind === 'message' ? 'message flow' : kind === 'association' ? kind : 'sequence flow',
      kind === 'default' ? 'default flow' : undefined]),
    ...db.getPools().filter(pool => !pool.implicit).map(() => 'pool'),
    ...db.getLanes().map(() => 'lane'),
    ...db.getGroups().map(() => 'group'),
  ]);

  it.each(readdirSync(join(MIWG, 'published')))('%s holds what the published model draws, and comes back the same', file => {
    const { text, report } = importBpmn(decodeXml(readFileSync(join(MIWG, 'published', file))));
    expect(report.diagnostics.filter(({ severity }) => severity === 'error')).toEqual([]);
    // The text also has what a closed call hides. The answer key was counted from the picture.
    const drawn = fold(parseSource(text).db);
    const { counts, names } = answers[file.replace('.bpmn', '')];
    expect(contents(drawn)).toEqual(counts);
    const labels = new Set([...drawn.getNodes(), ...drawn.getFlows(), ...drawn.getPools(), ...drawn.getLanes(), ...drawn.getGroups()].map(({ label }) => words(label)));
    expect(names.filter(name => !labels.has(words(name)))).toEqual([]);
    expect(meaning(importBpmn(exportBpmn(text).xml).text)).toEqual(meaning(text));
    expect(validateBpmnBeta(text).errors).toEqual([]);
  });

  it('puts a pool around lanes that have none, and says so', () => {
    const { text, report } = importBpmn(wrap('<process id="P" name="Sale"><laneSet id="s"><lane id="a" name="Shop"><flowNodeRef>t</flowNodeRef></lane></laneSet><task id="t" name="Sell"/></process>'));
    expect(text).toContain('pool p1 "Sale" {\n  lane a "Shop" {\n    task t "Sell"');
    expect(validateBpmnBeta(text).errors).toEqual([]);
    expect(report.losses.map(({ code }) => code)).toContain('lanes-without-pool');
  });

  it('keeps the words of a description or a note that is written with formatting', () => {
    const html = 'xmlns:x="http://www.w3.org/1999/xhtml"';
    const { text, report } = importBpmn(wrap(`<process id="P"><task id="t" name="Approve"><documentation textFormat="text/html"><x:style ${html}>p { color: red }</x:style><x:p ${html}>Two people <x:b>must</x:b> approve.</x:p><x:p ${html}>No exceptions.</x:p></documentation></task><task id="u" name="File"><documentation><x:img ${html} src="a.png"/></documentation></task><textAnnotation id="n"><text>Ask <x:i ${html}>first</x:i>, then sign</text></textAnnotation></process>`));
    expect(report.documentation).toEqual([{ id: 't', name: 'Approve', text: 'Two people must approve.\nNo exceptions.' }]);
    expect(text).toContain('"Ask first, then sign"');
    expect(report.losses.map(({ message }) => message).join('\n')).toMatch(/pictures in descriptions/);

    const table = `<x:table ${html}>
      <x:tr><x:th>Task</x:th><x:th>Due</x:th></x:tr>
      <x:tr><x:td>Ap<x:b>prove</x:b></x:td><x:td>today</x:td></x:tr>
    </x:table>`;
    const imported = importBpmn(wrap(`<process id="P">
      <task id="t"><documentation>${table}</documentation></task>
      <textAnnotation id="n"><text>${table}</text></textAnnotation>
    </process>`));
    expect(imported.report.documentation[0].text).toBe('Task Due\nApprove today');
    expect(imported.text).toContain('"Task Due\\nApprove today"');
  });

  it('says what it leaves out, also what it has never heard of', () => {
    const { report } = importBpmn(wrap('<process id="P"><task id="t" name="T"><documentation>Why</documentation><rendering id="r"/></task><laneSetX id="z"/></process>'));
    expect(report.documentation).toEqual([{ id: 't', name: 'T', text: 'Why' }]);
    const messages = report.losses.map(({ message }) => message).join('\n');
    expect(messages).toMatch(/rendering/);
    expect(messages).toMatch(/laneSetX/);
  });

  it('keeps processes without a pool apart, with their names, there and back', () => {
    const file = wrap('<process id="P" name="Sales"><task id="a" name="Sell"/></process><process id="Q" name="Support"><task id="b" name="Help"/></process>');
    const { text, report } = importBpmn(file);
    expect(text).toContain('pool p1 "Sales" {\n  task a "Sell"\n}\n\npool p2 "Support" {\n  task b "Help"\n}');
    expect(validateBpmnBeta(text).errors).toEqual([]);
    expect(report.losses.map(({ code, items }) => [code, items.map(({ name }) => name)])).toEqual([['pool-added', ['Sales', 'Support']]]);
    const back = everyTag(parseXml(exportBpmn(text, { ids: report.ids }).xml)).filter(({ name }) => name === 'process');
    expect(back.map(({ attrs, children }) => [attrs.get('name'), children.map(child => child.attrs.get('id'))])).toEqual([['Sales', ['a']], ['Support', ['b']]]);
  });

  it('checks each process name against its own pool, call or title', () => {
    const missing = (body: string) => importBpmn(wrap(body)).report.losses
      .filter(({ code }) => code === 'process-name')
      .flatMap(({ items }) => items.map(({ id, name }) => [id, name]));
    const company = '<participant id="S" name="Company" processRef="P"/>';
    const sales = '<process id="P" name="Sales"><task id="a" name="Sales"/></process>';
    const lost = [['P', 'Sales']];
    expect(missing(`<collaboration id="C">${company}</collaboration>${sales}`)).toEqual(lost);
    expect(missing(`<collaboration id="C">${company}<participant id="X" name="Sales"/></collaboration>${sales}`)).toEqual(lost);
    expect(missing(`<collaboration id="C" name="Sales">${company}</collaboration>${sales}`)).toEqual(lost);
    expect(missing(`<collaboration id="C"><participant id="S" name="Sales" processRef="P"/></collaboration>${sales}`)).toEqual([]);

    // The call preserves Q's name. P has the same name, but its pool says Company.
    const caller = '<process id="P" name="Sales"><callActivity id="a" name="Sales" calledElement="Q"/></process>';
    const called = '<process id="Q" name="Sales"><task id="b" name="Sell"/></process>';
    expect(missing(`<collaboration id="C">${company}</collaboration>${caller}${called}`)).toEqual(lost);
    // The name of a process on its own is the title, so nothing is lost.
    expect(importBpmn(wrap('<process id="P" name="Sales"><task id="a" name="Sell"/></process>')).report.losses).toEqual([]);
  });

  it('writes no keyword as an id', () => {
    const { text, report } = importBpmn(wrap('<process id="P"><startEvent id="start"/><task id="task" name="T"/><sequenceFlow id="f" sourceRef="start" targetRef="task"/></process>'));
    expect(report.diagnostics.map(({ code }) => code)).not.toContain('KEYWORD_AS_ID');
    expect(text).toContain('s1 --> t1');
    expect(report.ids).toMatchObject({ s1: 'start', t1: 'task' });
  });

  it('ends when two processes call each other', () => {
    const { text } = importBpmn(wrap('<process id="A"><callActivity id="a" calledElement="B"/></process><process id="B"><callActivity id="b" calledElement="A"/></process>'));
    expect(text).toContain('call a');
    expect(text).toContain('call b');
  });

  it.each([
    ['a document type, where entities are declared', '<!DOCTYPE d [<!ENTITY x SYSTEM "file:///etc/passwd">]><d>&x;</d>', /document type/],
    ['an entity', '<d>&x;</d>', /not a character reference/],
    ['a character that XML bars', '<d>&#0;</d>', /not a character/],
    ['an element that is not closed', '<a><b></a>', /Line 1/],
    ['two root elements', '<a/><b/>', /Line 1/],
    ['an attribute twice', '<a x="1" x="2"/>', /Line 1/],
    ['an undeclared prefix', '<p:a/>', /Line 1/],
    ['nothing', '', /Line 1/],
    ['more levels than a model has', '<a>'.repeat(300) + '</a>'.repeat(300), /too deep/],
  ])('refuses %s', (_, xml, message) => {
    expect(() => parseXml(xml)).toThrow(message);
  });

  it('refuses XML that is not BPMN, and a zip', () => {
    expect(() => importBpmn('<svg/>')).toThrow(/not a BPMN 2\.0 file/);
    expect(() => decodeXml(Buffer.from('PK\u0003\u0004'))).toThrow(/zip/);
  });

  it('reads UTF-16, Latin-1 and CDATA', () => {
    const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('<a>é</a>', 'utf16le')]);
    const latin = Buffer.from('<?xml version="1.0" encoding="ISO-8859-1"?><a>é</a>', 'latin1');
    expect(parseXml(decodeXml(utf16)).text).toBe('é');
    expect(parseXml(decodeXml(latin)).text).toBe('é');
    expect(parseXml('<a><![CDATA[1 < 2]]></a>').text).toBe('1 < 2');
  });
});

describe('a file for another BPMN tool', () => {
  const texts = [EXAMPLES, MIWG].flatMap(folder =>
    readdirSync(folder).filter(name => name.endsWith('.mmd')).map(name => [name, readFileSync(join(folder, name), 'utf8')] as const));

  it.each(texts)('%s comes back as the same process, and every part has a place in the drawing', (_, text) => {
    const { xml } = exportBpmn(text);
    expect(meaning(importBpmn(xml).text)).toEqual(meaning(text));
    const all = everyTag(parseXml(xml));
    const ids = all.filter(({ name }) => !name.startsWith('BPMN')).flatMap(({ attrs }) => attrs.get('id') ?? []);
    expect(new Set(ids).size).toBe(ids.length);
    const drawn = new Set(all.flatMap(({ attrs }) => attrs.get('bpmnElement') ?? []));
    expect([...drawn].filter(id => !ids.includes(id))).toEqual([]);
    const flows = all.filter(({ name }) => /^(sequenceFlow|messageFlow|association)$/.test(name));
    expect(flows.filter(({ attrs }) => !drawn.has(attrs.get('id')!)).map(({ attrs }) => attrs.get('id'))).toEqual([]);
  });

  it('gives a folded sub-process a drawing of its own', () => {
    const { xml } = exportBpmn('process-map\nsubprocess a "A" {\n  task b "B"\n}\na@{ view: collapsed }\n');
    expect(xml.match(/<bpmndi:BPMNDiagram /g)).toHaveLength(2);
    expect(xml).toContain('bpmnElement="b"');
    expect(importBpmn(xml).text).toContain('view: collapsed');
  });

  it('says that the links of steps are left out', () => {
    const { xml, report } = exportBpmn('process-map\ntask a "A"\ntask b "B"\na --> b\nclick a href "story.md#a" "Why"\n');
    expect(report.notes).toContainEqual(expect.objectContaining({ code: 'links', ids: ['a'] }));
    expect(xml).not.toContain('story.md');
  });

  it('says that a second default path is written as an ordinary one', () => {
    const { xml, report } = exportBpmn('process-map\nxor g "Which?"\ntask a "A"\ntask b "B"\ng ==> a\ng ==> b\n');
    expect(report.notes.find(({ code }) => code === 'second-default')?.ids).toHaveLength(1);
    expect(everyTag(parseXml(xml)).filter(({ attrs }) => attrs.has('default'))).toHaveLength(1);
  });

  const back = (text: string) => importBpmn(exportBpmn(text).xml, { ids: 'keep' });
  const inGroup = (text: string) => parseSource(text).db.getNodes().filter(({ groupId }) => groupId !== undefined).map(({ id }) => id);

  it('keeps a group in a sub-process or call apart from what is around it', () => {
    for (const block of ['subprocess', 'call']) {
      const text = `process-map\n${block} a "A" {\n  group g "G" {\n    task b "B"\n    task c "C"\n    task d "D"\n    b --> c\n    c --> d\n  }\n}\ntask e "E"\na --> e\n`;
      expect(inGroup(back(text).text)).toEqual(['b', 'c', 'd']);
    }
  });

  it('keeps a group that is drawn as large as the one step in it', () => {
    const box = '<b:Bounds x="100" y="100" width="100" height="80"/>';
    const { text, report } = importBpmn(wrap(`<process id="P"><task id="a" name="A"/><group id="g" categoryValueRef="v"/></process><category id="k"><categoryValue id="v" value="G"/></category>
      <d:BPMNDiagram xmlns:d="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:b="http://www.omg.org/spec/DD/20100524/DC"><d:BPMNPlane bpmnElement="P"><d:BPMNShape bpmnElement="a">${box}</d:BPMNShape><d:BPMNShape bpmnElement="g">${box}</d:BPMNShape></d:BPMNPlane></d:BPMNDiagram>`), { ids: 'keep' });
    expect(inGroup(text)).toEqual(['a']);
    expect(report.losses.map(({ code }) => code)).toEqual(['positions']);
  });

  it('keeps every link of a note or data to the steps of one folded sub-process', () => {
    const { text, report } = back('process-map\nsubprocess a "A" {\n  task b "B"\n  task c "C"\n}\nnote n "Applies here"\ndata d "D"\nn --- b\nn --- c\nd ..> b\nd ..> c\na@{ view: collapsed }\n');
    for (const link of ['n --- b', 'n --- c', 'd ..> b', 'd ..> c']) expect(text).toContain(link);
    expect(report.losses.map(({ code }) => code).sort()).toEqual(['positions', 'several-diagrams']);
  });

  it('keeps the description of a diagram, and an open sub-process with empty lanes', () => {
    for (const said of ['accDescr: One line', 'accDescr {\n  Two lines, one with #125; in it\n  the other without\n}']) {
      const text = `process-map\naccTitle: T\n${said}\n\nsubprocess t "T" {\n  lane l "L" {\n  }\n}\n`;
      expect(back(text).text).toBe(text);
    }
  });

  it('gives a link event without a name none', () => {
    const { db } = parseSource(back('process-map\nstart s\nthrow:link i\ns --> i\n').text);
    expect(db.getNodes().find(({ id }) => id === 'i')?.label).toBeFalsy();
  });

  it('pairs no link events that the text does not pair, and reports a second name', () => {
    const labels = (text: string) => parseSource(text).db.getNodes().filter(({ kind }) => kind === 'event').map(({ id, label }) => [id, label ?? '']).sort();
    const pair = 'process-map\ntask t "T"\nt --> i\nthrow:link i\nintermediate:link j "i"\nj --> u\ntask u "U"\n';
    expect(labels(back(pair).text)).toEqual([['i', ''], ['j', 'i']]);
    const from = (name: string, link: string) => importBpmn(wrap(`<process id="P"><task id="t" name="T"/><intermediateThrowEvent id="Billing" ${name}><linkEventDefinition id="x" name="${link}"/></intermediateThrowEvent></process>`), { ids: 'keep' });
    expect(from('', 'Billing').text).toContain('throw:link Billing "Billing"');
    expect(from('name="Go to billing"', 'A').report.losses.map(({ code }) => code)).toContain('link-name');
  });

  it('reports a category that a step names outside its group, names on data that are not drawn, and markup', () => {
    const box = (id: string, x: number, w = 100) => `<d:BPMNShape bpmnElement="${id}"><b:Bounds x="${x}" y="0" width="${w}" height="80"/></d:BPMNShape>`;
    const codes = (body: string) => importBpmn(wrap(body), { ids: 'keep' }).report.losses.map(({ code, count }) => `${code.split('.')[0]} ${count}`);
    const ref = '<categoryValueRef>v</categoryValueRef>';
    const outside = codes(`<process id="P"><task id="a" name="A">${ref}</task><task id="b" name="B">${ref}</task><group id="g" categoryValueRef="v"/></process><category id="k"><categoryValue id="v" value="G"/></category>
      <d:BPMNDiagram xmlns:d="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:b="http://www.omg.org/spec/DD/20100524/DC"><d:BPMNPlane bpmnElement="P">${box('a', 10)}${box('b', 500)}${box('g', 0, 120)}</d:BPMNPlane></d:BPMNDiagram>`);
    expect(outside).toContain('left-out-categories 1');
    expect(codes('<process id="P"><task id="a" name="A"/><dataObject id="o" name="Order"/><dataObjectReference id="r" name="Ref" dataObjectRef="o"/></process>')).toEqual(['data-name 1']);
    for (const drawn of ['Order [Paid]', 'Order&#10;'])
      expect(codes(`<process id="P"><task id="a" name="A"/><dataObject id="o" name="Order"/><dataObjectReference id="r" name="${drawn}" dataObjectRef="o"/></process>`)).toEqual([]);
    expect(codes('<process id="P"><task id="a" name="A"/><task id="b" name="B"/><sequenceFlow id="f" name="To C:\\new" sourceRef="a" targetRef="b"/></process>')).toEqual(['literal-break 1']);
    expect(codes('<process id="P"><documentation>See <p xmlns="http://www.w3.org/1999/xhtml">it</p></documentation><task id="a" name="A"/></process>')).toEqual(['left-out-descriptions 1']);
    expect(codes('<process id="P" name="C:\\new"><documentation>C:\\new</documentation><task id="a" name="A"/></process>').sort()).toEqual(['left-out-descriptions 1', 'literal-break 1']);
  });

  it('keeps the title and description beside a called process, and only a description that Mermaid can read out', () => {
    const said = (words: string, called = '') => importBpmn(wrap(`<process id="P" name="Sales"><documentation>${words}</documentation><task id="a" name="A"/>${called}</process>
      ${called && '<process id="Q" name="Pay"><task id="b" name="B"/></process>'}`), { ids: 'keep' });
    const call = said('How we sell', '<callActivity id="c" name="Pay" calledElement="Q"/>');
    expect(call.text).toContain('accTitle: Sales\naccDescr: How we sell\n');
    expect(call.report.losses.map(({ code }) => code)).toEqual([]);
    for (const words of ['&lt;b&gt;How&lt;/b&gt; we sell', 'word '.repeat(500)]) {
      const { text, report } = said(words);
      expect(text).not.toContain('accDescr');
      expect(report.documentation).toHaveLength(1);
    }
    expect(said('for x &lt; 5 and y &gt; 3').text).toContain('accDescr: for x');
  });

  it('reports a link that no drawing shows when both ends are drawn together', () => {
    const shape = (id: string, x: number) => `<d:BPMNShape bpmnElement="${id}"><b:Bounds x="${x}" y="0" width="80" height="60"/></d:BPMNShape>`;
    const plane = (id: string, shapes: string) => `<d:BPMNDiagram xmlns:d="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:b="http://www.omg.org/spec/DD/20100524/DC"><d:BPMNPlane bpmnElement="${id}">${shapes}</d:BPMNPlane></d:BPMNDiagram>`;
    const file = (inner: string) => importBpmn(wrap(`<process id="P"><subProcess id="s" name="S"><task id="b" name="B"/></subProcess><textAnnotation id="n"><text>Note</text></textAnnotation>
      <association id="x" sourceRef="n" targetRef="b"/></process>${plane('P', shape('s', 0) + shape('n', 200))}${plane('s', inner)}`), { ids: 'keep' });
    expect(file(shape('b', 0)).text).toContain('n --- b');
    const together = file(shape('b', 0) + shape('n', 200));
    expect(together.text).not.toContain('n --- b');
    expect(together.report.losses.map(({ code }) => code)).not.toEqual(['positions']);
  });

  it('says that a second title is left out, and that data of a sub-process moves', () => {
    const { report } = exportBpmn('process-map\ntitle One\naccTitle: Two\nsubprocess a "A" {\n  data:input d "D"\n  task b "B"\n  d ..> b\n}\n');
    expect(report.notes.map(({ code, ids }) => [code, ids])).toEqual([['second-title', ['accTitle']], ['process-data', ['d']]]);
  });

  it('keeps the group of a step when an input beside it moves out, and reports a group that has nothing left', () => {
    const inside = (body: string) => `process-map\nsubprocess s "S" {\ngroup g "Files" {\ndata:input d "Form"\n${body}}\ntask b "B"\n}\n`;
    const text = inside('task a "A"\n');
    const { db } = parseSource(back(text).text);
    expect(db.getGroups().map(({ label }) => label)).toEqual(['Files']);
    expect(db.getNodes().filter(({ groupId }) => groupId !== undefined).map(({ id }) => id)).toEqual(['a']);
    const alone = exportBpmn(inside(''));
    expect(alone.report.notes.map(({ code, ids }) => [code, ids])).toEqual([['process-data', ['d']], ['group-left-out', ['g']]]);
    expect(alone.xml).not.toContain('bpmnElement="g"');
  });

  it('goes by the names of its own file where a frame is drawn over another step, and by the drawing elsewhere', () => {
    const box = (id: string, x: number, w = 100) => `<d:BPMNShape bpmnElement="${id}"><b:Bounds x="${x}" y="0" width="${w}" height="80"/></d:BPMNShape>`;
    const file = wrap(`<process id="P"><task id="a" name="A"><categoryValueRef>v</categoryValueRef></task><task id="c" name="C"/><group id="g" categoryValueRef="v"/></process><category id="k"><categoryValue id="v" value="G"/></category>
      <d:BPMNDiagram xmlns:d="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:b="http://www.omg.org/spec/DD/20100524/DC"><d:BPMNPlane bpmnElement="P">${box('a', 10)}${box('c', 120)}${box('g', 0, 230)}</d:BPMNPlane></d:BPMNDiagram>`);
    const grouped = (xml: string) => parseSource(importBpmn(xml, { ids: 'keep' }).text).db.getNodes().filter(({ groupId }) => groupId !== undefined).map(({ id }) => id);
    expect(grouped(file)).toEqual(['a', 'c']);
    const own = file.replace('<definitions ', '<definitions exporter="BPMN for Mermaid" ');
    expect(grouped(own)).toEqual(['a']);
    expect(importBpmn(own).report.losses.find(({ code }) => code === 'group-frame')?.items.map(({ id }) => id)).toEqual(['c']);
  });

  it('keeps a group that another tool added to or renamed in its own file', () => {
    const groups = (xml: string) => {
      const { db } = parseSource(importBpmn(xml, { ids: 'keep' }).text);
      return [db.getGroups().map(({ label }) => label), db.getNodes().filter(({ groupId }) => groupId !== undefined).map(({ id }) => id)];
    };
    const { xml } = exportBpmn('process-map\ngroup g "G" {\ntask a "A"\ntask b "B"\na --> b\n}\n');
    expect(groups(xml)).toEqual([['G'], ['a', 'b']]);
    const unnamed = xml.replace(/<(\w+:)?categoryValueRef>[^<]*<\/(\w+:)?categoryValueRef>/g, '');
    expect(unnamed).not.toBe(xml);
    expect(groups(unnamed)).toEqual([['G'], ['a', 'b']]);
    const renamed = xml.replace(/(<(?:\w+:)?group [^>]*categoryValueRef=")[^"]*/, '$1other').replace(/(<(?:\w+:)?categoryValue )/, '$1id="other" value="New"/>$1');
    expect(groups(renamed)).toEqual([['New'], ['a', 'b']]);
  });

  it('reports a note or an output that another frame is drawn over, and keeps both groups', () => {
    const { xml, report } = exportBpmn('process-map\ngroup g1 "G1" {\ntask n2 "N2"\nnote n3 "N3"\n}\ngroup g4 "G4" {\ntask n5 "N5"\ndata:output n6 "N6"\nstore n7 "N7"\n}\nn3 ..> n2\nn6 --- n2\nn7 ..> n5\nn2 --> n5\n');
    expect(report.notes.map(({ code, ids }) => [code, ids])).toEqual([['drawn-in-group', ['n6']]]);
    expect(parseSource(importBpmn(xml).text).db.getGroups().map(({ label }) => label)).toEqual(['G1', 'G4']);
  });

  it('gives the process of a call a drawing of its own, because bpmn-js draws nothing of it inside the call', () => {
    const text = (view: string) => `process-map\nstart s "S"\ncall c "C" {\ntask a "A"\ncall d "D" {\ntask b "B"\n}\na --> d\n}\n${view}s --> c\n`;
    for (const view of ['', 'c@{ view: collapsed }\n', 'd@{ view: collapsed }\n']) {
      const { xml } = exportBpmn(text(view));
      const drawings = xml.match(/<bpmndi:BPMNPlane [\s\S]*?<\/bpmndi:BPMNPlane>/g)!;
      expect(drawings.map(drawing => [...drawing.matchAll(/BPMNShape id="[^"]*" bpmnElement="([^"]*)"/g)].map(([, id]) => id))).toEqual([['s', 'c'], ['a', 'd'], ['b']]);
      const { db } = parseSource(importBpmn(xml, { ids: 'keep' }).text);
      expect([...db.getViews()]).toEqual([...parseSource(text(view)).db.getViews()]);
      expect(db.getNodes().map(({ id, parentId }) => [id, parentId])).toEqual([['s', undefined], ['c', undefined], ['a', 'c'], ['d', 'c'], ['b', 'd']]);
    }
  });

  it('keeps what a tool saved without its place in the drawing', () => {
    const text = 'process-map\ntask z "Z"\nsubprocess s "S" {\ntask a "A"\ndata:input i "I"\nnote n "N"\ni ..> a\nn --- a\n}\ns@{ view: collapsed }\nz --> s\n';
    const { xml } = exportBpmn(text);
    const gone = xml.replace(/<bpmndi:BPMN(Shape|Edge) id="(i|n|Flow_[12])_di"[\s\S]*?<\/bpmndi:BPMN\1>/g, '');
    expect(gone.match(/<bpmndi:BPMN(Shape|Edge) /g)).toHaveLength(xml.match(/<bpmndi:BPMN(Shape|Edge) /g)!.length - 4);
    const names = (file: string) => {
      const { db } = parseSource(importBpmn(file, { ids: 'keep' }).text);
      return [db.getNodes().map(({ id }) => id).sort(), db.getFlows().map(({ source, target }) => `${source} ${target}`).sort()];
    };
    // It is reported, because the tool may also have deleted the step that it belonged to.
    expect(importBpmn(gone).report.losses.find(({ code }) => code === 'kept-undrawn')?.items.map(({ id }) => id)).toEqual(['i', 'n']);
    expect(importBpmn(xml).report.losses.some(({ code }) => code === 'kept-undrawn')).toBe(false);
    const all = [['a', 'i', 'n', 's', 'z'], ['i a', 'n a', 'z s']];
    expect(names(gone)).toEqual(all);
    // Camunda Modeler puts its own name on a file that it saves.
    expect(names(gone.replace('exporter="BPMN for Mermaid"', 'exporter="Camunda Modeler"'))).toEqual(all);
    // In a file from elsewhere, what has no place was never drawn.
    expect(names(gone.replace('exporter="BPMN for Mermaid"', '').replace(/targetNamespace="[^"]*"/, 'targetNamespace="x"'))).toEqual([['a', 's', 'z'], ['z s']]);
  });

  it('names the connectors that lead into a folded sub-process or a call', () => {
    const ends = (block: string, view = '') =>
      exportBpmn(`process-map\npool q "Q"\npool p "P" {\n${block} c "C" {\ntask a "A"\ntask b "B"\na --> b\n}\n}\n${view}q ~~> a\n`).report.notes.find(({ code }) => code === 'ends-inside')?.ids.length;
    expect([ends('call'), ends('subprocess', 'c@{ view: collapsed }\n'), ends('subprocess')]).toEqual([1, 1, undefined]);
    // Each one is named, also where one line stands for two, and where a call leads to its own contents.
    const both = exportBpmn('process-map\npool q "Q"\npool p "P" {\ncall c "C" {\ntask a "A"\ntask b "B"\ndata d "D"\n}\nc ..> d\n}\nq ~~> a\nq ~~> b\n').report.notes;
    expect(both.find(({ code }) => code === 'ends-inside')?.ids).toHaveLength(3);
  });

  it('reports the process of a call that another tool deleted', () => {
    const { xml } = exportBpmn('process-map\ntask z "Z"\ncall c "C" {\ntask a "A"\n}\n');
    const codes = (file: string) => importBpmn(file).report.losses.map(({ code }) => code);
    expect(codes(xml)).not.toContain('call-gone');
    expect(codes(xml.replace(/<callActivity [\s\S]*?(\/>|<\/callActivity>)/, '').replace(/<bpmndi:BPMNShape id="c_di"[\s\S]*?<\/bpmndi:BPMNShape>/, ''))).toContain('call-gone');
  });

  it('puts the name of a connector beside its line, because other tools draw the line through it', () => {
    const { xml } = exportBpmn(readFileSync(resolve(ROOT, 'app/examples/11-insurance-claim.mmd'), 'utf8'));
    const edges = [...xml.matchAll(/<bpmndi:BPMNEdge [\s\S]*?<\/bpmndi:BPMNEdge>/g)].map(([edge]) => edge).filter(edge => edge.includes('BPMNLabel'));
    expect(edges.length).toBeGreaterThan(5);
    for (const edge of edges) {
      const [x, y, width, height] = edge.match(/<dc:Bounds x="([^"]*)" y="([^"]*)" width="([^"]*)" height="([^"]*)"/)!.slice(1).map(Number);
      const points = [...edge.matchAll(/waypoint x="([^"]*)" y="([^"]*)"/g)].map(([, px, py]) => [Number(px), Number(py)]);
      points.slice(1).forEach(([x2, y2], i) => {
        const [x1, y1] = points[i];
        const crossed = Math.max(Math.min(x1, x2), x) <= Math.min(Math.max(x1, x2), x + width) && Math.max(Math.min(y1, y2), y) <= Math.min(Math.max(y1, y2), y + height);
        expect(crossed, edge).toBe(false);
      });
    }
  });

  it('keeps a title apart from accTitle', () => {
    const words = (text: string) => importBpmn(exportBpmn(`process-map\n${text}\ntask a "A"\n`).xml).text.split('\n')[1];
    expect([words('title Orders'), words('accTitle: Orders')]).toEqual(['title "Orders"', 'accTitle: Orders']);
    expect(['title "--> x"', 'title ": Orders"'].map(words)).toEqual(['title "--> x"', 'title ": Orders"']);
  });

  it('reports every default path that BPMN does not allow, and data that a lane takes in although it stands beside it', () => {
    const notes = (text: string) => exportBpmn(text).report.notes.map(({ code, ids }) => [code, ids.length]);
    expect(notes('process-map\nand g\ntask a "A"\ntask b "B"\ng ==> a\ng ==> b\n')).toEqual([['default-not-allowed', 2]]);
    const level = (inner: string) => `process-map\npool p "P" {\nlane l "Outer" {\nsubprocess s "S" {\nlane x "Inner" {\ntask b "B"\n${inner}d ..> b\n}\n}\n}\n`;
    expect(notes(level('}\ndata d "D"\n'))).toEqual([['drawn-in-lane', 1]]);
    expect(notes(level('data d "D"\n}\n'))).toEqual([]);
  });

  it('loses no step, group or link of random diagrams, and reports what moves into a lane', () => {
    for (let seed = 0; seed < 60; seed++) for (const make of [randomDiagram, randomLevels]) {
      const text = make(seed);
      const { xml, report } = exportBpmn(text);
      const [before, after] = [text, importBpmn(xml, { ids: 'keep' }).text].map(source => parseSource(source).db);
      const inside = (db: BpmnDb) => {
        const groups = new Map(db.getGroups().map(({ id, label }) => [id, label.trim()]));
        return db.getNodes().map(node => [node.id, node.kind, node.parentId, node.attachedTo, groups.get(node.groupId ?? '')].join(' ')).sort();
      };
      const links = (db: BpmnDb) => db.getFlows().map(({ source, target, kind, label }) =>
        [source, target, /message|association/.test(kind) ? kind : 'sequence', label?.trim()].join(' ')).sort();
      expect(inside(after), `seed ${seed}`).toEqual(inside(before));
      expect(links(after), `seed ${seed}`).toEqual(links(before));
      const place = new Map(after.getNodes().map(node => [node.id, node]));
      const moved = before.getNodes().filter(({ id, laneId, poolId }) =>
        (laneId === undefined && place.get(id)!.laneId !== undefined) || (poolId === undefined && place.get(id)!.poolId !== undefined));
      const reported = report.notes.find(({ code }) => code === 'drawn-in-lane')?.ids ?? [];
      expect(moved.map(({ id }) => id).filter(id => !reported.includes(id)), `seed ${seed}`).toEqual([]);
    }
  });

  it('writes nothing for a text with an error', () => {
    expect(() => exportBpmn('process-map\ntask a "A"\na --> b\n')).toThrow(/Line 3/);
  });

  it.each(['Say "hi"', "it's", 'a\nb', '50% off %% now', '#quot; literal', '&amp; too', 'ends in \\', 'x --> y', '<b>', '%%{init}%%', '日本語 é', 'a: b { c }'])(
    'keeps the label %j', label => {
      const text = `process-map\ntask n1 ${quote(label)}\n`;
      expect(parseSource(text).issues).toEqual([]);
      expect(everyTag(parseXml(exportBpmn(text).xml)).find(({ name }) => name === 'task')!.attrs.get('name')).toBe(label);
    });
});

it('finds the diagrams of a Markdown file in every kind of fence', () => {
  const page = '# x\n```mermaid\nflowchart LR\n```\n\n- item\n  ~~~mermaid\n  process-map\n  task a "A"\n  ~~~\n\n::: mermaid\nprocess-map\ntask b "B"\n:::\n> ```mermaid\n> process-map\n> task c "C"\n> ```\n````md\n```mermaid\nprocess-map\n```\n````\n';
  expect(findDiagrams(page).map(({ code }) => /task (\w)/.exec(code)?.[1])).toEqual(['a', 'b', 'c']);
});

describe('the script in the skill', () => {
  const folder = mkdtempSync(join(tmpdir(), 'bpmn-exchange-'));
  afterAll(() => rmSync(folder, { recursive: true, force: true }));
  const at = (name: string) => join(folder, name);
  const run = (...args: string[]) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

  it('was built from the code tested here', () => {
    const { status, stderr } = spawnSync(process.execPath, [resolve(ROOT, 'app/scripts/build-bpmn-exchange.mjs'), '--check'], { encoding: 'utf8' });
    expect(status, stderr).toBe(0);
  });

  it('opens a file, saves it with the ids it had, and replaces nothing unasked', () => {
    const ids = ['StartEvent_1abcd2e', 'Activity_0x1y2z3', 'Flow_9zz8yy7'];
    writeFileSync(at('in.bpmn'), wrap(`<process id="P"><startEvent id="${ids[0]}"/><task id="${ids[1]}" name="Do"/><sequenceFlow id="${ids[2]}" sourceRef="${ids[0]}" targetRef="${ids[1]}"/></process>`));
    expect(run(at('in.bpmn'), at('out.md'), '--report', at('r.json')).status).toBe(0);
    expect(readFileSync(at('out.md'), 'utf8')).toMatch(/^```mermaid\nprocess-map\n/);
    expect(run(at('out.md'), at('back.bpmn'), '--ids-from', at('r.json')).status).toBe(0);
    const back = readFileSync(at('back.bpmn'), 'utf8');
    for (const id of ids) expect(back).toContain(`id="${id}"`);

    const again = run(at('in.bpmn'), at('out.md'));
    expect([again.status, again.stderr]).toEqual([2, expect.stringMatching(/exists/)]);
    const onto = run(at('in.bpmn'), at('in.bpmn'), '--force');
    expect([onto.status, onto.stderr]).toEqual([2, expect.stringMatching(/different names/)]);
    expect(readFileSync(at('in.bpmn'), 'utf8')).toContain('<definitions');
    const wrongIds = run(at('out.md'), '--ids-from', at('in.bpmn'));
    expect([wrongIds.status, wrongIds.stdout, wrongIds.stderr]).toEqual([1, '', expect.stringMatching(/not a report/)]);
  });

  it('names the line of an error and writes nothing', () => {
    writeFileSync(at('bad.mmd'), 'process-map\ntask a "A"\na --> b\n');
    const { status, stdout, stderr } = run(at('bad.mmd'));
    expect([status, stdout, stderr]).toEqual([1, '', expect.stringMatching(/Line 3/)]);
  });
});
