#!/usr/bin/env node
/**
 * Count how much of the official BPMN reference models a text format can write.
 *
 *   git clone --depth 1 https://github.com/bpmn-miwg/bpmn-miwg-test-suite
 *   node scripts/score-reference-models.mjs bpmn-miwg-test-suite/Reference [--json]
 *
 * The BPMN Model Interchange Working Group publishes the models to test whether
 * tools can exchange diagrams. Every element that a model draws gets one result:
 *
 *   exact    the format has the same element, type and markers
 *   reduced  the element is drawn, but its type, trigger, marker or place is lost
 *   none     the format has nothing to write
 *
 * Two formats are scored: this project, and the bpmn-beta proposed for Mermaid
 * itself in mermaid-js/mermaid#8167 (docs/syntax/bpmnElements.md). The rules
 * below restate the two syntax references. No parser runs here.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const TASKS = ['task', 'userTask', 'serviceTask', 'scriptTask', 'sendTask', 'receiveTask', 'manualTask', 'businessRuleTask'];
const SUBPROCESSES = ['subProcess', 'transaction', 'adHocSubProcess'];
const EVENTS = ['startEvent', 'endEvent', 'intermediateCatchEvent', 'intermediateThrowEvent'];
const DATA = ['dataObjectReference', 'dataObject', 'dataInput', 'dataOutput', 'dataStoreReference'];

// ── Reading a model ──────────────────────────────────────────────────────────

const local = (name = '') => name.slice(name.lastIndexOf(':') + 1);

/** A tree of elements by local name. Vendor extensions are left out. */
export function readXml(xml) {
  const root = { tag: '', attrs: {}, children: [], text: '' };
  const open = [root];
  const token = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([^\s/>]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>|([^<]+)/g;
  for (const [, cdata, closes, name, attributes, empty, text] of xml.matchAll(token)) {
    const parent = open.at(-1);
    if (cdata ?? text) parent.text += cdata ?? text;
    if (!name) continue;
    if (closes) {
      open.pop();
      continue;
    }
    const attrs = {};
    for (const [, key, double, single] of attributes.matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      attrs[key] = double ?? single;
    }
    const node = { tag: local(name), attrs, children: [], text: '', parent };
    if (node.tag !== 'extensionElements') parent.children.push(node);
    if (!empty) open.push(node);
  }
  return root;
}

function* walk(node) {
  yield node;
  for (const child of node.children) yield* walk(child);
}

/** Every element the model draws once, with the facts that the rules ask for. */
export function drawnElements(xml) {
  const all = [...walk(readXml(xml))];
  const byId = new Map(all.filter((node) => node.attrs.id && !/^BPMN(Shape|Edge|Plane|Diagram|LabelStyle)$/.test(node.tag)).map((node) => [node.attrs.id, node]));
  const inPool = new Set(all.filter((node) => node.tag === 'participant' && node.attrs.processRef).map((node) => local(node.attrs.processRef)));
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
      type: node.tag,
      named: Boolean(node.attrs.name?.trim()),
      plain: !node.children.some((child) => /EventDefinition(Ref)?$/i.test(child.tag)),
      interrupting: node.attrs.cancelActivity !== 'false' && node.attrs.isInterrupting !== 'false',
      marked: node.attrs.isForCompensation === 'true' || has(node, 'multiInstanceLoopCharacteristics', 'standardLoopCharacteristics'),
      eventSubProcess: node.attrs.triggeredByEvent === 'true',
      expanded: shape.attrs.isExpanded === 'true',
      inPool: inPool.has(owner?.attrs.id),
      holdsLanes: node.children.some((child) => child.tag === 'childLaneSet' && has(child, 'lane')),
      isDefault: defaults.has(id),
      directed: (node.attrs.associationDirection ?? 'None') !== 'None',
      ends: [node.attrs.sourceRef, node.attrs.targetRef].map((ref) => byId.get(local(ref))?.tag),
      endIds: [node.attrs.sourceRef, node.attrs.targetRef].map(local),
    });
  }
  // A flow can only be written when both of its ends are drawn.
  for (const element of drawn.values()) {
    element.ends = element.ends.map((tag, i) => (drawn.has(element.endIds[i]) ? tag : undefined));
  }
  return [...drawn.values()];
}

// ── What each format can write ───────────────────────────────────────────────

const exact = ['exact'];
const reduced = (why) => ['reduced', why];
const none = (why) => ['none', why];

