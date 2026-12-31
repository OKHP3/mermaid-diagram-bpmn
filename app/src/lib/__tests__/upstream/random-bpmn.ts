/**
 * Random but repeatable BPMN models that keep the rules of mermaid-js/mermaid#9252, with their
 * text in that spec's spelling. Every one of them should parse without a diagnostic.
 *
 * This file imports nothing, so it can be copied into another repository. MIT, see LICENSE.
 *
 * `text` is what a parser gets. `nodes`, `groups` and `edges` are what it should find, and what a
 * layout should draw. `processMap` is the same model in the spelling of
 * @okhp3/mermaid-diagram-bpmn, for a comparison of the two.
 *
 * Every process is finished: it has a start and an end, every step can be reached from a start and gets
 * to an end, and every gateway splits or joins. An event-based gateway leads to two or three events of its own.
 *
 * Left out: link, cancel and compensation events, and the contents of sub-processes.
 */

export type Role = 'start' | 'catch' | 'throw' | 'boundary' | 'end' | 'gateway' | 'activity' | 'artifact';

export interface RandomNode {
  id: string;
  role: Role;
  /** The words before the id, as in `start message` or `user task`. */
  words: string;
  label?: string;
  /** The innermost pool, lane or group around it. */
  parent?: string;
  /** The pool around it. */
  pool?: string;
  /** Boundary event: its activity. */
  host?: string;
}

export interface RandomGroup {
  id: string;
  role: 'pool' | 'lane' | 'group';
  label: string;
  parent?: string;
}

export interface RandomEdge {
  from: string;
  to: string;
  kind: 'flow' | 'message' | 'association';
  label?: string;
  /** Association with an arrowhead. */
  directed?: boolean;
}

export interface RandomBpmn {
  text: string;
  processMap: string;
  nodes: RandomNode[];
  groups: RandomGroup[];
  edges: RandomEdge[];
}

