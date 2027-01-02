import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readBpmnBeta } from '../scripts/bpmn-beta-reader.mjs';
import { compareAnswers } from '../scripts/compare-answers.mjs';
import { runCli } from './run-cli.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'compare-answers.mjs');

/** Order to cash, short: a stage with its own decision, and a question that follows it. */
const record = {
  activity_sequence: {
    activities: [
      { id: 'act-1', description: 'Check the credit' },
      { id: 'act-2', description: 'Decide on the order', part_of: 'act-1' },
      { id: 'act-3', description: 'Ship the order' },
      { id: 'act-4', description: 'Tell the customer' },
    ],
  },
  decision_points: [{
    id: 'gw-1', description: 'Credit approved?', activity_id: 'act-1',
    outcomes: [{ label: 'Yes', next_activity: 'act-3' }, { label: 'No', next_activity: 'act-4' }],
  }],
};
const diagram = `process-map
start s
subprocess credit "Check the credit" {
  start c1
  task:user decide "Decide on the order"
  end c2
  c1 --> decide --> c2
}
xor g1 "Credit approved?"
subprocess ship "Ship the order" {
  start p1
  task pack "Pick and pack"
  end p2
  p1 --> pack --> p2
}
task:send tell "Tell the customer"
end e1 "Cash in the bank"
end e2 "Order declined"
s --> credit --> g1
g1 --> ship: "yes"
g1 --> tell: "no"
ship --> e1
tell --> e2
`;
const check = (pns, text) => {
  const read = readBpmnBeta(text);
  assert.deepEqual(read.issues.filter((i) => i.severity === 'error'), []);
  return compareAnswers(pns, read);
};
const change = (text, ...pairs) => pairs.reduce((all, [from, to]) => {
  assert.ok(all.includes(from), from);
  return all.replace(from, to);
}, text);
const withOutcomes = (outcomes, extra = {}) => ({ ...record, decision_points: [{ ...record.decision_points[0], outcomes, ...extra }] });

test('a diagram that agrees with its record has nothing to report', () => {
  assert.deepEqual(check(record, diagram), { errors: [], warnings: [], checks: [{ decision_id: 'gw-1', compared: true }] });
});

test('two swapped answers are an error with the line and both places', () => {
  const { errors, warnings } = check(record, change(diagram, ['ship: "yes"', 'ship: "no"'], ['tell: "no"', 'tell: "yes"']));
  assert.equal(errors.length, 2);
  assert.deepEqual(warnings, []);
  assert.equal(errors[0], 'line 21: decision gw-1 "Credit approved?": "Yes" leads to act-3 "Ship the order" in the record, and to act-4 "Tell the customer" in the diagram. There "no" leads to act-3 "Ship the order"');
});

test('an answer that ends the process is compared too', () => {
  const pns = withOutcomes([{ label: 'yes', next_activity: 'act-3' }, { label: 'no', next_activity: 'end' }]);
  const direct = change(diagram, ['g1 --> tell: "no"', 'g1 --> e2: "no"'], ['tell --> e2', 'ship --> tell --> e2'], ['ship --> e1\n', '']);
  assert.deepEqual(check(pns, direct).errors, []);
  const swapped = check(pns, change(direct, ['ship: "yes"', 'ship: "no"'], ['e2: "no"', 'e2: "yes"']));
  assert.equal(swapped.errors.length, 2);
  assert.match(swapped.errors[0], /and to the end in the diagram/);
});

test('an answer that leads to a third step is a warning', () => {
  const pns = withOutcomes([{ label: 'yes', next_activity: 'act-2' }, { label: 'no', next_activity: 'act-4' }]);
  const { errors, warnings } = check(pns, diagram);
  assert.deepEqual(errors, []);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /"yes" leads to act-2 "Decide on the order" in the record, and to act-3 "Ship the order" in the diagram/);
});

test('two answers with one place in the record are not called swapped', () => {
  const pns = withOutcomes([{ label: 'yes', next_activity: 'act-4' }, { label: 'no', next_activity: 'act-4' }]);
  const { errors, warnings } = check(pns, diagram);
  assert.deepEqual(errors, []);
  assert.equal(warnings.length, 1);
});