function subProcess(e) {
  if (e.eventSubProcess) return reduced('event sub-process');
  if (e.expanded) return reduced('expanded sub-process');
  return e.marked ? reduced('loop, multi-instance or compensation marker') : exact;
}

export const FORMATS = {
  'this project': (e) => {
    if (EVENTS.includes(e.type)) return e.plain ? exact : reduced('event trigger');
    if (e.type === 'boundaryEvent') return reduced('boundary event');
    if (e.type === 'manualTask' || e.type === 'businessRuleTask') {
      return reduced(e.marked ? 'loop, multi-instance or compensation marker' : 'manual or business rule task');
    }
    if (TASKS.includes(e.type)) return e.marked ? reduced('loop, multi-instance or compensation marker') : exact;
    if (SUBPROCESSES.includes(e.type)) return subProcess(e);
    if (e.type === 'callActivity') return reduced('call activity');
    if (['exclusiveGateway', 'parallelGateway', 'inclusiveGateway', 'textAnnotation', 'participant'].includes(e.type)) return exact;
    if (e.type === 'eventBasedGateway' || e.type === 'complexGateway') return none('event-based or complex gateway');
    if (e.type === 'lane') return e.holdsLanes ? reduced('nested lane') : e.inPool ? exact : none('lane outside a pool');
    if (DATA.includes(e.type)) return none('data object or data store');
    if (e.type === 'group') return none('group');
    if (e.type === 'dataInputAssociation' || e.type === 'dataOutputAssociation') return none('data association');
    if (e.ends.some((tag) => !tag || [...DATA, 'eventBasedGateway', 'complexGateway', 'group', 'participant'].includes(tag))) {
      return none('flow to an element that cannot be written');
    }
    if (e.type === 'messageFlow') return e.named ? reduced('message label') : exact;
    if (e.type === 'association') return e.directed ? reduced('association direction') : exact;
    if (e.type === 'sequenceFlow') return e.isDefault && e.named ? reduced('label on a default flow') : exact;
    return none(e.type);
  },
  'mermaid-js/mermaid#8167': (e) => {
    if (e.type === 'boundaryEvent') return e.interrupting ? exact : reduced('non-interrupting boundary event');
    if (TASKS.includes(e.type) || e.type === 'callActivity') return e.marked ? reduced('loop, multi-instance or compensation marker') : exact;
    if (SUBPROCESSES.includes(e.type)) return subProcess(e);
    if (e.type === 'lane') return e.holdsLanes ? reduced('nested lane') : exact;
    if (e.type === 'messageFlow') return e.named ? reduced('message label') : exact;
    if (e.type === 'sequenceFlow') return e.isDefault ? reduced('default flow marker') : exact;
    return exact;
  },
};

/** { total: [exact, reduced, none], whole: models without a loss, why: losses by reason, models } */
export function score(models, rule) {
  const result = { total: { exact: 0, reduced: 0, none: 0 }, whole: 0, why: {}, models: {} };
  for (const [name, elements] of Object.entries(models)) {
    const row = { exact: 0, reduced: 0, none: 0 };
    for (const element of elements) {
      const [kind, why] = rule(element);
      row[kind]++;
      result.total[kind]++;
      if (why) result.why[`${kind}: ${why}`] = (result.why[`${kind}: ${why}`] ?? 0) + 1;
    }
    result.models[name] = row;
    if (row.exact === elements.length) result.whole++;
  }
  return result;
}

function main([folder, option]) {
  if (!folder) {
    console.error('Usage: node scripts/score-reference-models.mjs <bpmn-miwg-test-suite>/Reference [--json]');
    process.exit(2);
  }
  const files = readdirSync(folder).filter((file) => file.endsWith('.bpmn')).sort();
  const models = Object.fromEntries(files.map((file) => [basename(file, '.bpmn'), drawnElements(readFileSync(join(folder, file), 'utf8'))]));
  const results = Object.fromEntries(Object.entries(FORMATS).map(([name, rule]) => [name, score(models, rule)]));
  if (option === '--json') {
    console.log(JSON.stringify(results, null, 2));
    return;
  }
  for (const [name, { total, whole, why }] of Object.entries(results)) {
    const count = total.exact + total.reduced + total.none;
    const share = (n) => `${n} (${((100 * n) / count).toFixed(1)}%)`;
    console.log(`${name}: ${count} drawn elements in ${files.length} models`);
    console.log(`  exact ${share(total.exact)}, reduced ${share(total.reduced)}, none ${share(total.none)}; ${whole} models without a loss`);
    for (const [reason, n] of Object.entries(why).sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(4)}  ${reason}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
