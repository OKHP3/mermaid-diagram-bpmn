#!/usr/bin/env node
/**
 * compare-answers.mjs
 * Compares where each answer leads in the record with where it leads in the diagram.
 * Two answers that were swapped still draw a tidy diagram, so nothing in the diagram
 * alone can show it. The record says where each answer has to go.
 *
 * Usage: node compare-answers.mjs --pns <pns.yaml> --bpmn <bpmn.mmd>
 * Named exports: compareAnswers(pns, diagram, { source, choices }) → { errors, warnings, checks }, matchSteps(activities, nodes), nameKey(text)
 *
 * Every decision gets an entry in `checks`, also one that could not be compared, with
 * the reason. Only what both files say is compared. Nothing is guessed from the words.
 */

import { readFileSync } from 'node:fs';
import { readBpmnBeta } from './bpmn-beta-reader.mjs';
import { loadDocument } from './parse-yaml-minimal.mjs';
import { END, normalizePns } from './pns-shape.mjs';

const SEQUENCE = ['sequence', 'conditional', 'default'];
const ACTIVITY = ['task', 'subprocess', 'call'];
/** What the end of a stage can set off, for a boundary event on the stage to catch. */
const CAUGHT = ['error', 'escalation', 'cancel'];
const SMALL_WORDS = new Set(['a', 'an', 'the', 'of', 'to', 'for', 'and', 'or', 'with', 'on', 'in', 'at', 'by', 'from', 'its', 'their']);

/** Text or a number. A list or a map where a name belongs says nothing. */
const word = (value) => (value === null || value === undefined || typeof value === 'object' ? '' : String(value));
const plain = (text) => word(text).normalize('NFKC').trim().toLowerCase();
/** Signs that turn an answer around if they get lost with the punctuation. */
const SIGNS = [[/<=|=<|≤/g, ' upto '], [/>=|=>|≥/g, ' atleast '], [/<>|!=|≠/g, ' unequal '], [/</g, ' below '], [/>/g, ' above ']];
const wordsOf = (text) => SIGNS.reduce((all, [sign, name]) => all.replace(sign, name), plain(text)).split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
/** A name with case, punctuation and small words set aside. */
export const nameKey = (text) => wordsOf(text).filter((part) => !SMALL_WORDS.has(part)).join(' ');
/** An answer keeps its small words: "from stock" and "to stock" are not the same. */
const answerKey = (text) => wordsOf(text).join(' ');
const list = (value) => (Array.isArray(value) ? value : []);
const push = (map, key, value) => { if (map.has(key)) map.get(key).push(value); else map.set(key, [value]); };

/**
 * Which activity of the record each drawn step is: by its `%% pns:` line, or else by its
 * name. Where several steps share a name, only one with the same id on both sides counts.
 */
export function matchSteps(activities, nodes) {
  const ids = new Set(activities.map((a) => a.id));
  const traced = new Map();
  const drawn = new Map();
  const recorded = new Map();
  for (const n of nodes) {
    // A record may count an event as a step. Only its own line can say so.
    if (ids.has(n.trace) && (ACTIVITY.includes(n.kind) || n.kind === 'event')) push(traced, n.trace, n);
    else if (ACTIVITY.includes(n.kind) && nameKey(n.label)) push(drawn, nameKey(n.label), n);
  }
  for (const a of activities) push(recorded, nameKey(a.description), a);
  const byNode = new Map();
  for (const act of activities) {
    const key = nameKey(act.description);
    let own = traced.get(act.id) ?? drawn.get(key) ?? [];
    if (!traced.has(act.id) && (own.length > 1 || recorded.get(key).length > 1)) own = own.filter((n) => n.id === act.id);
    for (const node of own) byNode.set(node.id, act.id);
  }
  return byNode;
}

