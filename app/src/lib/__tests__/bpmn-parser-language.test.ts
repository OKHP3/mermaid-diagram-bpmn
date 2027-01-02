/**
 * bpmn-parser-language.test.ts
 *
 * The language contract: every line is either understood or reported, each
 * element of the vocabulary is read, and both spellings give the same model.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ACTIVITY_MARKERS, DATA_ROLES, EVENT_TRIGGERS, GLOBAL_TASK_TYPES, KEYWORDS, ParseError, TASK_TYPES, parse, parseSource } from '../bpmn-parser';
import type { BpmnDb } from '../bpmn-parser';
import { seeded } from './support/random-diagram';

const EXAMPLES = resolve(dirname(fileURLToPath(import.meta.url)), '../../../examples');
const examples = readdirSync(EXAMPLES).filter(file => file.endsWith('.mmd')).sort()
  .map(file => [file, readFileSync(resolve(EXAMPLES, file), 'utf-8')] as const);

const doc = (...lines: string[]) => ['process-map', ...lines].join('\n');
const node = (source: string) => parse(doc(source)).getNodes()[0];
const model = (db: BpmnDb) => ({ nodes: db.getNodes(), flows: db.getFlows(), pools: db.getPools(), lanes: db.getLanes(), groups: db.getGroups(), views: [...db.getViews()] });
/** The model without line numbers, which differ between two spellings. */
const meaning = (source: string) => JSON.parse(JSON.stringify(model(parse(source)), (key, value: unknown) => (key === 'sourceLine' ? undefined : value))) as unknown;

// ── Every line is understood or reported ─────────────────────────────────────

