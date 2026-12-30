// Run after building lib/bpmn-plugin. No network, writes or browser required.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMermaid } from 'mermaid';
import { bpmnPlugin } from '../../lib/bpmn-plugin/dist/index.mjs';
import { bpmnLazy } from '../../lib/bpmn-plugin/dist/lazy.mjs';
import { bpmnSteps } from '../../lib/bpmn-plugin/dist/steps.mjs';
import { parseYaml } from '../../skills/okhp3-process-version-comparison/scripts/parse-yaml-minimal.mjs';
import { validatePns } from '../../skills/okhp3-process-version-comparison/scripts/validate-pns.mjs';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const north = read('../../docs/north-purchase-review.mmd');
const pns = parseYaml(read('../../skills/okhp3-process-version-comparison/assets/fixtures/north.yaml'));
const orders = read('../examples/15-order-to-cash.mmd');
const purchase = read('../examples/08-purchase-order-approval.mmd');
const ascii = { format: 'ascii', ascii: { maxWidth: 40 } };

async function register(plugin) {
  const host = createMermaid();
  host.initialize({ startOnLoad: false, securityLevel: 'strict' });
  await host.registerPlugins([plugin]);
  return host;
}

const host = await register(bpmnPlugin);
const prepare = async source => (await host.prepare(source)).parse.model;
const routes = (model, id) => model.flows.filter(flow => flow.source === id)
  .map(flow => [flow.label ?? '', flow.target]).sort();
const destinationIds = (source, id, options) => bpmnSteps(source, options).steps
  .find(step => step.id === id).parts.filter(part => typeof part !== 'string').map(part => part.id);

const validation = validatePns(pns);
assert.equal(validation.valid, true, validation.errors.join('\n'));
const ids = { 'act-001': 'submit', 'act-003': 'review', 'act-009': 'notify' };
const decision = pns.decision_points.find(point => point.id === 'dec-003');
const expected = decision.outcomes.map(({ label, next_activity }) => [label, ids[next_activity]]).sort();
assert.deepEqual(expected, [['Approve', 'notify'], ['Return', 'submit']]);
const model = await prepare(north);
assert.deepEqual(model.lanes.map(lane => [lane.id, lane.label]).sort(),
  pns.roles_and_raci.roles.map(role => [role.role_id, role.role_name]).sort());
const gateway = model.nodes.find(node => node.id === 'decision');
assert.deepEqual([gateway.kind, gateway.subtype, gateway.label, gateway.laneId],
  ['gateway', 'xor', decision.description, 'reviewer']);
assert.deepEqual(routes(model, 'begin'), [['', 'submit']]);
for (const activity of pns.activity_sequence.activities) {
  const node = model.nodes.find(n => n.id === ids[activity.id]);
  assert.equal(node.label, activity.description);
  assert.equal(node.laneId, activity.actor_role_id);
}
assert.deepEqual(routes(model, ids[decision.activity_id]), [['', 'decision']]);
assert.deepEqual(routes(model, 'decision'), expected);
assert.deepEqual(routes(model, 'submit'), [['', 'review']]);
assert.deepEqual(routes(model, 'notify'), [['', 'done']]);
assert.deepEqual(destinationIds(north, 'decision'), ['notify', 'submit']);
const { text } = await host.render('north-list', north, ascii);
for (const [label, target] of expected) assert.ok(text.includes('[decision] --> [' + target + '] ' + label));
const { svg } = await host.render('north-svg', north);
assert.ok(svg.includes('North purchase review'));
for (const [label, target] of expected) {
  const task = model.nodes.find(node => node.id === target);
  const description = 'Sequence flow from ' + decision.description + ' to ' + task.label + ': ' + label;
  assert.ok(svg.includes('aria-label="' + description + '"'), description);
  assert.ok(svg.includes('>' + label + '</text>'), label);
}
console.log('North: PNS, activity roles, approval and resubmission routes, steps, text and SVG labels agree.');