/** The way that carries each answer. The same text comes first, then the same words, if only one answer and one way have them. */
function matchAnswers(outcomes, ways) {
  const labels = ways.map((w) => w.answer);
  /** Where a text stands in a list, if it stands there once. */
  const only = (texts, key) => (texts.filter((t) => t === key).length === 1 ? texts.indexOf(key) : -1);
  const own = outcomes.map((o) => word(o?.label));
  const matched = own.map((label) => {
    if (!label) return undefined;
    if (labels.some((l) => l && plain(l) === plain(label))) return ways[only(labels.map(plain), plain(label))];
    const key = answerKey(label);
    return key && only(own.map(answerKey), key) >= 0 ? ways[only(labels.map(answerKey), key)] : undefined;
  });
  // One answer and one way left over belong together: a default way often has no label.
  const spare = ways.filter((w) => !matched.includes(w));
  if (matched.filter(Boolean).length === own.length - 1 && spare.length === 1 && !spare[0].answer) matched[matched.indexOf(undefined)] = spare[0];
  return matched;
}

/**
 * @param {object} record  a PNS
 * @param {{ nodes: object[], flows: object[] }} diagram  what readBpmnBeta gives
 * @param {{ source?: string, choices?: object[] }} [options]  what to call the record in a message, and a list that gets
 *   each choice taken for a decision: the gateway, where its answers lead, and the ways that no answer fits
 */
