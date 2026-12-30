/**
 * Random but repeatable process-map sources, for tests that state what must hold
 * for every diagram rather than what one diagram looks like.
 */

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

const WORDS = ('review approve request order customer invoice payment shipment contract check validate notify escalate '
  + 'archive supplier compliance internationalization of the and for team').split(' ');
const KINDS = ['task', 'task:user', 'task:service', 'task:rule', 'xor', 'and', 'or', 'intermediate:timer', 'subprocess', 'call', 'call:user', 'end', 'end:error', 'event-gateway'];
const MARKERS = ['loop', 'parallel', 'sequential', 'compensation', 'parallel compensation'];

/**
 * One diagram with up to three pools, lanes, groups, expanded sub-processes,
 * boundary events, artifacts, and flows between arbitrary elements. Many are bad
 * BPMN on purpose: loops, self loops, duplicates and flows into start events all
 * have to be drawn without losing anything.
 */
export function randomDiagram(seed: number): string {
  const random = seeded(seed);
  const int = (n: number) => Math.floor(random() * n);
  const pick = <T,>(items: readonly T[]): T => items[int(items.length)];
  const label = () => Array.from({ length: 1 + int(8) }, () => pick(WORDS)).join(' ');
  const lines = ['process-map'];
  const all: { id: string; pool: number }[] = [];
  /** Elements inside expanded sub-processes, which only messages and associations reach from outside. */
  const nested: typeof all = [];
  let count = 0;

  const element = (pool: number, first: boolean, indent: string) => {
    const kind = first && random() < 0.8 ? 'start' : pick(KINDS);
    const id = `n${count++}`;
    const activity = /^(task|subprocess|call)/.test(kind);
    const name = `${random() < 0.9 ? ` "${label()}"` : ''}${activity && random() < 0.25 ? ` ${pick(MARKERS)}` : ''}`;
    if ((kind === 'subprocess' || kind === 'call') && random() < 0.5) {
      const inner = Array.from({ length: 1 + int(5) }, (_, i) => `${id}_${i}`);
      lines.push(`${indent}${kind} ${id}${name} {`);
      for (const child of inner) lines.push(`${indent}  ${pick(['task', 'xor', 'task:user'])} ${child} "${label()}"`);
      nested.push(...inner.map(child => ({ id: child, pool })));
      for (const _ of inner) {
        if (random() < 0.9) lines.push(`${indent}  ${pick(inner)} --> ${pick(inner)}${random() < 0.4 ? `: "${pick(WORDS)}"` : ''}`);
      }
      lines.push(`${indent}}`);
    } else lines.push(`${indent}${kind}${` ${id}`}${name}`);
    all.push({ id, pool });
    for (let riders = activity && random() < 0.15 ? 1 + int(3) : 0; riders > 0; riders--) {
      const rider = `n${count++}`;
      lines.push(`${indent}boundary:${pick(['timer', 'error', 'message'])} ${rider} "${label()}" on ${id}`);
      all.push({ id: rider, pool });
    }
    if (random() < 0.12) {
      const artifact = `n${count++}`;
      const partner = nested.length && random() < 0.3 ? nested[nested.length - 1].id : id;
      lines.push(`${indent}${pick(['note', 'data', 'store'])} ${artifact} "${label()}"`, `${indent}${artifact} ${pick(['---', '..>'])} ${partner}`);
    }
  };
  const elements = (pool: number, total: number, indent: string) => {
    let rest = total;
    if (total > 2 && random() < 0.25) {
      const inside = 1 + int(total - 1);
      lines.push(`${indent}group g${count++} "${label().slice(0, 24)}" {`);
      for (let i = 0; i < inside; i++) element(pool, i === 0, `${indent}  `);
      lines.push(`${indent}}`);
      rest -= inside;
    }
    for (let i = 0; i < rest; i++) element(pool, i === 0, indent);
  };

  const loose: string[] = [];
  const pools = random() < 0.6 ? 1 + int(3) : 0;
  if (!pools) elements(-1, 1 + int(18), '');
  for (let p = 0; p < pools; p++) {
    lines.push(`pool p${p} "${label()}" {`);
    if (random() >= 0.1) {
      const lanes = int(4);
      if (!lanes) elements(p, 1 + int(9), '  ');
      for (let l = 0; l < lanes; l++) {
        lines.push(`  lane l${p}_${l} "${label()}" {`);
        elements(p, int(7), '    ');
        lines.push('  }');
      }
      if (random() < 0.2) elements(p, 1, '  ');
      // Data outside the lanes, and a note outside the pool, belong to what they are connected to.
      const own = all.filter(({ pool }) => pool === p);
      if (own.length && random() < 0.2) lines.push(`  data d${p} "${label()}"`, `  ${pick(own).id} ..> d${p}`);
      if (own.length && random() < 0.2) loose.push(`note r${p} "${label()}"`, `r${p} --- ${pick(own).id}`);
    }
    lines.push('}');
  }
  lines.push(...loose);
  if (pools && random() < 0.2) elements(-1, 1 + int(3), '');

  const flows = all.length * (0.8 + random());
  for (let i = 0; i < flows && all.length; i++) {
    const a = pick(all);
    const b = pick(all);
    const [from, to] = random() < 0.75 && all.indexOf(a) > all.indexOf(b) ? [b, a] : [a, b];
    const operator = from.pool !== to.pool && random() < 0.8 ? '~~>' : pick(['-->', '-->', '==>']);
    lines.push(`${from.id} ${operator} ${to.id}${random() < 0.35 ? `: "${label().slice(0, 30)}"` : ''}`);
  }
  if (pools > 1 && random() < 0.3) lines.push(`p0 ~~> p${pools - 1}${random() < 0.5 ? ': "between pools"' : ''}`);
  if (pools > 1 && all.length && random() < 0.3) lines.push(`${pick(all).id} ~~> p${int(pools)}: "msg"`);
  if (pools > 1) for (const { id, pool } of nested) {
    if (random() >= 0.3) continue;
    const others = [...all, ...nested].filter(other => other.pool !== pool);
    const other = others.length && random() < 0.8 ? pick(others).id : `p${(pool + 1) % pools}`;
    lines.push(`${random() < 0.5 ? `${id} ~~> ${other}` : `${other} ~~> ${id}`}${random() < 0.5 ? `: "${pick(WORDS)}"` : ''}`);
  }
  return lines.join('\n');
}

