/**
 * Boxes and arrows as numbered steps. Flowcharts and state diagrams both end here, and so can any
 * other type whose model is a graph. Every word that is not a label of the author's is written in
 * this file or in the writer of the type.
 */
import type { Inside, Step, StepPart, StepsOptions, WrittenSteps } from './types.ts';
import { before, below, capital, closed, joined, listed, say, sentence } from './words.ts';

export interface Box {
  id: string;
  /** Plain words, or empty for a box without a name. */
  label: string;
  parent?: string;
  /**
   * `decision`: one way out is taken. `bar`: it waits for all ways in, and takes all ways out.
   * `start` and `end` need no line when they have no name.
   */
  kind?: 'decision' | 'bar' | 'start' | 'end';
  group?: boolean;
  /** A group that is drawn closed. */
  folded?: boolean;
  /** A lane: its name heads the steps in it, whatever their order. */
  lane?: boolean;
  /** A group that goes on at the same time as the ones beside it, so its end is not the end of what holds it. */
  part?: boolean;
  /** What its shape says, such as "database". */
  shape?: string;
  /** Sentences that belong to it, such as a note. */
  extra?: string[];
  link?: { href: string; title?: string };
}

export interface Arrow {
  from: string;
  to: string;
  label: string;
  /** `line` has no head, and `both` has one at each end. */
  kind: 'to' | 'both' | 'line';
  /** What the line itself says, such as "dotted line" where others are solid. */
  mark?: string;
  /** For a head that is no arrow: "a cross". */
  head?: string;
}

export interface GraphOptions extends StepsOptions {
  /** The boxes are states: one way out is taken, when its label happens, and the drawing marks each end. */
  states?: boolean;
}

export const HOW_TO_READ = 'Read from top to bottom. When a step doesn’t say where to go, go on to the next one.';

/** A list for each key. */
const push = <K, V>(map: Map<K, V[]>, key: K, value: V) => { const at = map.get(key); if (at) at.push(value); else map.set(key, [value]); };

/** The boxes that a loop ties together have the same number. Without recursion, since a chain can be long. */
function loops(ids: string[], next: (id: string) => string[]): Map<string, number> {
  const found = new Map<string, number>();
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const open: string[] = [];
  let count = 0;
  for (const root of ids) {
    if (index.has(root)) continue;
    const stack = [{ id: root, at: 0 }];
    while (stack.length) {
      const top = stack[stack.length - 1];
      const { id } = top;
      if (top.at === 0) { index.set(id, index.size); low.set(id, index.get(id)!); open.push(id); }
      const to = next(id)[top.at++];
      if (to !== undefined) {
        if (!index.has(to)) stack.push({ id: to, at: 0 });
        else if (!found.has(to)) low.set(id, Math.min(low.get(id)!, index.get(to)!));
        continue;
      }
      stack.pop();
      const above = stack.at(-1)?.id;
      if (above !== undefined) low.set(above, Math.min(low.get(above)!, low.get(id)!));
      if (low.get(id) !== index.get(id)) continue;
      for (let member = open.pop(); member !== undefined; member = open.pop()) { found.set(member, count); if (member === id) break; }
      count++;
    }
  }
  return found;
}

