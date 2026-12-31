/**
 * bpmn-steps.ts
 *
 * The same process as numbered steps, for a reader who does not see the drawing
 * or does not read BPMN. Written from the store that the drawing uses, so the
 * steps and the picture show the same level of detail. No guessing: every word
 * that is not a label of the author's comes from the list of phrases below.
 */

import { analyze } from './bpmn-analyze.js';
import { BpmnDb } from './bpmn-db.js';
import type { BpmnFlow, BpmnNode } from './bpmn-db.js';
import { fold } from './bpmn-fold.js';
import type { FoldOptions } from './bpmn-fold.js';
import { linkText } from './bpmn-links.js';
import type { BpmnLink } from './bpmn-links.js';
import { printable } from './bpmn-text.js';

/** Words, or a mention of another step: `text` is "step 3.2", `id` the element it is about. */
export type StepPart = string | { text: string; id: string };

export interface Step {
  /** The element in the diagram. */
  id: string;
  /** Its place: "3.2" is the second step inside step 3. */
  number: string;
  /** The lane or pool it is in, where that is not the one of the line before. */
  role?: string;
  parts: StepPart[];
  /** The page behind this step, as the author wrote it. A page that shows it decides what it allows. */
  link?: BpmnLink;
  /** What is inside an open sub-process or call. */
  steps: Step[];
}

export interface WrittenSteps {
  title: string;
  description?: string;
  /** How to read the steps, where one of them leads to the next without saying so. */
  about?: string;
  steps: Step[];
  /** Notes, data and participants that belong to no step. */
  notes: string[];
}

// ── Phrases ───────────────────────────────────────────────────────────────────

const HOW_TO_READ = "Read from top to bottom. When a step doesn't say where to go, go on to the next one.";

/** After "If" and "Start, when". */
const HAPPENS: Readonly<Record<string, string>> = {
  message: 'a message arrives', timer: 'the time is up', error: 'an error happens', escalation: 'a problem is escalated',
  cancel: 'the work is canceled', conditional: 'a condition is met', signal: 'a signal arrives',
  multiple: 'one of several events happens', 'parallel-multiple': 'several events have all happened',
};
const WAIT: Readonly<Record<string, string>> = {
  message: 'Wait for a message', timer: 'Wait', conditional: 'Wait until a condition is met', signal: 'Wait for a signal',
  link: 'Continue here after a jump', multiple: 'Wait for one of several events', 'parallel-multiple': 'Wait for several events',
};
const THROW: Readonly<Record<string, string>> = {
  message: 'Send a message', signal: 'Send a signal', escalation: 'Escalate', link: 'Jump', compensation: 'Undo earlier work', multiple: 'Send several results',
};
const END: Readonly<Record<string, string>> = {
  message: ', and send a message', error: ', with an error', escalation: ', and escalate', signal: ', and send a signal',
  cancel: ', and cancel the work', compensation: ', and undo earlier work', multiple: ', and send several results',
};
const REPEAT = {
  loop: 'Repeat this until it is done.',
  parallel: 'Do this once for each item, all at the same time.',
  sequential: 'Do this once for each item, one after the other.',
} as const;

// ── Words ─────────────────────────────────────────────────────────────────────

const flat = (text: string | undefined) => printable((text ?? '').replace(/\\n|<br\s*\/?>|\s+/gi, ' ')).trim();
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** A sentence of its own. A label can end in a question mark. */
const closed = (text: string) => (/[.?!:\u2026]$/.test(text) ? text : `${text}.`);
/** "End: Order paid." A start named "Start" says so once. */
const named = (lead: string, label: string) => closed(!label ? lead : lead.toLowerCase() === label.toLowerCase() ? lead : `${lead}: ${label}`);

type Said = StepPart | StepPart[];
const say = (words: TemplateStringsArray, ...said: Said[]): StepPart[] => words
  .flatMap((word, i) => [word, ...(i < said.length ? [said[i]].flat() : [])]).filter(part => part !== '');
/** "step 3, step 5 and step 7" */
const listed = (items: StepPart[][], last: 'and' | 'or'): StepPart[] =>
  items.flatMap((item, i) => [...(i === 0 ? [] : [i === items.length - 1 ? ` ${last} ` : ', ']), ...item]);