/**
 * A process in several levels: sub-processes in sub-processes, many of them with lanes
 * of their own, and some folded by the text. Flows stay inside their level, and messages and
 * associations reach into it.
 */
export function randomLevels(seed: number): string {
  const random = seeded(seed + 2e6);
  const int = (n: number) => Math.floor(random() * n);
  const pick = <T,>(items: readonly T[]): T => items[int(items.length)];
  const label = () => Array.from({ length: 1 + int(5) }, () => pick(WORDS)).join(' ');
  const lines = ['process-map', 'title Levels', 'accDescr: All of it'];
  const all: string[] = [];
  const blocks: string[] = [];
  let count = 0;

  const scope = (level: number, indent: string) => {
    const own: string[] = [];
    const element = (pad: string) => {
      const id = `n${count++}`;
      own.push(id);
      if (level < 4 && random() < (level ? 0.3 : 0.6)) {
        blocks.push(id);
        lines.push(`${pad}${pick(['subprocess', 'subprocess', 'call'])} ${id} "${label()}"${random() < 0.15 ? ' loop' : ''} {`);
        scope(level + 1, `${pad}  `);
        lines.push(`${pad}}`);
      } else lines.push(`${pad}${pick(['task', 'task:user', 'task:service', 'xor', 'end', 'intermediate:timer', 'subprocess'])} ${id} "${label()}"`);
      all.push(id);
      if (/^\s*(task|subprocess|call|\})/.test(lines[lines.length - 1]) && random() < 0.12) {
        const rider = `n${count++}`;
        lines.push(`${pad}boundary:timer ${rider} "${label()}" on ${id}`);
        own.push(rider);
      }
      if (random() < 0.08) lines.push(`${pad}note r${count} "${label()}"`, `${pad}r${count++} --- ${id}`);
    };
    const lanes = random() < 0.5 ? 1 + int(3) : 0;
    if (level && lanes) {
      // Ids of lanes only have to differ inside one sub-process.
      for (let l = 0; l < lanes; l++) {
        lines.push(`${indent}lane l${l} "${label()}" {`);
        for (let i = int(4); i >= 0; i--) if (i || random() < 0.8) element(`${indent}  `);
        lines.push(`${indent}}`);
      }
      if (random() < 0.2) element(indent);
    } else {
      const group = random() < 0.15;
      if (group) lines.push(`${indent}group g${count++} "${label()}" {`);
      for (let i = 1 + int(4); i > 0; i--) element(group ? `${indent}  ` : indent);
      if (group) lines.push(`${indent}}`);
    }
    for (let i = own.length * (0.6 + random()); i > 0 && own.length > 1; i--) {
      const [a, b] = [int(own.length), int(own.length)];
      lines.push(`${indent}${own[random() < 0.8 ? Math.min(a, b) : a]} --> ${own[random() < 0.8 ? Math.max(a, b) : b]}${random() < 0.2 ? `: "${pick(WORDS)}"` : ''}`);
    }
  };
  const pool = random() < 0.4;
  if (pool) lines.push('pool p "Company" {');
  scope(0, pool ? '  ' : '');
  if (pool) {
    lines.push('}', 'pool q "Customer"');
    for (const id of all) if (random() < 0.12) lines.push(random() < 0.5 ? `${id} ~~> q: "${pick(WORDS)}"` : `q ~~> ${id}`);
  }
  if (random() < 0.4) lines.push('note far "Applies here"', ...all.filter(() => random() < 0.1).map(id => `far --- ${id}`));
  for (const id of blocks) if (random() < 0.3) lines.push(`${id}@{ view: ${pick(['collapsed', 'collapsed', 'expanded'])} }`);
  return lines.join('\n');
}