// A different example deliberately ends the case after refusal.
const terminal = await prepare(purchase);
assert.deepEqual(routes(terminal, 'g1'), [['no', 't4'], ['yes', 't3']]);
assert.deepEqual(routes(terminal, 't4'), [['', 'e2']]);
const rejected = terminal.nodes.find(n => n.id === 'e2');
assert.deepEqual([rejected.kind, rejected.position, rejected.label], ['event', 'end', 'Request Rejected']);
assert.deepEqual(routes(terminal, 'e2'), []);

const required = [['no', 'o4'], ['yes', 'ship']];
const order = await prepare(orders);
for (const [id, name] of [['o2', 'Credit approved?'], ['c5', 'Extend credit?']]) {
  const node = order.nodes.find(n => n.id === id);
  assert.deepEqual([node.subtype, node.label], ['xor', name]);
}
for (const [id, name] of [['o4', 'Order declined'], ['c7', 'Credit refused']]) {
  const node = order.nodes.find(n => n.id === id);
  assert.deepEqual([node.position, node.label, routes(order, id)], ['end', name, []]);
}
assert.equal(order.nodes.find(n => n.id === 'ship').label, 'Ship the order');
assert.deepEqual(routes(order, 'o2'), required);
assert.deepEqual(routes(order, 'c5'), [['no', 'c7'], ['yes', 'c6']]);
assert.deepEqual(destinationIds(orders, 'o2'), ['ship', 'o4']);
assert.deepEqual(destinationIds(orders, 'c5', { focus: 'credit' }), ['c6', 'c7']);
const folded = (await host.render('credit-list', orders, ascii)).text;
assert.ok(folded.includes('[o2] ==> [o4] no') && folded.includes('[o2] --> [ship] yes'));

// Both faulty versions still render. A degree check misses the second one.
const missing = orders.replace('o2 ==> o4: "no"', '');
const reversed = orders.replace('o2 --> ship: "yes"', 'o2 --> ship: "no"')
  .replace('o2 ==> o4: "no"', 'o2 ==> o4: "yes"');
for (const [key, input, count] of [['missing', missing, 1], ['reversed', reversed, 2]]) {
  const actual = routes(await prepare(input), 'o2');
  assert.equal(actual.length, count);
  assert.notDeepEqual(actual, required);
  assert.ok((await host.render(key, input)).svg.includes('<svg'));
}
assert.deepEqual(routes(await prepare(reversed), 'o2'), [['no', 'ship'], ['yes', 'o4']]);
console.log('Credit: the review caught both a lost refusal and a refusal sent to shipping.');

// Repair a middle statement on the same host. Keep diagnostics tied to this revision.
const typo = north.replace('task:user review', 'taks:user review');
await assert.rejects(host.render('repair', typo), error => {
  const range = error.diagnostics?.find(d => d.code === 'UNKNOWN_STATEMENT')?.range;
  return error.code === 'SYNTAX' && range && typo.slice(range.start, range.end) === 'taks';
});
assert.equal((await host.render('repair', north)).svg, (await (await register(bpmnPlugin)).render('repair', north)).svg);
const repaired = await prepare(north);
assert.deepEqual(repaired.nodes.map(node => node.id), model.nodes.map(node => node.id));
assert.deepEqual(routes(repaired, 'decision'), expected);
console.log('Repair: the typo was located and the corrected diagram matches a fresh render.');

// Record the lazy host behavior independently of the business-route checks.
// A later build may gain cold ASCII support. Any other failure is unexpected.
const lazy = await register(bpmnLazy);
const kind = lazy.detectType(north);
assert.equal(kind, 'process-map');
const advertised = lazy.supportsFormat(kind, 'ascii');
try {
  assert.equal((await lazy.render('north-list', north, ascii)).text, text);
  assert.ok(advertised);
  console.log('Lazy: first-render ASCII works.');
} catch (error) {
  assert.equal(error.code, 'UNSUPPORTED_FORMAT');
  assert.equal(advertised, false);
  console.log('LIMIT: first-render ASCII is unavailable with this lazy descriptor.');
}
assert.equal((await lazy.render('north-svg', north)).svg, svg);
assert.equal(lazy.supportsFormat(kind, 'ascii'), true);
assert.equal((await lazy.render('north-list', north, ascii)).text, text);
console.log('Lazy: SVG and subsequent ASCII match eager output.');
