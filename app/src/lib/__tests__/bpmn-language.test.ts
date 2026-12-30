import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import language, { language as named } from '../bpmn-language';
import { seeded, randomDiagram } from './support/random-diagram';

const EXAMPLES = new URL('../../../examples/', import.meta.url);
const examples = readdirSync(EXAMPLES).filter(name => name.endsWith('.mmd'))
  .map(name => readFileSync(new URL(name, EXAMPLES), 'utf8'));

const parse = (text: string, probe?: number) => language.parse(text, { keepTokens: true, probe });

/** Splits `source` at the `^` that marks the cursor. */
function at(source: string) {
  const offset = source.indexOf('^');
  const text = source.slice(0, offset) + source.slice(offset + 1);
  return { offset, text };
}
function complete(source: string): string[] {
  const { offset, text } = at(source);
  const result = parse(text, offset);
  return language.completions(result.probe!, { text, result }).map(item => item.label);
}
function hover(source: string): string | undefined {
  const { offset, text } = at(source);
  const result = parse(text);
  const tokens = result.tokens!;
  const index = tokens.start.findIndex((start, i) => start <= offset && offset < tokens.end[i]);
  const symbol = result.symbols.find(entry => entry.range.start <= offset && offset < entry.range.end);
  const token = index < 0 ? undefined : { kind: tokens.kind[index], range: { start: tokens.start[index], end: tokens.end[index] } };
  return language.hover({ offset, token, symbol }, { text, result })?.contents;
}

const HEAD = 'process-map\npool p "Shop" {\n  start s1 "Go"\n  task:user t1 "Review"\n  end e1\n}\npool q "Bank"\n';

