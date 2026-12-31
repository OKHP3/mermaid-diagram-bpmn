/**
 * Boxes and arrows as numbered steps. Flowcharts and state diagrams both end here, and so can any
 * other type whose model is a graph. No guessing: every word that is not a label of the author's
 * is written in this file or in the writer of the type.
 */
import type { Inside, Step, StepPart, StepsOptions, WrittenSteps } from './types.ts';
import { before, below, closed, joined, listed, say, sentence } from './words.ts';

export interface Box {
  id: string;
  /** Plain words, or empty for a box without a name. */
  label: string;
  parent?: string;
  /**
   * `decision`: one way out is taken. `split`: every way out is taken. `join`: it waits for all
   * ways in. `start` and `end` need no line when they have no name.
   */
  kind?: 'decision' | 'split' | 'join' | 'start' | 'end';
  group?: boolean;
  /** A group that is drawn closed. */
  folded?: boolean;
  /** A lane: its name heads the steps in it, whatever their order. */
  lane?: boolean;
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

export function writeGraph(boxes: Box[], arrows: Arrow[], options: StepsOptions, inside: ReadonlyMap<string, Inside>): { steps: Step[]; next: boolean; notes: string[] } {
  const all = new Map(boxes.map(box => [box.id, { ...box }]));
  // Groups can be written inside each other in a circle. The last one then stands on its own.
  for (const { id } of boxes) {
    const chain = new Set([id]);
    for (let at = id; ;) {
      const parent: string | undefined = all.get(at)?.parent;
      if (parent === undefined) break;
      if (chain.has(parent)) { delete all.get(at)!.parent; break; }
      chain.add(parent);
      at = parent;
    }
  }
  const parentOf = (id: string): string | undefined => {
    const parent = all.get(id)?.parent;
    return parent !== undefined && all.has(parent) ? parent : undefined;
  };
  const above = (id: string): string[] => {
    const chain: string[] = [];
    for (let at = parentOf(id); at !== undefined; at = parentOf(at)) chain.push(at);
    return chain;
  };

  // ── What is shown: closed groups stand for all that is in them ──────────────
  const levels = new Map<string, number>();
  for (const { id } of boxes) levels.set(id, above(id).filter(up => !all.get(up)!.lane).length);
  const closedGroup = (id: string) => {
    const box = all.get(id)!;
    return !!box.group && !box.lane && (!!box.folded || levels.get(id)! >= (options.depth ?? Infinity));
  };
  const shownAs = (id: string): string => above(id).filter(closedGroup).at(-1) ?? id;
  const hidden = new Map<string, number>();
  for (const { id, group } of boxes) if (!group && shownAs(id) !== id) hidden.set(shownAs(id), (hidden.get(shownAs(id)) ?? 0) + 1);
  const nodes = new Map([...all].filter(([id]) => shownAs(id) === id));

  const outs = new Map<string, Arrow[]>();
  const ins = new Map<string, Arrow[]>();
  const add = (map: Map<string, Arrow[]>, id: string, arrow: Arrow) => { map.get(id)?.push(arrow) ?? map.set(id, [arrow]); };
  for (const arrow of arrows) {
    if (!all.has(arrow.from) || !all.has(arrow.to)) continue;
    const [from, to] = [shownAs(arrow.from), shownAs(arrow.to)];
    if (from === to && arrow.from !== arrow.to) continue;
    const shown = { ...arrow, from, to };
    add(outs, from, shown);
    add(ins, to, shown);
  }
  const out = (id: string) => outs.get(id) ?? [];
  const into = (id: string) => ins.get(id) ?? [];

  // ── Groups: a step with steps in it, or a heading ───────────────────────────
  const touched = (id: string) => out(id).length > 0 || into(id).length > 0;
  const leads = (id: string) => out(id).map(arrow => arrow.to);
  const reachable = (from: string[], pass: (id: string) => boolean): Set<string> => {
    const seen = new Set(from);
    const queue = [...from];
    for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
      if (pass(at)) for (const to of leads(at)) if (!seen.has(to)) { seen.add(to); queue.push(to); }
    }
    return seen;
  };
  /**
   * Work that leaves a group and comes back into it further on can't be told as one step with
   * steps in it: the list would jump back and forth. Such a group is a heading, like a lane.
   */
  const interleaved = (group: string): boolean => {
    const within = (id: string) => above(id).includes(group);
    const back = new Map<string, boolean>();
    for (const [id] of nodes) {
      if (!within(id)) continue;
      const away = leads(id).filter(to => !within(to) && to !== group);
      if (!away.length) continue;
      for (const entry of reachable(away, at => !within(at) && at !== group)) {
        if (!within(entry)) continue;
        const key = `${entry}\0${id}`;
        // A real loop leads from where the work comes back to where it left.
        if (!back.has(key)) back.set(key, reachable([entry], () => true).has(id));
        if (!back.get(key)) return true;
      }
    }
    return false;
  };
  const heading = new Set<string>();
  for (const [id, box] of nodes) if (box.group && !closedGroup(id) && (box.lane || (!touched(id) && interleaved(id)))) heading.add(id);
  // One heading makes headings of the groups beside it, so that all of them read alike.
  for (const id of [...heading]) for (const [other, box] of nodes) if (box.group && parentOf(other) === parentOf(id) && !closedGroup(other) && !touched(other)) heading.add(other);
  const isOpen = (id: string) => !!nodes.get(id)?.group && !closedGroup(id) && !heading.has(id);
  const home = (id: string) => above(id).find(up => !heading.has(up));
  const roleOf = (id: string): string | undefined => {
    const names: string[] = [];
    for (const up of above(id)) { if (!heading.has(up)) break; names.unshift(all.get(up)!.label || up); }
    return names.length ? names.join(', ') : undefined;
  };