describe('a mistake is reported where it is, with a way to fix it', () => {
  const START = 'start s1 "Start"';
  const cases: [name: string, lines: string[], code: string, at: string, advice: RegExp][] = [
    ['a misspelled keyword', ['taks t1 "Check"'], 'UNKNOWN_STATEMENT', 'taks', /Did you mean task\?/],
    ['a wrong capital', ['Task t1 "Check"'], 'UNKNOWN_STATEMENT', 'Task', /Did you mean task\?/],
    ['a word from another notation', ['decision d1 "Ok?"'], 'UNKNOWN_STATEMENT', 'decision', /Did you mean xor\?/],
    ['a flowchart node', ['A[Check request]'], 'UNKNOWN_STATEMENT', 'A[Check request]', /task A "Label"/],
    ['an unknown task type', ['task:usr t1 "Check"'], 'UNKNOWN_SUBTYPE', 'usr', /Did you mean task:user\?/],
    ['an unknown trigger', ['start:tmier s1 "Nightly"'], 'UNKNOWN_SUBTYPE', 'tmier', /Did you mean timer\?/],
    ['a trigger BPMN does not draw there', ['start:terminate s1 "Go"'], 'TRIGGER_NOT_ALLOWED', 'terminate', /It belongs on: end\./],
    ['a label without quotes', ['task t1 Check request'], 'UNEXPECTED_TEXT', 'Check request', /task t1 "Check request"/],
    ['a label without its closing quote', ['task t1 "Check'], 'UNTERMINATED_LABEL', '"Check', /closing quote/],
    ['text after a complete statement', ['task t1 "Check" now'], 'UNEXPECTED_TEXT', 'now', /Unexpected text/],
    ['an id used twice', [START, 'task s1 "Check"'], 'DUPLICATE_ID', 's1', /already used on line 2/],
    ['a single-dash arrow', [START, 's1 -> s1'], 'INVALID_FLOW', '->', /Use --> for sequence/],
    ['a flow without a target', [START, 's1 -->'], 'INVALID_FLOW', '-->', /no target/],
    ['a flow without a source', [START, '--> s1'], 'INVALID_FLOW', '-->', /no source/],
    ['a label before a flow', [START, ': "yes" s1 --> s1'], 'INVALID_FLOW', ':', /Write a flow as/],
    ['a flow between labels', [START, '"Start" --> s1'], 'INVALID_FLOW', '"Start"', /ids, not labels/],
    ['an element declared inside a flow', [START, 's1 --> t1[Check]'], 'INVALID_FLOW', '[', /Declare t1 on its own line/],
    ['a flow label with nothing in it', [START, 's1 --> s1:'], 'INVALID_FLOW', ':', /label after the colon/],
    ['an arrow in a label without quotes', [START, 'end e1', 's1 --> e1: done --> s1'], 'INVALID_FLOW', 'done --> s1', /Write the next flow on a new line/],
    ['an arrow after a quoted label', [START, 'end e1', 's1 --> e1: "done" --> s1'], 'INVALID_FLOW', '-->', /Write the next flow on a new line/],
    ['two labels on one flow', [START, 'end e1', 's1 -->|yes| e1: "if over 100"'], 'INVALID_FLOW', '"if over 100"', /two labels/],
    ['text after a flow label', [START, 'end e1', 's1 --> e1: "done" now'], 'UNEXPECTED_TEXT', 'now', /after this label: now/],
    ['an id of two words', ['task check order "Check"'], 'UNEXPECTED_TEXT', 'order "Check"', /An id is one word: task check_order "Check"/],
    ['a boundary word in two parts', ['task t1', 'boundary:timer b1 on t1 non interrupting'], 'UNEXPECTED_TEXT', 'non interrupting', /one word: non-interrupting/],
    ['an error event that lets its activity go on', ['task t1', 'boundary:error b1 on t1 non-interrupting'], 'TRIGGER_NOT_ALLOWED', 'error', /no non-interrupting error event/],
    ['text after a description', ['accDescr { About } task t1'], 'UNEXPECTED_TEXT', 'task t1', /after this statement/],
    ['tabs under spaces', ['pool p1 "P"', '    lane l1 "L"', '\ttask t1'], 'MIXED_INDENT', 'task', /belongs to the lane on line 3/],
    ['a boundary event under mixed indentation', ['task t1', '    task t2', '\tboundary:timer b1'], 'MIXED_INDENT', 'boundary', /belongs to the activity on line 3/],
    ['a boundary event on nothing', ['boundary:timer b1 "2 days"'], 'BOUNDARY_WITHOUT_HOST', 'boundary', /on t1/],
    ['a boundary event on a gateway', ['xor g1 "Ok?"', 'boundary:timer b1 on g1'], 'BOUNDARY_WITHOUT_HOST', 'g1', /not a task, subprocess or call/],
    ['a block that never closes', ['pool p1 "P" {', '  task t1 "Check"'], 'UNCLOSED_BLOCK', '{', /pool is never closed/],
    ['a brace that closes nothing', [START, '}'], 'UNEXPECTED_CLOSE_BRACE', '}', /no block is open/],
    ['a block on an element that has none', ['task t1 "Check" {', '}'], 'UNEXPECTED_TEXT', '{', /Only pool, lane, group, subprocess and call/],
    ['a block on a call of a task', ['call:user c1 "Check" {', '}'], 'UNEXPECTED_TEXT', '{', /write call without :user/],
    ['a call of a task that is never global', ['call:send c1 "Notify"'], 'UNKNOWN_SUBTYPE', 'send', /task, user, manual, script or rule/],
    ['an activity that repeats in two ways', ['task t1 "Check" loop parallel'], 'UNEXPECTED_TEXT', 'parallel', /Keep loop or parallel/],
    ['a marker on an event', ['start s1 "Go" loop'], 'UNEXPECTED_TEXT', 'loop', /Unexpected text/],
    ['a call that never closes', ['call c1 "Pay" {', '  task t1'], 'UNCLOSED_BLOCK', '{', /This call is never closed/],
    ['a pool in a pool', ['pool a "A" {', '  pool b "B" {', '  }', '}'], 'NESTED_POOL', 'pool', /top level/],
    ['a lane in a lane', ['pool a "A" {', '  lane b "B" {', '    lane c "C" {', '    }', '  }', '}'], 'NESTED_LANE', 'lane', /one level deep/],
    ['a group in a group', ['group a "A" {', '  task t1', '  group b "B" {', '    task t2', '  }', '}'], 'NESTED_GROUP', 'group', /cannot hold another group/],
    ['a styling statement', ['classDef red fill:#f00'], 'UNKNOWN_STATEMENT', 'classDef', /not a process-map keyword/],
  ];

  it.each(cases)('%s', (_name, lines, code, at, advice) => {
    const source = doc(...lines);
    const errors = parseSource(source).issues.filter(issue => issue.severity === 'error');
    expect(errors.map(error => [error.code, source.slice(error.start, error.end)])).toEqual([[code, at]]);
    expect(errors[0].message).toMatch(advice);
    expect(errors[0].line).toBe(source.slice(0, errors[0].start).split('\n').length);
  });

  it('never loses what follows a directive that is not closed', () => {
    for (const open of ['%%{ TODO: check this', '%%{draft}']) {
      const { db, issues } = parseSource(doc('task a', open, 'task b', '%%{init: {}}%%', 'a --> b'));
      expect([db.getNodes().length, db.getFlows().length]).toEqual([2, 1]);
      expect(issues).toMatchObject([{ severity: 'warning', code: 'UNCLOSED_DIRECTIVE', line: 3 }]);
    }
  });

  it('says so when a line replaces or repeats an earlier one', () => {
    const { db, issues } = parseSource(doc('title One', 'title Two', 'accTitle: A', 'accTitle: B', 'accDescr: C', 'accDescr {', 'D', '}', 'process-map', 'task a'));
    expect([db.getDiagramTitle(), db.getAccTitle(), db.getAccDescription()]).toEqual(['Two', 'B', 'D']);
    expect(issues.map(({ severity, code, line }) => [severity, code, line])).toEqual([3, 5, 7, 10].map(line => ['warning', 'REPEATED_LINE', line]));
    for (const again of ['process-map LR', 'bpmn-beta TB', 'process-map %% again']) {
      expect(parseSource(doc('task a', again)).issues).toMatchObject([{ severity: 'warning', code: 'REPEATED_LINE', line: 3 }]);
    }
  });

  it('reads the rest of a line after a directive or a description', () => {
    for (const source of ['%%{init: {}}%% process-map\ntask a', '%%{init: {\n}}%% process-map\ntask a', 'process-map\naccDescr {\nx\n} task a']) {
      const { db, issues } = parseSource(source);
      expect([db.getNodes().map(({ id }) => id), issues]).toEqual([['a'], []]);
    }
  });

  it('takes tabs or spaces, as long as they are not mixed', () => {
    for (const tab of ['\t', '  ', '    ']) {
      const { db, issues } = parseSource(doc('pool p "P"', `${tab}lane l "L"`, `${tab}${tab}task a`, `${tab}${tab}${tab}boundary:timer b`));
      expect(db.getNodes()).toMatchObject([{ laneId: 'l' }, { laneId: 'l', attachedTo: 'a' }]);
      expect(issues).toEqual([]);
    }
  });

  it('refuses nesting that no drawing could show', () => {
    const source = doc(...Array.from({ length: 500 }, (_, i) => `subprocess s${i} {`), ...Array.from({ length: 500 }, () => '}'));
    expect(parseSource(source).issues).toMatchObject([{ code: 'NESTED_TOO_DEEP', line: 22 }]);
  });

  it('puts a boundary event on the border of its activity, wherever it is written', () => {
    for (const lines of [
      ['subprocess sp "X"', '  boundary:timer b on sp', 'end e', 'sp --> e', 'b --> e'],
      ['subprocess sp "X" {', '  boundary:timer b on sp', '}', 'end e', 'sp --> e', 'b --> e'],
    ]) {
      const [sub, timer] = parseSource(doc(...lines)).db.getNodes();
      expect(timer).toMatchObject({ attachedTo: 'sp', parentId: undefined });
      expect(sub.expanded).toBeUndefined();
    }
  });

  it('finds every problem in one pass', () => {
    const { issues, db } = parseSource(doc('taks a "A"', 'task b "B"', 'b -> a', 'task b "Again"'));
    expect(issues.map(issue => [issue.line, issue.code])).toEqual([[2, 'UNKNOWN_STATEMENT'], [4, 'INVALID_FLOW'], [5, 'DUPLICATE_ID']]);
    expect(db.getNodes().map(({ id }) => id)).toEqual(['b']);
  });

  it('throws the first error from parse(), with its line and column', () => {
    try {
      parse(doc('task a "A"', '  taks b "B"'));
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ParseError);
      expect(error).toMatchObject({ line: 3, column: 3, code: 'UNKNOWN_STATEMENT' });
      expect((error as ParseError).message).toMatch(/^Line 3: /);
    }
  });

  it('warns about a lane inside a group, which is drawn outside it', () => {
    const inPool = parseSource(doc('pool p "P" {', 'group g "G" {', 'lane l "L" {', 'task a', '}', '}', '}'));
    expect(inPool.issues).toMatchObject([{ severity: 'warning', code: 'LANE_IN_GROUP', line: 4 }]);
    expect(inPool.db.getNodes()).toMatchObject([{ id: 'a', laneId: 'l', groupId: 'g' }]);
    const inSubprocess = parseSource(doc('subprocess s "S" {', 'group g "G" {', 'lane l "L" {', 'task a', '}', '}', '}'));
    expect(inSubprocess.issues).toMatchObject([{ severity: 'warning', code: 'LANE_IN_GROUP', line: 4 }]);
    // The group inside the lane, and a sub-process with lanes inside a group, are drawn as they are written.
    expect(parseSource(doc('pool p "P" {', 'lane l "L" {', 'group g "G" {', 'task a', '}', '}', '}')).issues).toEqual([]);
    expect(parseSource(doc('group g "G" {', 'subprocess s "S" {', 'lane l "L" {', 'task a', '}', '}', '}')).issues).toEqual([]);
  });

  it('warns about what it reads but does not draw as written', () => {
    expect(parseSource('process-map TB\ntask a').issues).toMatchObject([{ severity: 'warning', code: 'DIRECTION_IGNORED' }]);
    expect(parseSource(doc('start message "Order"')).issues).toMatchObject([{ severity: 'warning', code: 'TRIGGER_READ_AS_ID' }]);
  });

  it('warns when an element is named with a keyword, and still draws it', () => {
    const { db, issues } = parseSource(doc('start start "S"', '  task data-input "T"', '  start --> data-input'));
    expect(issues).toMatchObject([
      { severity: 'warning', code: 'KEYWORD_AS_ID', line: 2 },
      { severity: 'warning', code: 'KEYWORD_AS_ID', line: 3 },
    ]);
    expect(db.getNodes().map(node => node.id)).toEqual(['start', 'data-input']);
    expect(db.getFlows()).toHaveLength(1);
  });

  it('does not warn about keywords that name a pool or a lane, or that are part of an id', () => {
    const source = doc('pool call "Call center" {', '    lane store "Warehouse" {', '      start start1 "S"', '      task end_check', '      end', '    }', '  }');
    expect(parseSource(source).issues).toEqual([]);
  });
});