test('gateways, events and joins on the way do not count as a different place', () => {
  const longer = change(diagram, ['g1 --> ship: "yes"', 'xor j\nintermediate:timer wait "Next morning"\ng1 --> wait: "yes"\nwait --> j --> ship']);
  assert.deepEqual(check(record, longer).errors.concat(check(record, longer).warnings), []);
});

test('the record may name the stage or the first step in it', () => {
  const inner = structuredClone(record);
  inner.activity_sequence.activities.push({ id: 'act-5', description: 'Pick and pack' });
  inner.decision_points[0].outcomes[0].next_activity = 'act-5';
  assert.deepEqual(check(inner, diagram).errors, []);
});

test('a decision inside a stage is found, and its end goes on where the stage does', () => {
  const pns = structuredClone(record);
  pns.decision_points.push({ id: 'gw-2', description: 'Extend credit?', activity_id: 'act-2',
    outcomes: [{ label: 'yes', next_activity: 'act-3' }, { label: 'no', next_activity: 'act-2' }] });
  const inside = change(diagram, ['c1 --> decide --> c2', 'xor x1 "Extend credit?"\n  xor back\n  c1 --> back --> decide --> x1\n  x1 --> c2: "yes"\n  x1 --> back: "no"']);
  assert.deepEqual(check(pns, inside), { errors: [], warnings: [], checks: [{ decision_id: 'gw-1', compared: true }, { decision_id: 'gw-2', compared: true }] });
  const swapped = check(pns, change(inside, ['c2: "yes"', 'c2: "no"'], ['back: "no"', 'back: "yes"']));
  assert.equal(swapped.errors.length, 2);
  assert.ok(swapped.errors.every((text) => text.includes('gw-2')));
});

test('a default way without a label takes the answer that is left', () => {
  const bare = change(diagram, ['g1 --> tell: "no"', 'g1 ==> tell']);
  assert.deepEqual(check(record, bare).errors, []);
  const swapped = change(diagram, ['ship: "yes"', 'ship: "no"'], ['g1 --> tell: "no"', 'g1 ==> tell']);
  assert.equal(check(record, swapped).errors.length, 2);
});

test('steps are matched by their record id before their name', () => {
  const renamed = change(diagram, ['task:send tell "Tell the customer"', '%% pns:act-4\ntask:send tell "Write to the customer"']);
  assert.deepEqual(check(record, renamed).errors, []);
  assert.equal(check(record, change(renamed, ['ship: "yes"', 'ship: "no"'], ['tell: "no"', 'tell: "yes"'])).errors.length, 2);
});

