import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readBpmnBeta } from '../scripts/bpmn-beta-reader.mjs';
import { compareSkill, readSkill } from '../scripts/compare-skill.mjs';
import { runCli } from './run-cli.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'compare-skill.mjs');

const skill = `---
name: refund
---

# Refund

## Steps

### 1. Open the return (\`act-001\`)

- **Who:** Clerk

### 2. Inspect the item (\`act-002\`)

- **Who:** Warehouse
- **Decide** (\`gw-001\`): Is the item as sold? Warehouse decides. Basis: The photo of the order.
  - Yes: go to step 3, Refund the customer.
  - No: go to step 4, Mail the item back.

### 3. Refund the customer (\`act-003\`)

- **Who:** Clerk
- **Then:** the process ends.

### 4. Mail the item back (\`act-004\`)

- **Who:** Warehouse
- **Done when:** The parcel has a number.

## For the whole process

- **Target** (\`kpi-001\`): Two days.
`;
const diagram = `process-map
pool shop "Shop" {
  lane clerk "Clerk" {
    start s
    %% pns:act-001
    task:user t1 "Open the return"
    %% pns:act-003
    task:user t3 "Refund the customer"
    end e1
  }
  lane stock "Warehouse" {
    %% pns:act-002
    task:user t2 "Inspect the item"
    %% pns:gw-001
    xor g1 "Is the item as sold?"
    %% pns:act-004
    task:user t4 "Mail the item back"
    end e2
  }
  s --> t1 --> t2 --> g1
  g1 --> t3: "Yes"
  g1 --> t4: "No"
  t3 --> e1
  t4 --> e2
}
`;
const change = (text, ...pairs) => pairs.reduce((all, [from, to]) => {
  assert.ok(all.includes(from), from);
  return all.replace(from, to);
}, text);
const compare = (markdown, map) => {
  const read = readBpmnBeta(map);
  assert.deepEqual(read.issues.filter((i) => i.severity === 'error'), []);
  return compareSkill(readSkill(markdown), read);
};
const clean = { errors: [], warnings: [], notes: [] };
const found = ({ errors, warnings, notes }) => ({ errors, warnings, notes });

test('a skill and a diagram of the same process agree', () => {
  const result = compare(skill, diagram);
  assert.deepEqual(found(result), clean);
  assert.deepEqual(result.compared, { steps: [4, 4], decisions: [1, 1] });
  assert.deepEqual(found(compare(skill.replaceAll('\n', '\r\n'), diagram)), clean);
});

test('a step that only the diagram has is an error', () => {
  const result = compare(change(skill, ['### 4. Mail the item back (`act-004`)', '### 4. Mail the item back']), diagram);
  assert.match(result.errors.join('\n'), /line 17: "Mail the item back" \(act-004\) is in the diagram and not in the skill/);
});

test('a step that only the skill has is an error', () => {
  const result = compare(change(skill, ['## For the whole', '### 5. Tell finance (`act-005`)\n\n- **Who:** Clerk\n\n## For the whole']), diagram);
  assert.match(result.errors.join('\n'), /act-005 "Tell finance" is in the skill and not in the diagram/);
  // The step before it now goes on, where the diagram ends.
  assert.match(result.warnings.join('\n'), /after act-004 "Mail the item back" the skill goes to act-005 "Tell finance", and the diagram to the end/);
});

test('answers that were swapped on one side are an error', () => {
  const swapped = change(diagram, ['t3: "Yes"', 't3: "No"'], ['t4: "No"', 't4: "Yes"']);
  assert.match(compare(skill, swapped).errors.join('\n'), /"Yes" leads to act-003 "Refund the customer" in the skill, and to act-004 "Mail the item back" in the diagram/);
});