describe('nothing is lost in silence', () => {
  /** Lines that put nothing in the model and were not reported either. */
  function ignored(source: string): string[] {
    const { db, issues, tokens, spans } = parseSource(source);
    const lines = source.split(/\r\n?|\n/);
    const lineOf = (offset: number) => source.slice(0, offset).split(/\r\n?|\n/).length;
    const known = new Set([
      ...issues.map(issue => issue.line),
      ...Object.values(model(db)).flat().map(entry => entry.sourceLine),
      ...tokens.filter(token => ['comment', 'brace', 'text'].includes(token.kind)).map(token => lineOf(token.start)),
      ...spans.filter(span => span.type === 'view' || span.type === 'click').map(span => lineOf(span.start)),
    ]);
    return lines.filter((line, i) => line.trim() && !/^\s*(process-map|title|accTitle|accDescr)/.test(line) && !known.has(i + 1));
  }

  it.each(examples)('%s: every line counts', (_file, source) => {
    expect(ignored(source)).toEqual([]);
    expect(parseSource(source).issues).toEqual([]);
  });

  it('holds for 3,000 randomly damaged files, and none of them throws', () => {
    const random = seeded(8160);
    const int = (n: number) => Math.floor(random() * n);
    const JUNK = ['{', '}', '"', ':', '-->', '~~>', '|', '[', '%%', '\t', ' ', '\\', '\u201c', 'é', '🚚', 'on', 'task', 'title', '---'];
    let reported = 0;
    for (let round = 0; round < 3000; round++) {
      let text = examples[int(examples.length)][1];
      for (let hits = 1 + int(4); hits; hits--) {
        const at = text.indexOf('\n') + int(text.length - text.indexOf('\n'));
        const piece = [text.slice(0, at), text.slice(at + int(6)), JUNK[int(JUNK.length)]];
        text = random() < 0.5 ? piece[0] + piece[1] : piece[0] + piece[2] + text.slice(at);
      }
      const { issues, tokens, symbols, spans } = parseSource(text);
      expect(ignored(text), `round ${round}`).toEqual([]);
      for (const { start, end } of [...issues, ...tokens, ...symbols, ...spans]) {
        expect(start >= 0 && end >= start && end <= text.length, `round ${round}`).toBe(true);
      }
      tokens.slice(1).forEach((token, i) => expect(token.start >= tokens[i].end, `round ${round}: tokens overlap at ${token.start}`).toBe(true));
      if (issues.length) reported++;
    }
    expect(reported).toBeGreaterThan(1800);
  });
});

