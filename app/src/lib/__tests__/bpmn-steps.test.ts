/**
 * A process as numbered steps. What must hold: the steps say what the drawing at the
 * same level of detail shows, no element and no path is lost, and a reader who has
 * only the steps can follow a decision to each of its outcomes.
 */

import { describe, expect, it } from 'vitest';
import type { BpmnDb } from '../bpmn-db';
import { BPMN_EXAMPLES } from '../bpmn-examples';
import { fold } from '../bpmn-fold';
import type { FoldOptions } from '../bpmn-fold';
import { parse } from '../bpmn-parser';
import { bpmnSteps, stepsText, textOf, writeSteps } from '../bpmn-steps';
import type { Step, WrittenSteps } from '../bpmn-steps';
import { randomDiagram, randomLevels } from './support/random-diagram';

const example = (id: string) => BPMN_EXAMPLES.find(entry => entry.id === id)!.source;
/** The lines of the steps, without title, roles and indentation. */
const lines = (body: string, options?: Parameters<typeof bpmnSteps>[1]) => {
  const flat = (steps: Step[]): string[] => steps.flatMap(step => [`${step.number}. ${textOf(step.parts)}`, ...flat(step.steps)]);
  return flat(bpmnSteps(body.startsWith('process-map') ? body : `process-map\n${body}`, options).steps);
};

/** What the steps leave out of a drawing. Reads only the result, so it does not repeat the writer's own reasoning. */
function lost(db: BpmnDb, options: FoldOptions, written: WrittenSteps): string[] {
  const shown = fold(db, options);
  const found = new Map<string, { step: Step; next?: Step }>();
  const collect = (steps: Step[]) => steps.forEach((step, i) => { found.set(step.id, { step, next: steps[i + 1] }); collect(step.steps); });
  collect(written.steps);
  const nodes = new Map(shown.getNodes().map(node => [node.id, node]));
  const paths = shown.getFlows().filter(flow => ['sequence', 'conditional', 'default'].includes(flow.kind) && nodes.has(flow.source) && nodes.has(flow.target));
  const text = stepsText(written);
  const missing: string[] = [];

  for (const node of nodes.values()) {
    const label = (node.label ?? '').replace(/\\n|<br\s*\/?>|\s+/gi, ' ').trim();
    const step = found.get(node.id)?.step;
    // A line for everything that has a name or a meaning of its own.
    if (!step && (label || node.subtype && node.subtype !== 'xor' && node.kind === 'event')) {
      if (!(['note', 'data', 'store'].includes(node.kind) && text.includes(label))) missing.push(`element ${node.id}`);
    }
    if (step && label && !textOf(step.parts).includes(label)) missing.push(`label of ${node.id}`);
  }
  for (const flow of paths) {
    const from = found.get(flow.source);
    if (!from) continue;
    // Where the path leads, past elements that have no line.
    let to = flow.target;
    for (const seen = new Set<string>(); !found.has(to) && !seen.has(to);) { seen.add(to); to = paths.find(({ source }) => source === to)?.target ?? to; }
    const said = from.step.parts.some(part => typeof part !== 'string' && part.id === to);
    const ending = /(the process ends|this path ends|step [\d.]+ is done)\b/i.test(textOf(from.step.parts));
    const falls = from.next?.id === to && paths.filter(({ source }) => source === flow.source).length === 1 && !ending;
    if (!(said || falls || (!found.has(to) && ending))) missing.push(`path ${flow.source} to ${flow.target}`);
    if (flow.label && !textOf(from.step.parts).toLowerCase().includes(flow.label.replace(/\s+/g, ' ').trim().toLowerCase().replace(/:$/, ''))) missing.push(`label of ${flow.source} to ${flow.target}`);
  }
  for (const flow of shown.getFlows().filter(({ kind }) => kind === 'message')) {
    for (const [id, word] of [[flow.source, /messages? (go(es)? )?to /i], [flow.target, /messages? ((can )?comes? )?from /i]] as const) {
      const step = found.get(id)?.step;
      if (nodes.has(id) && !(step && word.test(textOf(step.parts)))) missing.push(`message ${flow.source} to ${flow.target}`);
    }
  }
  // Every mention is of a step that is there, under the number it has.
  for (const { step } of found.values()) {
    for (const part of step.parts) {
      if (typeof part !== 'string' && part.text.toLowerCase() !== `step ${found.get(part.id)?.step.number}`) missing.push(`mention of ${part.id}`);
    }
  }
  return missing;
}

const LEVELS: FoldOptions[] = [{}, { views: false }, { depth: 0, views: false }, { depth: 1, views: false }, { depth: 2, views: false }];