test('what cannot be compared is said, and is never an error', () => {
  const reasons = (pns, text) => {
    const { errors, warnings, checks } = check(pns, text);
    assert.deepEqual([errors, warnings], [[], []]);
    return checks.map((c) => c.reason).join();
  };
  assert.match(reasons(withOutcomes([{ label: 'Within limit', next_activity: 'act-3' }, { label: 'Over limit', next_activity: 'act-4' }]), diagram), /worded differently/);
  assert.match(reasons(withOutcomes([{ label: 'yes' }, { label: 'no', next_activity: 'act-4' }]), diagram), /fewer than two/);
  assert.match(reasons(withOutcomes(record.decision_points[0].outcomes, { activity_id: 'act-9' }), diagram), /no step in the diagram matches act-9/);
  assert.match(reasons(record, change(diagram, ['xor g1 "Credit approved?"\n', ''], ['s --> credit --> g1', 's --> credit --> ship'], ['g1 --> ship: "yes"\n', ''], ['g1 --> tell: "no"\n', ''])), /no choice after act-1/);
  assert.match(reasons(record, change(diagram, ['g1 --> tell: "no"', 'task log "Log the refusal"\ng1 --> log: "no"\nlog --> tell'])), /something that the record doesn't have, "Log the refusal"/);
});

test('two steps with one name are told apart by id, or left out', () => {
  const twins = change(diagram, ['ship --> e1', 'task again "Tell the customer"\nship --> again --> e1']);
  assert.match(check(record, twins).checks[0].reason, /act-4 is not drawn as a step/);
  assert.deepEqual(check(record, change(twins, ['task:send tell ', 'task:send act-4 '], ['g1 --> tell', 'g1 --> act-4'], ['tell --> e2', 'act-4 --> e2'])).checks, [{ decision_id: 'gw-1', compared: true }]);
});

const steps = (...names) => names.map((description, i) => ({ id: 'act-' + (i + 1), description }));
const decide = (id, description, to, extra = {}) => ({ id, description, activity_id: 'act-1', outcomes: Object.entries(to).map(([label, next_activity]) => ({ label, next_activity })), ...extra });
const orders = steps('Check the order', 'Ask a manager', 'Ship the order', 'Return the order');
const twoQuestions = `process-map
start s
task t1 "Check the order"
%% pns:dec-1
xor g1 "Form complete?"
%% pns:dec-2
xor g2 "Under the limit?"
task t2 "Ask a manager"
task t3 "Ship the order"
task t4 "Return the order"
end e
s --> t1 --> g1
g1 --> g2: "yes"
g1 --> t4: "no"
g2 --> t3: "yes"
g2 --> t2: "no"
t2 --> t3 --> e
t4 --> e
`;

test('two decisions on one step each keep their own gateway', () => {
  const pns = (first, second) => ({ activity_sequence: { activities: orders }, decision_points: [
    decide('dec-1', first, { yes: 'act-3', no: 'act-4' }), decide('dec-2', second, { yes: 'act-3', no: 'act-2' })] });
  const bare = twoQuestions.replace(/^%% pns.*\n/gm, '');
  assert.deepEqual(check(pns('Is the form complete?', 'Is it under the limit?'), twoQuestions).checks, [{ decision_id: 'dec-1', compared: true }, { decision_id: 'dec-2', compared: true }]);
  assert.deepEqual(check(pns('Form complete?', 'Under the limit?'), bare).errors, []);
  const vague = check(pns('Is the form complete?', 'Is it under the limit?'), bare);
  assert.deepEqual([vague.errors, vague.warnings], [[], []]);
  assert.ok(vague.checks.every((c) => !c.compared && /none is marked as this one/.test(c.reason)));
  const swapped = check(pns('Form complete?', 'Under the limit?'), change(bare, ['g2 --> t3: "yes"', 'g2 --> t3: "no"'], ['g2 --> t2: "no"', 'g2 --> t2: "yes"']));
  assert.equal(swapped.errors.length, 2);
  assert.ok(swapped.errors.every((text) => text.includes('dec-2')));
});

test('a gateway that the record does not have is not taken for the decision', () => {
  const pns = { activity_sequence: { activities: steps('Check the order', 'Ship the order', 'Call the customer') },
    decision_points: [decide('dec-1', 'Credit approved?', { yes: 'act-2', no: 'act-3' })] };
  const text = `process-map
start s
task t1 "Check the order"
xor g0 "New customer?"
xor g1 "Credit approved?"
xor j
task t2 "Ship the order"
task t3 "Call the customer"
end e
s --> t1 --> g0
g0 --> g1: "yes"
g0 --> j: "no"
g1 --> j: "yes"
g1 --> t3: "no"
j --> t2 --> e
t3 --> e
`;
  assert.deepEqual(check(pns, text), { errors: [], warnings: [], checks: [{ decision_id: 'dec-1', compared: true }] });
});

test('a gateway with another name gives a warning and both names, not an error', () => {
  const swapped = change(diagram, ['ship: "yes"', 'ship: "no"'], ['tell: "no"', 'tell: "yes"'], ['xor g1 "Credit approved?"', 'xor g1 "Credit refused?"']);
  const { errors, warnings } = check(record, swapped);
  assert.deepEqual(errors, []);
  assert.equal(warnings.length, 2);
  assert.match(warnings[0], /gw-1 "Credit approved\?", drawn as "Credit refused\?"/);
});

test('two answers that meet at the next question are not called compared', () => {
  const pns = { activity_sequence: { activities: steps('Look at the account', 'Ship the order', 'Tell the customer') },
    decision_points: [decide('gw-1', 'Extend credit?', { yes: 'act-2', no: 'act-3' })] };
  const text = `process-map
start s
subprocess c "Check the credit" {
  start c1
  task t1 "Look at the account"
  xor x1 "Extend credit?"
  end ok "Approved"
  end bad "Refused"
  c1 --> t1 --> x1
  x1 --> ok: "yes"
  x1 --> bad: "no"
}
xor g1 "Credit approved?"
task t2 "Ship the order"
task t3 "Tell the customer"
end e
s --> c --> g1
g1 --> t2: "yes"
g1 --> t3: "no"
t2 --> e
t3 --> e
`;
  assert.deepEqual(check(pns, text), { errors: [], warnings: [], checks: [{ decision_id: 'gw-1', compared: false, reason: '"yes" and "no" come together before the next step' }] });
  // An error end leaves through the event that catches it, so there the two answers stay apart.
  const caught = change(text, ['end bad "Refused"', 'end:error bad "Refused"'], ['xor g1 "Credit approved?"', 'boundary:error b on c "Refused"'], ['--> c --> g1', '--> c --> t2'], ['g1 --> t2: "yes"\n', ''], ['g1 --> t3: "no"', 'b --> t3']);
  assert.deepEqual(check(pns, caught), { errors: [], warnings: [], checks: [{ decision_id: 'gw-1', compared: true }] });
  assert.equal(check(pns, change(caught, ['ok: "yes"', 'ok: "no"'], ['bad: "no"', 'bad: "yes"'])).errors.length, 2);
});

test('answers are told apart by their exact text first', () => {
  const pns = { activity_sequence: { activities: orders }, decision_points: [decide('gw-1', 'Amount?', { '<= 1000': 'act-3', '> 1000': 'act-2' })] };
  const text = `process-map
start s
task t1 "Check the order"
xor g1 "Amount?"
task t2 "Ask a manager"
task t3 "Ship the order"
end e
s --> t1 --> g1
g1 --> t3: "<= 1000"
g1 ==> t2
t2 --> e
t3 --> e
`;
  assert.deepEqual(check(pns, text), { errors: [], warnings: [], checks: [{ decision_id: 'gw-1', compared: true }] });
  assert.equal(check(pns, change(text, ['<= 1000', '> 1000'])).errors.length, 2);
});

test('an answer without a place in the record is named', () => {
  const pns = withOutcomes([...record.decision_points[0].outcomes, { label: 'unknown' }]);
  assert.deepEqual(check(pns, diagram).checks, [{ decision_id: 'gw-1', compared: true, reason: 'the record doesn\'t say where "unknown" leads' }]);
});

test('a parallel split is not a decision, and a loop comes to an end', () => {
  const parallel = change(diagram, ['xor g1', 'and g1']);
  assert.match(check(record, parallel).checks[0].reason, /no choice/);
  const loop = change(diagram, ['g1 --> tell: "no"', 'xor r1\ng1 --> r1: "no"\nr1 --> r1']);
  assert.deepEqual(check(record, loop).errors, []);
});

test('an empty record or diagram gives nothing', () => {
  for (const pns of [undefined, null, {}, { decision_points: 'none' }, { decision_points: [null, 7, { id: {}, outcomes: [{ label: {}, next_activity: [] }, null] }] }]) {
    assert.deepEqual(compareAnswers(pns, { nodes: [], flows: [] }).errors, []);
  }
});

test('the command exits 1 on a contradiction, 0 without one and 2 on a bad call', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'answers-'));
  const pns = join(dir, 'pns.json');
  const good = join(dir, 'good.mmd');
  const bad = join(dir, 'bad.mmd');
  writeFileSync(pns, JSON.stringify(record));
  writeFileSync(good, diagram);
  writeFileSync(bad, change(diagram, ['ship: "yes"', 'ship: "no"'], ['tell: "no"', 'tell: "yes"']));
  const fine = await runCli(SCRIPT, '--pns', pns, '--bpmn', good);
  assert.deepEqual([fine.status, fine.stdout.trim()], [0, 'Decisions compared: 1 of 1']);
  const wrong = await runCli(SCRIPT, '--pns', pns, '--bpmn', bad);
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /ERROR: line 21/);
  assert.equal((await runCli(SCRIPT, '--pns', pns)).status, 2);
  assert.equal((await runCli(SCRIPT, '--pns', pns, '--bpmn', join(dir, 'none.mmd'))).status, 2);
});

