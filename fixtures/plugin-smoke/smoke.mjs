#!/usr/bin/env node
// Exercise the installed package in plain Node with no DOM shim.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import mermaid, { createMermaid } from 'mermaid';
import { bpmnPlugin, MERMAID_VERSION_TARGET } from '@okhp3/mermaid-diagram-bpmn';
import { bpmnFolding } from '@okhp3/mermaid-diagram-bpmn/folding';
import { bpmnLazy } from '@okhp3/mermaid-diagram-bpmn/lazy';
import { bpmnSteps, stepsText } from '@okhp3/mermaid-diagram-bpmn/steps';

const require = createRequire(import.meta.url);
mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
await mermaid.registerPlugins([bpmnPlugin]);

const LINEAR_PROCESS = `process-map
accTitle: Simple Linear Process
accDescr: A single user task between a start event and an end event.

start s1 "Start"
task:user t1 "Submit Request"
end e1 "Done"

s1 --> t1
t1 --> e1
`;

const PURCHASE_ORDER = `process-map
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

// ── Assertions ────────────────────────────────────────────────────────────────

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
const literal = await mermaid.render('smoke-label', 'process-map\ntask t "A & B <tag>"');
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
assertContains('text output draws the lanes', text, '├─ Manager ─');
assertContains('text output draws the decision branch', text, '<X>─ no ─►│');
const { text: list } = await mermaid.render('smoke-list', PURCHASE_ORDER, { format: 'ascii', ascii: { maxWidth: 40 } });
assertContains('a narrow screen gets a list instead', list, 'Manager | user | Review PO Request');

assertContains('the same text reads as steps', stepsText(bpmnSteps(PURCHASE_ORDER)), '. Decide: ');

// Other ways in. Each has to give the same drawing.
console.log('\n── Lazy entry, manifest, script tag and command line ──');
const packageFile = require.resolve('@okhp3/mermaid-diagram-bpmn/package.json');
const inPackage = (path) => join(dirname(packageFile), path);
const { mermaid: manifest, exports, jsdelivr, bin } = require(packageFile);
const renderWith = async (...plugins) => {
  const host = createMermaid();
  await host.registerPlugins(plugins);
  return (await host.render('smoke-purchase-order', PURCHASE_ORDER)).svg;
};
const reference = await renderWith(bpmnPlugin);
assert('lazy entry draws the same', await renderWith(bpmnLazy), reference);
const lazyText = createMermaid();
await lazyText.registerPlugins([bpmnLazy]);
assert('lazy entry writes text before it has drawn anything', (await lazyText.render('smoke-lazy-text', PURCHASE_ORDER, { format: 'ascii' })).text, text);
assert('folding draws the same, and needs no browser', await renderWith(bpmnLazy, bpmnFolding), reference);

// What Mermaid's autoload and command line do with the manifest.
const files = [manifest.entry, manifest.detector, manifest.language, jsdelivr, ...Object.values(exports).flatMap(function paths(value) {
  return typeof value === 'string' ? [value] : Object.values(value).flatMap(paths);
})];
assert('every file that the package names exists', files.filter((path) => !existsSync(inPackage(path))).join(), '');
const { detector } = await import(inPackage(manifest.detector));
const viaManifest = { id: manifest.id, detector, loader: async () => (await import(inPackage(manifest.entry)))[manifest.export] };
assert('manifest entry draws the same', await renderWith(viaManifest), reference);

const { language } = await import(inPackage(manifest.language));
const found = language.parse('process-map\ntaks t1 "Check"\n', { keepTokens: true }).diagnostics;
assert('editor support reports the same mistake', found.map(({ code, range }) => `${code} ${range.start}`).join(), 'UNKNOWN_STATEMENT 12');

const page = {};
vm.runInNewContext(readFileSync(inPackage(jsdelivr), 'utf8'), page);
assert('script tag queues the plugin and folding for the CDN build', page.mermaidPlugins?.map(({ id, package: name }) => `${name} ${id}`).join(), '@okhp3/mermaid-diagram-bpmn process-map,@okhp3/mermaid-diagram-bpmn okhp3-bpmn-folding');

const cli = (source, format, ...options) => {
  writeFileSync('smoke.mmd', source);
  const binary = join(dirname(require.resolve('mermaid/package.json')), Object.values(require('mermaid/package.json').bin)[0]);
  const result = spawnSync(process.execPath, [binary, 'render', 'smoke.mmd', '--format', format, '--plugin', '@okhp3/mermaid-diagram-bpmn', ...options], { encoding: 'utf8' });
  rmSync('smoke.mmd');
  return result;
};
assertContains('mermaid render --format svg', cli(PURCHASE_ORDER, 'svg').stdout, 'bpmn-gateway');
assertContains('mermaid render --format ascii', cli(PURCHASE_ORDER, 'ascii').stdout, '<X>─ no ─►│');
assertContains('mermaid render --format ascii --width 40', cli(PURCHASE_ORDER, 'ascii', '--width', '40').stdout, '[g1] --> [t4] no');
const broken = cli('process-map\ntaks t1 "Check"\n', 'svg');
assert('a broken file fails the command', broken.status, 1);
assertContains('and says where and why', broken.stderr, 'line 2, column 1: "taks" is not a process-map keyword. Did you mean task?');

const checkCommand = (source, ...options) => {
  writeFileSync('smoke.md', `# Order to cash\n\n\`\`\`mermaid\n${source}\`\`\`\n`);
  const result = spawnSync(process.execPath, [inPackage(bin['bpmn-check']), 'smoke.md', ...options], { encoding: 'utf8' });
  rmSync('smoke.md');
  return result;
};
const LEVELS_AGREE = `process-map
start o1
subprocess credit "Check credit" {
  start c1
  xor c2 "Extend credit?"
  end c3 "Credit approved"
  end c4 "Credit refused"
  c1 --> c2
  c2 --> c3: "yes"
  c2 ==> c4: "no"
}
xor o2 "Credit approved?"
end o3 "Shipped"
end o4 "Declined"
o1 --> credit --> o2
o2 --> o3: "yes"
o2 ==> o4: "no"
`;
const LEVELS_DRIFTED = LEVELS_AGREE.replace(/xor o2[^]*$/, 'end o3 "Shipped"\no1 --> credit --> o3\n');
assert('bpmn-check passes a process whose levels agree', checkCommand(LEVELS_AGREE).status, 0);
const drifted = checkCommand(LEVELS_DRIFTED);
assert('bpmn-check fails when they do not', drifted.status, 1);
assertContains('and names the line in the file', drifted.stdout, 'smoke.md:6: warning OUTCOME_NOT_USED: "Check credit" can end as "Credit approved" or "Credit refused"');
const renameIn = 'Not here: bpmn-beta\r\n\r\n> ```mermaid\r\n> %% bpmn-beta\r\n> bpmn-beta LR\r\n> start s "bpmn-beta"\r\n> ```\r\n';
writeFileSync('rename.md', renameIn);
const renaming = spawnSync(process.execPath, [inPackage(bin['bpmn-check']), 'rename.md', '--new-keyword'], { encoding: 'utf8' });
assert('--new-keyword works', renaming.status, 0);
assert('and changes one word of the file', readFileSync('rename.md', 'utf8'), renameIn.replace('bpmn-beta LR', 'process-map LR'));
rmSync('rename.md');
assertContains('mermaid render still reads bpmn-beta', cli(PURCHASE_ORDER.replace('process-map', 'bpmn-beta'), 'svg').stdout, 'aria-roledescription="process-map"');
assert('--errors-only lets a warning pass', checkCommand(LEVELS_DRIFTED, '--errors-only').status, 0);

// ── Summary ──────────────────────────────────────────────────────────────────

console.log(`\n  ${fail === 0 ? '✅ ALL PASS' : '❌ FAILURES'}  ${pass}/${pass + fail} assertions passed\n`);

if (fail > 0) process.exit(1);