/** Sentences with a space between them, and as few parts as that takes. */
function joined(sentences: StepPart[][]): StepPart[] {
  const parts: StepPart[] = [];
  sentences.filter(sentence => sentence.length).forEach((sentence, i) => {
    for (const part of i ? [' ', ...sentence] : sentence) {
      const before = parts.at(-1);
      if (typeof part === 'string' && typeof before === 'string') parts[parts.length - 1] = before + part;
      else parts.push(part);
    }
  });
  return parts;
}

// ── Order and numbers ─────────────────────────────────────────────────────────

const isThing = ({ kind }: BpmnNode) => kind === 'note' || kind === 'data' || kind === 'store';
const isPath = ({ kind }: BpmnFlow) => kind === 'sequence' || kind === 'conditional' || kind === 'default';

/** What the writer needs to know about one store: which elements are steps, in which order, with which number. */
function plan(db: BpmnDb) {
  const nodes = new Map(db.getNodes().map(node => [node.id, node]));
  const into = new Map<string, BpmnFlow[]>();
  const from = new Map<string, BpmnFlow[]>();
  const others = new Map<string, BpmnFlow[]>();
  const add = (map: Map<string, BpmnFlow[]>, id: string, flow: BpmnFlow) => { map.set(id, [...(map.get(id) ?? []), flow]); };
  for (const flow of db.getFlows()) {
    if (isPath(flow)) {
      if (!nodes.has(flow.source) || !nodes.has(flow.target)) continue;
      add(from, flow.source, flow);
      add(into, flow.target, flow);
    } else {
      add(others, flow.source, flow);
      if (flow.target !== flow.source) add(others, flow.target, flow);
    }
  }
  const ins = (id: string) => into.get(id) ?? [];
  const outs = (id: string) => from.get(id) ?? [];
  const besides = (id: string) => others.get(id) ?? [];

  const boundaries = new Map<string, BpmnNode[]>();
  const levels = new Map<string | undefined, BpmnNode[]>();
  for (const node of nodes.values()) {
    if (isThing(node)) continue;
    if (node.attachedTo) boundaries.set(node.attachedTo, [...(boundaries.get(node.attachedTo) ?? []), node]);
    levels.set(node.parentId, [...(levels.get(node.parentId) ?? []), node]);
  }
  /** The work that takes back what a compensation event sits on. */
  const undoing = (event: BpmnNode): string | undefined => (event.subtype !== 'compensation' || !event.attachedTo ? undefined
    : besides(event.id).filter(flow => flow.kind === 'association').map(flow => (flow.source === event.id ? flow.target : flow.source)).find(id => nodes.get(id)?.compensation));
  /** Where a jump lands: the link event with the same name on the same level. */
  const landing = (event: BpmnNode): string | undefined => (event.subtype !== 'link' || !event.throwing || !flat(event.label) ? undefined
    : levels.get(event.parentId)?.find(node => node.subtype === 'link' && !node.throwing && flat(node.label) === flat(event.label))?.id);

  /** Along the paths: a step comes after all that lead to it, and the first way out is told first. */
  function inOrder(kids: BpmnNode[]): BpmnNode[] {
    const here = new Set(kids.map(node => node.id));
    const next = (id: string) => [
      ...outs(id).map(flow => flow.target), ...(boundaries.get(id) ?? []).map(node => node.id),
      ...[undoing(nodes.get(id)!), landing(nodes.get(id)!)].filter(target => target !== undefined),
    ].filter(target => here.has(target));
    const reached = new Set<string>(kids.flatMap(node => next(node.id).filter(target => target !== node.id)));
    const starts = kids.filter(node => node.position === 'start');
    const seeds = [...starts, ...kids.filter(node => node.position !== 'start' && !reached.has(node.id))];
    const seen = new Set<string>();
    const after: string[] = [];
    // Depth first with a stack of its own, since a long process would overflow the call stack.
    const walk = (seed: string) => {
      if (seen.has(seed)) return;
      seen.add(seed);
      const stack = [{ id: seed, rest: next(seed) }];
      while (stack.length) {
        const at = stack[stack.length - 1];
        const target = at.rest.pop();
        if (target === undefined) { after.push(at.id); stack.pop(); }
        else if (!seen.has(target)) { seen.add(target); stack.push({ id: target, rest: next(target) }); }
      }
    };
    seeds.reverse().forEach(node => walk(node.id));
    const connected = after.splice(0).reverse();
    // A loop without a way in is left, and starts at its first line.
    for (const node of kids) {
      walk(node.id);
      connected.push(...after.splice(0).reverse());
    }
    return connected.map(id => nodes.get(id)!);
  }

  /** Elements that need no line: unnamed ones that only pass the work on, and unnamed ends. */
  const passed = new Map<string, string>();
  const ends = new Set<string>();
  const plain = (node: BpmnNode) => !flat(node.label) && !node.link && !besides(node.id).length;
  for (const node of nodes.values()) {
    const [only, more] = outs(node.id);
    if (node.kind === 'event' && node.position === 'end' && !node.subtype && plain(node) && !only && ins(node.id).length) ends.add(node.id);
    if (!only || more || only.label || only.target === node.id || !plain(node)) continue;
    if (node.kind === 'gateway' ? node.subtype === 'xor' || ins(node.id).length < 2 : node.position === 'intermediate' && !node.subtype && !node.attachedTo) passed.set(node.id, only.target);
  }
  // Of unnamed elements that only lead to each other one keeps its line, or a mention of them would never end.
  for (const id of [...passed.keys()]) {
    const trail = new Set([id]);
    for (let at = passed.get(id); at !== undefined; at = passed.get(at)) {
      if (trail.has(at)) { passed.delete(id); break; }
      trail.add(at);
    }
  }
  /** The step that a path leads to. Undefined when it leads to an unnamed end. */
  const reach = (id: string): string | undefined => {
    let at = id;
    while (passed.has(at)) at = passed.get(at)!;
    return ends.has(at) ? undefined : at;
  };

  /** The steps of each level, without the elements that need no line. */
  const lists = new Map<string | undefined, BpmnNode[]>();
  for (const [parent, kids] of levels) {
    const pools = [...new Set(kids.map(node => node.poolId))];
    const list = pools.flatMap(pool => {
      const order = inOrder(kids.filter(node => node.poolId === pool)).filter(node => !passed.has(node.id) && !ends.has(node.id));
      const [start, second] = order;
      const [only, more] = start ? outs(start.id) : [];
      // The list itself starts at the top. An unnamed start says no more than that.
      const silent = only && !more && !only.label && start.position === 'start' && !start.subtype && plain(start) && second && reach(only.target) === second.id
        && !order.some(node => node !== start && node.position === 'start');
      if (silent) passed.set(start.id, second.id);
      return silent ? order.slice(1) : order;
    });
    lists.set(parent, list);
  }
  const listOf = (parent: string | undefined) => lists.get(parent) ?? [];

  const numbers = new Map<string, string>();
  /** Counts the lines from the top, to tell "go to" from "go back to". */
  const places = new Map<string, number>();
  const number = (parent: string | undefined, prefix: string) => listOf(parent).forEach((node, i) => {
    numbers.set(node.id, `${prefix}${i + 1}`);
    places.set(node.id, places.size);
    if (node.expanded) number(node.id, `${prefix}${i + 1}.`);
  });
  number(undefined, '');
  return { nodes, ins, outs, besides, boundaries, levels, undoing, landing, reach, listOf, numbers, places };
}

