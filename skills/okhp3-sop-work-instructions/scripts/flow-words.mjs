/**
 * flow-words.mjs
 * Says in words where a step, a decision or an exception of a process record leads.
 *
 * A record made from a diagram keeps its order in `activity_sequence.flows`. There, the next
 * step listed can be another branch, and a flow can lead to an event or a gateway, which has
 * no step number. A record without flows leads by `next_activity` only.
 *
 * Named export: flowWords(pns, tools) → see the return value. It has no command line.
 */

import { list, plain, text } from './generate-story-page.mjs';
import { END } from './pns-shape.mjs';

/** What stands in a phrase where the record says nothing. */
export const UNKNOWN = 'not recorded. Stop and ask';
const SEQUENCE = ['sequence', 'conditional', 'default'];
/** End events that report a problem instead of a result. */
const PROBLEMS = ['error', 'escalation', 'cancel'];
/** More words than this for one arrow helps nobody, and a tangle of gateways can go on for ever. */
const LIMIT = 60;

/**
 * @param {object} pns - The record, in its current shape
 * @param {{ byId: Map<string, object>, number: (id: string) => string, code: (id: string) => string }} tools
 */
export function flowWords(pns, { byId, number, code }) {
  const sequence = pns.activity_sequence;
  const known = (id) => byId.has(id);
  const all = Array.isArray(sequence.flows) ? sequence.flows.filter(Boolean) : null;
  const flows = (all ?? []).filter((f) => SEQUENCE.includes(f.kind));
  const messages = (all ?? []).filter((f) => f.kind === 'message');
  const from = (id) => flows.filter((f) => f.from === id);
  const into = (id) => flows.filter((f) => f.to === id);
  const index = (section) => new Map(list(section).filter((e) => e?.id).map((e) => [e.id, e]));
  const events = index(sequence.events);
  const gates = index(sequence.structural_gateways);
  const exceptions = list(pns.exception_paths).filter(Boolean);
  const name = (event) => {
    const s = plain(event.description || event.name);
    return ['end event', 'start event', 'intermediate event'].includes(s) ? '' : text(s);
  };

  // ── Decisions: a question that no step claims goes to the step where it comes up ──
  /** The step that leads to a gateway, or the one that begins with it. */
  const asker = (id, seen = new Set([id])) => {
    for (const f of into(id)) {
      if (known(f.from)) return { activity_id: f.from };
      const event = events.get(f.from);
      if (event?.behavior === 'starts' && known(event.part_of)) return { activity_id: event.part_of, inside: true };
      if (seen.has(f.from)) continue;
      const found = asker(f.from, seen.add(f.from));
      if (found) return found;
    }
    return undefined;
  };
  const decisions = list(pns.decision_points).filter((d) => d && typeof d === 'object').map((d) => {
    const found = known(d.activity_id) ? undefined : asker(d.id);
    return found ? { ...d, ...found, extra: true } : d;
  });
  const questions = index(decisions);
  const typeOf = (id) => plain((gates.get(id) ?? questions.get(id))?.gateway_type);
  const question = (d) => `"${text(d.description || d.id)}" (${code(d.id)}, ${known(d.activity_id) ? `at step ${number(d.activity_id)}` : 'under Decisions without a step'})`;

  // ── Work that goes on side by side ────────────────────────────────────────
  const joins = (id) => into(id).length > 1 && ['parallel', 'inclusive'].includes(typeOf(id));
  /** Everything that several paths at once can reach before they are brought together. */
  const open = new Set();
  const splits = [
    ...[...gates.keys()].filter((id) => typeOf(id) === 'parallel' && from(id).length > 1),
    ...[...questions.keys()].filter((id) => typeOf(id) === 'inclusive'),
    ...[...byId.keys(), ...events.keys()].filter((id) => from(id).length > 1 && from(id).every((f) => f.kind === 'sequence')),
    ...exceptions.filter((e) => e.interrupting === false).map((e) => e.id),
  ];
  const queue = splits.flatMap((id) => from(id).map((f) => f.to));
  while (queue.length) {
    const id = queue.pop();
    if (open.has(id) || joins(id)) continue;
    open.add(id);
    queue.push(...from(id).map((f) => f.to));
  }

  // ── Messages between the sides of a process ───────────────────────────────
  const pool = (id) => list(pns.roles_and_raci?.roles).find((r) => r?.role_id === id || r?.role_id === `role-${id}`);
  const place = (id) => {
    if (known(id)) return `step ${number(id)}, ${text(byId.get(id).description || id)}`;
    const event = events.get(id);
    if (event) return name(event) ? `"${name(event)}"` : code(id);
    return pool(id) ? text(pool(id).role_name || id) : code(id);
  };
  /** Who gets a message from here, or nothing. */
  const sends = (id) => messages.filter((f) => f.from === id).map((f) => `${plain(f.label) ? `"${text(f.label)}"` : 'a message'} to ${place(f.to)}`).join('; ');
  const sent = (id) => (sends(id) ? `. This sends ${sends(id)}` : '');

  // ── Where things lead ─────────────────────────────────────────────────────
  let budget = LIMIT;
  const out = (id, seen) => {
    const next = from(id);
    // Labels on the arrows that leave a step are conditions. On a parallel gateway they are only names.
    const chosen = !gates.has(id) && next.length > 1 && next.some((f) => f.kind !== 'sequence');
    const ways = next.map((f) => {
      const way = follow(f.to, seen);
      if (!chosen || f.kind === 'sequence') return way;
      return f.kind === 'default' ? `otherwise${plain(f.label) ? ` ("${text(f.label)}")` : ''}: ${way}` : `if "${text(f.label)}": ${way}`;
    });
    if (ways.length < 2) return ways[0] ?? UNKNOWN;
    return chosen ? ways.join('; ') : `do all of these, side by side: ${ways.join('; ')}`;
  };

  /** What follows when a step that is made up of others is done. */
  const after = (whole, seen) => {
    const own = decisions.find((d) => d.activity_id === whole.id && !d.extra);
    const next = own ? `answer ${question(own)}` : whole.next_activity ? leadsTo(whole) : out(whole.id, seen);
    return next === UNKNOWN ? '' : `, then ${next}`;
  };

  /** A problem leaves the step by the exception that catches it, there or further out. */
  const caught = (event, label, seen) => {
    const own = exceptions.find((e) => e.id === event.id);
    if (plain(own?.handling)) return `step ${number(event.part_of)} stops${label}: ${text(own.handling)}`;
    const tried = new Set();
    for (let at = event.part_of; known(at) && !tried.has(at); at = byId.get(at).part_of) {
      tried.add(at);
      const catcher = exceptions.find((e) => e.attached_to === at && e.trigger === event.trigger);
      if (catcher) return `step ${number(at)} stops${label}, then ${from(catcher.id).length ? out(catcher.id, seen) : plain(catcher.handling) ? text(catcher.handling) : UNKNOWN}`;
    }
    return `step ${number(event.part_of)} stops${label}. What to do then is ${UNKNOWN}`;
  };

  const finish = (event, seen) => {
    const label = `${name(event) ? ` (${name(event)})` : ''}`;
    const whole = byId.get(event.part_of);
    if (whole && PROBLEMS.includes(event.trigger)) return caught(event, label, seen) + sent(event.id);
    const at = messages.length ? 'this side of the process ends' : 'the process ends';
    const together = open.has(event.id) && event.trigger !== 'terminate';
    const done = !whole ? at : plain(whole.repeats) ? `step ${number(whole.id)} is done once` : `step ${number(whole.id)} is done`;
    const next = !whole ? '' : plain(whole.repeats) ? '. Repeat it, or go on from there' : after(whole, seen);
    return together ? `this path ends${label}${sent(event.id)}. When the other work side by side is done too, ${done}${next}` : `${done}${label}${sent(event.id)}${next}`;
  };

  /** What a flow leads to. `seen` stops at a circle that has no step in it. */
  const follow = (id, seen = []) => {
    if (known(id)) return `go to ${place(id)}`;
    if (!id || seen.includes(id) || --budget < 0) return UNKNOWN;
    const past = [...seen, id];
    const event = events.get(id);
    if (event?.behavior === 'ends' || event?.type === 'end') return finish(event, past);
    if (event) return `${event.behavior === 'emits' ? 'do this' : 'wait for this'}: ${name(event) || code(id)}${sent(id)}. Then ${out(id, past)}`;
    const wait = !joins(id) ? '' : `wait until ${typeOf(id) === 'inclusive' ? 'every path that was started' : 'the work side by side'} is done, then `;
    if (gates.has(id)) return typeOf(id) === 'complex' ? UNKNOWN : wait + out(id, past);
    return questions.has(id) ? `${wait}answer ${question(questions.get(id))}` : UNKNOWN;
  };

  const fresh = (work) => { budget = LIMIT; return work(); };
  function leadsTo(entry) {
    return entry?.next_activity === END ? 'the process ends' : follow(entry?.next_activity || entry?.next_step);
  }

  return {
    decisions,
    /** Is the order kept in flows? */
    drawn: !!all,
    sends,
    /** Where an outcome of a decision leads. A choice between events has the event as its label already. */
    outcome: (d, o) => fresh(() => (plain(d.gateway_type) === 'event-based' && events.get(o?.next_step)?.behavior === 'waits_for' ? out(o.next_step, [o.next_step]) : leadsTo(o))),
    /** What comes after a step, apart from its own decisions. Empty where the next step listed is meant. */
    then: (act) => fresh(() => {
      const own = decisions.filter((d) => d.activity_id === act.id && !d.extra);
      if (own.length) {
        const rest = from(act.id).filter((f) => !own.some((d) => d.id === f.to));
        return own.some((d) => into(d.id).some((f) => f.from === act.id)) && rest.length
          ? `besides the decision, ${rest.map((f) => follow(f.to)).join('; ')}` : '';
      }
      return act.next_activity ? leadsTo(act) : all ? out(act.id, []) : '';
    }),
    /** Where the work begins: every start event of a step, or of the whole process with no step given. */
    begins: (parent = '') => [...events.values()].filter((e) => e.behavior === 'starts' && plain(e.part_of) === parent)
      .map((e) => ({ when: name(e), way: fresh(() => out(e.id, [])) })).filter(({ way }) => way !== UNKNOWN),
    /** Where the flow that leaves a boundary event goes, or nothing. */
    escape: (e) => (from(e.id).length ? fresh(() => out(e.id, [])) : ''),
    /** End events that report a problem are told where they happen, not in the list of exceptions. */
    told: (e) => events.has(e.id),
  };
}
