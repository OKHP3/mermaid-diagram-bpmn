#!/usr/bin/env node
// Exercise the installed package in plain Node with no DOM shim.
import { createRequire } from 'node:module';
import mermaid from 'mermaid';
import { bpmnPlugin, MERMAID_VERSION_TARGET } from '@okhp3/mermaid-diagram-bpmn';

const require = createRequire(import.meta.url);
mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
await mermaid.registerPlugins([bpmnPlugin]);

const LINEAR_PROCESS = `bpmn-beta
accTitle: Simple Linear Process
accDescr: A single user task between a start event and an end event.

start s1 "Start"
task:user t1 "Submit Request"
end e1 "Done"

s1 --> t1
t1 --> e1
`;

const PURCHASE_ORDER = `bpmn-beta
accTitle: Purchase Order Approval
accDescr: Requester submits a PO request. Manager reviews and approves or rejects.

pool po_process "Purchase Order Process" {

  lane requester "Requester" {
    start s1 "PO Request Submitted"
    task:user t1 "Submit PO Request"
    end e2 "Request Rejected"
  }

  lane manager "Manager" {
    task:user t2 "Review PO Request"
    xor g1 "Approved?"
    task:service t4 "Send Rejection Notice"
  }

  lane procurement "Procurement" {
    task:service t3 "Issue Purchase Order"
    end e1 "PO Issued"
  }

  s1 --> t1
  t1 --> t2
  t2 --> g1
  g1 --> t3: "yes"
  g1 --> t4: "no"
  t3 --> e1
  t4 --> e2
}
`;

// ── 5. Assertions ─────────────────────────────────────────────────────────────

let pass = 0;
let fail = 0;

function assert(label, value, expected) {
  if (value === expected || (expected === true && !!value)) {
    console.log(`  ✔  ${label}`);
    pass++;
  } else {
    console.error(`  ✖  ${label}`);
    console.error(`     expected: ${JSON.stringify(expected)}`);
    console.error(`     received: ${JSON.stringify(value)}`);
    fail++;
  }
}

function assertContains(label, haystack, needle) {
  const ok = typeof haystack === 'string' && haystack.includes(needle);
  if (ok) {
    console.log(`  ✔  ${label}`);
    pass++;
  } else {
    console.error(`  ✖  ${label}`);
    console.error(`     SVG did not contain: ${needle}`);
    fail++;
  }
}

// Version pin
console.log('\n── MERMAID_VERSION_TARGET ──');
assert('host version matches the installed plugin target', MERMAID_VERSION_TARGET, require('mermaid/package.json').version);
assert('no browser document', typeof document, 'undefined');
assert('CommonJS exposes the same plugin', require('@okhp3/mermaid-diagram-bpmn').bpmnPlugin.id, bpmnPlugin.id);

// Flat diagram
console.log('\n── Linear process (flat diagram) ──');
const { svg: svgLinear } = await mermaid.render('smoke-linear', LINEAR_PROCESS);
assert('svg is a non-empty string', typeof svgLinear === 'string' && svgLinear.length > 100, true);
assertContains('SVG contains bpmn-task', svgLinear, 'bpmn-task');
assertContains('SVG contains bpmn-event', svgLinear, 'bpmn-event');
assertContains('SVG contains bpmn-flow-sequence', svgLinear, 'bpmn-flow-sequence');
assertContains('SVG has accessible metadata', svgLinear, 'Simple Linear Process');
assertContains('SVG has a theme', svgLinear, 'fill=');
const literal = await mermaid.render('smoke-label', 'bpmn-beta\ntask t "A & B <tag>"');
assertContains('writer escapes literal text', literal.svg, 'A &amp; B &lt;tag&gt;');

// Pool/lane diagram
console.log('\n── Purchase order approval (pool/lane diagram) ──');
const { svg: svgPO } = await mermaid.render('smoke-purchase-order', PURCHASE_ORDER);
assert('svg is a non-empty string', typeof svgPO === 'string' && svgPO.length > 100, true);
assertContains('SVG contains bpmn-pool', svgPO, 'bpmn-pool');
assertContains('SVG contains bpmn-lane', svgPO, 'bpmn-lane');
assertContains('SVG contains bpmn-task', svgPO, 'bpmn-task');
assertContains('SVG contains bpmn-flow-conditional (yes/no branches)', svgPO, 'bpmn-flow-conditional');
assertContains('SVG contains bpmn-gateway', svgPO, 'bpmn-gateway');

const { text } = await mermaid.render('smoke-text', PURCHASE_ORDER, { format: 'ascii' });
assertContains('text output frames the lane', text, '\u2502 Manager ');
assertContains('text output draws the typed task', text, '\u256d\u2500 user \u2500');
assertContains('text output draws the decision', text, '<X>');
assertContains('text output labels the branch', text, 'no');
assert('text output has no trailing spaces', text.split('\n').every(line => line === line.trimEnd()), true);
assertContains('labels are wrapped, not truncated', svgPO, 'Issue Purchase');
assert('no label is truncated', svgPO.includes('\u2026'), false);

// ── 6. Summary ───────────────────────────────────────────────────────────────

console.log(`\n  ${fail === 0 ? '✅ ALL PASS' : '❌ FAILURES'}  ${pass}/${pass + fail} assertions passed\n`);

if (fail > 0) process.exit(1);