// ── Sentences ─────────────────────────────────────────────────────────────────

/** Writes the steps at the level of detail that `options` asks for, as `fold` does for the drawing. */
export function writeSteps(full: BpmnDb, options: FoldOptions = {}): WrittenSteps {
  const db = fold(full, options);
  const { nodes, ins, outs, besides, boundaries, levels, undoing, landing, reach, listOf, numbers, places } = plan(db);
  const everything = db === full ? undefined : plan(full);

  const pools = new Map(db.getPools().filter(pool => !pool.implicit).map(pool => [pool.id, flat(pool.label) || pool.id]));
  // Lane ids are unique inside their pool or sub-process.
  const lanes = new Map(db.getLanes().map(lane => [`${lane.parentId ? `in ${lane.parentId}` : lane.poolId}:${lane.id}`, flat(lane.label) || lane.id]));
  const title = flat(db.getAccTitle()) || flat(db.getDiagramTitle()) || 'Process steps';
  const roleOf = (node: BpmnNode): string | undefined => {
    const pool = node.poolId === undefined ? undefined : pools.get(node.poolId);
    const lane = node.laneId === undefined ? undefined : lanes.get(`${node.laneParentId ? `in ${node.laneParentId}` : node.poolId ?? ''}:${node.laneId}`);
    if (pool && pools.size > 1) return lane ? `${pool}, ${lane}` : pool;
    return lane ?? (pool === title ? undefined : pool);
  };

  const step = (id: string): StepPart[] => (numbers.has(id) ? [{ text: `step ${numbers.get(id)}`, id }] : [flat(nodes.get(id)?.label) || id]);
  const goTo = (id: string, at: BpmnNode): StepPart[] => say`${(places.get(id) ?? Infinity) <= places.get(at.id)! ? 'go back to' : 'go to'} ${step(id)}`;

  /** Whether only one thing goes on at a time around this element, so an end is the end of all of it. */
  const alone = new Map<string, boolean>();
  const isAlone = (node: BpmnNode) => {
    const key = `${node.parentId ?? ''}\0${node.poolId ?? ''}`;
    if (!alone.has(key)) {
      const around = levels.get(node.parentId)!.filter(other => other.poolId === node.poolId);
      alone.set(key, around.filter(other => other.position === 'start').length < 2
        && !around.some(other => other.nonInterrupting || (outs(other.id).length > 1 && !(other.kind === 'gateway' && (other.subtype === 'xor' || other.subtype === 'event')))));
    }
    return alone.get(key)!;
  };
  /** What an end without a name means, without a capital or a full stop. */
  const over = (node: BpmnNode): StepPart[] => (!isAlone(node) ? ['this path ends'] : node.parentId === undefined ? ['the process ends'] : say`${step(node.parentId)} is done`);
  const sentence = (parts: StepPart[]): StepPart[] => {
    const [first, ...rest] = parts;
    return [typeof first === 'string' ? capital(first) : { ...first, text: capital(first.text) }, ...rest, '.'];
  };
  const goOn = (node: BpmnNode, { target }: BpmnFlow): StepPart[] => {
    const to = reach(target);
    return to === undefined ? over(node) : goTo(to, node);
  };
  /** "Yes: go to step 3." */
  const branch = (node: BpmnNode, flow: BpmnFlow): StepPart[] => {
    const label = flat(flow.label);
    // BPMN has one default path. A second one is read as an ordinary path, as the export writes it.
    const isDefault = outs(node.id).find(other => other.kind === 'default') === flow;
    const when = isDefault ? (label ? `Otherwise (${label})` : 'Otherwise') : capital(label) || 'Another way';
    return say`${when.replace(/:$/, '')}: ${goOn(node, flow)}.`;
  };
  /** Step 3 and step 5, and what is said of the paths that lead to no step. */
  const together = (node: BpmnNode, flows: BpmnFlow[], lead: string, last: 'and' | 'or'): StepPart[][] => {
    const to = flows.map(flow => ({ id: reach(flow.target), label: flat(flow.label) }));
    const steps = to.filter(({ id }) => id !== undefined).map(({ id, label }) => (label ? say`${step(id!)} (${label})` : step(id!)));
    const ended = to.filter(({ id }) => id === undefined).map(({ label }) => label);
    return [steps.length ? say`${lead}: ${listed(steps, last)}.` : [], ...[...new Set(ended)].map(label => sentence(label ? say`${over(node)} (${label})` : over(node)))];
  };

  /** The steps inside a step come below it, so what follows them is said to come later. */
  const afterInside = (node: BpmnNode, then: StepPart[]): StepPart[] => (node.expanded && listOf(node.id).length ? say`after that, ${then}` : then);

  let silent = false;
  /** Where the work goes after a step. Nothing is said when it is the next line. */
  function onward(node: BpmnNode, next: BpmnNode | undefined): StepPart[][] {
    const flows = outs(node.id);
    if (!flows.length) {
      const land = landing(node);
      if (land !== undefined) return [sentence(goTo(land, node))];
      if (node.compensation) return [sentence(afterInside(node, ['this path ends']))];
      if (node.position === 'end' || undoing(node) !== undefined) return [];
      if (node.subtype === 'link' && node.throwing) return [['Where it lands is not in this diagram.']];
      return [!ins(node.id).length && !node.attachedTo && !besides(node.id).length && node.position !== 'start' ? ['Not connected to any other step.'] : sentence(afterInside(node, over(node)))];
    }
    if (flows.length === 1) {
      const [flow] = flows;
      const label = flat(flow.label);
      const to = reach(flow.target);
      if (to !== undefined && to === next?.id && !label) { silent = true; return []; }
      const go = goOn(node, flow);
      return [sentence(afterInside(node, label ? say`${go} (${label})` : go))];
    }
    const always = flows.filter(flow => flow.kind === 'sequence');
    const sometimes = flows.filter(flow => flow.kind !== 'sequence');
    return [
      ...(always.length > 1 ? together(node, always, 'Then do these at the same time', 'and') : always.map(flow => sentence(say`in any case, ${goOn(node, flow)}`))),
      ...(sometimes.length ? [['Then do each one that applies.'], ...sometimes.map(flow => branch(node, flow))] : []),
    ];
  }

  function gateway(node: BpmnNode, next: BpmnNode | undefined): StepPart[][] {
    const label = flat(node.label);
    const flows = outs(node.id);
    const sources = ins(node.id).map(flow => flow.source);
    const counted = sources.length > 1 && sources.every(id => numbers.has(id));
    const origin = listed([...new Set(sources)].map(step), 'and');
    const splits = flows.length > 1;
    const joins = sources.length > 1;
    const said: StepPart[][] = [];
    if (node.subtype === 'xor') {
      if (!splits) return [[named('Paths meet here', label)], ...onward(node, next)];
      return [[label ? named('Decide', label) : 'Choose one way.'], ...flows.map(flow => branch(node, flow))];
    }
    if (label && (joins || !splits || node.subtype === 'and' || node.subtype === 'event')) said.push([closed(label)]);
    if (joins) {
      if (node.subtype === 'and') said.push(counted ? say`Wait until the paths from ${origin} have ${sources.length > 2 ? 'all' : 'both'} arrived.` : ['Wait until every path has arrived.']);
      else if (node.subtype === 'or') said.push(counted ? say`Wait for every path that was started, from ${origin}.` : ['Wait for every path that was started.']);
      else if (node.subtype === 'complex') said.push(counted ? say`Wait for as many paths as the rule here asks for, from ${origin}.` : ['Wait for as many paths as the rule here asks for.']);
    }
    if (!splits) {
      if (!label && !joins) said.push(['Paths meet here.']);
      return [...said, ...onward(node, next)];
    }
    if (node.subtype === 'and') return [...said, ...together(node, flows, 'Do these at the same time', 'and')];
    if (node.subtype === 'event') return [...said, ...together(node, flows, 'Go on with whichever happens first', 'or')];
    const lead = node.subtype === 'or' ? 'Do each one that applies' : 'Decide by the rule here';
    return [...said, [label && !joins ? named(lead, label) : closed(lead)], ...flows.map(flow => branch(node, flow))];
  }

  function event(node: BpmnNode): StepPart[][] {
    const label = flat(node.label);
    const type = node.subtype ?? '';
    const happens = HAPPENS[type] ?? 'something else happens';
    if (node.attachedTo) {
      const host = step(node.attachedTo);
      const tail = closed(label ? `: ${label}` : '');
      if (type === 'compensation') {
        const undo = undoing(node);
        const link = besides(node.id).find(flow => flow.kind === 'association' && (flow.source === undo || flow.target === undo));
        const when = flat(link?.label);
        return [say`If ${host} has to be undone${undo === undefined ? tail : [label ? ` (${label}), do ` : ', do ', ...step(undo), closed(when ? ` (${when})` : '')]}`];
      }
      return [say`If ${happens} during ${host}${tail}`, sentence(say`${host} ${node.nonInterrupting ? 'goes on' : 'stops'}`)];
    }
    if (node.position === 'start') return [[named(HAPPENS[type] ? `Start, when ${happens}` : 'Start', label)]];
    if (node.position === 'end') {
      if (!type && node.parentId === undefined && label.toLowerCase() === 'end') return [['End.']];
      const parent = node.parentId === undefined ? undefined : step(node.parentId);
      const lead = type === 'terminate' ? (parent ? say`Stop all of ${parent}` : ['Stop everything']) : [...(parent ? say`End of ${parent}` : ['End']), END[type] ?? ''];
      return [[...lead.filter(part => part !== ''), closed(label ? `: ${label}` : '')]];
    }
    if (node.throwing) return [[named(THROW[type] ?? 'Reached', label)]];
    if (HAPPENS[type] && ins(node.id).some(({ source }) => nodes.get(source)?.subtype === 'event')) return [[named(`If ${happens}`, label)]];
    return [[named(WAIT[type] ?? 'Reached', label)]];
  }

  function activity(node: BpmnNode): StepPart[][] {
    const said: StepPart[][] = [[closed(flat(node.label) || node.id)]];
    if (node.repeat) said.push([REPEAT[node.repeat]]);
    if (node.compensation) {
      const undone = [...nodes.values()].find(other => undoing(other) === node.id)?.attachedTo;
      said.push(undone === undefined ? ['Only to undo earlier work.'] : say`Only to undo ${step(undone)}.`);
    }
    if (!node.expanded) {
      const inside = everything?.nodes.get(node.id)?.expanded ? everything.listOf(node.id).length : 0;
      if (inside) said.push([`${inside} ${inside === 1 ? 'step' : 'steps'} inside, not shown.`]);
      else if (node.kind === 'subprocess') said.push(['Its steps are not written here.']);
      else if (node.kind === 'call' && !node.subtype) said.push(['This is a process of its own.']);
    }
    const [undo, meanwhile] = [true, false].map(wanted => (boundaries.get(node.id) ?? []).filter(other => (other.subtype === 'compensation') === wanted).map(other => step(other.id)));
    if (meanwhile.length) said.push(say`What can happen meanwhile: ${listed(meanwhile, 'and')}.`);
    if (undo.length) said.push(say`To undo it: ${listed(undo, 'and')}.`);
    return said;
  }

  const attached = new Set<string>();
  /** "Sends a message to Insurer (step 5): claim." Messages that differ only in the step at the other end are one sentence. */
  function message(node: BpmnNode, flow: BpmnFlow): StepPart[] {
    const sends = flow.source === node.id;
    const label = flat(flow.label);
    const farEnd = (one: BpmnFlow) => (one.source === node.id ? one.target : one.source);
    const home = (id: string) => (nodes.has(id) ? nodes.get(id)!.poolId ?? '' : id);
    const known = nodes.has(farEnd(flow));
    const alike = besides(node.id).filter(one => one.kind === 'message' && (one.source === node.id) === sends && flat(one.label) === label
      && nodes.has(farEnd(one)) === known && home(farEnd(one)) === home(farEnd(flow)));
    if (alike[0] !== flow) return [];
    const pool = pools.get(home(farEnd(flow)));
    const ends = [...new Set(alike.map(farEnd))];
    const others = listed(ends.map(step), 'and');
    const who = !known ? [pool ?? farEnd(flow)] : pool ? say`${pool} (${others})` : others;
    // An event that is about a message has just named it.
    const named = node.kind === 'event' && node.subtype === 'message';
    // The drawing doesn't say whether all of several messages arrive.
    const lead = ends.length > 1 ? (named ? (sends ? 'Messages go to' : 'Messages can come from') : sends ? 'Sends messages to' : 'Can get messages from')
      : named ? (sends ? 'The message goes to' : 'The message comes from') : sends ? 'Sends a message to' : 'Gets a message from';
    return say`${lead} ${who}${closed(label ? `: ${label}` : '')}`;
  }
  /** Messages to and from a step, and the notes and data beside it. */
  const beside = (node: BpmnNode): StepPart[][] => besides(node.id).map((flow, i, all) => {
    const sends = flow.source === node.id;
    const id = sends ? flow.target : flow.source;
    const other = nodes.get(id);
    const label = flat(flow.label);
    if (flow.kind === 'message') {
      return message(node, flow);
    }
    if (!other) return [];
    const said = label ? ` (${label})` : '';
    // What undoes a step is said at the step and at its event.
    const same = ({ source, target, kind, label: text }: BpmnFlow) => kind === flow.kind && flat(text) === label && [source, target].includes(id) && [source, target].includes(node.id);
    const undoes = undoing(node) === id || undoing(other) === node.id;
    const first = all.find(({ kind, source, target }) => kind === 'association' && [source, target].includes(id));
    if (!isThing(other)) return (undoes && flow === first) || all.findIndex(same) < i ? [] : say`Goes with ${step(id)}${closed(said)}`;
    attached.add(id);
    const name = flat(other.label) || id;
    if (other.kind === 'note') return [named('Note', `${name}${said}`)];
    return [closed(`${!flow.directed ? 'Goes with' : !sends ? 'Uses' : other.kind === 'store' ? 'Saves to' : 'Produces'} ${name}${said}`)];
  });

  let heading: string | undefined;
  let inPool = false;
  const write = (parent: string | undefined): Step[] => listOf(parent).map((node, i, list) => {
    const role = roleOf(node);
    // Without a heading of its own, a step outside every role would read as work of the one before it.
    const pool = pools.get(node.poolId ?? '');
    const under = role ?? (heading !== undefined || (!pool && inPool) ? pool ?? 'No role' : undefined);
    inPool ||= pool !== undefined;
    const changed = under !== undefined && under !== heading;
    heading = under;
    const next = list[i + 1];
    const said = node.kind === 'gateway' ? [...gateway(node, next), ...beside(node)]
      : [...(node.kind === 'event' ? event(node) : activity(node)), ...beside(node), ...onward(node, next)];
    return {
      id: node.id, number: numbers.get(node.id)!, ...(changed ? { role: under } : {}),
      parts: joined(said), ...(node.link ? { link: node.link } : {}), steps: node.expanded ? write(node.id) : [],
    };
  });
  const steps = write(undefined);

  const busy = new Set([...nodes.values()].map(node => node.poolId));
  const notes = [...pools].filter(([id]) => !busy.has(id)).map(([, name]) => `${name} takes part. Its own steps are not shown.`);
  for (const flow of db.getFlows()) {
    if (flow.kind === 'message' && !nodes.has(flow.source) && !nodes.has(flow.target)) {
      notes.push(named(`Message from ${pools.get(flow.source) ?? flow.source} to ${pools.get(flow.target) ?? flow.target}`, flat(flow.label)));
    }
  }
  const thing = (id: string) => flat(nodes.get(id)?.label) || id;
  for (const { source, target, kind, label } of db.getFlows()) {
    if (kind !== 'association' || ![source, target].every(id => nodes.has(id) && isThing(nodes.get(id)!))) continue;
    const said = flat(label);
    notes.push(closed(`${thing(source)} goes with ${thing(target)}${said ? ` (${said})` : ''}`));
  }
  for (const node of nodes.values()) {
    if (isThing(node) && !attached.has(node.id)) notes.push(named(node.kind === 'note' ? 'Note' : 'Data', flat(node.label) || node.id));
  }
  const description = flat(db.getAccDescription());
  return { title, ...(description ? { description } : {}), ...(silent ? { about: HOW_TO_READ } : {}), steps, notes };
}

