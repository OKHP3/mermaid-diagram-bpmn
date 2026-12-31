/**
 * validate-skill.test.mjs — okhp3-visual-process-modeling
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runCli } from './run-cli.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const SKILL_ROOT = join(__dir, '..');

function read(rel) { return readFileSync(join(SKILL_ROOT, rel), 'utf-8'); }
function exists(rel) { return existsSync(join(SKILL_ROOT, rel)); }

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  const fm = {};
  for (const line of match[1].split('\n')) {
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim();
    const val = line.slice(colon + 1).trim().replace(/^["']|["']$/g, '');
    if (key && !key.startsWith('#') && !key.startsWith('-')) fm[key] = val;
  }
  return fm;
}

test('SKILL.md exists', () => assert.ok(exists('SKILL.md')));
test('name matches directory', () => {
  assert.equal(parseFrontmatter(read('SKILL.md')).name, 'okhp3-visual-process-modeling');
});
test('bp_skill_version present', () => assert.ok(parseFrontmatter(read('SKILL.md')).bp_skill_version));
test('standards_refs non-empty', () => assert.ok(read('SKILL.md').includes('BPMN')));
test('description 50-1024 chars', () => {
  const fm = parseFrontmatter(read('SKILL.md'));
  assert.ok(fm.description.length >= 50 && fm.description.length <= 1024);
});

const FILES = [
  'references/bpmn-beta-syntax.md',
  'references/bpmn-file-exchange.md',
  'scripts/validate-bpmn-beta.mjs',
  'scripts/normalize-bpmn-beta.mjs',
  'scripts/repair-bpmn-beta.mjs',
  'scripts/lint-process-model.mjs',
  'scripts/check-skill-map.mjs',
  'scripts/bpmn-beta-reader.mjs',
  'scripts/bpmn-exchange.mjs',
  'assets/fixtures/process-model-example.yaml',
];
for (const f of FILES) test('exists: ' + f, () => assert.ok(exists(f)));

test('the diagram picker keeps the disputed R17 assignment outside the BPMN model', async () => {
  const { validateBpmnBeta } = await import('../scripts/validate-bpmn-beta.mjs');
  const checklist = 'references/diagram-readiness-checklist.md';
  const picker = 'references/mermaid-diagram-type-picker-prompt.md';
  for (const path of [checklist, picker]) {
    assert.ok(read('SKILL.md').includes('](' + path + ')'));
  }
  assert.match(read(checklist), /Which messages.*Draft for review.*Q1 is disputed/);
  assert.match(read(checklist), /Who monitored.*Hold/);
  const sequence = read(picker).match(/^```mermaid\n([\s\S]*?)^```/m)?.[1];
  assert.match(sequence, /^sequenceDiagram/);
  assert.match(sequence, /Desk->>Bench: .*E1[\s\S]+Q1 disputed[\s\S]+Bench-->>Desk: .*E2/);
  assert.equal(validateBpmnBeta(sequence).valid, false);
});

test('SKILL.md documents DMN trigger rule (≥3 gateways)', () => {
  assert.ok(read('SKILL.md').includes('≥3') || read('SKILL.md').includes('>= 3') || read('SKILL.md').includes('three or more'));
});

test('SKILL.md documents the PNS representation trace convention', () => {
  const content = read('SKILL.md');
  assert.ok(content.includes('%% pns:act-001'));
  assert.ok(content.includes('reverse observation'));
  assert.ok(content.includes('not proof'));
});

test('validateBpmnBeta exports named function', async () => {
  const mod = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/validate-bpmn-beta.mjs')).href);
  assert.equal(typeof mod.validateBpmnBeta, 'function');
});

test('repair fixes safe errors without inventing or dropping anything', async () => {
  const { repairBpmnBeta } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/repair-bpmn-beta.mjs')).href);
  const result = repairBpmnBeta('# pns:act-001\ntask t1 Review request\nevent:timer i1 "a ... b"\nt1 --> i1');
  assert.equal(result.repaired, 'process-map\n%% pns:act-001\ntask t1 "Review request"\nintermediate:timer i1 "a ... b"\nt1 --> i1');
  assert.ok(result.valid);
});

test('normalize changes whitespace only and keeps CRLF', async () => {
  const { normalizeBpmnBeta } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/normalize-bpmn-beta.mjs')).href);
  const { normalized } = normalizeBpmnBeta('process-map\r\nsubprocess s-1 "A {" {\r\ntask t-1\r\n}\r\n\r\n\r\n');
  assert.equal(normalized, 'process-map\r\nsubprocess s-1 "A {" {\r\n  task t-1\r\n}\r\n');
  const call = 'process-map\npool p "P" {\n  call c "Pay" {\n    task t "Work"\n  }\n  task u "Next"\n}\n';
  assert.equal(normalizeBpmnBeta(call.replace(/^ +/gm, '')).normalized, call);
});

test('validator accepts every element and flow the parser reads', async () => {
  const mod = await import('../scripts/validate-bpmn-beta.mjs');
  const source = [
    'process-map',
    'start s1 "Start"',
    'task t1 "Work"',
    'intermediate i1 "Waited"',
    'subprocess sp1 "Nested work"',
    'xor g1 "Which way?"',
    'task t2 "Option A"',
    'task t3 "Otherwise"',
    'end e1 "Done"',
    'note n1 "Explains the work"',
    's1 --> t1',
    't1 --> i1',
    'i1 --> sp1',
    'sp1 --> g1',
    'g1 --> t2: "A"',
    'g1 ==> t3',
    't2 --> e1',
    't3 --> e1',
    'n1 --- t1',
  ].join('\n');
  const result = mod.validateBpmnBeta(source);
  assert.deepEqual(result.errors, []);
});

test('validator warns about a branch without a name at an exclusive gateway', async () => {
  const mod = await import('../scripts/validate-bpmn-beta.mjs');
  const source = ['process-map', 'start s1 "S"', 'xor g1 "Q?"', 'end e1 "A"', 'end e2 "B"', 's1 --> g1', 'g1 --> e1', 'g1 ==> e2'].join('\n');
  const { errors, warnings } = mod.validateBpmnBeta(source);
  assert.deepEqual([errors.length, warnings.map(warning => warning.ruleId)], [0, ['UNLABELED_BRANCH']]);
});

test('repair leaves the sentences of an accessible description alone', async () => {
  const { repairBpmnBeta } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/repair-bpmn-beta.mjs')).href);
  const description = 'accDescr {\nWait... the manager decides.\nevent:timer is a word\n# pns:act-001\na -.-> b\n}';
  const source = 'process-map\n' + description + '\naccDescr { one line }\nevent:timer i1 "T"\ntask t1 "A"\ni1 --> t1';
  const { repaired, repairs_applied } = repairBpmnBeta(source);
  assert.equal(repaired, source.replace('event:timer i1', 'intermediate:timer i1'));
  assert.equal(repairs_applied.length, 1);
});

test('repair leaves front matter and directives that span lines alone', async () => {
  const { repairBpmnBeta } = await import('../scripts/repair-bpmn-beta.mjs');
  const head = '---\ntitle: Refunds\nWait... for review\nevent:timer note\n---\n%%{init: {\nWait... x\n}}%%\n';
  for (const header of ['process-map\n', '']) {
    const { repaired } = repairBpmnBeta(head + header + 'start s\ntask a "A"\nend e\ns -.-> a\na ... e');
    assert.equal(repaired, head + 'process-map\nstart s\ntask a "A"\nend e\ns ~~> a\na --- e');
  }
});

test('repair leaves a line alone when it can be read in two ways', async () => {
  const { repairBpmnBeta } = await import('../scripts/repair-bpmn-beta.mjs');
  const kept = ['task Review the order', 'task user t1 Review', 'pool p "P" {\n  lane Credit Manager {\n  }\n}', 'task t1 Check each line parallel'];
  for (const line of kept) {
    const { repaired, valid } = repairBpmnBeta('process-map\n' + line);
    assert.equal(repaired, 'process-map\n' + line);
    assert.equal(valid, false);
  }
  const quoted = [['task t1 Put hold on order', 'task t1 "Put hold on order"'], ['task pay Pay it\nstart s\ns --> pay', 'task pay "Pay it"\nstart s\ns --> pay'],
    ['task t1\nboundary:timer b1 Two days on t1 non-interrupting', 'task t1\nboundary:timer b1 "Two days" on t1 non-interrupting']];
  for (const [line, expected] of quoted) assert.equal(repairBpmnBeta('process-map\n' + line).repaired, 'process-map\n' + expected);
});

test('repair quotes a name only behind an id, and a host only when it is there', async () => {
  const { repairBpmnBeta } = await import('../scripts/repair-bpmn-beta.mjs');
  const same = (source) => assert.equal(repairBpmnBeta(source).repaired, source);
  same('process-map\ntask 3rd party review');
  same('process-map\ntask t1\nboundary:timer b1 Two days on hold');
  for (const line of ['task t1 loop Check order', 'start s1 timer', 'task t1 user Review', 'task t1 Review; task t2 Ship', 'task t1 Review -> t2',
    'pool p "P" {\nlane review Team {\n}\n}\ntask review "Review"\nstart s\ns --> review', 'task t1 "A"\nboundary:timer b1 on t1 Timeout']) same('process-map\n' + line);
  for (const [line, label] of [['task T1 ', 'Review'], ['task step_1 ', 'Review order'], ['task gw-1 ', 'Check'], ['xor G1 ', 'OK?'], ['task t1 ', 'send invoice'], ['start s1 ', 'message received']])
    assert.equal(repairBpmnBeta('process-map\n' + line + label).repaired, `process-map\n${line}"${label}"`);
  const link = 'process-map\ntask pay "Pay it"\nclick pay href "a.md"';
  assert.equal(repairBpmnBeta(link.replace('"Pay it"', 'Pay it')).repaired, link);
});

test('repair keeps a data link that has three dots, and finds the place of the header', async () => {
  const { repairBpmnBeta } = await import('../scripts/repair-bpmn-beta.mjs');
  const flow = 'start s1\nintermediate:message m1 "Order arrives"\ndata d1 "Order"\nend e1\ns1 --> m1 --> e1\nm1 ...> d1';
  assert.equal(repairBpmnBeta('process-map\n' + flow.replace('intermediate', 'event')).repaired, 'process-map\n' + flow);
  assert.equal(repairBpmnBeta('\uFEFFstart s').repaired, '\uFEFFprocess-map\nstart s');
  const front = '--- \ntitle: T\n--- \n';
  for (const bom of ['', '\uFEFF']) assert.equal(repairBpmnBeta(bom + front + 'start s').repaired, bom + front + 'process-map\nstart s');
});

test('normalize indents what stands in a call', async () => {
  const { normalizeBpmnBeta } = await import('../scripts/normalize-bpmn-beta.mjs');
  const source = 'process-map\npool p "P" {\n  start s\n  call c "Pay" {\n    task t "T"\n  }\n  s --> c\n}\n';
  assert.equal(normalizeBpmnBeta(source.replace(/^ +/gm, '')).normalized, source);
});

test('validator warns about two default paths, and about a choice closed by a parallel join', async () => {
  const { validateBpmnBeta } = await import('../scripts/validate-bpmn-beta.mjs');
  const check = (split, ...flows) => validateBpmnBeta(['process-map', 'start s', split + ' g "Paid?"', 'task a "A"', 'task b "B"', 'and j "Both"', 'end e "E"', 's --> g', ...flows, 'a --> j', 'b --> j', 'j --> e'].join('\n')).warnings.map((w) => w.ruleId);
  assert.deepEqual(check('or', 'g ==> a', 'g ==> b'), ['DEFAULT_FLOW_TWICE']);
  assert.deepEqual(check('xor', 'g --> a: "yes"', 'g --> b: "no"'), ['JOIN_NEVER_COMPLETES']);
  assert.deepEqual(check('and', 'g --> a', 'g --> b'), []);
});

test('package.json test script correct', () => {
  assert.equal(JSON.parse(read('package.json')).scripts?.test, 'node --test tests/*.test.mjs');
});

// ── The map of an agent skill ──

const { checkSkillMap, compareMap, findMap } = await import(pathToFileURL(join(SKILL_ROOT, 'scripts/check-skill-map.mjs')));
const MAP = 'process-map\nstart s1\ncall read-request "Read the Request"\ntask pay "Pay"\ncall reply "Write the Reply" loop\nend e1\ns1 --> read-request --> pay --> reply --> e1';

test('a map agrees with one step file for each call', () => {
  assert.deepEqual(compareMap(MAP, ['step-read-request.md', 'step-reply.md', 'glossary.md']), { valid: true, problems: [], steps: ['read-request', 'reply'] });
});
test('a call without a file and a file without a call are both reported', () => {
  const { valid, problems } = compareMap(MAP, ['step-read-request.md', 'step-refund.md']);
  assert.equal(valid, false);
  assert.equal(problems.length, 2);
  assert.match(problems[0], /"Write the Reply" has no file\. Write references\/step-reply\.md/);
  assert.match(problems[1], /step-refund\.md is not on the map/);
});
test('a sub-process with its steps on the map, and a call of a single task, need no file', () => {
  const map = 'process-map\nsubprocess a "A" {\n  task b "B"\n}\ncall:user c "C"\ncall d "D"\na --> c --> d';
  assert.deepEqual(compareMap(map, ['step-d.md']).steps, ['d']);
});
test('a map that does not parse is reported with its line', () => {
  const { valid, problems } = compareMap('process-map\ncal read "Read"', []);
  assert.equal(valid, false);
  assert.match(problems[0], /Line 2/);
});
test('the map is the first process-map block of the Markdown', () => {
  const text = ['# Skill', '```mermaid', 'flowchart LR', '```', '````mermaid', '---', 'title: T', '---', MAP, '````'].join('\n');
  assert.ok(findMap(text).includes('read-request'));
  assert.equal(findMap('```mermaid\nflowchart LR\n```'), undefined);
});
test('a skill folder is checked from its SKILL.md', async () => {
  const { mkdtempSync, mkdirSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const folder = mkdtempSync(join(tmpdir(), 'skill-map-'));
  try {
    writeFileSync(join(folder, 'SKILL.md'), '# Refund\n\n\x60\x60\x60mermaid\n' + MAP + '\n\x60\x60\x60\n');
    assert.equal(checkSkillMap(folder).problems.length, 2);
    mkdirSync(join(folder, 'references'));
    for (const id of ['read-request', 'reply']) writeFileSync(join(folder, 'references', 'step-' + id + '.md'), '# ' + id + '\n');
    assert.equal(checkSkillMap(folder).valid, true);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('the file exchange opens a BPMN file, saves it again, and its text passes the validator', async () => {
  const { validateBpmnBeta } = await import('../scripts/validate-bpmn-beta.mjs');
  const folder = mkdtempSync(join(tmpdir(), 'bpmn-exchange-'));
  const run = (...args) => runCli(join(SKILL_ROOT, 'scripts/bpmn-exchange.mjs'), ...args.map(name => name.startsWith('--') ? name : join(folder, name)));
  try {
    writeFileSync(join(folder, 'model.bpmn'), '<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" targetNamespace="x"><process id="P">\n'
    + '      <startEvent id="s"/><userTask id="t" name="Check"><documentation>Two people look.</documentation></userTask><endEvent id="e"/>\n'
    + '      <sequenceFlow id="f" sourceRef="s" targetRef="t"/><sequenceFlow id="g" sourceRef="t" targetRef="e"/></process></definitions>');
    const opened = await run('model.bpmn', 'diagram.mmd', '--report', 'report.json');
    assert.equal(opened.status, 0, opened.stderr);
    const text = readFileSync(join(folder, 'diagram.mmd'), 'utf8');
    assert.match(text, /^process-map\n[\s\S]*task:user t "Check"/);
    assert.equal(validateBpmnBeta(text).valid, true);
    assert.equal(JSON.parse(readFileSync(join(folder, 'report.json'), 'utf8')).documentation[0].text, 'Two people look.');
    const saved = await run('diagram.mmd', 'new.bpmn');
    assert.equal(saved.status, 0, saved.stderr);
    assert.match(readFileSync(join(folder, 'new.bpmn'), 'utf8'), /<userTask id="t" name="Check"[\s\S]*<bpmndi:BPMNShape/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
