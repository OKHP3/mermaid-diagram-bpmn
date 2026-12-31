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
 * Left out, because they need more than two ends that fit: link events, cancel, compensation, and
 * the contents of sub-processes.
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
/** An event-based gateway waits, so what follows it is an event that waits or a task that receives. */
const follows = (from: RandomNode, to: RandomNode) => from.words !== 'event-gateway' || to.role === 'catch' || to.words === 'receive task';

export function randomBpmn(seed: number): RandomBpmn {
  const random = seeded(seed);
  const int = (n: number) => Math.floor(random() * n);
  const pick = <T,>(items: readonly T[]): T => items[int(items.length)];
  const label = (most: number) => Array.from({ length: 1 + int(most) }, () => pick(LABEL_WORDS)).join(' ');

  const nodes: RandomNode[] = [];
  const groups: RandomGroup[] = [];
  const edges: RandomEdge[] = [];
  let count = 0;

  const element = (role: Role, parent?: string, pool?: string) => {
    const node: RandomNode = { id: `n${count++}`, role, words: pick(WORDS[role]), parent, pool };
    if (random() < 0.9) node.label = label(6);
    nodes.push(node);
    if (role !== 'activity') return;
    for (let riders = random() < 0.15 ? 1 + int(2) : 0; riders > 0; riders--) {
      nodes.push({ id: `n${count++}`, role: 'boundary', words: pick(WORDS.boundary), label: label(3), parent, pool, host: node.id });
    }
  };
  const fill = (most: number, parent?: string, pool?: string) => {
    const total = int(most + 1);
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
  if (shape < 0.2) fill(14);
  else if (shape < 0.35) lanes(4);
  else for (let p = 1 + int(4); p > 0; p--) {
    const pool: RandomGroup = { id: `p${count++}`, role: 'pool', label: label(3) };
    groups.push(pool);
    const inside = random();
    // The rest stay empty: a participant whose process is not shown.
    if (inside < 0.55) lanes(3, pool.id);
    else if (inside < 0.85) fill(8, pool.id, pool.id);
  }

  const place = new Map(nodes.map((node, i) => [node.id, i]));
  const met = new Set<string>();
  const connect = (from: string, to: string, kind: RandomEdge['kind'], more: Partial<RandomEdge> = {}) => {
    if (from === to || met.has(`${from} ${to}`)) return;
    met.add(`${from} ${to}`);
    edges.push({ from, to, kind, ...more });
  };
  for (const from of nodes.filter(leaves)) {
    const targets = nodes.filter(to => to.pool === from.pool && to.id !== from.id && to.id !== from.host && enters(to) && follows(from, to));
    // Mostly forward, with some rework.
    const ahead = targets.filter(to => place.get(to.id)! > place.get(from.id)!);
    for (let i = from.role === 'gateway' ? 1 + int(3) : random() < 0.85 ? 1 : 0; i > 0; i--) {
      const choice = ahead.length && random() < 0.85 ? ahead.slice(0, 5) : targets;
      if (choice.length) connect(from.id, pick(choice).id, 'flow', from.role === 'gateway' && random() < 0.6 ? { label: label(2) } : {});
    }
  }
  const pools = groups.filter(group => group.role === 'pool');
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
      const [from, to] = random() < 0.5 ? [artifact.id, pick(near).id] : [pick(near).id, artifact.id];
      connect(from, to, 'association', artifact.words !== 'note' && random() < 0.5 ? { directed: true } : {});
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
