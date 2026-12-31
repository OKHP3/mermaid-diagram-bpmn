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

  // Every group with all that is in it in one stretch, so that asking what is in a group is asking for a place.
  const place = new Map<string, number>();
  const end = new Map<string, number>();
  {
    const children = new Map<string | undefined, string[]>();
    for (const id of all.keys()) push(children, above(id)[0], id);
    const stack = (children.get(undefined) ?? []).toReversed();
    while (stack.length) {
      const id = stack[stack.length - 1];
      if (place.has(id)) { end.set(id, place.size); stack.pop(); continue; }
      place.set(id, place.size);
      stack.push(...(children.get(id) ?? []).toReversed());
    }
  }
  /** Whether a box is in a group. No box is in itself. */
  const isIn = (id: string, group: string) => place.get(id)! > place.get(group)! && place.get(id)! < end.get(group)!;
  const stretch = [...place.keys()];
  const allIn = (group: string) => stretch.slice(place.get(group)! + 1, end.get(group));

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
  /**
   * Where the work can go from each box, groups included: into a group it goes to any box in it,
   * and out of a group that has an arrow of its own it goes from any box in it. The way out has a
   * name of its own, or every group would look like a loop.
   */
  const way = (id: string) => `${id}\0out`;
  const flow = new Map<string, string[]>();
  for (const [id, box] of nodes) {
    const up = above(id)[0];
    const onward = up === undefined ? [] : [way(up)];
    if (box.group && !hiddenIn.has(id)) { flow.set(id, []); flow.set(way(id), [...leads.get(id)!, ...onward]); }
    else flow.set(id, [...leads.get(id)!, ...onward]);
  }
  for (const id of nodes.keys()) { const up = above(id)[0]; if (up !== undefined) flow.get(up)!.push(id); }
  const tied = loops([...flow.keys()], id => flow.get(id)!);
  const isGroup = (id: string) => !!nodes.get(id)?.group && !hiddenIn.has(id);
  const outOf = (id: string) => (isGroup(id) ? way(id) : id);
  const heading = new Set([...nodes.keys()].filter(id => isGroup(id) && nodes.get(id)!.lane));
  const isOpen = (id: string) => isGroup(id) && !heading.has(id);

  /** What each level holds and how the arrows run there, with the headings there are now. */
  function arrange() {
    const homes = new Map([...nodes.keys()].map(id => [id, above(id).find(up => !heading.has(up))]));
    const home = (id: string) => homes.get(id);
    const kids = new Map<string | undefined, string[]>();
    for (const id of nodes.keys()) if (!heading.has(id)) push(kids, home(id), id);
    // What stands in a heading, on the level that the heading is on.
    const members = new Map<string, string[]>();
    const boxesIn = (id: string) => { const known = members.get(id) ?? (kids.get(home(id)) ?? []).filter(other => isIn(other, id)); members.set(id, known); return known; };
    const trails = new Map<string, string[]>();
    const trail = (id: string): string[] => { const up = home(id); const known = trails.get(id) ?? [...(up === undefined ? [] : trail(up)), id]; trails.set(id, known); return known; };
    const next = new Map<string, Map<string, boolean>>();
    for (const id of nodes.keys()) for (const target of leads.get(id)!) {
      // A heading has no line of its own: an arrow to it leads to the first box in it, and one of its own comes after all of them.
      const to = heading.has(target) ? boxesIn(target)[0] : target;
      const back = tied.get(outOf(id)) === tied.get(target);
      for (const from of heading.has(id) ? boxesIn(id) : [id]) {
        if (to === undefined || from === to) continue;
        // The deepest level that holds both, and there the box or the group of each.
        const [one, other] = [trail(from), trail(to)];
        let i = 0;
        while (one[i] === other[i]) i++;
        const [a, b] = [one[i], other[i]];
        if (a === undefined || b === undefined) continue;
        const ways = next.get(a) ?? new Map<string, boolean>();
        next.set(a, ways.set(b, (ways.get(b) ?? true) && back));
      }
    }
    return { kids, next };
  }
  let { kids, next } = arrange();
  /**
   * Told as steps with steps in them, groups can lead to each other in a circle where the work
   * itself never comes back: it leaves a group and comes into it again further on. The list would
   * jump back and forth. Such groups are headings, like lanes. States stay what they are.
   */
  for (let more = !options.states; more;) {
    const before = heading.size;
    for (const here of kids.values()) {
      const loop = loops(here, id => [...next.get(id)?.keys() ?? []]);
      const apart = new Set(here.flatMap(id => [...next.get(id) ?? []].filter(([to, back]) => !back && loop.get(to) === loop.get(id)).map(() => loop.get(id))));
      for (const one of apart) {
        const circle = here.filter(id => loop.get(id) === one && isOpen(id));
        const free = circle.filter(id => !into(id).length && !out(id).length);
        for (const id of free.length ? free : circle) heading.add(id);
      }
    }
    // One heading makes headings of the groups beside it, so that all of them read alike.
    const beside = new Set([...heading].map(id => above(id)[0]));
    for (const id of nodes.keys()) if (isOpen(id) && beside.has(above(id)[0]) && !into(id).length && !out(id).length) heading.add(id);
    more = heading.size > before;
    if (more) ({ kids, next } = arrange());
  }
  const roleOf = (id: string): string | undefined => {
    const names: string[] = [];
    for (const up of above(id)) { if (!heading.has(up)) break; names.unshift(all.get(up)!.label || up); }
    return names.length ? names.join(', ') : undefined;
  };

  // ── Order: along the arrows, the first way out told first ───────────────────
  const inOrder = (level: string | undefined): string[] => {
    const here = kids.get(level) ?? [];
    const leadsTo = (id: string) => [...next.get(id)?.keys() ?? []];
    const loop = loops(here, leadsTo);
    const entered = new Set(here.flatMap(id => leadsTo(id).filter(to => loop.get(to) !== loop.get(id)).map(to => loop.get(to))));
    // Every box can be reached from one of these: the starts, and the first box of whatever nothing leads to.
    const seeds = here.filter(id => nodes.get(id)!.kind === 'start');
    for (const id of here) if (!entered.has(loop.get(id))) { entered.add(loop.get(id)); if (!seeds.includes(id)) seeds.push(id); }
    const seen = new Set<string>();
    const after: string[] = [];
    // Depth first with a stack of its own, since a long chain would overflow the call stack.
    for (const seed of seeds.reverse()) {
      if (seen.has(seed)) continue;
      seen.add(seed);
      const stack = [{ id: seed, rest: leadsTo(seed) }];
      while (stack.length) {
        const at = stack[stack.length - 1];
        const to = at.rest.pop();
        if (to === undefined) { after.push(at.id); stack.pop(); }
        else if (!seen.has(to)) { seen.add(to); stack.push({ id: to, rest: leadsTo(to) }); }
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
    const first = heading.has(id) ? reading.find(other => isIn(other, id)) : undefined;
    const name = all.get(id)!.label || 'the end';
    return first === undefined ? [name] : say`${name}, which starts at ${step(first)}`;
  };
  /** Whether only one thing goes on at a time in a group, so that one end in it is the end of all of it. */
  const singles = new Map<string, boolean>();
  const single = (group: string) => {
    const known = singles.get(group);
    if (known !== undefined) return known;
    const members = allIn(group).filter(id => nodes.has(id) && !nodes.get(id)!.group);
    const one = members.filter(id => !into(id).length).length < 2 && !members.some(id => nodes.get(id)!.kind !== 'decision' && (!options.states || nodes.get(id)!.kind === 'bar') && out(id).filter(plainWay).length > 1);
    singles.set(group, one);
    return one;
  };
  /** The arrows of a group that lead out of it. */
  const onwards = (id: string) => out(id).filter(arrow => !isIn(arrow.to, id));
  /** What an arrow means that leads to no other box: the drawing marks an end, or there is just nothing more. */
  const ended = (id: string, drawn: boolean): StepPart[] => {
    if (options.states && !drawn) {
      const holder = above(id).find(up => isOpen(up) && onwards(up).length);
      return holder === undefined ? ['nothing leads on from here'] : say`the way on is at ${step(holder)}`;
    }
    const holder = above(id).find(up => nodes.get(up)?.part || (isGroup(up) && onwards(up).length));
    if (holder === undefined) return [options.nested ? 'the path in here ends' : 'this path ends here'];
    if (nodes.get(holder)!.part) return ['this part ends here'];
    // A heading has a name, but no line to go to.
    const it = heading.has(holder) ? [all.get(holder)!.label || holder] : step(holder);
    if (!single(holder)) return say`this path inside ${it} ends here`;
    const [only, more] = onwards(holder);
    const on = !more && !note(only) && plainWay(only) && (numbers.has(only.to) || heading.has(only.to)) ? say`: go to ${step(only.to)}` : [];
    return [...say`${it} is done`, ...on];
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
    const own = to.filter(target => isIn(target, id));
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
    const leaves = ways.some(arrow => !isIn(arrow.to, id));
    const later = holds(id) && leaves && !(options.states && ways.every(arrow => arrow.label));

    if (box.kind === 'bar' && more) said.push(say`Do these at the same time: ${listed(ways.map(arrow => [...(over.has(arrow.to) ? ended(id, true) : step(arrow.to)), ...noted(arrow)]), 'and')}.`);
    else if (only && !more && !others.length && !later && !note(only) && box.kind !== 'decision' && only.to === reading[places.get(id)! + 1] && !isIn(only.to, id)) silent = true;
    else if (later && byWords.size === 1) said.push(say`When this is done, ${whither(id, ways, either)}${noted(only)}.`);
    else {
      // An event can end a state before the work in it is done.
      const cut = !!options.states && later;
      if (later && !cut) said.push(['When this is done:']);
      const unnamed = byWords.get('');
      for (const same of [...[...byWords.values()].filter(ways => ways !== unnamed), ...(unnamed ? [unnamed] : [])]) {
        const [{ label, mark }] = same;
        const where = whither(id, same, either);
        const lead = label ? before(label) : byWords.size > 1 ? 'Another way' : '';
        if (cut && !label) { said.push(say`When this is done, ${where}.`); continue; }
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
    if (said.length || only || box.part || (isOpen(id) && lists.get(id)?.length)) return said;
    if (into(id).length) return [sentence(ended(id, false))];
    return nodes.size > 1 ? [['Not connected to anything.']] : [];
  }

  /** What work enters: a box by its own arrows, and an open group by those of anything in it too. */
  const entered = new Set<string>();
  for (const [id, arrows] of ins) for (const { from } of arrows) for (const at of [id, ...above(id)]) if (at !== from && !isIn(from, at)) entered.add(at);
  /** What nothing leads to, besides the one that the list starts with. */
  // An arrow to a heading leads to the first box in it.
  for (const id of heading) if (into(id).some(({ from }) => from !== id && !isIn(from, id))) { const first = reading.find(other => isIn(other, id)); if (first !== undefined) entered.add(first); }
  const starts = new Set([...lists.values()].flatMap(list => list.filter((id, i) => i > 0 && !entered.has(id) && out(id).some(arrow => arrow.kind === 'to' && arrow.to !== id) && nodes.get(id)!.kind !== 'start')));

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
    return { id, number: numbers.get(id)!, ...(changed ? { role: now ?? 'On its own' } : {}), parts: joined(said), ...(box.link ? { link: box.link } : {}), steps };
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
