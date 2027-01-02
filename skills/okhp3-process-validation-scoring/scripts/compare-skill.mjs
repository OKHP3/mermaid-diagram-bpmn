#!/usr/bin/env node
/**
 * compare-skill.mjs
 * Compares the steps in an agent skill with the process diagram that people approved.
 * People read the picture and an agent reads the skill. When only one of them changes,
 * both still look fine, so this lists where they say different things.
 *
 * It needs no process record. Both files have to carry the same ids: `%% pns:act-001` above a
 * shape in the diagram, and (`act-001`) at the end of a step's heading in the skill, as
 * generate-agent-skill.mjs in okhp3-sop-work-instructions writes it. A shape without an id is
 * matched by its name.
 *
 * Usage: node compare-skill.mjs --skill <SKILL.md> --bpmn <bpmn.mmd>
 * Named exports: readSkill(text) → { steps, decisions, begin, ids, notes }, compareSkill(skill, diagram) → { errors, warnings, notes, compared }
 *
 * An error is a step, a decision or an answer that only one side has, or two answers that were swapped.
 * A warning is another difference to look at. A note says what could not be compared, and why.
 * What looks like part of the flow and can't be read or matched has to end up in a note.
 * LEFT_OUT says what this never looks at.
 */

import { readFileSync } from 'node:fs';
import { readBpmnBeta } from './bpmn-beta-reader.mjs';
import { compareAnswers, matchSteps, nameKey } from './compare-answers.mjs';
import { END } from './pns-shape.mjs';

const SEQUENCE = ['sequence', 'conditional', 'default'];
const ACTIVITY = ['task', 'subprocess', 'call'];
/** Gateways where more than one way can be taken, so that no single step comes next. */
const SIDE_BY_SIDE = ['and', 'or', 'complex'];
/** Said after every run without an error or a warning. */
export const LEFT_OUT = 'Not compared: what starts the process, rules, checks, exceptions, messages, repeats, which answer is the default, how the process ends, and lists such as who does what';
/** A name that gains or loses one of these says the opposite. */
const DENIALS = new Set(['not', 'no', 'never', 'without', 'cannot', 'don', 'doesn', 'won', 'can', 't', 'stop', 'skip']);

// ─── Reading the skill ───────────────────────────────────────────────────────
/** "- **Who:** Clerk", also with another bullet, with the colon outside, or indented. */
const FIELD = /^\s*[-*+]\s+\*\*([^*:]{1,40}):?\*\*(.*)$/;
const BULLET = /^\s+[-*+]\s+(.*)$/;
const NUMBER = /^(?:step\s)?(\d{1,4}(?:\.\d{1,4})*)[.):]?(?=\s)/i;
/** Ways that name one place. Anything longer, such as work side by side, is left to a reader. */
const GO = /^go to step (\d{1,4}(?:\.\d{1,4})*)(?:, (.*))?$/i;
const ENDS = /^(?:the process|this side of the process) ends(?: \([^()]*\))?$/i;
/** Words that send the reader somewhere. Where they stand in a line that isn't read, a note says so. */
const LEADS = /\b(?:go(?:es)? (?:on |back )?to step|process ends|continue (?:with|at|to) step)\b/i;
/** Any mention of a step by number, and labels that announce what comes next. */
const POINTS = /\bsteps?\s+\d|^\s*(?:[-*+]\s+|\d+[.)]\s+)?\**(?:then|next|after(?:wards| that)?|continue|proceed)\b\s*:/i;
/** Verbs that send somebody to a step by its name. */
const BACK = /\b(?:go|goes|return|returns|back|proceed|jump|continue|repeat|skip)\b/i;
/** Lines that the generator writes about other things, and that can name a step. */
const OTHER = new Set(['only when', 'made up of', 'note', 'rule', 'check', 'before you start', 'needs', 'produces', 'where', 'uses', 'receives', 'sends', 'done when', 'part of', 'repeat', 'accountable', 'also responsible', 'consult', 'inform', 'basis']);
/** Words that come before a place when more than one thing has to happen on the way. */
const FIRST = /\b(?:side by side|is done|is stopped|stops|wait (?:for|until)|do this|send this|undo what was done|this path ends|otherwise|Then)\b/;

