/**
 * The skills cannot import the application, so they carry their own small
 * reader for process-map. These tests hold it to the application parser.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseSource } from '../lib/bpmn-parser';
import { validate } from '../lib/bpmn-validate';
// @ts-expect-error plain JavaScript shipped inside a portable skill
import { readBpmnBeta } from '../../../skills/okhp3-visual-process-modeling/scripts/bpmn-beta-reader.mjs';
// @ts-expect-error plain JavaScript shipped inside a portable skill
import { validateBpmnBeta } from '../../../skills/okhp3-visual-process-modeling/scripts/validate-bpmn-beta.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');

const examples = readdirSync(resolve(root, 'app/examples'))
  .filter(name => name.endsWith('.mmd'))
  .map(name => [name, read(`app/examples/${name}`)]);

const skill = 'skills/okhp3-visual-process-modeling';
const samples = [`${skill}/SKILL.md`, `${skill}/references/bpmn-beta-syntax.md`].flatMap(path =>
  [...read(path).matchAll(/```[\w-]*\r?\n(process-map\b[\s\S]*?)```/g)].map((m, i) => [`${path} #${i + 1}`, m[1]]),
);

const d = (...lines: string[]) => ['process-map', ...lines].join('\n');
const broken: [string, string][] = [
  ['no header', 'task a\ntask b\na --> b'],
  ['misspelled header', 'bpmn\ntask a'],
  ['unknown keyword', d('taks a "A"')],
  ['old bracket notation', d('(( start )) --> [Submit] --> {Approved?}')],
  ['bracket declaration', d('a[Label]')],
  ['unquoted label', d('task a Review request')],
  ['unterminated label', d('task a "Review')],
  ['unterminated flow label', d('task a', 'task b', 'a --> b: "yes')],
  ['empty flow label', d('task a', 'task b', 'a --> b:')],
  ['unknown task type', d('task:human a')],
  ['unknown trigger', d('start:alarm s')],
  ['trigger in the wrong position', d('start:error s')],
  ['missing type after colon', d('task: a')],
  ['type on a gateway', d('xor:data g')],
  ['unknown data role', d('data:stream x')],
  ['missing target', d('task a', 'a -->')],
  ['missing source', d('task a', '--> a')],
  ['two sources', d('task a', 'task b', 'a b --> a')],
  ['label instead of id', d('task a', '"A" --> a')],
  ['unknown operator', d('task a', 'task b', 'a ->> b')],
  ['declaration in a flow', d('task a --> b')],
  ['undeclared flow end', d('task a', 'a --> zzz')],
  ['undeclared message pool', d('task a', 'zzz ~~> a')],
  ['duplicate node id', d('task a', 'task a')],
  ['duplicate pool id', d('pool p', 'pool p')],
  ['boundary without host', d('boundary:timer b')],
  ['boundary on a gateway', d('xor g', 'boundary:timer b on g')],
  ['unclosed pool', d('pool p "P" {', '  task a')],
  ['stray brace', d('task a', '}')],
  ['text after brace', d('pool p {', '} task a')],
  ['block on a task', d('task a {', '}')],
  ['group in a block on a task', d('task a {', 'group g {', 'task b', '}', '}')],
  ['nested pool', d('pool p {', 'pool q {', '}', '}')],
  ['nested lane', d('pool p {', 'lane l {', 'lane m {', '}', '}', '}')],
  ['lane outside a pool', d('lane l {', '}')],
  ['nested group', d('group g {', 'task a', 'group h {', 'task b', '}', '}')],
  ['message inside a block', d('pool p {', 'task a', 'task b', 'a ~~> b', '}')],
  ['unclosed description', d('accDescr {', 'text')],
  ['YAML style line', d('direction: LR')],
  ['unquoted pool name', d('pool Finance Team {', '}')],
  ['hash comment', d('# a note')],
  ['arrow in an unquoted label', d('task a', 'task b', 'task c', 'a --> b: yes --> c')],
  ['flow after a quoted label', d('task a', 'task b', 'task c', 'a --> b: "yes" --> c')],
  ['text after a quoted label', d('task a', 'task b', 'a --> b: "yes" please')],
  ['two labels on one flow', d('task a', 'task b', 'a -->|yes| b: "no"')],
  ['text after a one-line description', d('accDescr { x } task a')],
  ['text after a closing description', d('accDescr {', 'x', '} nonsense')],
  ['text after a closing directive', d('%%{init: {', '}}%% nonsense')],
  ['non-interrupting error', d('task a', 'end e', 'boundary:error b on a non-interrupting', 'a --> e', 'b --> e')],
  ['non-interrupting cancel', d('subprocess a', 'end e', 'boundary:cancel b on a non-interrupting', 'a --> e', 'b --> e')],
  ['non-interrupting compensation', d('task a', 'boundary:compensation b on a non-interrupting')],
  ['two ways to repeat', d('task a "A" loop parallel')],
  ['marker on an event', d('start s "S" loop')],
  ['block on a call of a task', d('call:user a "A" {', '}')],
  ['call of a task that is never global', d('call:send a "A"')],
  ['call that never closes', d('call a "A" {', 'task b')],
  ['view of a task type', d('task a', 'a@{ shape: rect }')],
  ['view that never closes', d('subprocess a {', 'task b', '}', 'a@{ view: collapsed')],
  ['text after a view', d('subprocess a {', 'task b', '}', 'a@{ view: collapsed } a')],
  ['view of an event', d('start a', 'a@{ view: collapsed }')],
  ['view of an id that nothing declares', d('task a', 'zzz@{ view: collapsed }')],
  ['lane in a lane of a sub-process', d('subprocess s {', 'lane l {', 'lane m {', 'task a', '}', '}', '}')],
  ['link without an address', d('task a', 'click a')],
  ['link without quotes', d('task a', 'click a href https://example.com')],
  ['link that never closes', d('task a', 'click a href "https://example.com')],
  ['tooltip that never closes', d('task a', 'click a href "#a" "Why')],
  ['link that runs a function', d('task a', 'click a call show()')],
  ['text after a link', d('task a', 'click a href "#a" "Why" now')],
  ['link of a note', d('task a', 'note n "N"', 'n --- a', 'click n href "#n"')],
  ['link of an id that nothing declares', d('task a', 'click zzz href "#a"')],
  ['two lanes of a sub-process with one id', d('subprocess s {', 'lane l {', 'task a', '}', 'lane l {', 'task b', '}', '}')],
  ['lane in a group where no lane can be', d('group g "G" {', 'lane l "L" {', 'task a', '}', '}', 'pool p "P" {', 'lane m "M" {', 'group h "H" {', 'lane n "N" {', 'task b', '}', '}', '}', '}')],
  ['lane in a block on a task', d('pool p "P" {', 'task a "A" {', 'lane l "L" {', 'task b', '}', '}', '}')],
];

/** Constructs that are valid but easy to get wrong in a second reader. */
const awkward: [string, string][] = [
  ['front matter, directive and title', '---\ntitle: T\n---\n%%{init: {}}%%\nprocess-map LR\ntitle Other\naccDescr {\n  two\n  lines\n}\ntask a "A #quot;b#quot;"'],
  ['chain and label forms', d('task a', 'task b', 'task c', 'a --> b --> c: "x"', 'a -->|y| c', 'a --> |v| b', 'a -- z --> b', 'a --> c: unquoted text %% note')],
  ['no ids or labels', d('start', 'xor', 'end')],
  ['boundary label after host', d('task a', 'boundary:timer b on a "2 days" non-interrupting')],
  ['one-line blocks', d('pool p "P" { }', 'subprocess s { }', 'group g {', '}')],
  ['brace on its own line', d('pool p "P"', '{', 'task a', '}')],
  ['curly quotes', d('task a \u201cReview\u201d')],
  ['keyword as an id', d('start start "S"', 'task a', 'pool call {', '}', 'start --> a')],
  ['warnings', d('pool p {', 'task a', 'start s', '}', 'pool q {', 'end e', 'xor g', '}', 'a --> s', 'e --> a', 'a ~~> g', 'a ~~> s', 'a --> g')],
  ['join and split', d('task a', 'task b', 'task c', 'task d', 'xor g', 'a --> g', 'b --> g', 'g --> c', 'g --> d')],
  ['flow across a sub-process', d('task a', 'subprocess s {', 'task b', '}', 'a --> b')],
  ['direction', 'process-map TB\ntask a'],
  ['lone default flow', d('task a', 'task b', 'a ==> b')],
  ['default flow that chooses', d('xor g', 'task a', 'task b', 'g ==> a', 'g --> b: "x"')],
  ['default flow where none belongs', d('and g', 'event-gateway w', 'start s', 'task a', 'task b', 'g ==> a', 'w ==> b', 's ==> a')],
  ['two default flows', d('xor g', 'task a', 'task b', 'task c', 'g ==> a', 'g ==> b', 'g ==> c')],
  ['choice closed by a parallel join', d('start s', 'xor g', 'task a', 'boundary:timer x on a', 'task b', 'and j', 's --> g', 'g --> a: "yes"', 'g --> b: "no"', 'x --> j', 'b --> j')],
  ['choice inside one path of a parallel split', d('start s', 'and p', 'xor g', 'task a', 'task b', 'xor m', 'and j', 's --> p', 'p --> g', 'p --> j', 'g --> a: "yes"', 'g --> b: "no"', 'a --> m', 'b --> m', 'm --> j')],
  ['parallel work that comes to a choice twice', d('start s', 'task a', 'boundary:timer x on a non-interrupting', 'xor g', 'task b', 'task c', 'and j', 's --> a', 'a --> g', 'x --> g', 'g --> b: "yes"', 'g --> c: "no"', 'b --> j', 'c --> j')],
  ['a loop that nothing starts beside a choice', d('start s', 'xor g', 'task a', 'task b', 'and j', 'task p', 'task q', 's --> g', 'g --> a: "yes"', 'g --> b: "no"', 'a --> j', 'b --> j', 'p --> q', 'q --> p', 'p --> g', 'q --> g')],
  ['message on events', d('pool p {', 'start s', 'start:message m', 'throw:message t', 'intermediate:message r', 'end:multiple x', 'intermediate:timer w', '}', 'pool q {', 'task a', '}', 'a ~~> s', 'a ~~> m', 'a ~~> t', 't ~~> a', 'r ~~> a', 'a ~~> r', 'x ~~> a', 'a ~~> w', 'w ~~> s')],
  ['flow on artifacts', d('task a', 'data x', 'store y', 'note n "N"', 'a --> x', 'y ~~> a', 'n ==> a', 'a ..> x', 'a --- n')],
  ['boundary with nothing after it', d('task a', 'boundary:timer b on a', 'boundary:compensation c on a', 'boundary:error e on a', 'task f', 'e ~~> f')],
  ['event gateway targets', d('event-gateway g', 'intermediate:timer t', 'task:receive r', 'task u', 'throw:message m', 'end e', 'xor x', 'g --> t', 'g --> r', 'g --> u', 'g --> m', 'g --> e', 'g --> x')],
  ['notes and messages connect', d('note n "alone"', 'pool p {', 'task a', '}', 'pool q', 'q ~~> a')],
  ['boundary inside its host', d('subprocess s "S" {', 'boundary:timer b on s', '}', 'end e', 's --> e', 'b --> e')],
  ['boundary inside a host with contents', d('subprocess s "S" {', 'start i', 'boundary:timer b on s', '}', 'end e', 's --> e', 'b --> e')],
  ['indented boundary under a sub-process', d('subprocess s "S"', '  boundary:timer b on s', 'end e', 's --> e', 'b --> e')],
  ['empty sub-process block', d('subprocess s "S" {', '}')],
  ['empty group, and a group in a sub-process in a group', d('group g {', '}', 'group h {', 'subprocess s "S" {', 'group i {', 'task a', '}', '}', '}')],
  ['ids with combining marks and joiners', d('task caf\u0065\u0301 "A"', 'task \u0915\u094d\u200d\u0937', 'caf\u0065\u0301 --> \u0915\u094d\u200d\u0937')],
  ['unclosed directive', d('%%{init: {', 'task a', 'task b', 'a --> b')],
  ['unclosed directive before another', d('%%{one', 'task a', '%%{init: {}}%%', 'task b', 'a --> b')],
  ['text after a closing directive', d('%%{init: {', '}}%% task a', 'task b', 'a --> b')],
  ['text after a closing description', d('accDescr {', 'x', '} task a', 'task b', 'a --> b')],
  ['curly single quotes', d('task a \u2018Review\u2019', 'task b', 'a --> b: \u2018yes\u2019')],
  ['apostrophe in a single-quoted label', d("task a 'Check the member's card'", 'task b', "a --> b: 'it isn't'")],
  ['repeated lines', d('process-map', 'title One', 'title Two', 'accTitle: a', 'accTitle: b', 'accDescr: c', 'accDescr { d }', 'task a', 'task b', 'a --> b')],
  ['second header with a direction or a comment', d('task a', 'process-map LR', 'bpmn-beta TB', 'process-map %% again')],
  ['comments after the names of the diagram', d('title One %% note', 'accTitle: Two %% note', 'accDescr: 100%% sure %% note', 'task a')],
  ['a comment in place of each name', d('title:%% note', 'accTitle:%% note', 'accDescr :%% note', 'task a')],
  ['boundary events misused', d('task a', 'end e', 'boundary b1 on a', 'boundary:cancel b2 on a', 'boundary:compensation b3 on a', 'a --> e', 'b1 --> e', 'b2 --> e', 'b3 --> e')],
  ['messages outside every pool', d('task a', 'task b', 'a ~~> b')],
  ['sequence flow out of a pool', d('pool p {', 'task a', '}', 'task b', 'a --> b', 'b --> a')],
  ['markers', d('task a "A" loop', 'task:user b "B" parallel compensation', 'subprocess s "S" sequential {', 'task c', '}', 'call k "K" loop', 'task m compensation', 'task loop "Named loop"')],
  ['calls', d('call a "A"', 'call:user b "B"', 'call:business-rule c "C"', 'call e "E" {', 'start x', 'task y', 'x --> y', '}', 'a --> b --> c --> e')],
  ['flow across a call', d('task a', 'call s {', 'task b', '}', 'a --> b')],
  ['compensation in the flow', d('task a', 'boundary:compensation b on a', 'task u "Undo" compensation', 'task z', 'b ..> u', 'a --> z', 'u --> z')],
  ['views', d('subprocess s "S" {', 'task a', '}', 'call c "C" {', 'task b', '}', 'subprocess e "E"', 'task t', 's@{ view: collapsed }', 'c@{view:"expanded"} %% open', 's@{ "view": expanded }', 'e@{ view: collapsed }', 't@{ view: collapsed }', 's --> c --> e --> t')],
  ['links', d('start s', 'task a', 'xor click', 's --> a --> click', 'click --> s: "again"', 'click -- end --> a', 'click a href "#a" "Why #quot;this#quot; step" _blank %% note', 'click s "https://example.com/?a=1&b=2"', "click click href 'docs/it isn't.md' “Why”", 'click a href"mailto:a@example.com"')],
  ['refused links', d('task a', 'task b', 'a --> b', 'click a href "#a"', 'click a href "java&#115;cript:alert(1)"', 'click b href "//example.com" "Off this site"')],
  ['lanes in a sub-process', d('pool p "P" {', 'lane l "L" {', 'subprocess s "S" {', 'lane l "Inner" {', 'task a', 'boundary:timer x on a "1 day"', '}', 'group g "G" {', 'lane m "M" {', 'task b', '}', '}', 'a --> b', 'x --> b', '}', '}', '}')],
  ['lanes in a group', d('pool p "P" {', 'group g "G" {', 'lane l "L" {', 'task a', '}', 'lane m "M" {', 'task c', '}', '}', '}')],
  ['boundary on a sub-process that cancels', d('subprocess s "S"', 'end e', 'boundary:cancel b on s', 's --> e', 'b --> e')],
];

