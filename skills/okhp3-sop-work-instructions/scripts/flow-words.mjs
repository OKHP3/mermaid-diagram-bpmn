/**
 * flow-words.mjs
 * Says in words where a step, a decision or an exception of a process record leads.
 *
 * A record made from a diagram keeps its order in `activity_sequence.flows`. There, the next
 * step listed can be another branch, and a flow can lead to an event or a gateway, which has
 * no step number. A record without flows leads by `next_activity` only.
 *
 * Named export: flowWords(pns, steps) → see the return value. It has no command line.
 */

import { list, plain, text } from './generate-story-page.mjs';
import { END } from './pns-shape.mjs';

/** What stands in a phrase where the record says nothing. */
export const UNKNOWN = 'not recorded. Stop and ask';
const SEQUENCE = ['sequence', 'conditional', 'default'];
/** The role that a record made from a diagram gives to a step without a pool or lane. */
export const NOBODY = 'role-unassigned-lane';
/** An id as code. A backtick in it would end the code early, and none may follow an exclamation mark: see text(). */
export const code = (id) => '`' + plain(id).replace(/`/g, "'").replace(/!$/, '! ') + '`';
export const roleWords = (view, id) => (!plain(id) || id === NOBODY ? 'not recorded' : text(view.roleName(id)));
/** End events that report a problem instead of a result. */
const PROBLEMS = ['error', 'escalation', 'cancel'];
/** More words than this for one arrow helps nobody, and a tangle of gateways can go on for ever. */
const LIMIT = 60;

/**
 * @param {object} pns - The record, in its current shape
 * @param {{ byId: Map<string, object>, numbers: Map<string, string>, view: object }} steps - The steps and their numbers by id, and what reader(pns) gives
 */
export function flowWords(pns, { byId, numbers, view }) {
  const number = (id) => numbers.get(id);
  const role = (id) => roleWords(view, id);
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
  /** The role of the step that is being written. An event of anybody else is said with its role. */
  let current;
  const other = (event) => (plain(event.actor_role_id) && event.actor_role_id !== NOBODY && event.actor_role_id !== current ? ` (${role(event.actor_role_id)})` : '');
  const name = (event) => {
    const s = plain(event.description || event.name);
    return /^(?:[a-z]+ )?(?:start|intermediate|end) event$/.test(s) ? '' : text(s);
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
  /** Where the work can go from here, also when an exception takes over. */
  const onward = (id) => [...from(id), ...exceptions.filter((e) => e.attached_to === id).flatMap((e) => from(e.id))].map((f) => f.to);
  const reach = (starts, stops) => {
    const found = new Set();
    const queue = [...starts];
    while (queue.length) {
      const id = queue.pop();
      if (found.has(id) || stops.has(id)) continue;
      found.add(id);
      queue.push(...onward(id));
    }
    return found;
  };
  /** Everything that one path can reach while another one, which began at the same place, is still open. */
  const open = new Set();
  const splits = [
    ...[...gates.keys()].filter((id) => typeOf(id) === 'parallel'),
    ...[...questions.keys()].filter((id) => typeOf(id) === 'inclusive'),
    ...byId.keys(), ...events.keys(),
  ].map((id) => [id, from(id).map((f) => [f.to])]);
  // Work beside a step goes on beside whatever follows the step.
  for (const e of exceptions.filter((x) => x.interrupting === false)) splits.push([e.id, [from(e.id).map((f) => f.to), from(e.attached_to).map((f) => f.to)]]);
  for (const [id, branches] of splits.filter(([, ways]) => ways.length > 1)) {
    const each = branches.map((starts) => reach(starts, new Set([id])));
    // Only a gateway that every path comes to brings them all together.
    const closed = new Set([id, ...[...each[0]].filter((at) => joins(at) && each.every((found) => found.has(at)))]);
    for (const at of reach(branches.flat(), closed)) open.add(at);
  }

  // ── Messages between the sides of a process ───────────────────────────────
  const pool = (id) => list(pns.roles_and_raci?.roles).find((r) => [r?.role_id, r?.source_element_id].includes(id) || r?.role_id === `role-${id}`);
  const place = (id) => {
    if (known(id)) return `step ${number(id)}, ${text(byId.get(id).description || id)}`;
    const event = events.get(id);
    if (event) return `${name(event) ? `"${name(event)}"` : code(id)}${other(event)}`;
    const boundary = exceptions.find((e) => e.id === id && known(e.attached_to));
    if (boundary) return `"${name(boundary) || code(id)}" on step ${number(boundary.attached_to)}`;
    return pool(id) ? text(pool(id).role_name || id) : code(id);
  };
  /** Who gets a message from here, or nothing. */
  const sends = (id) => messages.filter((f) => f.from === id).map((f) => `${plain(f.label) ? `"${text(f.label)}"` : 'a message'} to ${place(f.to)}`).join('; ');
  /** What a message brings here, and from whom. */
  const receives = (id) => messages.filter((f) => f.to === id).map((f) => `${plain(f.label) ? `"${text(f.label)}"` : 'a message'} from ${place(f.from)}`).join('; ');
  const sent = (id) => (sends(id) ? `. This sends ${sends(id)}` : '');

  // ── Where things lead ─────────────────────────────────────────────────────
  let budget = LIMIT;
  /** One arrow. A label on an arrow that leaves a step is a condition. On a parallel gateway it is only a name. */
  const along = (f, seen) => {
    const way = follow(f.to, seen);
    if (gates.has(f.from) || f.kind === 'sequence' || (!known(f.from) && from(f.from).length === 1)) return way;
    return f.kind === 'default' ? `otherwise${plain(f.label) ? ` ("${text(f.label)}")` : ''}: ${way}` : plain(f.label) ? `if "${text(f.label)}": ${way}` : way;
  };
  const out = (id, seen) => {
    const next = from(id);
    const chosen = !gates.has(id) && next.some((f) => f.kind !== 'sequence');
    const ways = next.map((f) => along(f, seen));
    if (ways.length < 2) return ways[0] ?? UNKNOWN;
    return chosen ? ways.join('; ') : `do all of these, side by side: ${ways.join('; ')}`;
  };

  /** What follows when a step that is made up of others is done. */
  const after = (whole, seen) => {
    const own = decisions.find((d) => d.activity_id === whole.id && !d.extra);
    const next = from(whole.id).length ? out(whole.id, seen) : own ? `answer ${question(own)}` : whole.next_activity ? leadsTo(whole) : UNKNOWN;
    return next === UNKNOWN ? '' : `, then ${next}`;
  };

  /** In a record without flows, the last part of a step leads where the whole step does. */
  const wrap = (act, tried = []) => {
    const whole = byId.get(act.part_of);
    if (!whole || tried.includes(whole) || [...byId.values()].filter((a) => a.part_of === whole.id).at(-1) !== act) return '';
    if (plain(whole.repeats)) return `step ${number(whole.id)} is done once. Repeat it, or go on from there`;
    const next = after(whole, []) || (wrap(whole, [...tried, whole]) && `, then ${wrap(whole, [...tried, whole])}`);
    return next && `step ${number(whole.id)} is done${next}`;
  };

  /** The exception that catches a problem, and the step it is on. A catcher without a name catches every one. */
  const catches = (event) => {
    const called = (e) => (/ event on /.test(plain(e.description)) ? '' : name(e).toLowerCase());
    const tried = new Set();
    for (let at = event.part_of; known(at) && !tried.has(at); at = byId.get(at).part_of) {
      tried.add(at);
      const here = exceptions.filter((e) => e.attached_to === at && e.trigger === event.trigger);
      const same = here.filter((e) => name(event) && called(e) === name(event).toLowerCase());
      const fits = same.length ? same : here.filter((e) => !name(event) || !called(e));
      if (fits.length) return { at, by: fits.length === 1 && fits[0] };
    }
    return undefined;
  };
  /** The words for a step that is made up of others, when all of it is done. */
  const complete = (whole, seen) => (plain(whole.repeats) ? `step ${number(whole.id)} is done once. Repeat it, or go on from there` : `step ${number(whole.id)} is done${after(whole, seen)}`);
  const leaves = (e, seen) => (from(e.id).length ? out(e.id, seen) : plain(e.handling) ? text(e.handling) : UNKNOWN);

  /** A problem leaves the step by the exception that catches it, there or further out. */
  const caught = (event, label, seen) => {
    const own = exceptions.find((e) => e.id === event.id);
    if (plain(own?.handling)) return `step ${number(event.part_of)} stops${label}: ${text(own.handling)}`;
    const { at, by } = catches(event) ?? {};
    if (!at) return `step ${number(event.part_of)} stops${label}. What to do then is ${UNKNOWN}`;
    if (!by) return `step ${number(at)} stops${label}. Which of its exceptions applies is ${UNKNOWN}`;
    if (by.interrupting === false) {
      // The end is still an end: when nothing else is left inside, the step is done as usual.
      const whole = byId.get(event.part_of);
      return `this path ends${label}. Step ${number(at)} is not stopped. At the same time: ${leaves(by, seen)}. When any other work in step ${number(whole.id)} is done too, ${complete(whole, seen)}`;
    }
    // A cancel end also takes back what was finished inside the step.
    const undo = event.trigger === 'cancel' ? undoing({ part_of: at }) : '';
    return `step ${number(at)} stops${label}${undo ? `. Undo what was done: ${undo}. Then` : ', then'} ${leaves(by, seen)}`;
  };

  /** The steps that undo others in the same part of the process. */
  const inside = (id, whole, tried = []) => !plain(whole) || (known(id) && !tried.includes(id) && (byId.get(id).part_of === whole || inside(byId.get(id).part_of, whole, [...tried, id])));
  const undoing = (event) => exceptions.filter((e) => e.trigger === 'compensation' && inside(e.attached_to, event.part_of)).flatMap((e) => {
    const undo = (all ?? []).find((f) => f.kind === 'association' && f.from === e.id && known(f.to));
    return undo ? [`if step ${number(e.attached_to)} was done, do step ${number(undo.to)}, ${text(byId.get(undo.to).description || undo.to)}`] : [];
  }).join('; ');

  const finish = (event, seen) => {
    const label = `${name(event) ? ` (${name(event)})` : ''}`;
    if (event.trigger === 'compensation' && undoing(event)) return `undo what was done: ${undoing(event)}. Then ${finish({ ...event, trigger: null }, seen)}`;
    // A message that no arrow carries further is still sent.
    if (event.trigger === 'message' && name(event) && !sends(event.id)) return `send this: ${name(event)}${other(event)}. Then ${finish({ ...event, trigger: null, description: null, name: null }, seen)}`;
    const whole = byId.get(event.part_of);
    if (whole && PROBLEMS.includes(event.trigger)) return caught(event, label, seen) + sent(event.id);
    const at = messages.length ? 'this side of the process ends' : 'the process ends';
    const together = open.has(event.id) && event.trigger !== 'terminate';
    const done = !whole ? at : plain(whole.repeats) ? `step ${number(whole.id)} is done once` : `step ${number(whole.id)} is done`;
    const next = !whole ? '' : plain(whole.repeats) ? '. Repeat it, or go on from there' : after(whole, seen);
    return together ? `this path ends${label}${sent(event.id)}. When any other work side by side is done too, ${done}${next}` : `${done}${label}${sent(event.id)}${next}`;
  };

  /** What a flow leads to. `seen` stops at a circle that has no step in it. */
  const follow = (id, seen = []) => {
    if (known(id)) return `go to ${place(id)}`;
    if (!id || seen.includes(id) || --budget < 0) return UNKNOWN;
    const past = [...seen, id];
    const event = events.get(id);
    if (event?.behavior === 'ends' || event?.type === 'end') return finish(event, past);
    if (event?.behavior === 'emits' && PROBLEMS.includes(event.trigger)) {
      const { at, by } = catches(event) ?? {};
      if (at && by?.interrupting !== false) return caught(event, name(event) ? ` (${name(event)})` : '', past);
      if (by) return `do all of these, side by side${name(event) ? ` (${name(event)})` : ''}: ${leaves(by, past)}; ${out(id, past)}`;
    }
    const undo = event?.trigger === 'compensation' && undoing(event);
    if (undo) return `undo what was done${name(event) ? ` (${name(event)})` : ''}${other(event)}: ${undo}. Then ${out(id, past)}`;
    if (event) return `${event.behavior === 'emits' ? 'do this' : 'wait for this'}: ${name(event) || code(id)}${other(event)}${sent(id)}. Then ${out(id, past)}`;
    const wait = !joins(id) ? '' : `wait until ${typeOf(id) === 'inclusive' ? 'every path that was started' : 'the work side by side'} is done, then `;
    if (gates.has(id)) return typeOf(id) === 'complex' ? UNKNOWN : wait + out(id, past);
    return questions.has(id) ? `${wait}answer ${question(questions.get(id))}` : UNKNOWN;
  };

  /** A step that undoes another one: the diagram ties it to a compensation event, not to a flow. */
  const undoes = (id) => (all ?? []).find((f) => f.kind === 'association' && f.to === id && exceptions.some((e) => e.id === f.from));
  /** Each phrase starts with a full budget, and is said to the role that does the step. */
  const begin = (stepId) => { budget = LIMIT; current = byId.get(stepId)?.actor_role_id; };
  function leadsTo(entry) {
    return entry?.next_activity === END ? 'the process ends' : follow(entry?.next_activity || entry?.next_step);
  }

  return {
    decisions,
    /** Is the order kept in flows? */
    drawn: !!all,
    sends: (id) => { begin(id); return sends(id); },
    receives: (id) => { begin(id); return receives(id); },
    /** Does a decision wait for other work first? */
    waits: (d) => joins(d.id),
    /** Where an outcome of a decision leads. A choice between events mostly has the event as its label already. */
    outcome: (d, o) => {
      begin(d.activity_id);
      const same = plain(d.gateway_type) === 'event-based' && events.get(o?.next_step)?.behavior === 'waits_for'
        && plain(o.label) === plain(events.get(o.next_step).description);
      return same ? out(o.next_step, [o.next_step]) : leadsTo(o);
    },
    /** What comes after a step, apart from its own decisions. Empty where the next step listed is meant. */
    then: (act) => {
      begin(act.id);
      const own = decisions.filter((d) => d.activity_id === act.id && !d.extra && list(d.outcomes).length);
      if (own.length) {
        const rest = from(act.id).filter((f) => !own.some((d) => d.id === f.to));
        return own.some((d) => into(d.id).some((f) => f.from === act.id)) && rest.length
          ? `besides the decision, ${rest.map((f) => along(f, [])).join('; ')}` : '';
      }
      return act.next_activity ? leadsTo(act) : all ? (undoes(act.id) && !from(act.id).length ? 'the undoing is done. Go on from where it was asked for' : out(act.id, [])) : wrap(act);
    },
    /** Where the work begins: every start event of a step, or of the whole process with no step given. */
    begins: (parent = '') => [...events.values()].filter((e) => e.behavior === 'starts' && plain(e.part_of) === parent)
      .map((e) => { begin(); return { when: name(e), way: out(e.id, []) }; }).filter(({ way }) => way !== UNKNOWN),
    /** Where the flow that leaves a boundary event goes, or nothing. */
    escape: (e) => {
      const undo = (all ?? []).find((f) => f.from === e.id && known(f.to) && undoes(f.to) === f);
      begin(e.activity_id);
      return from(e.id).length ? out(e.id, []) : undo ? `to undo this step, ${follow(undo.to)}` : '';
    },
    /** End events that report a problem are told where they happen, not in the list of exceptions. */
    told: (e) => events.has(e.id),
  };
}