const NOTES = ['order', 'invoice', 'payment advice', 'question', 'answer', 'delivery note and packing list', 'ok', 'availability?'];

/** Two to four participants, some of them empty pools, that send each other named messages, mostly with a reply. */
export function randomConversation(seed: number): string {
  const random = seeded(seed + 1e6);
  const int = (n: number) => Math.floor(random() * n);
  const lines = ['process-map'];
  const ends = Array.from({ length: 2 + int(3) }, (_, p) => {
    if (p && random() < 0.3) { lines.push(`pool p${p} "Pool ${p}"`); return [`p${p}`]; }
    const tasks = Array.from({ length: 1 + int(4) }, (_, t) => `t${p}x${t}`);
    lines.push(`pool p${p} "Pool ${p}" {`, `  start s${p}`, ...tasks.map((id, t) => `  task ${id} "Step ${t}"`), `  end e${p}`, `  s${p} --> ${tasks.join(' --> ')} --> e${p}`, '}');
    return tasks;
  });
  const met = new Set<string>();
  for (let m = 1 + int(4); m > 0; m--) {
    const a = int(ends.length);
    const b = (a + 1 + int(ends.length - 1)) % ends.length;
    const [from, to] = [ends[a][int(ends[a].length)], ends[b][int(ends[b].length)]];
    if (met.has(`${from} ${to}`)) continue;
    met.add(`${from} ${to}`).add(`${to} ${from}`);
    const send = (x: string, y: string) => lines.push(`${x} ~~> ${y}: "${NOTES[int(NOTES.length)]}"`);
    send(from, to);
    if (random() < 0.7) send(to, from);
    if (random() < 0.2) send(from, to);
  }
  return lines.join('\n');
}