/** The application also reads a looser spelling. The skills report it on purpose. */
const otherSpelling: [string, string][] = [
  ['block without braces', d('pool p "P"', '  task a')],
  ['lane without braces or pool', d('lane l "L"', '  task a')],
  ['dashed message arrow', d('pool p', 'pool q', 'p -.-> q')],
  ['hash trace line', d('# pns:act-001', 'task a')],
];

function app(source: string) {
  const { db, issues } = parseSource(source);
  const found = validate(db);
  // The DSL spec lists an undeclared id as an error. The parser leaves that check to validate().
  const valid = !issues.some(i => i.severity === 'error') && !found.some(f => f.code === 'UNDEFINED_NODE_REF');
  return {
    valid,
    names: [db.getDiagramTitle(), db.getAccTitle() ?? '', db.getAccDescription() ?? ''],
    expanded: db.getNodes().filter(n => n.expanded).map(n => n.label).sort(),
    counts: [db.getNodes().length, db.getFlows().length, db.getPools().length, db.getLanes().length],
    marked: db.getNodes().map(n => [n.kind, n.subtype, n.repeat, n.compensation]),
    links: db.getNodes().flatMap(n => (n.link ? [{ id: n.id, ...n.link }] : [])).sort((a, b) => (a.id < b.id ? -1 : 1)),
    warnings: [...issues.filter(i => i.severity === 'warning'), ...found].map(i => i.code as string).sort(),
  };
}