  // ── Order: along the arrows, the first way out told first ───────────────────
  const kids = new Map<string | undefined, string[]>();
  for (const [id] of nodes) if (!heading.has(id)) { const at = home(id); kids.get(at)?.push(id) ?? kids.set(at, [id]); }
  /** The box itself, or the group beside it that holds it. */
  const lift = (id: string, level: string | undefined): string | undefined => {
    for (let at: string | undefined = id; at !== undefined; at = home(at)) if (home(at) === level && !heading.has(at)) return at;
    return undefined;
  };
  const inOrder = (level: string | undefined): string[] => {
    const here = kids.get(level) ?? [];
    const next = new Map<string, string[]>(here.map(id => [id, []]));
    for (const [id] of nodes) for (const { to } of out(id)) {
      const [a, b] = [lift(id, level), lift(to, level)];
      if (a !== undefined && b !== undefined && a !== b && !next.get(a)!.includes(b)) next.get(a)!.push(b);
    }
    const reached = new Set([...next.values()].flat());
    const seeds = [...here.filter(id => nodes.get(id)!.kind === 'start'), ...here.filter(id => nodes.get(id)!.kind !== 'start' && !reached.has(id))];
    const seen = new Set<string>();
    // Depth first with a stack of its own, since a long chain would overflow the call stack.
    const walk = (seed: string, after: string[]) => {
      if (seen.has(seed)) return;
      seen.add(seed);
      const stack = [{ id: seed, rest: [...next.get(seed)!] }];
      while (stack.length) {
        const at = stack[stack.length - 1];
        const to = at.rest.pop();
        if (to === undefined) { after.push(at.id); stack.pop(); }
        else if (!seen.has(to)) { seen.add(to); stack.push({ id: to, rest: [...next.get(to)!] }); }
      }
    };
    const connected: string[] = [];
    seeds.reverse().forEach(id => walk(id, connected));
    connected.reverse();
    // A loop without a way in is left, and starts at its first line.
    for (const id of here) { const loop: string[] = []; walk(id, loop); connected.push(...loop.reverse()); }
    return connected;
  };