test('a decision that only the diagram has is an error', () => {
  const without = change(skill, ['- **Decide** (`gw-001`): Is the item as sold? Warehouse decides. Basis: The photo of the order.\n  - Yes: go to step 3, Refund the customer.\n  - No: go to step 4, Mail the item back.\n', '']);
  const result = compare(without, diagram);
  assert.match(result.errors.join('\n'), /decision "Is the item as sold\?" \(gw-001\) is in the diagram and not in the skill/);
  assert.match(result.warnings.join('\n'), /after act-002 "Inspect the item" the diagram has a choice, and the skill always goes to act-003/);
});

test('another role, name or order is a warning', () => {
  const role = compare(change(skill, ['- **Who:** Clerk\n- **Then:**', '- **Who:** Finance\n- **Then:**']), diagram);
  assert.deepEqual(role.errors, []);
  assert.match(role.warnings.join('\n'), /act-003 "Refund the customer" is done by Finance in the skill, and by Clerk in the diagram/);
  const name = compare(change(skill, ['### 3. Refund the customer', '### 3. Charge the customer']), diagram);
  assert.match(name.warnings.join('\n'), /act-003 is called "Charge the customer" in the skill, and "Refund the customer" in the diagram/);
  const order = compare(change(skill, ['- **Then:** the process ends.', '- **Then:** go to step 4, Mail the item back.']), diagram);
  assert.match(order.warnings.join('\n'), /after act-003 "Refund the customer" the skill goes to act-004 "Mail the item back", and the diagram to the end/);
});

test('a skill written from a diagram without trace lines goes by the ids of the diagram', () => {
  const plain = diagram.replace(/ *%% pns:.*\n/g, '');
  const own = [['act-001', 't1'], ['act-002', 't2'], ['act-003', 't3'], ['act-004', 't4'], ['gw-001', 'g1']].reduce((all, [from, to]) => all.replaceAll(from, to), skill);
  assert.deepEqual(found(compare(own, plain)), clean);
  const reworded = compare(own, change(plain, ['"Is the item as sold?"', '"Sold like this?"']));
  assert.deepEqual([...reworded.errors, ...reworded.warnings], []);
  assert.match(reworded.notes.join('\n'), /g1 asks "Is the item as sold\?" in the skill, and "Sold like this\?" in the diagram/);
});

test('a short name gets a note, and a name that says the opposite a warning', () => {
  const short = compare(skill, change(diagram, ['"Mail the item back"', '"Mail item"']));
  assert.deepEqual([...short.errors, ...short.warnings], []);
  assert.match(short.notes.join('\n'), /act-004 is called "Mail the item back" in the skill, and "Mail item" in the diagram/);
  for (const name of ['Do not mail the item back', 'Never mail the item back', 'Mail the item back without a number']) {
    assert.match(compare(change(skill, ['### 4. Mail the item back', '### 4. ' + name]), diagram).warnings.join('\n'), /act-004 is called/, name);
  }
});