export function writeGraph(boxes: Box[], arrows: Arrow[], options: GraphOptions = {}, inside: ReadonlyMap<string, Inside> = new Map()): Pick<WrittenSteps, 'steps' | 'notes' | 'about'> {
  const all = new Map(boxes.map(box => [box.id, box]));

  // ── What holds what. Groups can be written inside each other in a circle, and then the last one stands alone ──
  const holders = new Map<string, string[]>();
  const above = (id: string): string[] => {
    const known = holders.get(id);
    if (known) return known;
    const trail: string[] = [];
    let at: string | undefined = id;
    while (at !== undefined && !holders.has(at) && !trail.includes(at)) { trail.push(at); const parent: string | undefined = all.get(at)?.parent; at = parent !== undefined && all.has(parent) ? parent : undefined; }
    let chain = at !== undefined && holders.has(at) ? [at, ...holders.get(at)!] : [];
    for (const one of trail.reverse()) { holders.set(one, chain); chain = [one, ...chain]; }
    return holders.get(id)!;
  };

  // ── What is shown: closed groups stand for all that is in them ──────────────
  const closedGroup = (id: string) => {
    const box = all.get(id)!;
    return !!box.group && (!!box.folded || (!box.lane && above(id).filter(up => !all.get(up)!.lane).length >= (options.depth ?? Infinity)));
  };
  const hiddenIn = new Map(boxes.filter(box => box.group && closedGroup(box.id)).map(box => [box.id, 0]));
  const shownAs = (id: string): string => above(id).findLast(up => hiddenIn.has(up)) ?? id;
  const nameless = (box: Box) => !box.label && !box.link && !box.extra?.length;
  for (const box of boxes) {
    const at = shownAs(box.id);
    if (at !== box.id && !box.group && !((box.kind === 'start' || box.kind === 'end') && nameless(box))) hiddenIn.set(at, hiddenIn.get(at)! + 1);
  }
  const nodes = new Map([...all].filter(([id]) => shownAs(id) === id));

  const outs = new Map<string, Arrow[]>();
  const ins = new Map<string, Arrow[]>();
  for (const arrow of arrows) {
    if (!all.has(arrow.from) || !all.has(arrow.to)) continue;
    const [from, to] = [shownAs(arrow.from), shownAs(arrow.to)];
    if (from === to && arrow.from !== arrow.to) continue;
    push(outs, from, { ...arrow, from, to });
    push(ins, to, { ...arrow, from, to });
  }
  const out = (id: string) => outs.get(id) ?? [];
  const into = (id: string) => ins.get(id) ?? [];
  // A line without a head leads nowhere, so it orders the steps only where nothing else does.
  const lines = arrows.every(arrow => arrow.kind === 'line');
  const leads = new Map([...nodes.keys()].map(id => [id, out(id).filter(arrow => lines || arrow.kind !== 'line').map(arrow => arrow.to)]));

  // ── Groups: a step with steps in it, or a heading ───────────────────────────
  const tied = loops([...nodes.keys()], id => leads.get(id)!);
  /**
   * Work that leaves a group and comes back into it further on can't be told as one step with
   * steps in it: the list would jump back and forth. Such a group is a heading, like a lane.
   * Coming back in a loop is no reason, since the reader does go back then.
   */
  const interleaved = (group: string): boolean => {
    const within = (id: string) => id === group || above(id).includes(group);
    const members = [...nodes.keys()].filter(within);
    // From where the work leaves, everything outside that it can reach, and where that comes back in.
    const from = new Map<string, Set<number>>();
    const queue: [string, number][] = [];
    const visit = (id: string, left: number) => { const seen = from.get(id) ?? new Set(); if (!seen.has(left)) { from.set(id, seen.add(left)); queue.push([id, left]); } };
    for (const id of members) for (const to of leads.get(id)!) if (!within(to)) visit(to, tied.get(id)!);
    for (let at = queue.pop(); at; at = queue.pop()) {
      const [id, left] = at;
      for (const to of leads.get(id)!) {
        if (!within(to)) visit(to, left);
        else if (tied.get(to) !== left) return true;
      }
    }
    return false;
  };
  const heading = new Set<string>();
  const groups = [...nodes].filter(([id, box]) => box.group && !hiddenIn.has(id));
  for (const [id, box] of groups) if (box.lane || (!options.states && interleaved(id))) heading.add(id);
  // One heading makes headings of the groups beside it, so that all of them read alike.
  const beside = new Set([...heading].map(id => above(id)[0]));
  for (const [id] of groups) if (beside.has(above(id)[0]) && !into(id).length && !out(id).length) heading.add(id);
  const isOpen = (id: string) => !!nodes.get(id)?.group && !hiddenIn.has(id) && !heading.has(id);
  const homes = new Map([...nodes.keys()].map(id => [id, above(id).find(up => !heading.has(up))]));
  const home = (id: string) => homes.get(id);
  const roleOf = (id: string): string | undefined => {
    const names: string[] = [];
    for (const up of above(id)) { if (!heading.has(up)) break; names.unshift(all.get(up)!.label || up); }
    return names.length ? names.join(', ') : undefined;
  };

  // ── Order: along the arrows, the first way out told first ───────────────────
  const kids = new Map<string | undefined, string[]>();
  for (const id of nodes.keys()) if (!heading.has(id)) push(kids, home(id), id);
  /** A heading has no line of its own, so an arrow to it leads to the first box in it. */
  const stands = (id: string): string | undefined => (heading.has(id) ? [...nodes.keys()].find(other => !heading.has(other) && above(other).includes(id)) : id);
  const nextIn = new Map<string | undefined, Map<string, Set<string>>>([...kids].map(([level, ids]) => [level, new Map(ids.map(id => [id, new Set<string>()]))]));
  for (const id of nodes.keys()) for (const target of leads.get(id)!) {
    const [from, to] = [stands(id), stands(target)];
    if (from === undefined || to === undefined || from === to) continue;
    // The deepest level that holds both, and there the box or the group of each.
    const paths = [from, to].map(end => { const path = [end]; for (let at = home(end); at !== undefined; at = home(at)) path.unshift(at); return path; });
    let i = 0;
    while (paths[0][i] === paths[1][i]) i++;
    const [a, b] = [paths[0][i], paths[1][i]];
    if (a !== undefined && b !== undefined) nextIn.get(home(a))!.get(a)!.add(b);
  }
  const inOrder = (level: string | undefined): string[] => {
    const here = kids.get(level) ?? [];
    const next = new Map([...nextIn.get(level) ?? []].map(([id, to]) => [id, [...to]]));
    const loop = loops(here, id => next.get(id)!);
    const entered = new Set(here.flatMap(id => next.get(id)!.filter(to => loop.get(to) !== loop.get(id)).map(to => loop.get(to))));
    // Every box can be reached from one of these: the starts, and the first box of whatever nothing leads to.
    const seeds = here.filter(id => nodes.get(id)!.kind === 'start');
    for (const id of here) if (!entered.has(loop.get(id))) { entered.add(loop.get(id)); if (!seeds.includes(id)) seeds.push(id); }
    const seen = new Set<string>();
    const after: string[] = [];
    // Depth first with a stack of its own, since a long chain would overflow the call stack.
    for (const seed of seeds.reverse()) {
      if (seen.has(seed)) continue;
      seen.add(seed);
      const stack = [{ id: seed, rest: [...next.get(seed)!] }];
      while (stack.length) {
        const at = stack[stack.length - 1];
        const to = at.rest.pop();
        if (to === undefined) { after.push(at.id); stack.pop(); }
        else if (!seen.has(to)) { seen.add(to); stack.push({ id: to, rest: [...next.get(to)!] }); }
      }
    }
    return after.reverse();
  };

  // ── Boxes that need no line: starts and ends without a name ─────────────────
  const over = new Set([...nodes].filter(([id, box]) => box.kind === 'end' && nameless(box) && !out(id).length && into(id).length).map(([id]) => id));
  const lists = new Map<string | undefined, string[]>();
  for (const level of kids.keys()) {
    const list = inOrder(level).filter(id => !over.has(id));
    const [first, second] = list;
    const [only, more] = first === undefined ? [] : out(first);
    const needless = first !== undefined && nodes.get(first)!.kind === 'start' && nameless(nodes.get(first)!) && !into(first).length
      && only && !more && !only.label && only.kind === 'to' && !only.head && only.to === second
      && !list.some(id => id !== first && nodes.get(id)!.kind === 'start');
    lists.set(level, needless ? list.slice(1) : list);
  }
  const numbers = new Map<string, string>();
  const reading: string[] = [];
  const number = (level: string | undefined, prefix: string) => (lists.get(level) ?? []).forEach((id, i) => {
    numbers.set(id, `${prefix}${i + 1}`);
    reading.push(id);
    if (isOpen(id)) number(id, `${prefix}${i + 1}.`);
  });
  number(undefined, '');
  const places = new Map(reading.map((id, i) => [id, i]));
  /** Whether its own steps come between this line and the next one of its level. */
  const holds = (id: string) => (isOpen(id) && !!lists.get(id)?.length) || !!(inside.get(id) as WrittenSteps | undefined)?.steps?.length;

  // ── Sentences ───────────────────────────────────────────────────────────────
  const step = (id: string): StepPart[] => {
    if (numbers.has(id)) return [{ text: `step ${numbers.get(id)}`, id }];
    const first = heading.has(id) ? reading.find(other => above(other).includes(id)) : undefined;
    const name = all.get(id)!.label || 'the end';
    return first === undefined ? [name] : say`${name}, which starts at ${step(first)}`;
  };
  /** The arrows of a group that lead out of it. */
  const onwards = (id: string) => out(id).filter(arrow => !above(arrow.to).includes(id));
  /** What an arrow means that leads to no other box: the drawing marks an end, or there is just nothing more. */
  const ended = (id: string, drawn: boolean): StepPart[] => {
    if (options.states && !drawn) return ['nothing leads on from here'];
    const holder = above(id).find(up => nodes.get(up)?.part || (isOpen(up) && onwards(up).length));
    if (holder === undefined) return [options.nested ? 'the path in here ends' : 'this path ends here'];
    if (nodes.get(holder)!.part) return ['this part ends here'];
    const [only, more] = onwards(holder);
    const on = !more && !note(only) && plainWay(only) && numbers.has(only.to) ? say`: go to ${step(only.to)}` : [];
    return [...say`${step(holder)} is done`, ...on];
  };
  const note = (arrow: Arrow) => [arrow.label, arrow.mark].filter(Boolean).join(', ');
  const noted = (arrow: Arrow) => (note(arrow) ? [` (${note(arrow)})`] : []);
  const plainWay = (arrow: Arrow) => arrow.kind === 'to' && !arrow.head;

  /** Where ways lead that share their words: "go to step 3 and step 5, and go back to step 1". */
  function whither(id: string, ways: Arrow[], last: 'and' | 'or'): StepPart[] {
    const times = new Map<string, number>();
    for (const { to } of ways) times.set(to, (times.get(to) ?? 0) + 1);
    const to = [...times.keys()];
    const named = (target: string) => { const n = times.get(target)!; return n > 1 ? say`${step(target)} (${`${n}`} arrows)` : step(target); };
    const own = to.filter(target => above(target).includes(id));
    const others = to.filter(target => target !== id && !over.has(target) && !own.includes(target));
    const isBack = (target: string) => (places.get(target) ?? Infinity) < places.get(id)!;
    const [back, forward] = [others.filter(isBack), others.filter(target => !isBack(target))];
    const clauses = [
      ...(own.length ? [say`inside, start at ${listed(own.map(named), last)}`] : []),
      ...(forward.length ? [say`go to ${listed(forward.map(named), last)}`] : []),
      ...(back.length ? [say`go back to ${listed(back.map(named), last)}`] : []),
      ...(times.has(id) ? [['repeat this step']] : []),
      ...(to.some(target => over.has(target)) ? [ended(id, true)] : []),
    ];
    return clauses.flatMap((clause, i) => [...(i ? [`, ${last} `] : []), ...clause]);
  }

  let silent = false;
  /** Where a box leads. Nothing is said when that is the next line and there is nothing else to say of its arrows. */
  function onward(id: string): StepPart[][] {
    const box = nodes.get(id)!;
    const ways = out(id).filter(plainWay);
    const others = [...out(id).filter(arrow => !plainWay(arrow)), ...into(id).filter(arrow => arrow.kind !== 'to' && arrow.from !== id)];
    const either = box.kind === 'decision' || options.states ? 'or' : 'and';
    const said: StepPart[][] = [];
    const byWords = new Map<string, Arrow[]>();
    for (const arrow of ways) push(byWords, note(arrow), arrow);
    const [only, more] = ways;
    const leaves = ways.some(arrow => !above(arrow.to).includes(id));
    const later = holds(id) && leaves && !(options.states && ways.every(arrow => arrow.label));

    if (box.kind === 'bar' && more) said.push(say`Do these at the same time: ${listed(ways.map(arrow => [...(over.has(arrow.to) ? ended(id, true) : step(arrow.to)), ...noted(arrow)]), 'and')}.`);
    else if (only && !more && !others.length && !later && !note(only) && box.kind !== 'decision' && only.to === reading[places.get(id)! + 1] && !above(only.to).includes(id)) silent = true;
    else if (later && byWords.size === 1) said.push(say`When this is done, ${whither(id, ways, either)}${noted(only)}.`);
    else {
      if (later) said.push(['When this is done:']);
      const unnamed = byWords.get('');
      for (const same of [...[...byWords.values()].filter(ways => ways !== unnamed), ...(unnamed ? [unnamed] : [])]) {
        const [{ label, mark }] = same;
        const where = whither(id, same, either);
        const lead = label ? before(label) : byWords.size > 1 ? 'Another way' : '';
        said.push(lead ? say`${lead}${mark ? ` (${mark})` : ''}: ${where}.` : sentence([...where, ...(mark ? [` (${mark})`] : [])]));
      }
    }
    for (const arrow of others) {
      const other = arrow.from === id ? arrow.to : arrow.from;
      const where = other === id ? ['this step'] : step(other);
      if (arrow.kind === 'to') said.push(say`A line that ends in ${arrow.head!} leads to ${where}${noted(arrow)}.`);
      else if (arrow.kind === 'line') said.push(say`Connected to ${where}${noted(arrow)}.`);
      else said.push(say`${arrow.head ? `A line with ${arrow.head} at each end connects it with` : 'Goes both ways with'} ${where}${noted(arrow)}.`);
    }
    if (said.length || only || isOpen(id)) return said;
    if (into(id).length) return [sentence(ended(id, false))];
    return nodes.size > 1 ? [['Not connected to anything.']] : [];
  }

  /** Boxes that nothing leads to, besides the one that the list starts with. */
  const starts = new Set([...lists.values()].flatMap(list => list.filter((id, i) => i > 0 && !into(id).length && out(id).some(arrow => arrow.kind === 'to') && nodes.get(id)!.kind !== 'start')));

  function first(id: string): StepPart[][] {
    const { kind, label, shape } = nodes.get(id)!;
    const from = [...new Set(into(id).filter(arrow => arrow.kind === 'to').map(arrow => arrow.from))];
    if (kind === 'decision') return [[label ? closed(`Decide: ${label}`) : out(id).length > 1 ? 'Choose one way.' : from.length > 1 ? 'Paths meet here.' : 'A decision without a name.']];
    if (kind === 'bar') {
      if (into(id).length < 2) return label || out(id).length < 2 ? [[closed(label || 'A bar between paths')]] : [];
      const paths = from.length > 1 && from.every(other => numbers.has(other)) ? say`the paths from ${listed(from.map(step), 'and')} have ${from.length > 2 ? 'all' : 'both'} arrived` : ['every path has arrived'];
      return [...(label ? [[closed(label)]] : []), say`Wait until ${paths}.`];
    }
    if (!label) return [[kind === 'start' ? 'Start.' : kind === 'end' ? 'End.' : shape ? closed(capital(shape)) : 'A box without a name.']];
    // Beside a number of ours, one of the author's would sound like a part of it.
    const words = /^\d/.test(label) ? `“${label}”` : label;
    return [[closed(shape && shape.toLowerCase() !== label.toLowerCase() ? `${words} (${shape})` : words)]];
  }

  const about: string[] = [];
  const notes: string[] = [];
  let role: string | undefined;
  const write = (level: string | undefined): Step[] => (lists.get(level) ?? []).map(id => {
    const box = nodes.get(id)!;
    const now = roleOf(id);
    const changed = now !== role;
    role = now;
    const inner = inside.get(id);
    const said = first(id);
    const n = hiddenIn.get(id);
    if (n !== undefined) said.push([n ? `${n} ${n === 1 ? 'step' : 'steps'} inside, not shown.` : 'Its steps are not shown.']);
    if (inner && 'steps' in inner) {
      said.push(...[inner.description, ...(inner.about ?? []).filter(line => line !== HOW_TO_READ)].filter(line => line !== undefined).map(line => [closed(line)]));
      silent ||= !!inner.about?.includes(HOW_TO_READ);
      notes.push(...inner.notes);
    } else if (inner) said.push([`Holds ${/^[aeiou]/i.test(inner.type) ? 'an' : 'a'} ${inner.type}, which is not told here.`]);
    if (starts.has(id)) said.push(['You can also start here.']);
    said.push(...(box.extra ?? []).map(words => [closed(words)]), ...onward(id));
    const steps = isOpen(id) ? write(id) : inner && 'steps' in inner ? below(inner.steps, numbers.get(id)!, id) : [];
    if (isOpen(id)) role = now;
    return { id, number: numbers.get(id)!, ...(changed ? { role: now ?? 'No group' } : {}), parts: joined(said), ...(box.link ? { link: box.link } : {}), steps };
  });
  const steps = write(undefined);

  // A heading has no line to tell its own arrows in.
  const filled = new Set([...nodes.keys()].filter(id => !heading.has(id)).flatMap(above));
  for (const id of heading) {
    const name = all.get(id)!.label || id;
    if (!filled.has(id)) notes.push(`${name} has no steps.`);
    for (const arrow of out(id)) {
      const words = { to: arrow.head ? `a line that ends in ${arrow.head} leads to` : 'the work goes on to', both: 'the work goes both ways with', line: 'a line connects it to' }[arrow.kind];
      notes.push(closed(`From ${name}, ${words} ${step(arrow.to).map(part => (typeof part === 'string' ? part : part.text)).join('')}${noted(arrow).join('')}`));
    }
  }
  if (silent) about.push(HOW_TO_READ);
  return { steps, notes, ...(about.length ? { about } : {}) };
}
