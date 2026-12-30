/**
 * The drawing in character cells. The snapshots show every shipped example, so a
 * change to them can be read as a picture. The random diagrams check what must
 * hold for all of them.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { cellWidth, drawInCells, printable } from '../bpmn-ascii';
import type { TextDrawingOptions } from '../bpmn-ascii';
import { fold } from '../bpmn-fold';
import { layoutGraph } from '../bpmn-layout';
import { parseSource } from '../bpmn-parser';
import { randomConversation, randomDiagram } from './support/random-diagram';

const EXAMPLES = resolve(dirname(fileURLToPath(import.meta.url)), '../../../examples');
const examples = readdirSync(EXAMPLES).filter(file => file.endsWith('.mmd')).sort();

function draw(source: string, options?: TextDrawingOptions) {
  const { db: whole, issues } = parseSource(source);
  expect(issues.filter(issue => issue.severity === 'error')).toEqual([]);
  const db = fold(whole);
  const layout = layoutGraph(db);
  return { db, layout, text: drawInCells(db, layout, options) };
}

describe('drawing in character cells', () => {
  it('draws shapes, connectors and names', () => {
    expect(`\n${draw(`process-map
start s "Request in"
task:user t "Review"
xor g "Approved?"
end e "Done"
end:message x "Declined"
s --> t --> g
g --> e: "yes"
g ==> x: "no"`).text}`).toBe(`
           ╭─ user ──╮ Approved?
   ( )────►│ Review  ├───►<X>─ yes ──►(●)
Request in ╰─────────╯     /          Done
                           └ no ─►(● message)
                                    Declined`);
  });

  it.each(['README.md', 'lib/bpmn-plugin/README.md'])('gives what %s shows', file => {
    const readme = readFileSync(resolve(EXAMPLES, '../..', file), 'utf-8').replace(/\r\n/g, '\n');
    const [, source] = /(?:^```\n|`)(process-map\n[^`]*)/m.exec(readme)!;
    const drawing = [...readme.matchAll(/^```text\n([^]*?)^```$/gm)].map(([, block]) => block.trimEnd()).find(block => block.includes('╭─'));
    expect(drawing).toBe(draw(source).text);
  });

  it('has a sign for every kind of element', () => {
    const { text } = draw(`process-map
start:timer a
throw:signal b
boundary:error c on k non-interrupting
event-gateway d
and f
or h
complex i
data j "File"
store l "Archive"
note m "Remember"
task k "Work"
call n "Pay"
subprocess o "Ship"
group p "Later" {
  task q "Rest"
}
a --> b --> d --> f --> h --> i --> k --> n --> o --> q
j ..> k
k ..> l
m --- n`.replace(' non-interrupting', ''));
    for (const sign of ['(timer)', '((► signal))', '((error))', '<⌂>', '<+>', '<O>', '<*>', '[data]', '{store}', '[ Remember', '┏━ call ━', '[+]', '┌┄ Later ┄']) expect(text).toContain(sign);
  });

  it('writes the markers of an activity on its lower border, and what a call runs on the upper one', () => {
    const { text } = draw('process-map\ntask:user a "Check" parallel\nsubprocess b "Ship" loop\ncall:rule c "Rate"\ntask d "Undo" sequential compensation\ncall e "Bill" loop {\n  task f "Add"\n}');
    for (const sign of ['─ user ─', '[parallel]', '[loop +]', '━ call rule ━', '[sequential compensation]', '╭─ call: Bill [loop] ─']) expect(text).toContain(sign);
  });

  it('marks what a timer leaves running', () => {
    expect(draw('process-map\ntask t "Wait"\nboundary:timer b on t non-interrupting\ntask u\nb --> u').text).toContain('(┄timer┄)');
  });

  it('keeps to 7-bit characters on request', () => {
    for (const file of examples) {
      const { text } = draw(readFileSync(resolve(EXAMPLES, file), 'utf-8'), { ascii: true });
      expect(text, file).toMatch(/^[\n -~]+$/);
    }
  });

  it('marks the default on the branch it belongs to', () => {
    const { text } = draw(`process-map
xor g "Amount?"
task a "Approve"
task b "Review"
task c "Reject"
g --> a: "small"
g --> b: "large"
g ==> c`);
    expect(`\n${text}`).toBe(`
Amount?        ╭─────────╮
  <X>─ small ─►│ Approve │
   │           ╰─────────╯
   │
   │           ╭─────────╮
   ├─ large ──►│ Review  │
   /           ╰─────────╯
   │
   │           ╭─────────╮
   └──────────►│ Reject  │
               ╰─────────╯`);
  });

  it('keeps the name of a message right beside its line', () => {
    const { text } = draw('process-map\npool p "Buyer" {\ntask a "Ask"\n}\npool q "Seller"\na ~~> q: "offer"\nq ~~> a: "answer"');
    expect(text).toContain('offer ▽ ○ answer');
  });

  it('wraps a title that is wider than the reader asked for', () => {
    const { text } = draw('process-map\ntitle How the company reviews and approves a request for new equipment\ntask a "Review"', { maxWidth: 30 });
    expect(Math.max(...text!.split('\n').map(cellWidth))).toBeLessThanOrEqual(30);
    expect(text!.replace(/\s+/g, ' ')).toContain('How the company reviews and approves a request for new equipment');
  });

  it('counts wide characters as two cells and lone marks as none', () => {
    expect([cellWidth('Order'), cellWidth('注文'), cellWidth('e\u0301'), cellWidth('🎉')]).toEqual([5, 4, 1, 2]);
    expect(['✅', '⏰', '⚡', '❌', '⛔', '🇺🇸', '👩‍💻', '☎️', '✓', '→'].map(cellWidth)).toEqual([2, 2, 2, 2, 2, 2, 2, 2, 1, 1]);
    const { text } = draw('process-map\ntask a "在庫を確認する"\ntask b "Zwölf Boxkämpfer"\na --> b');
    const widths = text!.split('\n').map(cellWidth);
    expect(new Set(widths).size, text).toBe(1);
  });

  it('takes nothing from a label that a terminal would obey', () => {
    expect(printable('red \u001b[31malert\u0007 \u202egnp.exe')).toBe('red  [31malert   gnp.exe');
  });

  it('gives up when it would be too wide or too large to read', () => {
    const source = readFileSync(resolve(EXAMPLES, '02-gateway-decision.mmd'), 'utf-8');
    const width = Math.max(...draw(source).text!.split('\n').map(cellWidth));
    expect(draw(source, { maxWidth: width }).text).toBeDefined();
    expect(draw(source, { maxWidth: width - 1 }).text).toBeUndefined();
    expect(draw(['process-map', ...Array.from({ length: 1600 }, (_, i) => `task t${i}`)].join('\n')).text).toBeUndefined();
  });

  it.each(examples)('%s', (file) => {
    const { text } = draw(readFileSync(resolve(EXAMPLES, file), 'utf-8'));
    expect(`\n${text}\n`).toMatchSnapshot();
  });

  it.each([['diagrams', randomDiagram], ['conversations', randomConversation]])('draws random %s with every name whole', (_, make) => {
    let named = 0;
    const covered: string[] = [];
    for (let seed = 0; seed < 300; seed++) {
      const { layout, text } = draw(make(seed));
      expect(text, `seed ${seed}`).toBeDefined();
      expect(text, `seed ${seed}`).not.toMatch(/[ \t]$|[\u0000-\u0009\u000b-\u001f]/m);
      for (const { id, label } of layout.nodes) {
        for (const line of label?.lines ?? []) expect(text!.includes(line.trim()), `seed ${seed}: ${id} "${line}"`).toBe(true);
      }
      for (const { from, to, label } of layout.edges) {
        if (!label) continue;
        named++;
        if (!label.lines.every(line => text!.includes(line.trim()))) covered.push(`seed ${seed}: ${from} to ${to}`);
      }
    }
    // In a crowd of messages, one name can end up on another, as in the SVG.
    expect(covered.length / named, covered.join('\n')).toBeLessThan(0.005);
  });
});