const THEN = '- **Then:** the process ends.';
/** One change to one side, and where it has to be reported. */
const REPORTED = {
  'another spelling of the next step': [[THEN, '- **Then**: go to step 4, Mail the item back.'], [], 'warnings', /the skill goes to act-004/],
  'another bullet before the next step': [[THEN, '+ **Then:** go to step 4, Mail the item back.'], [], 'warnings', /the skill goes to act-004/],
  'an indented next step': [[THEN, '  - **Then:** go to step 4, Mail the item back.'], [], 'warnings', /the skill goes to act-004/],
  'a next step under another word': [[THEN, '- **Next:** go to step 4, Mail the item back.'], [], 'notes', /act-003: this line may send the agent somewhere/],
  'a next step in plain words': [[THEN, 'When that is done, go back to step 1.'], [], 'notes', /act-003: this line may send the agent somewhere/],
  'two next steps': [[THEN, THEN + '\n- **Then:** go to step 4, Mail the item back.'], [], 'notes', /more than one \*\*Then/],
  'a step number that does not fit its name': [['  - No: go to step 4, Mail the item back.', '  - No: go to step 4, Refund the customer.'], [], 'errors', /goes to step 4 and calls it "Refund the customer"/],
  'a step number that no step has': [['  - No: go to step 4, Mail the item back.', '  - No: go to step 9.'], [], 'errors', /goes to step 9, which the skill doesn.t have/],
  'a step in a comment': [['### 4. Mail the item back (`act-004`)', '<!-- ### 4. Mail the item back (`act-004`) -->'], [], 'errors', /act-004\) is in the diagram and not in the skill/],
  'a step in a comment of several lines': [['### 4. Mail the item back (`act-004`)', '<!--\n### 4. Mail the item back (`act-004`)\n-->'], [], 'errors', /act-004\) is in the diagram and not in the skill/],
  'an end in plain words': [['- **Done when:** The parcel has a number.', 'If the customer never answers, the process ends here.'], [], 'notes', /act-004: this line may send/],
  'two lanes with one name': [[], ['"Warehouse" {', '"Clerk" {'], 'notes', /more than one lane with that name/],
  'two steps with one id': [['(`act-004`)', '(`act-003`)'], [], 'errors', /2 steps with the id act-003/],
  'another person who decides': [['Warehouse decides.', 'Clerk decides.'], [], 'warnings', /Clerk decides gw-001/],
  'another question': [['Is the item as sold?', 'Is the item damaged?'], [], 'notes', /gw-001 asks "Is the item damaged/],
  'another first step': [['## Steps\n', '## Steps\n\n**Begin:** go to step 2, Inspect the item.\n'], [], 'warnings', /the skill begins with act-002/],
  'another start in the diagram': [[], ['s --> t1 --> t2', 's --> t2\n  t1 --> t2'], 'warnings', /the diagram with act-002/],
  'an answer that only the diagram has': [[], ['g1 --> t4: "No"', 'g1 --> t4: "No"\n  g1 --> t1: "Unclear"'], 'errors', /"Unclear", to "Open the return"/],
  'another way behind an answer': [[], ['g1 --> t3: "Yes"', 'xor g2\n  g1 --> g2: "Yes"\n  g2 --> t3\n  g2 --> t1'], 'warnings', /in the diagram also to act-001/],
  'all ways at once': [[], ['xor g1', 'and g1'], 'errors', /all ways side by side in the diagram/],
  'several ways at once': [[], ['xor g1', 'or g1'], 'warnings', /one or more ways in the diagram/],
  'the pool in place of the lane': [['- **Who:** Clerk\n\n### 2.', '- **Who:** Shop\n\n### 2.'], [], 'warnings', /done by Shop in the skill, and by Clerk/],
  'a timer on a step': [[], ['    end e2', '    boundary:timer b1 "Two days" on t4\n    end e2'], 'notes', /interrupts or accompanies/],
  'an event that the skill does not name': [[], ['  s --> t1 --> t2', '  %% pns:act-009\n  intermediate:message w "Parcel in"\n  s --> t1 --> w --> t2'], 'notes', /names neither its id nor its words/],
  'a decision that stands somewhere else': [[], ['s --> t1 --> t2 --> g1', 's --> t1 --> g1\n  t2 --> t3'], 'warnings', /doesn.t come right after it/],
  'a longer role that ends in the same word': [['Warehouse decides.', 'Senior Warehouse decides.'], [], 'warnings', /Senior Warehouse decides gw-001 in the skill, and it stands with Warehouse/],
  'another arrow out of a step that decides': [[], ['t2 --> g1', 't2 --> g1\n  t2 --> t4'], 'warnings', /act-002 "Inspect the item" also leads to act-004/],
  'a way around a decision': [[], ['s --> t1 --> t2 --> g1', 'xor p "Urgent?"\n  s --> t1 --> t2 --> p\n  p --> g1: "no"\n  p --> t3: "yes"'], 'warnings', /also leads to act-003 "Refund the customer" in the diagram, without the decision/],
  'work side by side before a decision': [[], ['s --> t1 --> t2 --> g1', 'and p\n  s --> t1 --> t2 --> p --> g1'], 'notes', /what comes before its decision can't be compared/],
  'a step without an id': [['## For the whole', '### 5. Tell finance\n\n- **Who:** Clerk\n\n## For the whole'], [], 'notes', /"### 5\. Tell finance" looks like a step/],
  'a step whose id is not code': [['## For the whole', '### Tell finance (act-005)\n\n## For the whole'], [], 'notes', /looks like a step/],
  'a step known only by who does it': [['## For the whole', '### Tell finance\n\n- **Who:** Clerk\n\n## For the whole'], [], 'notes', /looks like a step/],
  'a wait without an id': [[], ['  s --> t1 --> t2', '  intermediate:timer w "Wait two days"\n  s --> t1 --> w --> t2'], 'notes', /"Wait two days" is an event in the diagram/],
  'proceed to a step': [['- **Done when:** The parcel has a number.', 'Proceed to step 1.'], [], 'notes', /act-004: this line may send/],
  'a plain label': [['- **Done when:** The parcel has a number.', '- Then: back to the clerk.'], [], 'notes', /act-004: this line may send/],
  'the id of another step': [['- **Done when:** The parcel has a number.', 'Go to `act-001`.'], [], 'notes', /act-004: this line may send/],
  'a beginning in plain words': [['## Steps\n', 'The work begins at step 2.\n\n## Steps\n'], [], 'notes', /the skill: this line may send/],
  'a small word in a name': [['### 4. Mail the item back', '### 4. Mail the item to back'], [], 'notes', /act-004 is called/],
  'a sign in an answer': [['  - Yes: go', '  - Yes+: go'], [], 'notes', /an answer of gw-001 is "Yes\+" in the skill, and "Yes" in the diagram/],
  'an answer without words in the diagram': [[], ['g1 --> t4: "No"', 'g1 --> t4'], 'notes', /an answer of gw-001 is "No" in the skill, and has no words/],
  'an answer that only the skill has': [['  - No: go', '  - Maybe: go to step 1, Open the return.\n  - No: go'], [], 'errors', /answer in the skill that the diagram doesn't have: "Maybe"/],
  'a decision that only the skill has': [['- **Done when:** The parcel has a number.', '- **Decide** (`gw-002`): Is it heavy? Warehouse decides.\n  - Yes: go to step 1, Open the return.\n  - No: the process ends.'], [], 'errors', /decision gw-002 is in the skill, and the diagram has no choice after act-004/],
  'nobody who decides': [['Warehouse decides.', "The record doesn't say who decides."], [], 'notes', /who decides can't be compared/],
  'a step drawn twice': [[], ['    end e2', '    %% pns:act-002\n    task:user t9 "Inspect the item"\n    t9 --> t4\n    end e2'], 'notes', /act-002: what comes next can't be compared, because the diagram has the step more than once/],
  'a decision without an id': [[], ['  t4 --> e2', '  xor g7 "Insured?"\n  end e7 "Lost"\n  t4 --> g7\n  g7 --> e2: "yes"\n  g7 --> e7: "no"'], 'notes', /"Insured\?" has more than one way out in the diagram/],
  'a numbered step at another heading level': [['## For the whole', '#### 5. Tell finance\n\nSend a mail to finance.\n\n## For the whole'], [], 'notes', /"#### 5\. Tell finance" looks like a step/],
  'a step in plain text': [['## For the whole', '### Tell finance\n\nSend a mail to finance.\n\n## For the whole'], [], 'notes', /"### Tell finance" looks like a step/],
  'a beginning inside a step': [['- **Done when:** The parcel has a number.', '- **Begin:** go to step 1, Open the return.'], [], 'notes', /act-004: where the work inside it begins isn't compared/],
  'a step by its name': [['- **Done when:** The parcel has a number.', 'If it is lost, go back to Inspect the item.'], [], 'notes', /act-004: this line may send/],
  'a wait that only another section names': [[], ['  s --> t1 --> t2', '  intermediate:timer w "Two days"\n  s --> t1 --> w --> t2'], 'notes', /"Two days" is an event/],
  'a short name after a step number': [['go to step 4, Mail the item back.', 'go to step 4, Mail the item.'], [], 'notes', /calls it "Mail the item"/],
  'who decides, where the answers lead to several steps': [['  - Yes: go to step 3, Refund the customer.', '  - Yes: do all of these, side by side: go to step 3, Refund the customer; go to step 1, Open the return.'], [], 'notes', /gw-001: its question, its answers, who decides and where it stands were not compared/],
  'two steps with one number': [['### 4. Mail', '### 3. Mail'], [], 'errors', /two steps with the number 3/],
  'two starts': [[], ['    start s', '    start s\n    start s9 "By phone"\n    s9 --> t2'], 'notes', /the diagram has 2 start events/],
  'two arrows out of a plain step': [[], ['s --> t1 --> t2', 's --> t1 --> t2\n  t1 --> t4'], 'notes', /more than one arrow leaves it/],
  'an unknown step behind an answer': [[], ['g1 --> t4: "No"', 'g1 --> t4: "No"\n  and a1\n  task x "Weigh it"\n  a1 --> x'], 'errors', /"Weigh it" is in the diagram and not in the skill/],
};
for (const [name, [inSkill, inDiagram, kind, words]] of Object.entries(REPORTED)) {
  test('reported: ' + name, () => {
    const result = compare(inSkill.length ? change(skill, inSkill) : skill, inDiagram.length ? change(diagram, inDiagram) : diagram);
    assert.match(result[kind].join('\n'), words);
  });
}

test('other spellings of the same skill read the same', () => {
  const other = skill
    .replaceAll('- **Who:**', '* **Who**:').replaceAll('- **Then:**', '+ **then:**')
    .replace('### 1. Open the return (`act-001`)', '### Step 1: Open the return (`act-001`) ###')
    .replace('### 4. Mail', '### 4) Mail').replaceAll('\n  - ', '\n    * ');
  assert.deepEqual(found(compare(other, diagram)), clean);
});

test('a step that comes back to itself is no surprise', () => {
  const loop = compare(change(skill, [THEN, '- **Then:** go to step 3, Refund the customer.']), change(diagram, ['t3 --> e1', 'xor j\n  j --> t3\n  t3 --> j'], ['g1 --> t3: "Yes"', 'g1 --> j: "Yes"']));
  assert.deepEqual([...loop.errors, ...loop.warnings], []);
});

test('a role with a period in it, and an id after a name, read as they are meant', () => {
  const senior = (text) => text.replaceAll('Warehouse', 'Sr. Packer');
  assert.deepEqual(found(compare(senior(skill), senior(diagram))), clean);
  assert.deepEqual(found(compare(change(skill, ['go to step 4, Mail the item back.', 'go to step 4, Mail the item back (`act-004`).']), diagram)), clean);
});

test('a gateway that only brings paths together is no decision, also with an id', () => {
  assert.deepEqual(found(compare(skill, change(diagram, ['  t3 --> e1', '  %% pns:gw-002\n  xor m\n  t3 --> m --> e1']))), clean);
});

test('a diagram that goes on at a link gets only a note', () => {
  const linked = compare(skill, change(diagram, ['  s --> t1 --> t2', '  throw:link l1 "On"\n  intermediate:link l2 "On"\n  s --> t1 --> l1\n  l2 --> t2']));
  assert.deepEqual([...linked.errors, ...linked.warnings], []);
  assert.match(linked.notes.join('\n'), /act-001: what comes next can't be compared, because the diagram goes on at a link/);
});

test('steps inside a sub-process are compared by name, and their order gets a note', () => {
  const inside = compare(skill, change(diagram, ['    task:user t3 "Refund the customer"', '    task:user t3 "Refund the customer" {\n      start i\n      end j\n      i --> j\n    }'].map((x) => x.replace('task:user t3 "Refund the customer" {', 'subprocess t3 "Refund the customer" {'))));
  assert.deepEqual([...inside.errors, ...inside.warnings], []);
  assert.match(inside.notes.join('\n'), /act-003: what comes next can't be compared, because it is part of a sub-process, or has steps inside/);
});

test('a frame around steps of the skill gets only notes', () => {
  const framed = change(diagram, ['    %% pns:act-002\n', '    subprocess desk "Return desk" {\n    start i1\n    %% pns:act-002\n'], ['    end e2\n', '    end e2\n    i1 --> t2\n    t2 --> g1\n    g1 --> t4: "No"\n    t4 --> e2\n    }\n'],
    ['  s --> t1 --> t2 --> g1\n  g1 --> t3: "Yes"\n  g1 --> t4: "No"', '  s --> t1 --> desk --> t3'], ['  t4 --> e2\n}', '}']);
  const result = compare(skill, change(framed, ['    g1 --> t4: "No"', '    end e3\n    g1 --> e3: "Yes"\n    g1 --> t4: "No"']));
  assert.deepEqual([...result.errors, ...result.warnings].filter((line) => !/leads to/.test(line)), []);
  assert.match(result.notes.join('\n'), /"Return desk" is in the diagram and not in the skill\. The skill does have steps that are inside it/);
  assert.doesNotMatch(result.notes.join('\n'), /start events/);
});

test('a long chain of gateways takes no time', () => {
  const chain = Array.from({ length: 1000 }, (_, i) => '  xor h' + i).join('\n');
  const links = '  t2 --> h0\n' + Array.from({ length: 999 }, (_, i) => '  h' + i + ' --> h' + (i + 1)).join('\n') + '\n  h999 --> g1';
  const started = Date.now();
  const result = compare(skill, change(diagram, ['  s --> t1 --> t2 --> g1', chain + '\n  s --> t1 --> t2\n' + links]));
  assert.deepEqual([...result.errors, ...result.warnings], []);
  assert.ok(Date.now() - started < 5000, 'took ' + (Date.now() - started) + ' ms');
});

test('a long line is read in no time', () => {
  const started = Date.now();
  for (const line of ['## a' + ' '.repeat(50_000) + 'b', '## ' + '#'.repeat(50_000) + 'x', '- **' + 'a '.repeat(25_000), '  - ' + ': '.repeat(25_000), '<!--'.repeat(20_000), '- **Decide**: ' + 'a. '.repeat(20_000), '### 1. ' + '(`'.repeat(20_000)]) {
    readSkill(change(skill, ['- **Who:** Clerk\n\n### 2.', '- **Decide**: Which?\n' + line + '\n\n### 2.']) + '\n' + line + '\n');
  }
  assert.ok(Date.now() - started < 2000, 'took ' + (Date.now() - started) + ' ms');
});

test('what it cannot compare becomes a note, not a pass', () => {
  const pair = change(diagram, ['  s --> t1 --> t2 --> g1', '  and p1\n  and p2\n  task x "Print the label"\n  s --> t1 --> p1 --> t2 --> p2 --> g1\n  p1 --> x --> p2']);
  const result = compare(skill, pair);
  assert.match(result.notes.join('\n'), /act-001: what comes next can't be compared, because the diagram has work side by side there/);
  assert.match(result.errors.join('\n'), /"Print the label" is in the diagram and not in the skill/);
  const vague = compare(change(skill, ['- **Then:** the process ends.', '- **Then:** do all of these, side by side: go to step 1, Open the return; go to step 4, Mail the item back.']), diagram);
  assert.match(vague.notes.join('\n'), /act-003: what comes next can't be compared, because the skill doesn't name one step there/);
  const ends = compare(change(skill, ['  - No: go to step 4, Mail the item back.', '  - No: the process ends (Declined).'], ['  - Yes: go to step 3, Refund the customer.', '  - Yes: the process ends (Kept).']), diagram);
  assert.match(ends.notes.join('\n'), /gw-001: "Yes" and "No" both end the process, and how it ends isn't compared/);
  const both = compare(change(skill, ['  - No: go to step 4, Mail the item back.', '  - No: go to step 4, Mail the item back.\n- **Then:** go to step 3, Refund the customer.']), diagram);
  assert.match(both.notes.join('\n'), /act-002: what comes next can't be compared, because the skill has both a decision and a next step there/);
  const nobody = compare(change(skill, ['- **Who:** Clerk\n- **Then:**', '- **Then:**']), diagram);
  assert.match(nobody.notes.join('\n'), /act-003: who does it can't be compared, because the skill doesn't say/);
});

test('an answer that leads somewhere else, with no swap, is a warning', () => {
  const result = compare(skill, change(diagram, ['  t4 --> e2', '  t4 --> e2\n  task:user t5 "Call the customer"\n  t5 --> e2'], ['g1 --> t4: "No"', 'g1 --> t3: "No"']));
  assert.match(result.warnings.join('\n'), /"No" leads to act-004 "Mail the item back" in the skill, and to act-003 "Refund the customer" in the diagram/);
});

test('reading a skill', () => {
  const read = readSkill(change(skill,
    ['### 1. Open the return', '```text\n### 9. Not a step (`act-009`)\n```\n\n### 1. Open \\[the\\] return'],
    ['  - Yes: go', '  - Yes: as sold (when nothing else applies): go']));
  assert.deepEqual(read.steps.map((s) => [s.id, s.description, s.next]), [
    ['act-001', 'Open [the] return', 'act-002'], ['act-002', 'Inspect the item', 'act-003'],
    ['act-003', 'Refund the customer', 'end'], ['act-004', 'Mail the item back', 'end'],
  ]);
  assert.deepEqual(read.decisions, [{
    id: 'gw-001', activity_id: 'act-002', description: 'Is the item as sold?', by: 'Warehouse', kind: 'xor',
    outcomes: [{ label: 'Yes: as sold', next_activity: 'act-003' }, { label: 'No', next_activity: 'act-004' }],
  }]);
});

test('the command line says what differs and sets the exit code', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'compare-skill-'));
  const write = (name, text) => { const path = join(folder, name); writeFileSync(path, text); return path; };
  const good = write('SKILL.md', skill);
  const map = write('map.mmd', diagram);
  const same = await runCli(SCRIPT, '--skill', good, '--bpmn', map);
  assert.equal(same.status, 0);
  assert.match(same.stdout, /Steps on both sides: 4 of 4\. Decisions compared: 1 of 1\.\nThe steps, names, roles, order and answers are the same\.\nNot compared: what starts the process, rules/);
  const other = await runCli(SCRIPT, '--skill', write('other.md', change(skill, ['(`act-004`)', '(`act-044`)'])), '--bpmn', write('bare.mmd', change(diagram, ['"Mail the item back"', '"Return it"'])));
  assert.equal(other.status, 1);
  assert.match(other.stderr, /ERROR: act-044/);
  for (const [argv, words] of [
    [['--skill', good], /--bpmn is required/],
    [['--skill', write('none.md', '# Nothing here\n'), '--bpmn', map], /no step that this can read/],
    [['--skill', good, '--bpmn', write('broken.mmd', 'process-map\ntaks a "A"\n')], /error on line 2/],
    [['--skill', join(folder, 'missing.md'), '--bpmn', map], /Cannot read/],
    [['--what'], /Unknown argument/],
  ]) {
    const result = await runCli(SCRIPT, ...argv);
    assert.equal(result.status, 2, argv.join(' '));
    assert.match(result.stderr, words);
    assert.match(result.stderr, /Usage:/);
  }
  assert.equal(readFileSync(good, 'utf8'), skill);
});