function portable(source: string) {
  const model = readBpmnBeta(source);
  return {
    valid: model.valid,
    names: [model.title ?? '', model.accTitle ?? '', model.accDescr ?? ''],
    expanded: model.nodes.filter((n: { expanded?: boolean }) => n.expanded).map((n: { label: string }) => n.label).sort(),
    counts: [model.nodes.length, model.flows.length, model.pools.length, model.lanes.length],
    marked: model.nodes.map((n: Record<string, unknown>) => [n.kind, n.subtype, n.repeat, n.compensation]),
    // The last line about an id counts, also when its address was refused.
    links: [...new Map(model.links.map(({ line: _, ...link }: { line: number; id: string; href?: string }) => [link.id, link])).values() as Iterable<{ id: string; href?: string }>]
      .filter(link => link.href).sort((a, b) => (a.id < b.id ? -1 : 1)),
    warnings: model.issues
      .filter((i: { severity: string }) => i.severity === 'warning')
      .map((i: { code: string }) => i.code).sort(),
  };
}

describe('portable skill reader agrees with the application parser', () => {
  it('covers 15 examples, the skill samples and at least 25 broken sources', () => {
    expect(examples.length).toBeGreaterThanOrEqual(15);
    expect(samples.length).toBeGreaterThanOrEqual(5);
    expect(broken.length).toBeGreaterThanOrEqual(25);
  });

  it.each([...examples, ...awkward])('%s', (_name, source) => {
    const expected = app(source);
    expect(expected.valid).toBe(true);
    expect(portable(source)).toEqual(expected);
  });

  it.each(samples)('%s is clean in both', (_name, source) => {
    const expected = app(source);
    expect(parseSource(source).issues).toEqual([]);
    expect(validate(parseSource(source).db)).toEqual([]);
    expect(validateBpmnBeta(source)).toEqual({ valid: true, errors: [], warnings: [] });
    expect(portable(source)).toEqual(expected);
  });

  it.each(examples)('%s has no portable errors or warnings', (_name, source) => {
    expect(validateBpmnBeta(source)).toEqual({ valid: true, errors: [], warnings: [] });
  });

  it.each(broken)('rejects: %s', (_name, source) => {
    expect(app(source).valid).toBe(false);
    expect(portable(source).valid).toBe(false);
  });
});