// ── Vocabulary ───────────────────────────────────────────────────────────────

describe('the vocabulary', () => {
  it('reads every trigger at every position BPMN draws it, and nowhere else', () => {
    for (const [trigger, positions] of Object.entries(EVENT_TRIGGERS)) {
      for (const position of ['start', 'intermediate', 'throw', 'boundary', 'end'] as const) {
        const { db, issues } = parseSource(doc('task t "Host"', `${position}:${trigger} e "E"${position === 'boundary' ? ' on t' : ''}`));
        const allowed = positions.includes(position);
        expect(issues.map(issue => issue.code), `${position}:${trigger}`).toEqual(allowed ? [] : ['TRIGGER_NOT_ALLOWED']);
        expect(db.getNodes()[1].subtype, `${position}:${trigger}`).toBe(allowed ? trigger : undefined);
      }
    }
  });

  it('tells catching, throwing and boundary events apart', () => {
    expect(node('intermediate:message e')).toMatchObject({ position: 'intermediate', subtype: 'message' });
    expect(node('intermediate:message e').throwing).toBeUndefined();
    expect(node('throw:message e')).toMatchObject({ position: 'intermediate', throwing: true });
    const [, stops, continues] = parse(doc('task t "Host"', 'boundary:timer a "2 days" on t', 'boundary:timer b on t "3 days" non-interrupting')).getNodes();
    expect(stops).toMatchObject({ attachedTo: 't', label: '2 days' });
    expect(stops.nonInterrupting).toBeUndefined();
    expect(continues).toMatchObject({ attachedTo: 't', label: '3 days', nonInterrupting: true });
  });

  it('puts a boundary event in the lane of its activity, wherever it is written', () => {
    const db = parse(doc('pool p "P" {', '  lane l "L" {', '    task t "Host"', '  }', '}', 'boundary:error b on t'));
    expect(db.getNodes()[1]).toMatchObject({ id: 'b', poolId: 'p', laneId: 'l' });
  });

  it('reads tasks, gateways, activities and data', () => {
    for (const type of TASK_TYPES) expect(node(`task:${type} t "T"`)).toMatchObject({ kind: 'task', subtype: type });
    expect(node('task:business-rule t "T"').subtype).toBe('rule');
    expect(['xor', 'and', 'or', 'event-gateway', 'complex'].map(word => node(`${word} g "G"`).subtype)).toEqual(['xor', 'and', 'or', 'event', 'complex']);
    for (const role of DATA_ROLES) expect(node(`data:${role} d "D"`)).toMatchObject({ kind: 'data', subtype: role });
    expect([node('call c "C"').kind, node('store s "S"').kind, node('data d "D"').kind]).toEqual(['call', 'store', 'data']);
  });

  it('reads what a call runs: a process, or a task of a type', () => {
    expect(node('call c "C"').subtype).toBeUndefined();
    for (const type of GLOBAL_TASK_TYPES) expect(node(`call:${type} c "C"`)).toMatchObject({ kind: 'call', subtype: type });
    expect(node('call:business-rule c "C"').subtype).toBe('rule');
    const db = parse(doc('call c "C" {', '  start a', '  task b "B"', '  a --> b', '}', 'call d "D"'));
    expect(db.getNodes().map(({ id, parentId, expanded }) => [id, parentId, expanded])).toEqual([['c', undefined, true], ['a', 'c', undefined], ['b', 'c', undefined], ['d', undefined, undefined]]);
  });

  it('reads the markers of an activity after its label, with or without a block', () => {
    for (const word of ACTIVITY_MARKERS) {
      for (const activity of ['task', 'task:user', 'subprocess', 'call', 'call:rule']) {
        expect(node(`${activity} a "A" ${word}`), activity).toMatchObject(word === 'compensation' ? { compensation: true } : { repeat: word });
      }
    }
    expect(node('task a "A" compensation sequential')).toMatchObject({ repeat: 'sequential', compensation: true });
    expect(node('task a loop')).toMatchObject({ id: 'a', label: 'a', repeat: 'loop' });
    expect([node('task loop "A"').id, node('task loop "A"').repeat]).toEqual(['loop', undefined]);
    const db = parse(doc('subprocess s "S" parallel {', '  task b "B"', '}'));
    expect(db.getNodes()[0]).toMatchObject({ id: 's', repeat: 'parallel', expanded: true });
  });

  it('opens an expanded sub-process and a group with a block', () => {
    const db = parse(doc('subprocess s "S" {', '  start a', '  subprocess inner "Inner" {', '    task b "B"', '  }', '}', 'group g "G" {', '  task c "C"', '}', 'subprocess closed "Closed"'));
    const byId = new Map(db.getNodes().map(entry => [entry.id, entry]));
    expect([byId.get('a')?.parentId, byId.get('inner')?.parentId, byId.get('b')?.parentId]).toEqual(['s', 's', 'inner']);
    expect([byId.get('s')?.expanded, byId.get('inner')?.expanded, byId.get('closed')?.expanded]).toEqual([true, true, undefined]);
    expect(byId.get('c')?.groupId).toBe('g');
    expect(byId.has('g')).toBe(false);
  });

  it('accepts a pool without contents, with or without a block', () => {
    const db = parse(doc('pool a "Bank"', 'pool b "Courier" { }', 'pool c "Tax office" {', '}'));
    expect(db.getPools().map(({ label }) => label)).toEqual(['Bank', 'Courier', 'Tax office']);
  });

  it('reads every flow, with a label on any of them, in chains', () => {
    const db = parse(doc('task a', 'task b', 'task c', 'note n', 'a --> b --> c: "last"', 'a ==> c: "otherwise"', 'a ~~> b: "order"', 'n --- a', 'a ..> n'));
    expect(db.getFlows().map(({ source, target, kind, label, directed }) => [source, target, kind, label, directed])).toEqual([
      ['a', 'b', 'sequence', undefined, undefined], ['b', 'c', 'conditional', 'last', undefined],
      ['a', 'c', 'default', 'otherwise', undefined], ['a', 'b', 'message', 'order', undefined],
      ['n', 'a', 'association', undefined, undefined], ['a', 'n', 'association', undefined, true],
    ]);
  });

  it('gives an element without an id one that later lines do not change', () => {
    const ids = (source: string) => parse(source).getNodes().map(({ id }) => id);
    expect(ids(doc('task "First"', 'xor', 'task "Second"'))).toEqual(['task 1', 'xor 1', 'task 2']);
    expect(ids(doc('task "First"', 'start', 'xor', 'task "Second"'))).toEqual(['task 1', 'start 1', 'xor 1', 'task 2']);
  });

  it('never gives out an id that an author can write', () => {
    for (const lines of [['task task-1 "A"', 'task "B"'], ['task "B"', 'task task-1 "A"'], ['task task_1 "A"', 'task "B"']]) {
      const { db, issues } = parseSource(doc(...lines));
      expect(issues).toEqual([]);
      expect(new Set(db.getNodes().map(({ id }) => id)).size).toBe(2);
    }
    const { db, issues } = parseSource(doc('lane l1', '  task a', 'pool process'));
    expect(issues).toEqual([]);
    expect(new Set(db.getPools().map(({ id }) => id)).size).toBe(2);
  });

  it('does not show the id of an unnamed event or gateway as its name', () => {
    expect(node('start s1').label).toBe('');
    expect(node('xor g1').label).toBe('');
    expect(node('task t1').label).toBe('t1');
  });

  it('keeps quotes, entities, line breaks and other scripts in a label', () => {
    expect(node('task t "Say #quot;yes#quot; &amp; go"').label).toBe('Say "yes" & go');
    expect(node('task t "Say \\"yes\\""').label).toBe('Say "yes"');
    expect(node('task t \u201cCurly quotes\u201d').label).toBe('Curly quotes');
    expect(node('task prüfung "Antrag prüfen: 50 % {netto} --> ok"')).toMatchObject({ id: 'prüfung', label: 'Antrag prüfen: 50 % {netto} --> ok' });
  });

  it('reads a title with any characters in it, and a flow from an element called title', () => {
    for (const title of ['Order to cash', '$50k approvals (draft)', '"Quoted"', '#1 priority', '-- old --']) {
      expect(parse(doc(`title ${title}`)).getDiagramTitle()).toBe(title.replace(/^"(.*)"$/, '$1'));
    }
    expect(parse(doc('title 100%% sure', 'title Order to cash %% draft')).getDiagramTitle()).toBe('Order to cash');
    expect(parse(doc('title 100%% sure')).getDiagramTitle()).toBe('100%% sure');
    expect(parse(doc('title %% nothing yet')).getDiagramTitle()).toBe('');
    for (const [text, said] of [['Order to cash %% draft', 'Order to cash'], ['100%% sure', '100%% sure'], ['%% nothing yet', '']]) {
      const { db: named, tokens } = parseSource(doc(`accTitle: ${text}`, `accDescr: ${text}`));
      expect([named.getAccTitle(), named.getAccDescription()]).toEqual([said, said]);
      const source = doc(`accTitle: ${text}`, `accDescr: ${text}`);
      expect(tokens.filter(token => token.kind === 'text').map(token => source.slice(token.start, token.end))).toEqual(said ? [said, said] : []);
      expect(tokens.filter(token => token.kind === 'comment')).toHaveLength(text === said ? 0 : 2);
    }
    const db = parse(doc('task title "Transfer title"', 'end e', 'title --> e'));
    expect(db.getFlows()).toHaveLength(1);
    expect(db.getDiagramTitle()).toBe('');
  });

  it.each([
    ['title: From the front', 'From the front'],
    ['title: "Quoted: yes" # and a comment', 'Quoted: yes'],
    ['title: Short # a YAML comment', 'Short'],
    ['title:', 'In the body'],
    ['config:\n  title: Not this one', 'In the body'],
  ])('reads the title from front matter: %s', (matter, title) => {
    expect(parse(`---\n${matter}\n---\nprocess-map\ntitle In the body\nstart s1 "Go"\n`).getDiagramTitle()).toBe(title);
  });

  it('skips front matter, directives and comments without moving line numbers', () => {
    const source = '---\nconfig:\n  theme: dark\n---\n%%{init: {}}%%\n%% note\nprocess-map\ntask t "T" %% trailing\ntaks x';
    expect(parse(source.replace('\ntaks x', '')).getNodes()[0]).toMatchObject({ label: 'T', sourceLine: 8 });
    expect(parseSource(source).issues).toMatchObject([{ line: 9 }]);
  });

  it('takes a long line in its stride', () => {
    const started = performance.now();
    for (const line of ['-- '.repeat(16000), 'a -- b '.repeat(7000), `title a${' '.repeat(50000)}b`, '"'.repeat(50000)]) parseSource(doc(line));
    parseSource(`---\ntitle: a${' '.repeat(50000)}b\n---\nprocess-map`);
    // A few milliseconds each. The limit only catches a return to quadratic time.
    expect(performance.now() - started).toBeLessThan(1500);
  });

  it('reads every kind of line ending', () => {
    for (const [file, source] of examples) {
      const plain = source.replace(/\r\n/g, '\n');
      for (const ending of ['\r\n', '\r']) expect(meaning(plain.replace(/\n/g, ending)), file).toEqual(meaning(plain));
    }
    expect(parseSource('process-map\rtask a\r\ntaks b\n').issues).toMatchObject([{ line: 3, start: 20 }]);
    expect(() => parse('process-map\r  taks b')).toThrow(expect.objectContaining({ line: 2, column: 3 }));
  });
});