export const textOf = (parts: readonly StepPart[]): string => parts.map(part => (typeof part === 'string' ? part : part.text)).join('');

/** The steps as plain text, one line for each with its link, and what is inside a step set in. */
export function stepsText({ title, description, about, steps, notes }: WrittenSteps): string {
  const lines = (list: Step[], indent: string): string[] => list.flatMap(step => [
    ...(step.role ? [`${indent}${step.role}:`] : []), `${indent}${step.number}. ${textOf(step.parts)}${step.link ? ` (${flat(linkText(step.link))}: ${step.link.href})` : ''}`, ...lines(step.steps, `${indent}  `),
  ]);
  return [[title, ...(description ? [description] : []), ...(about ? [about] : [])], lines(steps, ''), notes].filter(block => block.length).map(block => block.join('\n')).join('\n\n');
}

/** For a page or a script that has only the text of a diagram. Throws on an error in it, with the line. */
export function bpmnSteps(source: string, options: Pick<FoldOptions, 'depth' | 'focus' | 'views'> = {}): WrittenSteps {
  const { db, diagnostics } = analyze(source, 0);
  const error = diagnostics.find(({ severity }) => severity === 'error');
  if (error) throw new SyntaxError(`Line ${source.slice(0, error.range.start).split(/\r\n?|\n/).length}: ${error.message}`);
  return writeSteps(db, options);
}