describe('completion', () => {
  it('offers statements and declared ids at the start of a line', () => {
    const labels = complete(`${HEAD}^`);
    expect(labels).toEqual(expect.arrayContaining(['task', 'pool', 'xor', 'title', 's1', 't1', 'e1', 'p', 'q']));
    expect(labels).not.toContain('data-input');
    expect(complete(`${HEAD}  sub^`)).toEqual(['subprocess']);
  });

  it('offers only what fits after a colon', () => {
    expect(complete(`${HEAD}task:^`)).toEqual(['user', 'service', 'script', 'send', 'receive', 'manual', 'rule']);
    expect(complete(`${HEAD}task:se^`)).toEqual(['service', 'send']);
    expect(complete(`${HEAD}data:^`)).toEqual(['input', 'output', 'collection']);
    expect(complete(`${HEAD}end:^`)).toContain('terminate');
    expect(complete(`${HEAD}end:^`)).not.toContain('timer');
    expect(complete(`${HEAD}start:^`)).not.toContain('error');
    expect(complete(`${HEAD}xor:^`)).toEqual([]);
    expect(complete(`${HEAD}call:^`)).toEqual(['task', 'user', 'manual', 'script', 'rule']);
  });

  it('offers ids after a flow operator, and pools only for messages', () => {
    for (const flow of ['s1 --> ', 's1 ==> ', 's1-->', 't1 --- ', 's1 -->|yes| ', 's1 -- yes --> ']) {
      expect(complete(`${HEAD}${flow}^`), flow).toEqual(['s1', 't1', 'e1']);
    }
    expect(complete(`${HEAD}t1 ~~> ^`)).toEqual(['s1', 't1', 'e1', 'p', 'q']);
  });

  it('offers activities after on', () => {
    expect(complete(`${HEAD}boundary:timer b1 "Late" on ^`)).toEqual(['t1']);
    expect(complete(`${HEAD}boundary:timer b1 ^`)).toEqual(['on']);
    expect(complete(`${HEAD}boundary:timer b1 on t1 ^`)).toEqual(['non-interrupting']);
    for (const activity of ['task a "A"', 'task:user a "A"', 'user task a "A"', 'subprocess "A"', 'call:rule a "A"']) {
      expect(complete(`${HEAD}${activity} ^`), activity).toEqual(['loop', 'parallel', 'sequential', 'compensation']);
    }
    expect(complete(`${HEAD}task a "A" compensation ^`)).toEqual(['loop', 'parallel', 'sequential']);
    expect(complete(`${HEAD}task a "A" loop c^`)).toEqual(['compensation']);
    expect(complete(`${HEAD}start a "A" ^`)).toEqual([]);
  });

  it('stays quiet inside labels, comments, descriptions and front matter', () => {
    for (const source of [
      `${HEAD}task t2 "a ^`, `${HEAD}task t2 "a ^" `, `${HEAD}s1 --> t1: ye^`, `${HEAD}s1 -->|y^`,
      `${HEAD}%% task:^`, `${HEAD}s1 --> t1 %% ^`, `${HEAD}title My ^`, `${HEAD}accDescr {\n  ta^\n}`,
      '---\ntitle: a\nta^\n---\nprocess-map\n',
    ]) expect(complete(source), source).toEqual([]);
  });

  it('offers to fold what has contents', () => {
    const source = `${HEAD}subprocess credit "Check credit" {\n  task a\n}\n`;
    for (const start of ['credit@^', 'credit@{^', 'credit@{ ^', 'credit@{ vi^', 'credit@{ ^ }']) {
      expect(complete(source + start), start).toEqual(['view: collapsed', 'view: expanded']);
    }
    expect(complete(`${source}credit@{ view: ^`)).toEqual(['collapsed', 'expanded']);
    expect(complete(`${source}credit@{ view: c^`)).toEqual(['collapsed']);
    expect(complete(`${source}t1@{ ^`)).toEqual([]);
    const insert = (start: string) => {
      const { offset, text } = at(source + start);
      const result = parse(text, offset);
      return language.completions(result.probe!, { text, result })[0].insertText;
    };
    expect(['credit@^', 'credit@{ ^', 'credit@{ ^ }', 'credit@{ view: ^'].map(insert)).toEqual(['{ view: collapsed }', 'view: collapsed }', 'view: collapsed', 'collapsed }']);
  });

  it('offers what fits in a link', () => {
    const source = `${HEAD}data d1 "Form"\n`;
    expect(complete(`${source}cl^`)).toEqual(['click']);
    expect(complete(`${source}click ^`)).toEqual(['s1', 't1', 'e1']);
    expect(complete(`${source}click t1 ^`)).toEqual(['href']);
    expect(complete(`${source}click d1 ^`)).toEqual([]);
    expect(complete(`${source}click t1 href "#t^`)).toEqual([]);
    expect(complete(`${source}click t1 href "#t1" "Why" ^`)).toEqual(['_self', '_blank', '_parent', '_top']);
    // `click` is an id where a flow starts.
    expect(complete(`${source}task click "Click"\nclick --> ^`)).toContain('t1');
  });

  it('offers only the header before there is one', () => {
    for (const source of ['^', 'proc^', '---\ntitle: x\n---\n^', '%% note\n^']) {
      expect(complete(source), source).toEqual(['process-map']);
    }
  });
});

describe('hover', () => {
  it('explains words, operators and ids', () => {
    expect(hover(`${HEAD}x^or g1`)).toBe('Exclusive gateway: one path.');
    expect(hover(`${HEAD}task:us^er t2`)).toContain('User task');
    expect(hover(`${HEAD}end:term^inate z`)).toBe('Terminate trigger. Allowed on: end.');
    expect(hover(`${HEAD}s1 =^=> t1`)).toContain('Default sequence flow');
    expect(hover(`${HEAD}s1 --> t^1`)).toBe('**User task**: Review\n\nDeclared on line 4 of the diagram.');
    expect(hover(`${HEAD}cl^ick t1 href "#t1"`)).toContain('Links an event');
    expect(hover(`${HEAD}click t1 hr^ef "#t1" _blank`)).toContain('The address');
    expect(hover(`${HEAD}click t1 href "#t1" _bl^ank`)).toContain('new tab');
    expect(hover(`${HEAD}click t^1 href "#t1"`)).toContain('**User task**: Review');
    expect(hover(`${HEAD}s1 --> no^pe`)).toBe('`nope` is not declared.');
  });
});