// ── Two spellings, one model (DEC-027) ───────────────────────────────────────

describe('the spelling proposed for Mermaid core gives the same model', () => {
  const pairs: [name: string, ours: string[], theirs: string[]][] = [
    ['events', ['start:message a "A"', 'intermediate:timer b "B"', 'throw:signal c "C"', 'end:terminate d "D"', 'start e "E"'],
      ['start message a "A"', 'intermediate timer b "B"', 'throw signal c "C"', 'end terminate d "D"', 'start none e "E"']],
    ['tasks', ['task:user a "A"', 'task:rule b "B"', 'task c "C"'], ['user task a "A"', 'rule task b "B"', 'task c "C"']],
    ['data', ['data:input a "A"', 'data:output b "B"', 'data:collection c "C"', 'store d "D"'],
      ['data-input a "A"', 'data-output b "B"', 'data-collection c "C"', 'data-store d "D"']],
    ['flows', ['task a', 'task b', 'a ~~> b', 'a --> b: "yes"', 'a ..> b', 'a --- b'], ['task a', 'task b', 'a -.-> b', 'a -- yes --> b', 'a ...> b', 'a ... b']],
    ['a pipe label', ['task a', 'task b', 'a --> b: "yes"'], ['task a', 'task b', 'a -->|yes| b']],
    ['a pipe label after a space', ['task a', 'task b', 'a --> b: "yes"'], ['task a', 'task b', 'a --> |yes| b']],
    ['blocks', ['pool p "P" {', '  lane l "L" {', '    task a "A"', '    group g "G" {', '      task b "B"', '    }', '  }', '}', 'task c "C"'],
      ['pool p "P"', '  lane l "L"', '    task a "A"', '    group g "G"', '      task b "B"', 'task c "C"']],
    ['an expanded sub-process', ['subprocess s "S" {', '  start a', '  end b', '}', 'end c'], ['subprocess s "S"', '  start a', '  end b', 'end c']],
    ['a boundary event under its activity', ['pool p "P" {', '  task a "A"', '  boundary:timer b "2 days" on a', '}'],
      ['pool p "P"', '  task a "A"', '    boundary timer b "2 days"']],
  ];

  it.each(pairs)('%s', (_name, ours, theirs) => {
    expect(meaning(doc(...theirs))).toEqual(meaning(doc(...ours)));
  });

  it('reads lanes in a sub-process, with braces or by indentation', () => {
    const lanes = (...lines: string[]) => {
      const db = parse(doc(...lines));
      return [db.getPools().length, db.getLanes().map(({ id, poolId, parentId }) => [id, poolId, parentId]), db.getNodes().map(({ id, laneId, laneParentId, parentId }) => [id, laneId, laneParentId, parentId])];
    };
    const both = [0, [['a', '', 's'], ['b', '', 's']], [['s', undefined, undefined, undefined], ['t', 'a', 's', 's'], ['u', 'b', 's', 's']]];
    expect(lanes('subprocess s "S" {', '  lane a "Clerk" {', '    task t', '  }', '  lane b "Manager" {', '    task u', '  }', '}')).toEqual(both);
    expect(lanes('subprocess s "S"', '  lane a "Clerk"', '    task t', '  lane b "Manager"', '    task u')).toEqual(both);
  });

  it('draws lanes without a pool, as that spelling allows', () => {
    const db = parse(doc('lane a "Sales"', '  task t "T"', 'lane b "Stock"', '  task u "U"'));
    expect(db.getPools()).toMatchObject([{ implicit: true, laneIds: ['a', 'b'] }]);
    expect(db.getNodes().map(({ laneId }) => laneId)).toEqual(['a', 'b']);
  });
});