test('the suite fails V9 on a swap, and says when it could not compare', async () => {
  const { runValidationSuite } = await import('../scripts/run-validation-suite.mjs');
  const v9 = (bpmn) => {
    const { report } = runValidationSuite({ pns: record, bpmn });
    return { rule: report.rules_run.find((r) => r.rule_id === 'V9'), answers: report.answers_compared };
  };
  const swapped = v9(change(diagram, ['ship: "yes"', 'ship: "no"'], ['tell: "no"', 'tell: "yes"']));
  assert.equal(swapped.rule.status, 'fail');
  assert.ok(swapped.rule.findings.some((text) => text.startsWith('V9: line 21: decision gw-1')));
  assert.deepEqual(swapped.answers, [{ decision_id: 'gw-1', compared: true }]);
  assert.ok(!v9(diagram).rule.findings.some((text) => text.includes('decision gw-1')));
  const unread = v9(diagram + 'tsak x "Oops"\n');
  assert.equal(unread.rule.status, 'fail');
  assert.deepEqual(unread.answers, [{ decision_id: 'gw-1', compared: false, reason: 'the diagram has other V9 errors to correct first' }]);
  assert.doesNotThrow(() => runValidationSuite({ pns: { decision_points: 'none' }, bpmn: 'process-map\ntsak x' }));
});