describe('the hard cases', () => {
  it('collecting a payment: whichever event comes first, and the way back', () => {
    expect(lines(example('15-order-to-cash'), { focus: 'collect' })).toEqual([
      '1. Go on with whichever happens first: step 2 or step 5.',
      '2. If a message arrives: Payment arrives.',
      '3. Match payment to invoice.',
      '4. End: Invoice paid.',
      '5. If the time is up: 30 days pass.',
      '6. Send a reminder. Go back to step 1.',
    ]);
  });

  it('employee onboarding: both ways out of the check, then two jobs at once', () => {
    expect(stepsText(bpmnSteps(example('07-employee-onboarding')))).toBe(`Employee Onboarding
HR initiates onboarding and runs a background check. If the check passes, IT and HR complete setup tasks in parallel. The hiring manager confirms the new hire is ready to start.
Read from top to bottom. When a step doesn't say where to go, go on to the next one.

HR:
1. Start: Onboarding Initiated.
2. Send Offer Documentation.
3. Run Background Check.
4. Decide: Background Check? Fail: go to step 5. Pass: go to step 6.
5. End: Onboarding Terminated.
Hiring Manager:
6. Parallel Setup Tasks. Do these at the same time: step 7 and step 9.
IT:
7. Provision System Accounts.
8. Provision Equipment. Go to step 10.
HR:
9. Complete Orientation Paperwork.
Hiring Manager:
10. Setup Complete. Wait until the paths from step 8 and step 9 have both arrived.
11. Review Onboarding Checklist.
12. Confirm New Hire Ready.
13. End: New Hire Onboarded.`);
  });
});

describe('levels of detail', () => {
  it('counts what is inside a folded sub-process and numbers what is inside an open one', () => {
    const source = example('15-order-to-cash');
    expect(lines(source).slice(0, 3)).toEqual(['1. Start: Order arrives.', '2. Take the order. 4 steps inside, not shown.', '3. Check credit. 7 steps inside, not shown.']);
    expect(lines(source, { depth: 1, views: false }).slice(1, 9)).toEqual([
      '2. Take the order.',
      '2.1. Enter the order.',
      '2.2. Decide: Everything in stock? Yes: go to step 2.4. Otherwise (no): go to step 2.3.',
      '2.3. Agree a new date.',
      '2.4. End of step 2: Order ready.',
      '3. Check credit.',
      '3.1. Compare with the credit limit.',
      '3.2. Decide: Within the limit? Yes: go to step 3.6. Otherwise (no): go to step 3.3.',
    ]);
    expect(lines(source, { views: false })).toContain("3.3.2.3. Get the total. After that, step 3.3.2 is done.");
  });

  it('follows what a reader opened, and leaves the store alone', () => {
    const db = parse(example('15-order-to-cash'));
    const before = JSON.stringify(db.getNodes());
    const { steps } = writeSteps(db, { reader: new Map([['ship', 'expanded']]) });
    expect(steps.filter(step => step.steps.length).map(step => [step.id, step.steps.map(({ number, role }) => [number, role])])).toEqual([
      ['ship', [['5.1', 'Warehouse'], ['5.2', 'Dispatch'], ['5.3', undefined]]],
    ]);
    expect(JSON.stringify(db.getNodes())).toBe(before);
  });

  it('writes a sub-process on a page of its own under its name', () => {
    const page = bpmnSteps(example('15-order-to-cash'), { focus: 'credit' });
    expect([page.title, page.description, page.steps[0].role]).toEqual(['Check credit', undefined, 'Order system']);
  });
});