  // ── Boxes that need no line: starts and ends without a name ─────────────────
  const silent = (id: string) => { const box = nodes.get(id)!; return !box.label && !box.link && !box.extra?.length; };
  const over = new Set<string>();
  for (const [id, box] of nodes) if (box.kind === 'end' && silent(id) && !out(id).length && into(id).length) over.add(id);
  const lists = new Map<string | undefined, string[]>();
  for (const level of kids.keys()) {
    const list = inOrder(level).filter(id => !over.has(id));
    const starts = list.filter(id => nodes.get(id)!.kind === 'start');
    const [first, second] = list;
    const [only, more] = first === undefined ? [] : out(first);
    const plainStart = first !== undefined && nodes.get(first)!.kind === 'start' && starts.length === 1 && silent(first)
      && only && !more && !only.label && only.kind === 'to' && lift(only.to, level) === second && !into(first).length;
    lists.set(level, plainStart ? list.slice(1) : list);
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
  /** The line that the reader comes to next. The line of a group that no arrow touches leads straight into it. */
  /** Whether its own steps come between this line and the next one of its level. */
  const holds = (id: string) => (isOpen(id) && !!lists.get(id)?.length) || !!(inside.get(id) as WrittenSteps | undefined)?.steps?.length;
  const nextLine = (id: string): string | undefined => {
    let at = places.get(id)! + 1;
    while (at < reading.length && isOpen(reading[at]) && !touched(reading[at]) && lists.get(reading[at])?.length) at++;
    return reading[at];
  };

  // ── Sentences ───────────────────────────────────────────────────────────────
  const step = (id: string): StepPart[] => [{ text: `step ${numbers.get(id)}`, id }];
  const ended = (id: string): StepPart[] => {
    const group = above(id).find(up => isOpen(up) && out(up).length);
    return group === undefined ? ['this path ends here'] : say`${step(group)} is done`;
  };
  const goTo = (from: string, to: string): StepPart[] => (over.has(to) ? ended(from) : to === from ? ['repeat this step']
    : say`${places.get(to)! < places.get(from)! ? 'go back to' : 'go to'} ${step(to)}`);
  let silentNext = false;

  /** Where a box leads. Nothing is said when it is the next line. */
  function onward(id: string): StepPart[][] {
    const box = nodes.get(id)!;
    const ways = out(id).filter(arrow => arrow.kind === 'to' && !arrow.head);
    const said: StepPart[][] = [];
    const note = (arrow: Arrow) => [arrow.label, arrow.mark].filter(Boolean).join(', ');
    const [only, more] = ways;
    if (box.kind === 'split' && ways.length > 1) {
      said.push(say`Do these at the same time: ${listed(ways.map(arrow => (over.has(arrow.to) ? ended(id) : note(arrow) ? say`${step(arrow.to)} (${note(arrow)})` : step(arrow.to))))}.`);
    } else if (only && !more && box.kind !== 'decision') {
      const quiet = !note(only) && only.to === nextLine(id) && !holds(id);
      if (quiet) silentNext = true;
      else if (holds(id) || !only.label) said.push(sentence([...(holds(id) ? ['after that, '] : []), ...goTo(id, only.to), ...(note(only) ? [` (${note(only)})`] : [])]));
      else said.push(say`${before(only.label)}${only.mark ? ` (${only.mark})` : ''}: ${goTo(id, only.to)}.`);
    } else {
      // Ways with the same words are told together.
      const groups = new Map<string, Arrow[]>();
      for (const arrow of ways) { const key = note(arrow); groups.get(key)?.push(arrow) ?? groups.set(key, [arrow]); }
      for (const same of groups.values()) {
        const ends = same.filter(arrow => over.has(arrow.to));
        const forward = same.filter(arrow => !over.has(arrow.to) && arrow.to !== id && places.get(arrow.to)! > places.get(id)!);
        const back = same.filter(arrow => !over.has(arrow.to) && arrow.to !== id && places.get(arrow.to)! < places.get(id)!);
        const go = [
          ...(forward.length ? [say`go to ${listed(forward.map(arrow => step(arrow.to)), box.kind === 'decision' ? 'or' : 'and')}`] : []),
          ...(back.length ? [say`go back to ${listed(back.map(arrow => step(arrow.to)), box.kind === 'decision' ? 'or' : 'and')}`] : []),
          ...(same.some(arrow => arrow.to === id) ? [['repeat this step']] : []),
          ...(ends.length ? [ended(id)] : []),
        ];
        const where = listed(go, box.kind === 'decision' ? 'or' : 'and');
        const [first] = same;
        said.push(first.label ? say`${before(first.label)}${first.mark ? ` (${first.mark})` : ''}: ${where}.` : sentence([...where, ...(first.mark ? [` (${first.mark})`] : [])]));
      }
    }
    for (const arrow of out(id)) {
      if (arrow.kind === 'to' && arrow.head) said.push(sentence([...say`a line that ends in ${arrow.head} leads to ${over.has(arrow.to) ? 'the end' : arrow.to === id ? 'this step' : step(arrow.to)}`, ...(note(arrow) ? [` (${note(arrow)})`] : [])]));
    }
    const beside = [...out(id), ...into(id).filter(arrow => arrow.from !== arrow.to)].filter(arrow => arrow.kind !== 'to');
    for (const kind of ['both', 'line'] as const) {
      for (const arrow of beside.filter(other => other.kind === kind)) {
        const other = arrow.from === id ? arrow.to : arrow.from;
        const where = other === id ? ['itself'] : numbers.has(other) ? step(other) : ['the end'];
        const lead = kind === 'both' ? (arrow.head ? `Connected both ways, by a line with ${arrow.head} at each end, with` : 'Goes both ways with') : 'Connected to';
        said.push([...say`${lead} ${where}`, ...(note(arrow) ? [` (${note(arrow)})`] : []), '.']);
      }
    }
    if (said.length || ways.length) return said;
    const last = [sentence([...(holds(id) ? ['after that, '] : []), ...ended(id)])];
    if (!into(id).length) {
      const within = above(id).some(up => isOpen(up) && touched(up));
      if (isOpen(id)) return [];
      return within && (lists.get(home(id)) ?? []).length === 1 ? last : boxes.length > 1 ? [['Not connected to anything.']] : [];
    }
    return last;
  }

  const roots = (level: string | undefined) => (lists.get(level) ?? []).filter(id => !into(id).length && out(id).some(arrow => arrow.kind === 'to') && !isOpen(id));
  const laterStarts = new Set([...lists.keys()].flatMap(level => {
    const [first, ...others] = roots(level);
    return first === undefined ? [] : lists.get(level)![0] === first ? others : [first, ...others];
  }).filter(id => nodes.get(id)!.kind !== 'start'));

  let role: string | undefined;
  const write = (level: string | undefined): Step[] => (lists.get(level) ?? []).map(id => {
    const box = nodes.get(id)!;
    const now = roleOf(id);
    const changed = now !== role;
    role = now;
    const inner = inside.get(id);
    const said: StepPart[][] = [];
    const ways = out(id).filter(arrow => arrow.kind === 'to');
    const label = box.label;
    if (box.kind === 'decision') said.push([label ? closed(`Decide: ${label}`) : ways.length > 1 ? 'Choose one way.' : 'Paths meet here.']);
    else if (box.kind === 'join' && into(id).length > 1) {
      const from = [...new Set(into(id).map(arrow => arrow.from))];
      if (label) said.push([closed(label)]);
      said.push(from.every(other => numbers.has(other)) ? say`Wait until the paths from ${listed(from.map(step))} have ${from.length > 2 ? 'all' : 'both'} arrived.` : ['Wait until every path has arrived.']);
    } else if (box.kind === 'split' || box.kind === 'join') { if (label || ways.length < 2) said.push([closed(label || 'Go on')]); }
    else if (box.kind === 'start') said.push([label ? closed(label) : 'Start.']);
    else if (box.kind === 'end') said.push([label ? closed(label) : 'End.']);
    else said.push([closed(`${label || 'A box without a name'}${box.shape && box.shape.toLowerCase() !== label.toLowerCase() ? ` (${box.shape})` : ''}`)]);
    if (closedGroup(id)) { const n = hidden.get(id) ?? 0; said.push([n ? `${n} ${n === 1 ? 'step' : 'steps'} inside, not shown.` : 'Its steps are not shown.']); }
    if (inner && !('steps' in inner)) said.push([`Holds ${/^[aeiou]/i.test(inner.type) ? 'an' : 'a'} ${inner.type}, which is not told here.`]);
    if (laterStarts.has(id)) said.push(['Another place to start.']);
    for (const words of box.extra ?? []) said.push([closed(words)]);
    said.push(...onward(id));
    const steps = isOpen(id) ? write(id) : inner && 'steps' in inner ? below(inner.steps, numbers.get(id)!, id) : [];
    if (steps.length) role = now;
    return { id, number: numbers.get(id)!, ...(changed ? { role: now ?? 'No group' } : {}), parts: joined(said), ...(box.link ? { link: box.link } : {}), steps };
  });
  const steps = write(undefined);
  const used = new Set([...nodes.keys()].filter(id => !heading.has(id)).flatMap(above));
  const notes = [...heading].filter(id => !used.has(id)).map(id => `${all.get(id)!.label || id} has no steps.`);
  return { steps, next: silentNext, notes };
}