test('a refusal that ends with a message to another pool is still the end', () => {
  const pns = { activity_sequence: { activities: steps('Check the claim', 'Pay the claim', 'Read the refusal') },
    decision_points: [decide('gw-1', 'Covered?', { yes: 'act-2', no: 'end' })] };
  const text = `process-map
pool insurer "Insurer" {
  start s
  task t1 "Check the claim"
  xor g1 "Covered?"
  xor g2 "Already paid?"
  task t2 "Pay the claim"
  end:message m "Refused"
  end e2
  s --> t1 --> g1
  g1 --> g2: "yes"
  g1 --> m: "no"
  g2 --> t2: "no"
  g2 --> e2: "yes"
  t2 --> e2
}
pool customer "Customer" {
  start:message cs
  task t3 "Read the refusal"
  end ce
  cs --> t3 --> ce
}
m ~~> cs
`;
  const { errors, warnings } = check(pns, text);
  assert.deepEqual([errors, warnings], [[], []]);
  pns.decision_points[0].outcomes[1].next_activity = 'act-3';
  assert.deepEqual(check(pns, text).warnings, []);
});

test('a sign or a small word that turns an answer around is not lost', () => {
  const text = (a, b = '') => ['process-map', 'start s', 'task t1 "Check the order"', 'xor g1', 'task t2 "Ask a manager"', 'task t3 "Ship the order"', 'end e',
    's --> t1 --> g1', 'g1 --> t3: "' + a + '"', 'g1 --> t2' + (b && ': "' + b + '"'), 't2 --> e', 't3 --> e', ''].join('\n');
  const pns = (to) => ({ activity_sequence: { activities: orders }, decision_points: [decide('gw-1', 'Amount?', to)] });
  assert.deepEqual(check(pns({ '> 1000': 'act-2', Otherwise: 'act-3' }), text('<= 1000')).errors, []);
  assert.deepEqual(check(pns({ 'From stock': 'act-2', 'Made new': 'act-3' }), text('To stock')).errors, []);
  assert.deepEqual(check(pns({ '≤ 1,000': 'act-3', '≥ 1,001': 'act-2' }), text('<=1,000', '>= 1,001')).checks, [{ decision_id: 'gw-1', compared: true }]);
});

test('a marked gateway that asks the opposite gives a warning, not an error', () => {
  const opposite = change(diagram, ['xor g1 "Credit approved?"', '%% pns:gw-1\nxor g1 "Credit refused?"'], ['ship: "yes"', 'ship: "no"'], ['tell: "no"', 'tell: "yes"']);
  const { errors, warnings } = check(record, opposite);
  assert.deepEqual(errors, []);
  assert.equal(warnings.length, 2);
});
