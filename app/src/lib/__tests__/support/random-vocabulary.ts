import { ACTIVITY_MARKERS, DATA_ROLES, EVENT_TRIGGERS, GLOBAL_TASK_TYPES, TASK_TYPES } from '../../bpmn-parser';
import { seeded } from './random-diagram';

/** Names that a converter can spoil: numbers, dates, YAML and Markdown signs, markup, quotes, other scripts. */
export const AWKWARD_NAMES = [
  '001', '-', '1.50', '2027-01-01', 'yes', 'null', '~', '- item', '# 12', 'key: value', '[a, b]', '{x}', '*bold*', '`code`', '| cell |',
  '100%', 'A & B', 'x < 10', "it isn't", 'a --> b', 'pool p {', 'to end', 'loop', '%% no comment', 'C:\\new\\table', '$1 and $&',
  'Größe prüfen', '确认订单', 'Zażółć', '🚚 Ship', 'one<br/>two', '#35; 5', '=1+1', 'Check  twice',
];
const PLAIN_NAMES = ['Check the order', 'Ship goods', 'Approve', 'Ask the customer', 'Send invoice', 'Stock is low'];
const GATEWAYS = ['xor', 'and', 'or', 'event-gateway', 'complex'];

/**
 * A readable diagram made of everything the language has: each keyword, type, trigger and marker,
 * lanes in pools and sub-processes, groups, links, views, trace comments and names that are easy to spoil.
 *
 * `randomDiagram` is for the layout. This one is for whatever turns a diagram into something else, so much
 * of it is bad BPMN, but no line is an error.
 */