describe('wording', () => {
  it('says which way is taken when none applies, and keeps a question a question', () => {
    expect(lines('start s1\nxor g1 "Paid?"\ntask a "Ship"\ntask b "Remind"\nend e1\nend e2 "Closed"\ns1 --> g1\ng1 --> a: "yes"\ng1 ==> b\na --> e1\nb --> e2')).toEqual([
      '1. Decide: Paid? Yes: go to step 2. Otherwise: go to step 3.', '2. Ship. The process ends.', '3. Remind.', '4. End: Closed.',
    ]);
  });

  it('says "otherwise" once, also when two paths are written as the default', () => {
    expect(lines('start s1\nxor g1 "Paid?"\ntask a "Ship"\ntask b "Remind"\nend e1\ns1 --> g1\ng1 ==> a\ng1 ==> b\na --> e1\nb --> e1')[0]).toBe(
      '1. Decide: Paid? Otherwise: go to step 2. Another way: go to step 3.');
  });

  it('says that one path ends, not the process, while another goes on', () => {
    expect(lines('start s1 "Go"\nand g1\ntask a "Pack"\ntask b "Bill"\nend e1\nend e2\ns1 --> g1\ng1 --> a --> e1\ng1 --> b --> e2')).toEqual([
      '1. Start: Go.', '2. Do these at the same time: step 3 and step 4.', '3. Pack. This path ends.', '4. Bill. This path ends.',
    ]);
  });

  it('leaves out unnamed elements that only pass the work on', () => {
    expect(lines('start s1\nxor m1\ntask a "Ask"\nxor g1 "Clear?"\ntask b "Do"\nend e1\ns1 --> m1 --> a --> g1\ng1 --> m1: "no"\ng1 --> b: "yes"\nb --> e1')).toEqual([
      '1. Ask.', '2. Decide: Clear? No: go back to step 1. Yes: go to step 3.', '3. Do. The process ends.',
    ]);
  });

  it('tells apart an event that stops the work and one that does not', () => {
    expect(lines(example('12-payment-retry'))).toEqual(expect.arrayContaining([
      '2. Charge Card. What can happen meanwhile: step 4 and step 7.',
      '4. If an error happens during step 2: Card declined. Step 2 stops.',
      '6. Wait for a message: New Card Received. Go back to step 2 (retry).',
      '7. If the time is up during step 2: 30 seconds. Step 2 goes on.',
    ]));
  });

  it('writes messages at both ends, repeated work and how to undo a step', () => {
    const text = stepsText(bpmnSteps(example('14-refund-agent')));
    for (const line of [
      '1. Start, when a message arrives: Refund Requested. The message comes from Customer: request.',
      '3. Check Item Against Policy. Do this once for each item, all at the same time.',
      '9. Pay Refund. To undo it: step 12.',
      '12. If step 9 has to be undone, do step 13.',
      '13. Take Refund Back. Only to undo step 9. This path ends.',
      'Customer takes part. Its own steps are not shown.',
    ]) expect(text).toContain(line);
    expect(stepsText(bpmnSteps(example('03-pool-lane')))).toContain('5. Send PO. Sends a message to Supplier (step 8).');
    // Messages that differ only in the step at the other end are one sentence, and a start named "Start" is told once.
    expect(lines(example('06-vendor-collaboration'))).toContain('4. Receive Vendor Response. Can get messages from Vendor (step 11 and step 12).');
    expect(lines(example('01-linear'))[0]).toBe('1. Start.');
    // The reading rule sends nobody from a jump or from undoing to a line that has nothing to do with it.
    expect(lines('start s "Go"\nthrow:link l "Page 2"\ntask b "B"\ntask c "C"\ns --> l\nb --> c')[1]).toBe('2. Jump: Page 2. Where it lands is not in this diagram.');
    expect(lines('task a "Pay"\nboundary:compensation u on a\nsubprocess r "Refund" compensation {\n  task b "Call bank"\n}\nu ..> r', { views: false }).find(line => line.includes('Refund'))).toBe('3. Refund. Only to undo step 1. After that, this path ends.');
    expect(lines('task a "A"\nend e "End"\na --> e')).toEqual(['1. A.', '2. End.']);
  });

  it('writes inclusive and complex gateways, jumps and conditions on a task', () => {
    expect(lines('start s "Go"\nor g1 "Which checks?"\ntask a "Credit"\ntask b "Stock"\nor g2\nthrow:link l1 "Later"\nintermediate:link l2 "Later"\ntask c "File"\nend e "Done"\ntask d "Copy"\ns --> g1\ng1 --> a: "new"\ng1 ==> b\na --> g2\nb --> g2\ng2 --> l1\nl2 --> c\nc --> e: "paper"\nc --> d: "digital"\nd --> e')).toEqual([
      '1. Start: Go.',
      '2. Do each one that applies: Which checks? New: go to step 3. Otherwise: go to step 4.',
      '3. Credit. Go to step 5.',
      '4. Stock.',
      '5. Wait for every path that was started, from step 3 and step 4.',
      '6. Jump: Later. Go to step 7.',
      '7. Continue here after a jump: Later.',
      '8. File. Then do each one that applies. Paper: go to step 10. Digital: go to step 9.',
      '9. Copy.',
      '10. End: Done.',
    ]);
  });

  it('gives work outside every role a heading of its own', () => {
    const outside = stepsText(bpmnSteps('process-map\npool shop "Shop" {\n  start s "Go"\n  task t "Take order"\n}\ntask u "Audit"\ntask v "File"\ns --> t\nu --> v'));
    expect(outside).toContain('No role:\n3. Audit.');
    expect(outside.match(/No role:/g)).toHaveLength(1);
    const lanes = stepsText(bpmnSteps('process-map\nsubprocess a "A" {\n  lane l "Clerk" {\n    task t "Take"\n  }\n  task u "Free"\n  t --> u\n}\ntask v "After"\na --> v'));
    expect(lanes.match(/^\s*(Clerk|No role):$/gm)?.map(line => line.trim())).toEqual(['Clerk:', 'No role:']);
  });

  it('names work outside a pool also when the pool has the name of the title, and says a repeated link once', () => {
    const pool = stepsText(bpmnSteps('process-map\naccTitle: Shop\npool shop "Shop" {\n  start s "Go"\n  task t "Take order"\n  s --> t\n}\ntask u "Audit"'));
    expect(pool).toContain('No role:\n3. Audit.');
    const twice = stepsText(bpmnSteps('process-map\ntask a "A"\ntask b "B"\na --- b\nb --- a\na --- b: "x"'));
    expect(twice.match(/Goes with step 2\./g)).toHaveLength(1);
    expect(twice).toContain('Goes with step 2 (x).');
    const undo = stepsText(bpmnSteps('process-map\ntask a "Pay"\nboundary:compensation c on a\ntask b "Refund" compensation\nc ..> b: "if paid"'));
    expect(undo).toContain('do step 3 (if paid).');
    expect(undo).not.toContain('Goes with');
    const things = stepsText(bpmnSteps('process-map\ntask a "A"\nnote n "N"\ndata d "D"\na ..> d\nn --- d: "only for refunds"'));
    expect(things).toContain('N goes with D (only for refunds).');
  });

  it('keeps the label of a link to a note, to data or to another step', () => {
    const said = stepsText(bpmnSteps('process-map\ntask t "Sign"\ntask u "Send"\ndata d "Contract"\nnote n "Two managers"\nt --> u\nt ..> d: "two copies"\nn --- u: "only in the EU"\nt --- u: "same room"'));
    for (const part of ['Produces Contract (two copies).', 'Note: Two managers (only in the EU).', 'Goes with step 2 (same room).', 'Goes with step 1 (same room).']) expect(said).toContain(part);
  });

  it('keeps notes and data with their step, and lists the rest', () => {
    const { steps, notes } = bpmnSteps('process-map\nstart s "Go"\ntask t "Check"\nend e "Done"\ndata d "Form"\nstore l "Ledger"\nnote n "Twice a year"\nnote m "Draft"\ns --> t --> e\nd ..> t\nt ..> l\nt --- n');
    expect(textOf(steps[1].parts)).toBe('Check. Uses Form. Saves to Ledger. Note: Twice a year.');
    expect(notes).toEqual(['Note: Draft.']);
  });

  it('keeps labels as text on one line', () => {
    expect(lines('start s "A<br/>B"\ntask t "<b>&\u202e</b>   C"\ns --> t')).toEqual(['1. Start: A B.', '2. <b>& </b> C. The process ends.']);
  });
});