/** A small seeded generator (mulberry32), so a failing seed can be rerun. */
export function seeded(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LABEL_WORDS = ('review approve request order customer invoice payment shipment contract check validate notify '
  + 'escalate archive supplier compliance internationalization of the and for team').split(' ');

const WORDS: Record<Role, readonly string[]> = {
  start: ['start', 'start message', 'start timer', 'start conditional', 'start signal', 'start multiple', 'start parallel-multiple'],
  catch: ['intermediate message', 'intermediate timer', 'intermediate conditional', 'intermediate signal', 'intermediate multiple'],
  throw: ['throw message', 'throw escalation', 'throw signal', 'throw multiple'],
  boundary: ['boundary message', 'boundary timer', 'boundary error', 'boundary escalation', 'boundary conditional', 'boundary signal'],
  end: ['end', 'end message', 'end error', 'end escalation', 'end signal', 'end terminate', 'end multiple'],
  gateway: ['xor', 'and', 'or', 'complex', 'event-gateway'],
  activity: ['task', 'user task', 'service task', 'receive task', 'send task', 'manual task', 'script task', 'rule task', 'subprocess', 'call'],
  artifact: ['data', 'data-input', 'data-output', 'data-collection', 'data-store', 'note'],
};

/** More activities than anything else, as in a real process. */
const ROLES: readonly Role[] = ['activity', 'activity', 'activity', 'activity', 'gateway', 'gateway', 'catch', 'throw', 'end', 'artifact'];

const sends = (n: RandomNode) => (n.role === 'activity' ? n.words !== 'receive task' : /^(throw|end) (message|multiple)$/.test(n.words));
const receives = (n: RandomNode) => (n.role === 'activity' ? n.words !== 'send task' : /^(start|intermediate|boundary) (message|(parallel-)?multiple)$/.test(n.words));
const leaves = (n: RandomNode) => n.role !== 'end' && n.role !== 'artifact';
const enters = (n: RandomNode) => n.role !== 'start' && n.role !== 'boundary' && n.role !== 'artifact';
/** What an event-based gateway can wait for. */
const WAITS = ['intermediate message', 'intermediate timer', 'intermediate conditional', 'intermediate signal'];

export function randomBpmn(seed: number): RandomBpmn {
  const random = seeded(seed);
  const int = (n: number) => Math.floor(random() * n);
  const pick = <T,>(items: readonly T[]): T => items[int(items.length)];
  const label = (most: number) => Array.from({ length: 1 + int(most) }, () => pick(LABEL_WORDS)).join(' ');

  const nodes: RandomNode[] = [];
  const groups: RandomGroup[] = [];
  const edges: RandomEdge[] = [];
  /** The events after each event-based gateway. Nothing else leads to them. */
  const waits = new Map<string, RandomNode[]>();
  let count = 0;

  const element = (role: Role, parent?: string, pool?: string) => {
    const node: RandomNode = { id: `n${count++}`, role, words: pick(WORDS[role]), parent, pool };
    if (random() < 0.9) node.label = label(6);
    nodes.push(node);
    if (node.words === 'event-gateway') {
      const events = Array.from({ length: 2 + int(2) }, (): RandomNode => ({ id: `n${count++}`, role: 'catch', words: pick(WAITS), label: label(3), parent, pool }));
      nodes.push(...events);
      waits.set(node.id, events);
    }
    if (role !== 'activity') return;
    for (let riders = random() < 0.15 ? 1 + int(2) : 0; riders > 0; riders--) {
      nodes.push({ id: `n${count++}`, role: 'boundary', words: pick(WORDS.boundary), label: label(3), parent, pool, host: node.id });
    }
  };
  const fill = (most: number, parent?: string, pool?: string, least = 0) => {
    const total = least + int(most + 1 - least);
    if (!total) return;
    if (random() < 0.6) element('start', parent, pool);
    for (let i = 0; i < total; i++) element(pick(ROLES), parent, pool);
    if (random() >= 0.15) return;
    const group: RandomGroup = { id: `g${count++}`, role: 'group', label: label(3), parent };
    groups.push(group);
    for (let i = 1 + int(3); i > 0; i--) element(pick(ROLES), group.id, pool);
  };
  const lanes = (most: number, pool?: string) => {
    for (let l = 1 + int(most); l > 0; l--) {
      const lane: RandomGroup = { id: `l${count++}`, role: 'lane', label: label(3), parent: pool };
      groups.push(lane);
      fill(6, lane.id, pool);
    }
  };

  const shape = random();
  if (shape < 0.2) fill(14, undefined, undefined, 1);
  else if (shape < 0.35) lanes(4);
  else for (let p = 1 + int(4); p > 0; p--) {
    const pool: RandomGroup = { id: `p${count++}`, role: 'pool', label: label(3) };
    groups.push(pool);
    const inside = random();
    // The rest stay empty: a participant whose process is not shown.
    if (inside < 0.55) lanes(3, pool.id);
    else if (inside < 0.85) fill(8, pool.id, pool.id);
  }

  // A process has a start and an end. Without pools there is one process.
  const pools = groups.filter(group => group.role === 'pool');
  const processes = (pools.length ? pools.map(pool => pool.id) : [undefined]).filter(pool => nodes.some(node => node.pool === pool && node.role !== 'artifact'));
  for (const pool of processes) for (const role of ['start', 'end'] as const) {
    if (!nodes.some(node => node.pool === pool && node.role === role)) element(role, nodes.find(node => node.pool === pool && node.role !== 'artifact')!.parent, pool);
  }

  const place = new Map(nodes.map((node, i) => [node.id, i]));
  const owned = new Set([...waits.values()].flat());
  const met = new Set<string>();
  const connect = (from: string, to: string, kind: RandomEdge['kind'], more: Partial<RandomEdge> = {}) => {
    if (from === to || met.has(`${from} ${to}`)) return false;
    met.add(`${from} ${to}`);
    edges.push({ from, to, kind, ...more });
    return true;
  };
  for (const [from, events] of waits) for (const event of events) connect(from, event.id, 'flow');
  for (const from of nodes.filter(node => leaves(node) && !waits.has(node.id))) {
    const targets = nodes.filter(to => to.pool === from.pool && to.id !== from.id && to.id !== from.host && enters(to) && !owned.has(to));
    // Mostly forward, with some rework.
    const ahead = targets.filter(to => place.get(to.id)! > place.get(from.id)!);
    for (let i = from.role === 'gateway' ? 1 + int(3) : random() < 0.85 ? 1 : 0; i > 0; i--) {
      const choice = ahead.length && random() < 0.85 ? ahead.slice(0, 5) : targets;
      if (choice.length) connect(from.id, pick(choice).id, 'flow', from.role === 'gateway' && random() < 0.6 ? { label: label(2) } : {});
    }
  }
  // Finish what chance left open.
  const ways = (end: 'from' | 'to', id: string) => edges.filter(edge => edge.kind === 'flow' && edge[end] === id).length;
  for (const pool of processes) {
    const own = nodes.filter(node => node.pool === pool);
    const starts = own.filter(node => node.role === 'start');
    const ends = own.filter(node => node.role === 'end');
    // Every step after `first`, or before it. A boundary event follows its activity.
    const spread = (first: RandomNode[], next: 'from' | 'to') => {
      const found = new Set(first.map(node => node.id));
      for (const id of found) {
        for (const edge of edges) if (edge.kind === 'flow' && edge[next] === id) found.add(edge[next === 'from' ? 'to' : 'from']);
        if (next === 'from') for (const node of own) if (node.host === id) found.add(node.id);
      }
      return found;
    };
    for (const node of own) {
      if (enters(node) && !owned.has(node) && !spread(starts, 'from').has(node.id)) connect(pick(starts).id, node.id, 'flow');
      if (leaves(node) && !waits.has(node.id) && !spread(ends, 'to').has(node.id)) connect(node.id, pick(ends).id, 'flow');
    }
    for (const gateway of own.filter(node => node.role === 'gateway')) {
      if (ways('from', gateway.id) > 1 || ways('to', gateway.id) > 1) continue;
      if (ends.some(end => connect(gateway.id, end.id, 'flow'))) continue;
      const end: RandomNode = { id: `n${count++}`, role: 'end', words: 'end', label: label(2), parent: gateway.parent, pool };
      nodes.push(end);
      ends.push(end);
      connect(gateway.id, end.id, 'flow');
    }
  }
  if (pools.length > 1) for (let i = int(2 * pools.length + 1); i > 0; i--) {
    const [a, b] = [int(pools.length), int(pools.length - 1)];
    const [from, to] = [pools[a], pools[b < a ? b : b + 1]];
    const senders = nodes.filter(node => node.pool === from.id && sends(node));
    const takers = nodes.filter(node => node.pool === to.id && receives(node));
    connect(senders.length && random() < 0.85 ? pick(senders).id : from.id, takers.length && random() < 0.85 ? pick(takers).id : to.id, 'message');
  }
  const steps = nodes.filter(node => node.role !== 'artifact');
  for (const artifact of nodes.filter(node => node.role === 'artifact')) {
    const near = steps.filter(node => node.pool === artifact.pool);
    for (let i = near.length ? 1 + int(2) : 0; i > 0; i--) {
      const step = pick(near);
      // An arrow says where data goes: out of an input and into an output, out of an event that happens
      // and into one that is thrown, and never to a gateway.
      const reads = artifact.words !== 'data-output' && ['activity', 'throw', 'end'].includes(step.role);
      const writes = artifact.words !== 'data-input' && ['activity', 'start', 'catch', 'boundary'].includes(step.role);
      const directed = artifact.words !== 'note' && (reads || writes) && random() < 0.5;
      const read = directed && reads !== writes ? reads : random() < 0.5;
      connect(read ? artifact.id : step.id, read ? step.id : artifact.id, 'association', directed ? { directed } : {});
    }
  }
  return { ...write(nodes, groups, edges), nodes, groups, edges };
}

/** Both spellings of one model. */
function write(nodes: RandomNode[], groups: RandomGroup[], edges: RandomEdge[]): Pick<RandomBpmn, 'text' | 'processMap'> {
  const text = ['bpmn-beta LR'];
  const other = ['process-map LR'];
  const name = (item: { label?: string }) => (item.label ? ` "${item.label}"` : '');
  const inside = (parent: string | undefined, indent: string) => {
    for (const node of nodes) {
      if (node.parent !== parent || node.host) continue;
      text.push(`${indent}${node.words} ${node.id}${name(node)}`);
      other.push(`${indent}${keyword(node.words)} ${node.id}${name(node)}`);
      for (const rider of nodes) {
        if (rider.host !== node.id) continue;
        text.push(`${indent}  ${rider.words} ${rider.id}${name(rider)}`);
        other.push(`${indent}${keyword(rider.words)} ${rider.id}${name(rider)} on ${node.id}`);
      }
    }
    for (const group of groups) {
      if (group.parent !== parent) continue;
      text.push(`${indent}${group.role} ${group.id}${name(group)}`);
      other.push(`${indent}${group.role} ${group.id}${name(group)} {`);
      inside(group.id, `${indent}  `);
      other.push(`${indent}}`);
    }
  };
  // The other spelling has lanes only inside a pool, so lanes at the top level get one around them.
  const bare = groups.some(group => group.role === 'lane' && !group.parent);
  if (bare) other.push('pool all "All" {');
  inside(undefined, '  ');
  if (bare) other.push('}');
  for (const { from, to, kind, label, directed } of edges) {
    const line = directed ? '..>' : '...';
    text.push(`  ${from} ${kind === 'message' ? '-.->' : kind === 'association' ? line : label ? `-- ${label} -->` : '-->'} ${to}`);
    other.push(`${from} ${kind === 'message' ? '~~>' : kind === 'association' ? (directed ? '..>' : '---') : '-->'} ${to}${label ? `: "${label}"` : ''}`);
  }
  return { text: `${text.join('\n')}\n`, processMap: `${other.join('\n')}\n` };
}

/** `user task` is `task:user`, `start message` is `start:message`, `data-store` is `store`. */
function keyword(words: string): string {
  if (words === 'data-store') return 'store';
  if (words.endsWith(' task')) return `task:${words.slice(0, -5)}`;
  if (words.startsWith('data-')) return `data:${words.slice(5)}`;
  return words.replace(' ', ':');
}