export function randomVocabulary(seed: number): string {
  const random = seeded(seed + 3e6);
  const int = (n: number) => Math.floor(random() * n);
  const pick = <T,>(items: readonly T[]): T => items[int(items.length)];
  const chance = (share: number) => random() < share;
  const name = () => pick(chance(0.5) ? AWKWARD_NAMES : PLAIN_NAMES);
  /** `always` is for what a reader could not tell apart without a name. */
  const label = (always = false) => (always || chance(0.85) ? ` "${name()}"` : '');
  const triggers = (position: 'start' | 'intermediate' | 'throw' | 'boundary' | 'end') =>
    Object.entries(EVENT_TRIGGERS).filter(([, places]) => (places as readonly string[]).includes(position)).map(([trigger]) => trigger);

  // Every third diagram is mostly groups, which share their space with notes and data from outside.
  const groupShare = seed % 3 === 2 ? 0.7 : 0.2;
  const artifactShare = seed % 3 === 2 ? 0.3 : 0;
  const lines: string[] = ['process-map'];
  if (chance(0.5)) lines.push(chance(0.5) ? `title ${pick(PLAIN_NAMES)}` : `title "${pick(['--> x', ': Orders', ...AWKWARD_NAMES])}"`);
  if (chance(0.3)) lines.push(`accTitle: ${pick(PLAIN_NAMES)} now`);
  if (chance(0.5)) lines.push(pick(['accDescr: What happens to an order', 'accDescr {\n  Two lines -> with an arrow,\n  pool shop and all.\n}']));

  const steps: string[] = [];
  const all: string[] = [];
  const blocks: string[] = [];
  let count = 0;
  const next = (prefix: string) => `${prefix}${++count}`;

  /** Flows inside one scope. Messages go between pools, at the end of the text. */
  const connect = (own: string[], loose: string[], pad: string) => {
    for (let i = own.length; i > 0 && own.length > 1; i--) {
      const [from, to] = [pick(own), pick(own)];
      lines.push(`${pad}${from} ${pick(['-->', '-->', '==>'])} ${to}${chance(0.4) ? `: "${name()}"` : ''}`);
    }
    for (const id of loose) {
      if (!own.length || chance(0.15)) continue;
      const [a, b] = chance(0.5) ? [id, pick(own)] : [pick(own), id];
      lines.push(`${pad}${a} ${pick(['---', '..>'])} ${b}${chance(0.15) ? `: "${name()}"` : ''}`);
    }
  };

  const element = (pad: string, level: number, own: string[], loose: string[]) => {
    const kind = chance(artifactShare) ? 'artifact' : pick(['event', 'event', 'task', 'task', 'task', 'block', 'block', 'gateway', 'artifact']);
    if (chance(0.15)) lines.push(`${pad}%% pns:${next('trace-')}`);
    if (kind === 'artifact') {
      const id = next('d');
      lines.push(`${pad}${pick(['note', 'store', 'data', ...DATA_ROLES.map(role => `data:${role}`)])} ${id}${label(true)}`);
      loose.push(id);
      all.push(id);
      return;
    }
    const id = next(pick(['n', 'step-', 'Z_']));
    own.push(id);
    steps.push(id);
    all.push(id);
    if (kind === 'gateway') return void lines.push(`${pad}${pick(GATEWAYS)} ${id}${label()}`);
    if (kind === 'event') {
      const position = pick(['start', 'intermediate', 'throw', 'end'] as const);
      const trigger = chance(0.7) ? `:${pick(triggers(position))}` : '';
      return void lines.push(`${pad}${position}${trigger} ${id}${label()}`);
    }
    const marker = chance(0.3) ? ` ${pick(ACTIVITY_MARKERS)}` : '';
    if (kind === 'task') lines.push(`${pad}task${chance(0.7) ? `:${pick(TASK_TYPES)}` : ''} ${id}${label(true)}${marker}`);
    else if (chance(0.25)) lines.push(`${pad}call:${pick(GLOBAL_TASK_TYPES)} ${id}${label(true)}${marker}`);
    else {
      const word = pick(['subprocess', 'call']);
      const open = level < 2 && chance(0.6);
      lines.push(`${pad}${word} ${id}${label(true)}${marker}${open ? ' {' : ''}`);
      if (open) {
        blocks.push(id);
        scope(`${pad}  `, level + 1, true);
        lines.push(`${pad}}`);
      }
    }
    if (chance(0.25)) {
      const rider = next('b');
      // Cancel belongs on a sub-process, and three triggers always stop the activity.
      const trigger = pick(triggers('boundary').filter(each => each !== 'cancel' || lines[lines.length - 1].includes('subprocess')));
      const goesOn = !['error', 'cancel', 'compensation'].includes(trigger) && chance(0.4) ? ' non-interrupting' : '';
      lines.push(`${pad}boundary:${trigger} ${rider}${label()} on ${id}${goesOn}`);
      own.push(rider);
      steps.push(rider);
      all.push(rider);
    }
  };

  const elements = (pad: string, level: number, own: string[], loose: string[]) => {
    for (let more = 2; more > 0 && chance(groupShare); more--) {
      lines.push(`${pad}group ${next('g')}${label(true)} {`);
      for (let i = 1 + int(2); i > 0; i--) element(`${pad}  `, level, own, loose);
      lines.push(`${pad}}`);
    }
    for (let i = 1 + int(3); i > 0; i--) element(pad, level, own, loose);
  };

  function scope(pad: string, level: number, mayHaveLanes: boolean) {
    const own: string[] = [];
    const loose: string[] = [];
    if (mayHaveLanes && chance(0.5)) {
      for (let i = 1 + int(2); i > 0; i--) {
        lines.push(`${pad}lane ${next('l')}${label(true)} {`);
        elements(`${pad}  `, level, own, loose);
        lines.push(`${pad}}`);
      }
      if (chance(0.3)) element(pad, level, own, loose);
    } else elements(pad, level, own, loose);
    connect(own, loose, pad);
  }

  const pools: string[][] = [];
  for (let p = int(4); p > 0; p--) {
    const id = next('p');
    const before = all.length;
    if (pools.length && chance(0.25)) lines.push(`pool ${id}${label(true)}`);
    else {
      lines.push(`pool ${id}${label(true)} {`);
      scope('  ', 0, true);
      lines.push('}');
    }
    pools.push([id, ...all.slice(before).filter(each => steps.includes(each))]);
  }
  if (!pools.length || chance(0.15)) scope('', 0, false);
  for (let i = pools.length > 1 ? 1 + int(4) : 0; i > 0; i--) {
    const from = int(pools.length);
    const to = (from + 1 + int(pools.length - 1)) % pools.length;
    lines.push(`${pick(pools[from])} ~~> ${pick(pools[to])}${chance(0.6) ? `: "${name()}"` : ''}`);
  }
  for (const id of steps) if (chance(0.08)) lines.push(`click ${id} href "${pick(['https://example.com/a?b=1&c=2', 'docs/page.md#a1', 'mailto:a@example.com'])}"${chance(0.5) ? ' "Why this step"' : ''}`);
  for (const id of blocks) if (chance(0.3)) lines.push(`${id}@{ view: ${pick(['collapsed', 'expanded'])} }`);
  return lines.join('\n') + '\n';
}