/** Markdown puts a backslash before a sign that it would read as markup. */
const unescape = (text) => text.replace(/\\([!-/:-@[-`{-~])/g, '$1').trim();
const way = (text) => {
  const words = text.trim().replace(/\.$/, '');
  const go = words.match(GO);
  if (go) return LEADS.test(go[2] ?? '') || /; /.test(go[2] ?? '') && FIRST.test(go[2]) ? undefined : { number: go[1], name: unescape((go[2] ?? '').replace(/ *\(`[^`]*`\)$/, '')) };
  return ENDS.test(words) ? { ends: true } : undefined;
};

/** What a comment hides is no instruction. Its lines stay, empty, so that nothing moves together. */
function withoutComments(text) {
  let out = '';
  let at = 0;
  for (let open = text.indexOf('<!--'); open >= 0; open = text.indexOf('<!--', at)) {
    const close = text.indexOf('-->', open + 4);
    if (close < 0) break;
    out += text.slice(at, open) + '\n'.repeat(text.slice(open, close).split('\n').length - 1);
    at = close + 3;
  }
  return out + text.slice(at);
}

/** "### 2. Inspect the item (`act-002`) ##" → its number, its text and its id. */
function heading(line) {
  const level = line.match(/^ {0,3}(#{1,6})(?=\s|$)/)?.[1].length;
  if (!level) return undefined;
  let text = line.trim().slice(level).trim();
  let end = text.length;
  while (text[end - 1] === '#') end -= 1;
  if (end < text.length && (end === 0 || /\s/.test(text[end - 1]))) text = text.slice(0, end).trim();
  let id = '';
  const open = text.lastIndexOf('(`');
  if (open >= 0 && text.endsWith('`)') && !text.slice(open + 2, -2).includes('`')) {
    id = text.slice(open + 2, -2).trim();
    text = text.slice(0, open).trim();
  }
  const number = text.match(NUMBER);
  return { level, id, number: number?.[1], text: unescape(number ? text.slice(number[0].length) : text) };
}

/** "Yes: go to step 4, Ship the order." A label can hold a colon too, so the way is looked for first. */
function outcome(text) {
  const first = text.indexOf(': ');
  for (let at = first, tries = 0; at >= 0 && tries < 20; at = text.indexOf(': ', at + 1), tries += 1) {
    const found = way(text.slice(at + 2));
    if (found && at > first && (LEADS.test(text.slice(first, at)) || FIRST.test(text.slice(first, at)))) break;
    if (found) return { label: text.slice(0, at), to: found };
  }
  return { label: first < 0 ? text : text.slice(0, first), to: undefined };
}

/** "Is it in stock? Sales decides. Basis: …" → the question, who decides, and the kind of choice. */
function question(text) {
  const words = text.replace(/^Wait until the work side by side is done\. /, '');
  const first = words.indexOf('What happens first decides.');
  const nobody = words.indexOf('The record doesn\'t say who decides.');
  const kind = first >= 0 ? 'event' : words.includes('More than one answer can apply.') ? 'or' : 'xor';
  if (first >= 0 || nobody >= 0) return { asks: words.slice(0, first >= 0 ? first : nobody), by: nobody >= 0 ? 'not recorded' : '', kind };
  const at = words.indexOf(' decides.');
  if (at < 0) return { asks: words, by: '', kind };
  const before = words.slice(0, at);
  const ends = ['? ', '. ', '! ', '… '].map((sign) => before.lastIndexOf(sign));
  // A role can have a period in it, as in "Sr. Manager", so a question mark counts before anything else.
  const start = ends[0] >= 0 ? ends[0] : Math.max(...ends);
  return start < 0 ? { asks: words, by: '', kind } : { asks: before.slice(0, start + 1), by: unescape(before.slice(start + 2)), kind };
}

/**
 * The steps and decisions of a SKILL.md.
 * @param {string} markdown
 */
export function readSkill(markdown) {
  const text = withoutComments(String(markdown).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'));
  const steps = [];
  const decisions = [];
  const notes = [];
  const errors = [];
  let begin;
  let step;
  let decision;
  let fence;
  const lost = (line) => notes.push(`${where()}: this line may send the agent somewhere, and can't be read: "${line.trim().slice(0, 80)}"`);
  const stepIds = new Set([...text.matchAll(/^#{2,6} .*\(`([^`\n]{1,200})`\)/gm)].map(([, id]) => id));
  const mentions = (line, own) => [...line.matchAll(/`([^`]{1,200})`/g)].some(([, id]) => id !== own && stepIds.has(id));
  const where = () => (step ? step.id : 'the skill');
  /** A heading without an id, until a line under it shows that it is a step. */
  let bare;
  const headings = [];
  const candidates = [];
  /** What the steps say, for a look whether an event is named there. */
  const said = [];
  const unnamed = () => { if (bare) notes.push(`"${bare}" looks like a step, and has no id that this can read, so it isn't compared. Write the id at the end of the heading, such as (\`act-001\`)`); bare = undefined; };
  for (const line of text.split('\n')) {
    const mark = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1];
    if (fence) { if (mark?.startsWith(fence) && !line.trim().slice(mark.length)) fence = undefined; continue; }
    if (mark) { fence = mark; continue; }
    const head = heading(line);
    if (head) {
      decision = undefined;
      bare = head.id && head.level > 1 ? undefined : line.trim().slice(0, 80);
      if (bare) headings.push({ level: head.level, text: bare });
      if (bare && (/^#+\s+(?:step\s+)?\d/i.test(bare) || /\bact-\d/.test(bare))) unnamed();
      // A heading without an id inside a step belongs to the step.
      if (!head.id && step && head.level > step.level) continue;
      step = head.id && head.level > 1 ? { id: head.id, level: head.level, number: head.number, description: head.text, who: [], then: [], decisions: 0 } : undefined;
      if (step) steps.push(step);
      continue;
    }
    if (step || /\*\*Begin/i.test(line)) said.push(line);
    const field = line.match(FIELD);
    const name = field?.[1].trim().toLowerCase();
    // (`gw-001`): comes after a decision, a rule or an exception.
    const rest = field ? field[2].trim().replace(/^:\s*/, '') : '';
    if (['who', 'then', 'decide'].includes(name)) unnamed();
    if (name === 'decide') {
      const id = rest.match(/^\(`([^`]+)`\)\s*:?\s*/);
      const { asks, by, kind } = question(id ? rest.slice(id[0].length) : rest);
      decision = { id: id?.[1] ?? '', activity_id: step?.id ?? '', description: unescape(asks), by, kind, outcomes: [] };
      decisions.push(decision);
      if (step) step.decisions += 1;
      continue;
    }
    const answer = decision && !field && line.match(BULLET);
    if (answer) {
      const { label, to } = outcome(answer[1]);
      decision.outcomes.push({ label: unescape(label.replace(/ \(when nothing else applies\)$/, '')), to });
      continue;
    }
    if (line.trim()) decision = undefined;
    if (step && name === 'who') step.who.push(unescape(rest));
    else if (step && name === 'then') step.then.push(way(rest) ?? { unread: true });
    else if (name === 'begin') {
      if (!step) begin = begin ? { unread: true } : way(rest) ?? { unread: true };
      else notes.push(`${step.id}: where the work inside it begins isn't compared`);
    } else if (!step && /^\s*\*\*Begin:?\*\*/i.test(line)) begin = begin ? { unread: true } : way(line.replace(/^\s*\*\*Begin:?\*\*:?/i, '')) ?? { unread: true };
    // What happens when something goes wrong is told in words, and is compared by nobody here.
    else if (step && name === 'if') step.exceptions = true;
    else if (LEADS.test(line) && step) lost(line);
    else if (step && !OTHER.has(name) && (POINTS.test(line) || mentions(line, step.id))) lost(line);
    else if (step && !OTHER.has(name) && BACK.test(line)) candidates.push({ id: step.id, line });
    else if (!step && steps.length === 0 && /\b(?:begin|start)s?\b.*\bsteps?\s+\d/i.test(line)) lost(line);
  }
  const at = new Set(steps.map(({ level }) => level));
  for (const { level, text: title } of headings) if (at.has(level) && !notes.some((note) => note.startsWith(`"${title}"`))) { bare = title; unnamed(); }
  for (const { id, line } of candidates) {
    if (steps.some((s) => s.id !== id && spaced(s.description).length > 2 && spaced(line).includes(spaced(s.description)))) notes.push(`${id}: this line may send the agent somewhere, and can't be read: "${line.trim().slice(0, 80)}"`);
  }
  const byNumber = new Map();
  for (const s of steps) {
    if (!s.number) continue;
    if (byNumber.has(s.number)) errors.push(`the skill has two steps with the number ${s.number}`);
    else byNumber.set(s.number, s);
  }
  /** The id of a place, or nothing where the words don't name one. A number that no step has is a mistake in the skill. */
  const idOf = (to, from) => {
    if (!to || to.unread) return undefined;
    if (to.ends) return END;
    const target = byNumber.get(to.number);
    if (!target) { errors.push(`${from} goes to step ${to.number}, which the skill doesn't have`); return undefined; }
    const like = to.name ? likeness(to.name, target.description) : 'same';
    if (like !== 'same') (like === 'different' ? errors : notes).push(`${from} goes to step ${to.number} and calls it "${to.name}", but step ${to.number} is "${target.description}"`);
    return target.id;
  };
  const done = steps.map(({ then, who, level, ...rest }, i) => {
    for (const [label, values] of [['**Who:**', who], ['**Then:**', then]]) if (values.length > 1) notes.push(`${rest.id}: the skill has more than one ${label} line there, and only the first is compared`);
    // A step that is made up of others, or is the last of them, is followed by more than the next heading says.
    const nested = rest.number?.includes('.') || steps[i + 1]?.number?.includes('.');
    return { ...rest, who: who[0] ?? '', says: then.length > 0, next: then.length ? idOf(then[0], rest.id) : nested ? undefined : steps[i + 1]?.id ?? END };
  });
  return {
    steps: done,
    decisions: decisions.map((d) => ({ ...d, outcomes: d.outcomes.map(({ label, to }) => ({ label, next_activity: idOf(to, `${d.id || 'a decision'}, "${label}"`) ?? '' })) })),
    begin: begin ? idOf(begin, 'the beginning') ?? '' : done[0]?.id,
    words: spaced(unescape(said.join(' '))),
    ids: new Set([...text.matchAll(/`([^`\n]{1,200})`/g)].map(([, id]) => id)),
    notes, errors,
  };
}

// ─── Reading the diagram ─────────────────────────────────────────────────────
/**
 * The first steps that the arrows lead to from here, and the gateways and events on the way.
 * With a reason when that can't be said. It goes up to the gateways in `stops`, and not past them.
 */
function follow(starts, { bySource, byId, stepOf }, stops = new Set()) {
  const steps = new Set();
  const passed = new Set();
  const queue = [...starts];
  let reason = '';
  while (queue.length) {
    const id = queue.pop();
    if (passed.has(id)) continue;
    const at = byId.get(id);
    if (!at) { reason ||= 'an arrow leads out of the diagram'; continue; }
    if (stepOf.has(id)) { steps.add(stepOf.get(id)); continue; }
    if (ACTIVITY.includes(at.kind)) { reason ||= `it leads to "${at.label || at.id}", which the skill doesn't have`; continue; }
    passed.add(id);
    if (stops.has(id)) continue;
    if (at.subtype === 'link' && at.throwing) { reason ||= 'the diagram goes on at a link'; continue; }
    if (at.kind === 'gateway' && SIDE_BY_SIDE.includes(at.subtype)) reason ||= 'the diagram has work side by side there';
    const next = bySource.get(id) ?? [];
    if (next.length) queue.push(...next); else steps.add(END);
  }
  return { steps, passed, reason };
}

/** The text as it reads, with case, spaces and a period at the end set aside. */
const plain = (text) => String(text ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim().replace(/\.$/, '').toLowerCase();
/** The words alone, with a space on both sides, so that no word is found inside another. */
const spaced = (text) => ` ${plain(text).replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()} `;
/** Equal, equal but for small words and signs, the short form of the other, or different. */
function likeness(a, b) {
  if (plain(a) === plain(b)) return 'same';
  if (nameKey(a) === nameKey(b)) return 'near';
  const [few, many] = [nameKey(a).split(' '), nameKey(b).split(' ')].sort((x, y) => x.length - y.length);
  const denials = (words) => words.filter((word) => DENIALS.has(word)).sort().join(' ');
  return few.every((word) => many.includes(word)) && denials(few) === denials(many) ? 'short' : 'different';
}

/** A step inside a sub-process, or one with steps of its own. */
const isNested = (node, holds) => node.parentId !== undefined || holds.has(node.id);

// ─── Comparing ───────────────────────────────────────────────────────────────
/**
 * @param {ReturnType<typeof readSkill>} skill
 * @param {{ nodes: object[], flows: object[], lanes: object[], pools: object[] }} drawing  what readBpmnBeta gives
 */
export function compareSkill(skill, drawing) {
  const { steps, decisions } = skill;
  // A skill that was written from a diagram without `%% pns:` lines has the diagram's own ids.
  const own = new Set([...steps, ...decisions].map(({ id }) => id).filter(Boolean));
  const diagram = { ...drawing, nodes: drawing.nodes.map((n) => (!n.trace && own.has(n.id) ? { ...n, trace: n.id } : n)) };
  const errors = [...skill.errors];
  const warnings = [];
  const notes = [...skill.notes];
  const count = new Map();
  for (const { id } of steps) count.set(id, (count.get(id) ?? 0) + 1);
  for (const [id, times] of count) if (times > 1) errors.push(`the skill has ${times} steps with the id ${id}`);
  const about = new Map(steps.map((s) => [s.id, s.description]));
  const nameOf = (id) => (id === END ? 'the end' : `${id} "${about.get(id) ?? ''}"`);
  const some = (ids) => [...ids].map(nameOf).join(' or ');
  const byId = new Map(diagram.nodes.map((n) => [n.id, n]));
  const stepOf = matchSteps(steps, diagram.nodes);
  const bySource = new Map();
  for (const f of diagram.flows) if (SEQUENCE.includes(f.kind)) bySource.set(f.source, [...(bySource.get(f.source) ?? []), f.target]);
  const arrows = (id) => bySource.get(id) ?? [];
  const map = { bySource, byId, stepOf };
  const drawn = new Map();
  for (const node of diagram.nodes) if (stepOf.has(node.id)) drawn.set(stepOf.get(node.id), [...(drawn.get(stepOf.get(node.id)) ?? []), node]);
  const holds = new Set(diagram.nodes.filter((n) => n.attachedTo === undefined).map((n) => n.parentId));
  const labels = new Map([...diagram.lanes, ...diagram.pools].map(({ id, label }) => [id, label || id]));
  /** The lane that a shape is in, or the pool where there are no lanes. */
  const placeOf = (node) => labels.get(node.laneId) ?? labels.get(node.poolId) ?? '';

  for (const { id } of steps) if (!drawn.has(id)) errors.push(`${nameOf(id)} is in the skill and not in the diagram`);
  for (const node of diagram.nodes) {
    const called = `line ${node.line}: "${node.label || node.id}"${node.trace ? ` (${node.trace})` : ''}`;
    if (ACTIVITY.includes(node.kind) && !stepOf.has(node.id)) {
      // A frame around steps that the skill does have says nothing new.
      if (!node.trace && diagram.nodes.some((n) => n.parentId === node.id && stepOf.has(n.id))) notes.push(`${called} is in the diagram and not in the skill. The skill does have steps that are inside it`);
      else errors.push(`${called} is in the diagram and not in the skill`);
    }
    if (node.attachedTo !== undefined) notes.push(`${called} interrupts or accompanies "${byId.get(node.attachedTo)?.label || node.attachedTo}" in the diagram. What happens then isn't compared`);
    else if (node.kind === 'event' && !stepOf.has(node.id) && !['start', 'end'].includes(node.position) || (node.kind === 'event' && node.trace && !stepOf.has(node.id))) {
      if (!skill.ids.has(node.trace) && !(node.label && skill.words.includes(spaced(node.label)))) notes.push(`${called} is an event in the diagram, and the skill names neither its id nor its words`);
    }
  }

  // ── Where the work begins ──
  const starts = diagram.nodes.filter((n) => n.kind === 'event' && n.position === 'start' && n.parentId === undefined);
  if (!skill.begin) notes.push('where the work begins can\'t be compared, because the skill names no single first step');
  else if (starts.length !== 1) notes.push(`where the work begins can't be compared, because the diagram has ${starts.length || 'no'} start event${starts.length > 1 ? 's' : ''}`);
  else {
    const first = follow(arrows(starts[0].id), map);
    if (first.reason) notes.push(`where the work begins can't be compared, because ${first.reason.replace(/^it /, 'the start ')}`);
    else if (first.steps.size !== 1 || !first.steps.has(skill.begin)) warnings.push(`line ${starts[0].line}: the skill begins with ${nameOf(skill.begin)}, and the diagram with ${some(first.steps)}`);
  }

  // ── Each step: its name, who does it and what comes next ──
  for (const step of steps) {
    const nodes = drawn.get(step.id) ?? [];
    for (const node of nodes) {
      const like = node.label ? likeness(node.label, step.description) : 'none';
      const both = `line ${node.line}: ${step.id} is called "${step.description}" in the skill, and "${node.label || 'nothing'}" in the diagram`;
      if (like === 'different') warnings.push(both);
      else if (like !== 'same') notes.push(both);
      const place = placeOf(node);
      if (!place || !step.who || step.who === 'not recorded') notes.push(`${step.id}: who does it can't be compared, because ${place ? 'the skill' : 'the diagram'} doesn't say`);
      else if (plain(place) !== plain(step.who)) (nameKey(place) === nameKey(step.who) ? notes : warnings).push(`line ${node.line}: ${nameOf(step.id)} is done by ${step.who} in the skill, and by ${place} in the diagram`);
      else if (node.laneId !== undefined && diagram.lanes.filter((lane) => plain(lane.label || lane.id) === plain(place)).length > 1) notes.push(`line ${node.line}: ${step.id} is done by ${place}, and the diagram has more than one lane with that name`);
    }
    if (!nodes.length) continue;
    const unread = (reason) => notes.push(`${step.id}: what comes next can't be compared, because ${reason}`);
    if (nodes.length > 1) { unread('the diagram has the step more than once'); continue; }
    // Where its answers lead is compared below.
    if (step.decisions) { if (step.says) unread('the skill has both a decision and a next step there'); continue; }
    if (!step.next) { unread('the skill doesn\'t name one step there'); continue; }
    const [node] = nodes;
    const out = arrows(node.id);
    if (isNested(node, holds)) { unread('it is part of a sub-process, or has steps inside'); continue; }
    if (out.length !== 1) { unread(`${out.length ? 'more than one arrow leaves' : 'no arrow leaves'} it in the diagram`); continue; }
    const after = follow(out, map);
    if (after.reason) unread(after.reason);
    else if (!after.steps.has(step.next)) warnings.push(`line ${node.line}: after ${nameOf(step.id)} the skill goes to ${nameOf(step.next)}, and the diagram to ${some(after.steps)}`);
    else if (after.steps.size > 1) warnings.push(`line ${node.line}: after ${nameOf(step.id)} the diagram has a choice, and the skill always goes to ${nameOf(step.next)}`);
  }

  // ── Each decision: its answers, its kind, who decides and where it stands ──
  const choices = [];
  const answers = compareAnswers({ activity_sequence: { activities: steps }, decision_points: decisions }, diagram, { source: 'skill', choices });
  errors.push(...answers.errors);
  warnings.push(...answers.warnings);
  const taken = new Set(choices.map(({ node }) => node.id));
  const known = new Set(decisions.map((d) => d.id).filter(Boolean));
  for (const node of diagram.nodes) {
    // One way out is no choice. Such a gateway only brings paths together.
    if (node.kind !== 'gateway' || taken.has(node.id) || arrows(node.id).length < 2 || (node.trace && known.has(node.trace))) continue;
    if (!node.trace && node.subtype !== 'and') notes.push(`line ${node.line}: "${node.label || node.id}" has more than one way out in the diagram, and can't be matched to a decision in the skill`);
    if (node.trace) errors.push(`line ${node.line}: decision "${node.label || node.id}" (${node.trace}) is in the diagram and not in the skill`);
  }
  answers.checks.forEach(({ reason }, i) => {
    const { id, description, outcomes } = decisions[i];
    const called = id || `"${description}"`;
    if (outcomes.length < 2) notes.push(`${called}: fewer than two answers can be read in the skill. Write each on a line of its own below the decision, such as "  - Yes: go to step 3, Ship the order."`);
    else if (reason?.startsWith('the diagram has no choice')) errors.push(`decision ${called} is in the skill, and ${reason}`);
    else if (reason) notes.push(`${called}: ${reason}`);
    if (!choices.some(({ decision }) => decision === i)) notes.push(`${called}: its question, its answers, who decides and where it stands were not compared`);
  });
  /** Is one step inside the other? A way that comes to a stage also comes to what is in it. */
  const around = (id) => (drawn.get(id) ?? []).flatMap((n) => { const up = []; for (let at = byId.get(n.parentId); at; at = byId.get(at.parentId)) up.push(stepOf.get(at.id)); return up; });
  for (const { decision: index, node, spare, answers: found } of choices) {
    const decision = decisions[index];
    const id = decision.id || `"${decision.description}"`;
    for (const { line, answer, target } of spare) {
      const told = `line ${line}: decision ${id} has an answer in the diagram that ${spare.length + found.length > decision.outcomes.length ? 'the skill doesn\'t have' : 'can\'t be matched to one in the skill'}: ${answer ? `"${answer}"` : 'one without words'}, to "${byId.get(target)?.label || target}"`;
      (spare.length + found.length > decision.outcomes.length ? errors : notes).push(told);
    }
    if (spare.length + found.length < decision.outcomes.length) {
      for (const o of decision.outcomes) if (!found.some((f) => f.label === o.label)) errors.push(`line ${node.line}: decision ${id} has an answer in the skill that the diagram doesn't have: "${o.label}"`);
    }
    for (const { label, next, answer, line, steps: reached, unknown } of found) {
      if (plain(answer) !== plain(label) && !(label === 'otherwise' && !answer)) notes.push(`line ${line}: an answer of ${id} is "${label}" in the skill, and ${answer ? `"${answer}"` : 'has no words'} in the diagram`);
      const more = [...reached].filter((step) => step !== next && !around(step).includes(next) && !around(next).includes(step));
      if (next && reached.has(next) && (more.length || unknown.length)) warnings.push(`line ${line}: ${id}, "${label}" leads only to ${nameOf(next)} in the skill, and in the diagram also to ${[...more.map(nameOf), ...unknown.map((n) => `"${n.label || n.id}"`)].join(' and ')}`);
    }
    const kind = node.kind === 'gateway' ? node.subtype : 'xor';
    if (kind !== decision.kind) (kind === 'and' ? errors : warnings).push(`line ${node.line}: decision ${id} is ${{ xor: 'one answer out of several', or: 'one or more answers', event: 'whatever happens first' }[decision.kind]} in the skill, and ${{ and: 'all ways side by side', or: 'one or more ways', event: 'whatever happens first', 'event-gateway': 'whatever happens first', xor: 'one way out of several' }[kind] ?? `a ${kind} gateway`} in the diagram`);
    if (node.kind === 'gateway' && plain(node.label) !== plain(decision.description)) notes.push(`line ${node.line}: ${id} asks "${decision.description}" in the skill, and "${node.label || 'nothing'}" in the diagram. See that the answers mean the same`);
    const place = placeOf(node);
    // "Sr. Manager decides." can be cut at its period. Then the rest of the role stands at the end of the question.
    const whole = /\.\s/.test(place) && plain(place).endsWith(` ${plain(decision.by)}`) && plain(`${decision.description} ${decision.by}`).endsWith(` ${plain(place)}`);
    if (place && decision.by === 'not recorded') notes.push(`${id}: who decides can't be compared, because the skill says that nobody recorded it`);
    else if (decision.by && place && plain(place) !== plain(decision.by) && !whole) (nameKey(place) === nameKey(decision.by) ? notes : warnings).push(`line ${node.line}: ${decision.by} decides ${id} in the skill, and it stands with ${place} in the diagram`);
    const from = (drawn.get(decision.activity_id) ?? [])[0];
    if (!from || from.id === node.id) continue;
    if (follow(arrows(from.id), map).passed.has(node.id)) continue;
    if (isNested(from, holds) || node.parentId !== undefined) notes.push(`${id}: whether it follows ${decision.activity_id} can't be compared, because one of them is inside a sub-process`);
    else warnings.push(`line ${node.line}: decision ${id} belongs to ${nameOf(decision.activity_id)} in the skill, and doesn't come right after it in the diagram`);
  }
  for (const step of steps) {
    const own = new Set(choices.filter(({ decision }) => decisions[decision].activity_id === step.id).map(({ node }) => node.id));
    const [node, twin] = drawn.get(step.id) ?? [];
    if (!own.size || !node || twin || own.has(node.id)) continue;
    const beside = follow(arrows(node.id), map, own);
    if (isNested(node, holds)) continue;
    if (beside.steps.size) warnings.push(`line ${node.line}: ${nameOf(step.id)} also leads to ${some(beside.steps)} in the diagram, without the decision that the skill has there`);
    else if (beside.reason) notes.push(`${step.id}: what comes before its decision can't be compared, because ${beside.reason}`);
  }
  for (const { id, outcomes } of decisions) {
    const ends = outcomes.filter((o) => o.next_activity === END).map((o) => `"${o.label}"`);
    if (ends.length > 1) notes.push(`${id || 'a decision'}: ${ends.join(' and ')} both end the process, and how it ends isn't compared`);
  }
  return {
    errors: [...new Set(errors)], warnings: [...new Set(warnings)], notes: [...new Set(notes)],
    compared: { steps: [drawn.size, steps.length], decisions: [answers.checks.filter((c) => c.compared).length, decisions.length] },
  };
}

// ─── CLI entrypoint ───────────────────────────────────────────────────────────
const USAGE = 'Usage: node compare-skill.mjs --skill <SKILL.md> --bpmn <bpmn.mmd>';

/** Exit 0: nothing contradicts. Exit 1: an error or a warning to look at. Exit 2: bad arguments, or a file that can't be compared. */
function main(argv) {
  const stop = (message) => { console.error(message); console.error(USAGE); process.exitCode = 2; };
  if (argv.includes('--help')) { console.log(USAGE); return; }
  const texts = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i].match(/^--(skill|bpmn)$/)?.[1];
    if (!name) { stop(`Unknown argument: ${argv[i]}`); return; }
    if (!argv[i + 1] || argv[i + 1].startsWith('--')) { stop(`${argv[i]} needs a file path.`); return; }
    try { texts[name] = readFileSync(argv[i + 1], 'utf8'); } catch (error) { stop(`Cannot read the ${argv[i]} file ${argv[i + 1]}: ${error.message}`); return; }
  }
  for (const name of ['skill', 'bpmn']) if (texts[name] === undefined) { stop(`--${name} is required.`); return; }
  const skill = readSkill(texts.skill);
  if (!skill.steps.length) { stop('The skill has no step that this can read. A step is a heading that ends with its id, such as: ### 1. Check the order (`act-001`)'); return; }
  const diagram = readBpmnBeta(texts.bpmn);
  const broken = diagram.issues.filter((i) => i.severity === 'error');
  if (broken.length) { stop(`The diagram has an error on line ${broken[0].line}: ${broken[0].message}`); return; }
  const { errors, warnings, notes, compared } = compareSkill(skill, diagram);
  console.log(`Steps on both sides: ${compared.steps.join(' of ')}. Decisions compared: ${compared.decisions.join(' of ')}.`);
  for (const note of notes) console.log(`NOTE: ${note}. Look at it by hand.`);
  for (const warning of warnings) console.log('WARN:', warning);
  for (const error of errors) console.error('ERROR:', error);
  if (errors.length || warnings.length) process.exitCode = 1;
  else console.log(notes.length ? 'No difference found in what could be compared. Read the notes before you call it a match.' : 'The steps, names, roles, order and answers are the same.');
  console.log(`${LEFT_OUT}.`);
}

if (process.argv[1]?.endsWith('compare-skill.mjs')) main(process.argv.slice(2));