describe('spelling the skills do not read', () => {
  it.each(otherSpelling)('reports: %s', (_name, source) => {
    expect(readBpmnBeta(source).issues.map((i: { code: string }) => i.code)).toContain('OTHER_SPELLING');
  });
});

describe('line endings', () => {
  const source = awkward[1][1];
  it.each([['CRLF', '\r\n'], ['lone CR', '\r']])('%s reads like LF', (_name, eol) => {
    expect(readBpmnBeta(source.replaceAll('\n', eol))).toEqual(readBpmnBeta(source));
  });
  // The parser on main before the 1.3 engine splits on \n only.
  const parserReadsCr = parseSource('process-map\rtask a').issues.length === 0;
  it.runIf(parserReadsCr)('agrees with the parser on lone CR', () => {
    for (const [, text] of examples) {
      const cr = text.replace(/\r?\n/g, '\r');
      expect(portable(cr)).toEqual(app(cr));
    }
  });
});

describe('copies of the reader', () => {
  it.each(['okhp3-bpmn-to-process-narrative', 'okhp3-process-validation-scoring'])('%s is identical', name => {
    expect(read(`skills/${name}/scripts/bpmn-beta-reader.mjs`)).toBe(read(`${skill}/scripts/bpmn-beta-reader.mjs`));
  });
});