export function compareAnswers(record, diagram, { source = 'record', choices: choicesFound } = {}) {
  const pns = normalizePns(record) ?? {};
  const activities = list(pns.activity_sequence?.activities).filter((a) => word(a?.id)).map((a) => ({ ...a, id: word(a.id) }));
  const decisions = list(pns.decision_points).map((d) => ({ ...d, id: word(d?.id) || '(no id)', activity_id: word(d?.activity_id), description: word(d?.description) }));
  const { nodes, flows } = diagram;
  const errors = [];
  const warnings = [];
  const checks = [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const stepOf = matchSteps(activities, nodes);
  const drawnSteps = new Set(stepOf.values());
  const about = new Map(activities.map((a) => [a.id, word(a.description)]));
  const nameOf = (id) => (id === END ? 'the end' : `${id} "${about.get(id) ?? ''}"`);
  const flowsOut = new Map();
  const messagesOut = new Map();
  const entered = new Set();
  for (const f of flows) {
    if (SEQUENCE.includes(f.kind)) { entered.add(f.target); if (byId.has(f.target)) push(flowsOut, f.source, f); }
    if (f.kind === 'message') push(messagesOut, f.source, f);
  }
  const out = (id) => flowsOut.get(id) ?? [];
  const inside = new Map();
  const boundary = new Map();
  for (const n of nodes) {
    if (n.attachedTo !== undefined) push(boundary, n.attachedTo, n);
    else if (n.parentId !== undefined && !entered.has(n.id)) push(inside, n.parentId, n.id);
  }
  /** Where a stage goes on when it ends at `node`: at the event that catches it, or after the stage. */
  const afterStage = (node) => {
    if (!CAUGHT.includes(node.subtype)) return out(node.parentId).map((f) => f.target);
    return (boundary.get(node.parentId) ?? []).filter((b) => b.subtype === node.subtype).flatMap((b) => out(b.id).map((f) => f.target));
  };

  /**
   * The first steps that a way comes to, past gateways and events. `unknown` holds what the
   * record doesn't have, and `around` the stages that hold the steps found.
   */
  const firstSteps = (start, stage) => {
    const found = { steps: new Set(), around: new Set(), unknown: [] };
    const seen = new Set();
    const queue = [start].flat();
    while (queue.length) {
      const id = queue.pop();
      if (seen.has(id)) continue;
      seen.add(id);
      const node = byId.get(id);
      if (stepOf.has(id) || ACTIVITY.includes(node.kind)) {
        for (let up = byId.get(node.parentId); up; up = byId.get(up.parentId)) if (stepOf.has(up.id)) found.around.add(stepOf.get(up.id));
        // The record may name the stage, or the first step in it. What else the stage holds is no news.
        const first = inside.has(id) ? firstSteps(inside.get(id), id).steps : new Set();
        if (stepOf.has(id)) found.steps.add(stepOf.get(id));
        else if (!first.size) found.unknown.push(node);
        first.forEach((step) => found.steps.add(step));
        continue;
      }
      const messages = messagesOut.get(id) ?? [];
      // A stage can throw an escalation on its way, and the event that catches it starts a second way.
      if (node.position === 'intermediate' && node.throwing && node.subtype === 'escalation' && node.parentId !== undefined && node.parentId !== stage) queue.push(...afterStage(node));
      for (const f of messages) if (byId.has(f.target)) queue.push(f.target);
      const next = out(id);
      if (next.length) next.forEach((f) => queue.push(f.target));
      else if (node.throwing && node.subtype === 'link') found.unknown.push(node);
      else if (node.parentId !== undefined) {
        if (node.parentId === stage) continue;
        const onward = afterStage(node);
        if (onward.length) queue.push(...onward);
        else if (CAUGHT.includes(node.subtype)) found.unknown.push(node);
        // The stage has no way on, so the stage around it ends here too.
        else if (byId.get(node.parentId)?.parentId !== undefined) queue.push(...endOf(byId.get(node.parentId), stage, found));
        else found.steps.add(END);
      } else {
        found.steps.add(END);
        // Who gets the message or the signal may be a step in another pool.
        if (node.subtype === 'signal' || (messages.length && !messages.some((f) => byId.has(f.target)))) found.unknown.push(node);
      }
    }
    return found;
  };
  /** Past the end of a stage that has no way on, up to a stage that has one. */
  function endOf(node, stage, found) {
    for (let at = node; at; at = byId.get(at.parentId)) {
      if (at.parentId === stage && stage !== undefined) return [];
      if (at.parentId === undefined) break;
      if (out(at.parentId).length) return out(at.parentId).map((f) => f.target);
    }
    found.steps.add(END);
    return [];
  }

  const choiceAt = (node) => ({
    node,
    ways: out(node.id).map((f) => ({ flow: f, line: f.line, target: f.target, answer: f.label || (node.subtype === 'event' ? byId.get(f.target).label : '') || '' })),
  });
  /** Every choice between a drawn step and the next steps, also past other gateways, the nearest first. */
  const choicesAfter = (stepId) => {
    const found = [];
    const seen = new Set();
    const queue = [stepId];
    const own = new Set(queue);
    for (let at = 0; at < queue.length; at += 1) {
      const id = queue[at];
      if (seen.has(id)) continue;
      seen.add(id);
      const node = byId.get(id);
      if (!own.has(id) && (ACTIVITY.includes(node.kind) || stepOf.has(id))) continue;
      const next = out(id);
      if (next.length > 1 && (own.has(id) ? next.some((f) => f.label) : node.kind === 'gateway' && node.subtype !== 'and')) found.push(choiceAt(node));
      if (next.length) next.forEach((f) => queue.push(f.target));
      else if (node.parentId !== undefined) queue.push(...afterStage(node));
    }
    return found;
  };

  const questionOf = (d) => nameKey(d.description);
  /** The choices that are this decision. `sure` holds the ones that ask in the same words, because "refused?" turns yes and no around. */
  const choicesOf = (decision) => {
    const traced = nodes.filter((n) => n.kind === 'gateway' && n.trace === decision.id && out(n.id).length > 1);
    const asks = ({ node }) => node.kind !== 'gateway' || !nameKey(node.label) || !questionOf(decision) || nameKey(node.label) === questionOf(decision);
    if (traced.length) {
      const choices = traced.map(choiceAt);
      return { sure: choices.filter(asks), choices };
    }
    if (!drawnSteps.has(decision.activity_id)) return { reason: `no step in the diagram matches ${decision.activity_id || 'its activity'}` };
    const rivals = decisions.filter((d) => d !== decision && d.activity_id === decision.activity_id);
    const perStep = [...stepOf].filter(([, act]) => act === decision.activity_id).map(([id]) => choicesAfter(id));
    const after = [...new Map(perStep.flat().map((c) => [c.node.id, c])).values()];
    if (!after.length) return { reason: `the diagram has no choice after ${decision.activity_id}` };
    const isFree = ({ node }) => !decisions.some((d) => d !== decision && d.id === node.trace);
    const isNamed = ({ node }) => node.kind === 'gateway' && questionOf(decision) && nameKey(node.label) === questionOf(decision);
    const free = after.filter(isFree);
    // A stage and the gateway behind it may ask the same question again, so the nearest one counts.
    const named = perStep.map((some) => some.filter(isFree).find(isNamed)).filter(Boolean);
    if (named.length && !rivals.some((d) => questionOf(d) === questionOf(decision))) {
      // Another gateway there without a name, or with the same one, may be the one that is meant.
      const other = perStep.some((some) => some.filter((c) => isFree(c) && (isNamed(c) || !nameKey(c.node.label))).length > 1);
      const choices = [...new Map(named.map((c) => [c.node.id, c])).values()];
      return { sure: other ? [] : choices, choices };
    }
    if (after.length > 1 || free.length < 1 || rivals.length) return { reason: `more than one choice or decision follows ${decision.activity_id}, and none is marked as this one. Give the gateway the name of the decision, or a line %% pns:${decision.id}` };
    return { sure: free.filter(asks), choices: free };
  };

  for (const [index, decision] of decisions.entries()) {
    const { id } = decision;
    const skip = (reason) => checks.push({ decision_id: id, compared: false, reason });
    const outcomes = list(decision.outcomes).filter((o) => o && typeof o === 'object').map((o) => ({ label: word(o.label), next_activity: word(o.next_activity) }));
    const targets = outcomes.map((o) => o.next_activity || undefined);
    if (targets.filter(Boolean).length < 2) { skip(`the ${source} says where fewer than two of its answers lead`); continue; }
    const { choices, sure, reason } = choicesOf(decision);
    if (reason) { skip(reason); continue; }

    const open = new Set();
    let compared = 0;
    for (const choice of choices) {
      const { node, ways } = choice;
      const matched = matchAnswers(outcomes, ways);
      choicesFound?.push({
        decision: index, node,
        spare: ways.filter((w) => !matched.includes(w)).map(({ line, answer, target }) => ({ line, answer, target })),
        answers: outcomes.flatMap((o, i) => (matched[i] ? [{ label: o.label, next: o.next_activity, answer: matched[i].answer, line: matched[i].line, ...firstSteps(matched[i].target) }] : [])),
      });
      if (!matched.some(Boolean)) { open.add('its answers are worded differently in the diagram'); continue; }
      const reach = new Map(ways.map((w) => [w, firstSteps(w.target)]));
      const reaches = (way, target) => reach.get(way).steps.has(target) || reach.get(way).around.has(target);
      const mayReach = (way, target) => reaches(way, target) || reach.get(way).unknown.length > 0;
      const drawnAs = node.kind === 'gateway' && node.label ? node.label : '';
      const title = `${id}${decision.description ? ` "${decision.description}"` : ''}${drawnAs && nameKey(drawnAs) !== questionOf(decision) ? `, drawn as "${drawnAs}"` : ''}`;
      outcomes.forEach((o, i) => {
        const way = matched[i];
        const target = targets[i];
        if (!target) { open.add(`the ${source} doesn't say where "${o.label}" leads`); return; }
        if (!way) { open.add(`"${o.label}" can't be matched to one answer in the diagram`); return; }
        if (target !== END && !drawnSteps.has(target)) { open.add(`${target} is not drawn as a step in the diagram`); return; }
        const { steps, unknown } = reach.get(way);
        if (reaches(way, target)) {
          // Where two answers come to the same next choice, a swap would look the same.
          const twin = matched.findIndex((w, k) => w && k !== i && targets[k] && targets[k] !== target
            && mayReach(way, targets[k]) && mayReach(w, target) && mayReach(w, targets[k]));
          if (twin >= 0) open.add(`${[i, twin].sort((a, b) => a - b).map((n) => `"${outcomes[n].label}"`).join(' and ')} come together before the next step`);
          else compared += 1;
          return;
        }
        if (unknown.length) { open.add(`"${o.label}" leads to something that the ${source} doesn't have, "${unknown[0].label || unknown[0].id}"`); return; }
        // Swapped means that the diagram gives this place to an answer that the record sends elsewhere.
        const other = matched.find((w, k) => w && k !== i && targets[k] && targets[k] !== target && reaches(w, target));
        const stages = nodes.filter((n) => stepOf.get(n.id) === target).flatMap((n) => { const up = []; for (let at = byId.get(n.parentId); at; at = byId.get(at.parentId)) up.push(stepOf.get(at.id)); return up; });
        if (!other && stages.some((stage) => steps.has(stage))) { open.add(`"${o.label}" leads into the stage that holds ${target}, and other steps come before it`); return; }
        compared += 1;
        const message = `line ${way.line}: decision ${title}: "${o.label}" leads to ${nameOf(target)} in the ${source}, and to ${[...steps].map(nameOf).join(' and ') || 'nothing'} in the diagram`;
        if (other && sure.includes(choice)) errors.push(`${message}. There ${other.answer ? `"${other.answer}"` : 'another answer'} leads to ${nameOf(target)}`);
        else {
          warnings.push(message);
          open.add(`"${o.label}" leads somewhere else in the diagram than in the ${source}`);
        }
      });
    }
    checks.push({ decision_id: id, compared: compared > 0, ...(open.size ? { reason: [...open].join('; ') } : {}) });
  }
  return { errors, warnings, checks };
}

// ─── CLI entrypoint ───────────────────────────────────────────────────────────
const USAGE = 'Usage: node compare-answers.mjs --pns <pns.yaml> --bpmn <bpmn.mmd>';

/** Exit 0: nothing contradicts the record. Exit 1: an error or a warning to look at. Exit 2: bad arguments or an unreadable file. */
async function main(argv) {
  const stop = (message) => { console.error(message); console.error(USAGE); process.exit(2); };
  if (argv.includes('--help')) { console.log(USAGE); return; }
  const paths = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i].match(/^--(pns|bpmn)$/)?.[1];
    if (!name) stop(`Unknown argument: ${argv[i]}`);
    if (!argv[i + 1] || argv[i + 1].startsWith('--')) stop(`${argv[i]} needs a file path.`);
    paths[name] = argv[i + 1];
  }
  for (const name of ['pns', 'bpmn']) if (!paths[name]) stop(`--${name} is required.`);
  let pns;
  let text;
  try { pns = await loadDocument(paths.pns); } catch (error) { stop(`Cannot read the --pns file ${paths.pns}: ${error.message}`); }
  try { text = readFileSync(paths.bpmn, 'utf8'); } catch (error) { stop(`Cannot read the --bpmn file ${paths.bpmn}: ${error.message}`); }
  const diagram = readBpmnBeta(text);
  const broken = diagram.issues.filter((i) => i.severity === 'error');
  if (broken.length) stop(`The diagram has an error on line ${broken[0].line}: ${broken[0].message}`);
  const { errors, warnings, checks } = compareAnswers(pns, diagram);
  const compared = checks.filter((c) => c.compared).length;
  console.log(`Decisions compared: ${compared} of ${checks.length}`);
  for (const c of checks) if (c.reason) console.log(`NOTE: ${c.decision_id}: ${c.reason}. Compare it by hand.`);
  for (const w of warnings) console.log('WARN:', w);
  for (const e of errors) console.error('ERROR:', e);
  if (errors.length || warnings.length) process.exitCode = 1;
}

if (process.argv[1]?.endsWith('compare-answers.mjs')) await main(process.argv.slice(2));