describe('folding statements', () => {
  const views = (...lines: string[]) => {
    const { db, issues } = parseSource(doc('subprocess credit "Check credit" {', 'task a', '}', 'subprocess ship', 'task t', 'start s', ...lines));
    return { views: Object.fromEntries(db.getViews()), issues: issues.map(({ code, line }) => [code, line]) };
  };

  it('are read as flowcharts write them', () => {
    for (const line of ['credit@{ view: collapsed }', 'credit@{view:collapsed}', 'credit@{ "view": "collapsed" }', "credit@{ view: 'collapsed' } %% stages only"]) {
      expect(views(line), line).toEqual({ views: { credit: 'collapsed' }, issues: [] });
    }
    expect(views('credit@{ view: collapsed }', 'credit@{ view: expanded }').views).toEqual({ credit: 'expanded' });
  });

  it('are refused when they say something else, or are about something without an inside', () => {
    for (const line of ['credit@{ shape: rect }', 'credit@{ view: closed }', 'credit@{ view: collapsed', 'credit@{}', 'credit@{ view: collapsed } s', 'credti@{ view: collapsed }', 's@{ view: collapsed }']) {
      expect(views(line), line).toEqual({ views: {}, issues: [['INVALID_VIEW', 8]] });
    }
    expect(views('ship@{ view: collapsed }', 't@{ view: expanded }')).toEqual({ views: {}, issues: [['NOTHING_TO_FOLD', 8], ['NOTHING_TO_FOLD', 9]] });
  });

  it('come with help', () => {
    const { issues } = parseSource(doc('subprocess credit {', 'task a', '}', 'credti@{ view: collapsed }'));
    expect(issues[0].message).toContain('Did you mean credit?');
  });
});