describe('symbols', () => {
  it('keeps lane ids apart by pool and nodes and groups together', () => {
    const text = 'process-map\npool a {\n  lane ops {\n    task t\n  }\n}\npool b {\n  lane ops {\n    group g {\n      task u\n    }\n  }\n}\n';
    const kinds = parse(text).symbols.map(symbol => `${symbol.kind} ${symbol.name}`);
    expect(kinds).toEqual(['pool a', 'lane:a ops', 'node t', 'pool b', 'lane:b ops', 'group g', 'node u']);
    expect(language.namespaces[0]).toEqual(['node', 'group']);
  });

  it('keeps the lanes of a sub-process apart from those around it, and finds an id where it is folded', () => {
    const text = 'process-map\npool a "A" {\n  lane ops "Outer" {\n    subprocess a "S" {\n      lane ops "Inner" {\n        task t\n      }\n    }\n  }\n}\na@{ view: collapsed }\n';
    const result = parse(text);
    expect(result.symbols.map(symbol => `${symbol.role} ${symbol.kind} ${symbol.name}`))
      .toEqual(['def pool a', 'def lane:a ops', 'def node a', 'def lane:inside a ops', 'def node t', 'ref node a']);
    expect(hover(text.replace('lane ops "Inner"', 'lane o^ps "Inner"'))).toContain('Inner');
    expect(hover(text.replace('lane ops "Outer"', 'lane o^ps "Outer"'))).toContain('Outer');
    expect(hover(text.replace('a@{ view', '^a@{ view'))).toContain('**Expanded sub-process**: S');
    expect(hover(text.replace('a@{ view', 'a@{ vi^ew'))).toContain('folded');
  });

  it('accepts what the parser reads as an id', () => {
    for (const name of ['t1', 'check-stock', 'prüfung', 'end', 'task']) expect(language.isValidId(name), name).toBeUndefined();
    for (const name of ['', 'a b', '-a', 'a-', 'a--b', '"a"', 'a.b']) expect(language.isValidId(name), name).toBeDefined();
  });

  it('nests statement spans without repeating a range', () => {
    const { statements } = parse(`${HEAD}s1 --> t1 --> e1\n`);
    expect(statements[0].kind).toBe('pool');
    expect(statements[0].children).toHaveLength(3);
    expect(statements.filter(span => span.kind === 'sequence')).toHaveLength(1);
  });
});

describe('parse', () => {
  it('finds nothing wrong in any example, with or without a preamble', () => {
    expect(language).toBe(named);
    for (const source of examples) {
      for (const text of [source, `%% c\n---\ntitle: x\n---\n%%{init: {"theme": "dark"}}%%\n${source}`]) {
        expect(parse(text).diagnostics).toEqual([]);
      }
    }
  });

  it('survives damaged text, keeps tokens in order and is quick', () => {
    const pieces = ['"', '{', '}', '-->', '~~>', ':', '%%', '%%{', '---', '\n', '\r\n', ' on ', 'pool ', 'task:', '|', '\ufeff', '  '];
    let slowest = 0;
    for (let seed = 0; seed < 400; seed++) {
      const random = seeded(seed);
      const int = (n: number) => Math.floor(random() * n);
      let text = seed % 2 ? randomDiagram(seed) : examples[seed % examples.length];
      for (let i = 1 + int(8); i > 0; i--) {
        const cut = int(text.length + 1);
        text = text.slice(0, cut) + (random() < 0.6 ? pieces[int(pieces.length)] : '') + text.slice(cut + int(12));
      }
      const offset = int(text.length + 1);
      const before = performance.now();
      const result = parse(text, offset);
      slowest = Math.max(slowest, performance.now() - before);
      language.completions(result.probe!, { text, result });
      let end = 0;
      const { start, end: ends, length } = result.tokens!;
      for (let i = 0; i < length; i++) {
        expect(start[i]).toBeGreaterThanOrEqual(end);
        end = ends[i];
      }
      expect(end).toBe(text.length);
      for (const { range, name } of result.symbols) expect(text.slice(range.start, range.end)).toBe(name);
    }
    // Generous: a keystroke budget with room for a loaded test machine.
    expect(slowest).toBeLessThan(250);
  });
});
