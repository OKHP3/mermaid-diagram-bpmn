#!/usr/bin/env node
/**
 * Hold the bpmn-beta syntax proposed for Mermaid itself against the official BPMN reference models.
 *
 *   git clone --depth 1 https://github.com/bpmn-miwg/bpmn-miwg-test-suite
 *   node scripts/score-proposed-syntax.mjs bpmn-miwg-test-suite/Reference [--json]
 *
 * Two questions, for every element that the 22 models draw:
 *
 *   1. Can it be written without a loss? The rules restate the syntax reference in
 *      mermaid-js/mermaid#8167 and the scope list in mermaid-js/mermaid#9252.
 *   2. Would one of the proposed checks refuse it? Those are the "clean rules" o01 to o09 of #9252.
 *
 * No parser runs here. What this project's own syntax can write is a test:
 * app/src/lib/__tests__/bpmn-coverage.test.ts.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const TASKS = ['task', 'userTask', 'serviceTask', 'scriptTask', 'sendTask', 'receiveTask', 'manualTask', 'businessRuleTask', 'callActivity'];
const SUBPROCESSES = ['subProcess', 'transaction', 'adHocSubProcess'];
const ARTIFACTS = ['dataObjectReference', 'dataObject', 'dataInput', 'dataOutput', 'dataStoreReference', 'textAnnotation', 'group'];

// ── Reading a model ──────────────────────────────────────────────────────────

const local = (name = '') => name.slice(name.lastIndexOf(':') + 1);

/** A tree of elements by local name. Vendor extensions are left out. */
export function readXml(xml) {
  const root = { tag: '', attrs: {}, children: [] };
  const open = [root];
  const token = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<(\/?)([^\s/>]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
  for (const [, closes, name, attributes, empty] of xml.matchAll(token)) {
    if (!name) continue;
    if (closes) {
      open.pop();
      continue;
    }
    const attrs = {};
    for (const [, key, double, single] of attributes.matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      attrs[key] = double ?? single;
    }
    const parent = open.at(-1);
    const node = { tag: local(name), attrs, children: [], parent };
    if (node.tag !== 'extensionElements') parent.children.push(node);
    if (!empty) open.push(node);
  }
  return root;
}

function* walk(node) {
  yield node;
  for (const child of node.children) yield* walk(child);
}

/** Every element the model draws, once, with the facts that the rules ask for. */
export function drawnElements(xml) {
  const all = [...walk(readXml(xml))];
  const isDiagram = (node) => /^BPMN(Shape|Edge|Plane|Diagram|LabelStyle)$/.test(node.tag);
  const byId = new Map(all.filter((node) => node.attrs.id && !isDiagram(node)).map((node) => [node.attrs.id, node]));
  const poolOf = new Map(all.filter((node) => node.tag === 'participant' && node.attrs.processRef).map((node) => [local(node.attrs.processRef), node.attrs.id]));
  const defaults = new Set(all.map((node) => node.attrs.default).filter(Boolean));
  const has = (node, ...tags) => node.children.some((child) => tags.includes(child.tag));

  const drawn = new Map();
  for (const shape of all) {
    if (shape.tag !== 'BPMNShape' && shape.tag !== 'BPMNEdge') continue;
    const id = local(shape.attrs.bpmnElement);
    const node = byId.get(id);
    if (!node || drawn.has(id)) continue;
    let owner = node.parent;
    while (owner && owner.tag !== 'process') owner = owner.parent;
    drawn.set(id, {
      id,
      type: node.tag,
      pool: node.tag === 'participant' ? id : poolOf.get(owner?.attrs.id),
      named: Boolean(node.attrs.name?.trim()),
      interrupting: node.attrs.cancelActivity !== 'false',
      marked: node.attrs.isForCompensation === 'true' || has(node, 'multiInstanceLoopCharacteristics', 'standardLoopCharacteristics'),
      eventSubProcess: node.attrs.triggeredByEvent === 'true',
      expanded: shape.attrs.isExpanded === 'true',
      isDefault: defaults.has(id),
      from: local(node.attrs.sourceRef),
      to: local(node.attrs.targetRef),
    });
  }
  return drawn;
}

// ── What the proposed syntax says ────────────────────────────────────────────

/** What is lost when the element is written, or undefined when nothing is. */
export function loss(element) {
  const { type } = element;
  if (type === 'boundaryEvent' && !element.interrupting) return 'non-interrupting boundary event';
  if (SUBPROCESSES.includes(type)) {
    if (element.eventSubProcess) return 'event sub-process';
    if (element.expanded) return 'expanded sub-process';
  }
  if (element.marked && [...TASKS, ...SUBPROCESSES].includes(type)) return 'loop, multi-instance or compensation marker';
  if (type === 'messageFlow' && element.named) return 'label on a message flow';
  if (type === 'sequenceFlow' && element.isDefault) return 'default flow marker';
  return undefined;
}

/** The proposed check that refuses the element, or undefined when all of them pass. */
export function refusal(element, drawn) {
  const { type } = element;
  const from = drawn.get(element.from);
  const to = drawn.get(element.to);
  if (type === 'sequenceFlow' && from && to) {
    if (from.pool !== to.pool) return 'o01: a sequence flow stays in its pool';
    if (to.type === 'startEvent') return 'o09: no sequence flow into a start event';
  }
  if (type === 'messageFlow' && from && to && from.pool === to.pool) return 'o02: a message flow joins two pools';
  if (type === 'association' && from && to && !ARTIFACTS.includes(from.type) && !ARTIFACTS.includes(to.type)) {
    return 'o05: one end of an association is an artifact';
  }
  if (type === 'lane' && !element.pool && [...drawn.values()].some((other) => other.type === 'participant')) {
    return 'o07: no lane outside a pool once there is a pool';
  }
  return undefined;
}

/** Counts over all models: { elements, lost, refused, whole }. */
export function score(models) {
  const result = { elements: 0, lost: {}, refused: {}, whole: [] };
  for (const [name, drawn] of Object.entries(models)) {
    let complete = true;
    for (const element of drawn.values()) {
      result.elements++;
      const lost = loss(element);
      if (lost) {
        complete = false;
        result.lost[lost] = (result.lost[lost] ?? 0) + 1;
      }
      const rule = refusal(element, drawn);
      if (rule) (result.refused[rule] ??= []).push(`${name} ${element.type} ${element.id}`);
    }
    if (complete) result.whole.push(name);
  }
  return result;
}

function main([folder, option]) {
  if (!folder) {
    console.error('Usage: node scripts/score-proposed-syntax.mjs <bpmn-miwg-test-suite>/Reference [--json]');
    process.exit(2);
  }
  const files = readdirSync(folder).filter((file) => file.endsWith('.bpmn')).sort();
  const result = score(Object.fromEntries(files.map((file) => [basename(file, '.bpmn'), drawnElements(readFileSync(join(folder, file), 'utf8'))])));
  if (option === '--json') {
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  const lost = Object.values(result.lost).reduce((sum, n) => sum + n, 0);
  console.log(`${result.elements} drawn elements in ${files.length} models`);
  console.log(`Written without a loss: ${result.elements - lost} (${((100 * (result.elements - lost)) / result.elements).toFixed(1)}%)`);
  console.log(`Models without a loss: ${result.whole.length} (${result.whole.join(', ')})`);
  for (const [reason, n] of Object.entries(result.lost).sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(3)}  ${reason}`);
  console.log('Refused by a proposed check:');
  for (const [rule, where] of Object.entries(result.refused)) console.log(`  ${rule}\n${where.map((line) => `       ${line}`).join('\n')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