describe('nothing is lost', () => {
  it.each(BPMN_EXAMPLES.map(({ id, source }) => [id, source]))('%s, at every level', (_, source) => {
    const db = parse(source);
    const pages = db.getNodes().filter(node => node.expanded).map(({ id }) => ({ focus: id }));
    for (const options of [...LEVELS, ...pages]) expect(lost(db, options, writeSteps(db, options))).toEqual([]);
  });

  it('random diagrams, at every level', () => {
    for (let seed = 1; seed <= 60; seed++) {
      for (const source of [randomDiagram(seed), randomLevels(seed)]) {
        const db = parse(source);
        for (const options of LEVELS) expect(lost(db, options, writeSteps(db, options)), source).toEqual([]);
      }
    }
  });

  it('a long process, and loops that nothing leads into', () => {
    const chain = Array.from({ length: 3000 }, (_, i) => `task t${i} "Step"`).join('\n');
    const arrows = Array.from({ length: 2999 }, (_, i) => `t${i} --> t${i + 1}`).join('\n');
    expect(lines(`${chain}\n${arrows}`)).toHaveLength(3000);
    expect(lines('task a "A"\ntask b "B"\na --> b --> a')).toEqual(['1. A.', '2. B. Go back to step 1.']);
    expect(lines('xor a\nxor b\na --> b --> a')).toEqual(['1. Paths meet here. Go back to step 1.']);
  });

  it('says what is wrong with a text that has errors', () => {
    expect(() => bpmnSteps('process-map\ntaks t1 "Check"')).toThrow('Line 2: "taks" is not a process-map keyword. Did you mean task?');
    expect(stepsText(bpmnSteps('process-map'))).toBe('Process steps');
    // How to read the steps is said only where one of them is silent.
    expect(bpmnSteps('process-map\ntask a "A"\ntask b "B"\na --> b').about).toContain('go on to the next one');
    expect(bpmnSteps('process-map\ntask a "A"').about).toBeUndefined();
  });
});