describe('the DSL specification', () => {
  const spec = readFileSync(resolve(EXAMPLES, '../docs/dsl-spec.md'), 'utf-8');

  it('lists every keyword', () => {
    const missing = [...Object.keys(KEYWORDS), ...Object.keys(EVENT_TRIGGERS), ...TASK_TYPES, ...ACTIVITY_MARKERS, ...DATA_ROLES].filter(word => !new RegExp('`(?:[\\w-]+:)?' + word + '[`: ]').test(spec));
    expect(missing).toEqual([]);
  });

  it('explains every error, warning and piece of advice', () => {
    const codes = ['bpmn-error', 'bpmn-validate', 'bpmn-lint'].flatMap(file =>
      [...readFileSync(resolve(EXAMPLES, `../src/lib/${file}.ts`), 'utf-8').matchAll(/^ {2}\| '([A-Z_]+)'/gm)].map(match => match[1]));
    for (const file of ['bpmn-plugin', 'bpmn-diagnose']) {
      codes.push(...[...readFileSync(resolve(EXAMPLES, `../src/lib/${file}.ts`), 'utf-8').matchAll(/code: '([A-Z_]+)'/g)].map(match => match[1]));
    }
    expect(codes).toEqual(expect.arrayContaining(['NODE_LIMIT', 'EDGE_LIMIT', 'NO_NODES']));
    expect(codes.length).toBeGreaterThan(30);
    expect(codes.filter(code => !spec.includes(`\`${code}\``))).toEqual([]);
  });
});
