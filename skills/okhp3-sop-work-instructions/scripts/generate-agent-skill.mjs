#!/usr/bin/env node
/**
 * generate-agent-skill.mjs
 * Turns a validated process record into an Agent Skill: a SKILL.md that an agent
 * follows step by step, and a copy of the record that the skill was written from.
 *
 * The copy shows later what the skill was written from. When the record changes, write the
 * skill again and compare the two.
 * Stories people told about the process stay out of both files.
 *
 * Usage: node generate-agent-skill.mjs <pns.yaml> --out <folder> [--name skill-name] [--draft]
 * Named export: generateAgentSkill(pns, { name, draft, problems }) → { valid, errors, warnings, name, skill, record }
 */

import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadDocument } from './parse-yaml-minimal.mjs';
import { reader } from './generate-sop.mjs';
import { byStep, ended, list, plain, sentence, text } from './generate-story-page.mjs';
import { normalizePns } from './pns-shape.mjs';
import { NOBODY, UNKNOWN, code, flowWords, roleWords } from './flow-words.mjs';
import { validatePns } from './validate-pns.mjs';
import { toYaml } from './write-yaml-minimal.mjs';

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const CONFIRMED = ['validated', 'packaged', 'published'];

/** Cut at a word, so that a header field stays inside its limit. */
const cut = (value, max) => {
  const s = plain(value);
  return s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$|[\ud800-\udbff]$/, '')}…`;
};
const word = (value) => plain(value).toLowerCase();
/** An open question that has to be answered before anyone relies on the process. validate-pns.mjs reads the marks the same way. */
const settled = (q) => ['true', 'yes'].includes(word(q?.resolved));
const blocks = (q) => !['', 'false', 'no'].includes(word(q?.must_resolve_before_publish)) && !settled(q);
/** Steps can list a thing by its name, or as an entry that has one. */
const thing = (item) => plain(typeof item === 'object' ? item?.name ?? item?.system_name : item);
const several = (label, items) => `${label}${items.length > 1 ? 's' : ''} ${items.join(', ')}`;
/** An id in brackets, or nothing where the record has none. */
const tag = (id) => (plain(id) ? ` (${code(id)})` : '');
/** Some hosts put a word that the user typed in place of $1, also in "$1,000". With a backslash it stays an amount. */
const literal = (lines) => lines.map((line, i) => (i > lines.indexOf('---', 1) ? line.replace(/\$(?=\d|ARGUMENTS)/g, '\\$&') : line));
/**
 * Characters that change or hide what a reader sees, and three or more zero-width or blank ones in a row, which can
 * spell a message. One or two in a row stay: emoji, Persian and many other scripts are written with them.
 */
const HIDDEN = /[\x00-\x08\x0e-\x1f\x7f-\x9f\u202d\u202e\u{e0000}-\u{e007f}]|[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2060-\u2064\u206a-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff9-\ufffb\u{e0100}-\u{e01ef}]{3,}/gu;
/** The flags of England, Scotland and Wales are a black flag and letters that nobody sees. */
const FLAG = /\u{1f3f4}\u{e0067}\u{e0062}(?:\u{e0065}\u{e006e}\u{e0067}|\u{e0073}\u{e0063}\u{e0074}|\u{e0077}\u{e006c}\u{e0073})\u{e007f}/gu;
/** Every text in the record with the place where it stands. The name of a field is text too. */
const texts = (value, at = '') => (typeof value === 'string' ? [[at, value]] : value && typeof value === 'object'
  ? Object.entries(value).flatMap(([key, entry]) => {
    const place = Array.isArray(value) ? `${at}[${key}]` : at ? `${at}.${key}` : key;
    return [...(Array.isArray(value) ? [] : [[place, key]]), ...texts(entry, place)];
  }) : []);
const hiddenIn = (pns) => {
  for (const [place, value] of texts(pns)) {
    const found = value.replace(FLAG, '').match(HIDDEN);
    if (!found) continue;
    const codes = [...new Set(found.join(''))].map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`);
    return `"${cut(value.replace(HIDDEN, ''), 80)}" holds characters that a reader can't see but an agent can: ${codes.slice(0, 5).join(', ')}${codes.length > 5 ? ' and more' : ''} in ${place.replace(HIDDEN, '')}. Remove them from the record`;
  }
  return '';
};
/** Words that a person writes where a source says nothing. */
const NOTHING = /^(?:none|n\/a|not applicable|(?:none|not) recorded)\.?$/;
/** Entries of a section that no step could show, because they are not written as a list of maps. */
const SECTIONS = ['business_rules', 'decision_points', 'exception_paths', 'controls_and_compliance', 'kpis', 'open_questions'];
const misshapen = (pns) => SECTIONS.flatMap((section) => {
  const value = pns[section];
  const isMap = (entry) => typeof entry === 'object' && !Array.isArray(entry);
  if (!plain(value) || (isMap(value) && !Object.keys(value).length) || NOTHING.test(word(value))) return [];
  if (!Array.isArray(value)) return [`${section} has to be a list of entries with fields, or [] when there are none. As it is, nothing checks it and the skill can leave it out`];
  // An open question can be a line of text. The skill shows it as it is.
  const lost = value.filter((entry) => plain(entry) && !isMap(entry) && section !== 'open_questions');
  return lost.map((entry) => `${section} has an entry without fields, which would be left out of the skill: "${cut(entry, 80)}"`);
});
const slug = (value) => plain(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').slice(0, 64).replace(/^-+|-+$/g, '');

/** Each step followed by the steps inside it, so that a part is never far from its whole. */
const nested = (steps) => {
  const ids = new Set(steps.map((a) => a.id));
  const out = [];
  const add = (act) => {
    if (out.includes(act)) return;
    out.push(act);
    steps.filter((a) => a.part_of === act.id).forEach(add);
  };
  steps.filter((a) => !ids.has(a.part_of)).forEach(add);
  steps.forEach(add);
  return out;
};

/**
 * @param {object} input - Parsed pns.yaml object
 * @param {{ name?: string, draft?: boolean, problems?: string[] }} [options] - `problems` are the errors that validate-pns.mjs found
 */
export function generateAgentSkill(input, { name, draft = false, problems = [] } = {}) {
  const pns = normalizePns(input);
  const fail = (...errors) => ({ valid: false, errors, warnings: [], name: '', skill: '', record: '' });
  if (!pns || typeof pns !== 'object' || Array.isArray(pns)) return fail('pns must be a non-null object');
  // Stories were told for a purpose their teller agreed to. An agent's instructions are not that purpose.
  const { step_stories: stories, ...rest } = pns;
  const hidden = hiddenIn(rest);
  if (hidden) return fail(hidden);
  problems = [...problems, ...misshapen(pns)];
  const view = reader(pns);
  const steps = nested(view.activities.filter((a) => a?.id));
  if (!steps.length) return fail('activity_sequence.activities is empty, so there are no steps to follow');
  const blocking = list(pns.open_questions).filter(blocks);
  const confirmed = CONFIRMED.includes(pns.status) && !blocking.length && !problems.length;
  if (blocking.length && !draft) {
    return fail(...blocking.map((q) => `Open question "${plain(q.question || q.id)}" has to be answered before anyone relies on this process. Answer it in the record first, or pass --draft to get a skill that says so`));
  }
  if (CONFIRMED.includes(pns.status) && problems.length && !draft) {
    return fail(...problems, `The record says "${plain(pns.status)}" but doesn't pass validation. Correct it, or pass --draft to get a skill that says so`);
  }
  const retired = pns.status === 'deprecated';
  if (retired && !draft) return fail('pns.status is "deprecated": this process is retired. Use the record that replaced it');
  if (!confirmed && !draft) {
    return fail(`pns.status is "${plain(pns.status) || 'draft'}". An agent would act on steps that nobody has confirmed. Validate the record first, or pass --draft to get a skill that says so`);
  }
  const skillName = name ?? slug(pns.process_name);
  if (!NAME.test(skillName) || skillName.length > 64) {
    return fail(`"${skillName}" can't be a skill name. Pass --name with lowercase letters, digits and single hyphens, 64 characters at most`);
  }

  const warnings = [];
  const nameless = view.activities.filter((a) => a && !a.id).length;
  if (nameless) warnings.push(`${nameless} step(s) have no id and are left out of the skill`);
  const matrix = byStep(pns.roles_and_raci ?? {}, new Set(steps.map((a) => a.id)), 'raci_matrix', 'activity_id');
  const known = new Set(steps.map((a) => a.id));
  // 2.1 is the first step inside step 2. A record without parts gives 1, 2, 3.
  const numbers = new Map();
  const count = {};
  for (const a of steps) {
    const parent = numbers.get(a.part_of);
    count[parent ?? ''] = (count[parent ?? ''] ?? 0) + 1;
    numbers.set(a.id, `${parent ? `${parent}.` : ''}${count[parent ?? '']}`);
  }
  const number = (id) => numbers.get(id);
  const byId = new Map(steps.map((a) => [a.id, a]));
  const role = (id) => roleWords(view, id);
  const rules = byStep(pns, known, 'business_rules', 'applies_to');
  const checks = byStep(pns, known, 'controls_and_compliance', 'activities_covered');
  const flow = flowWords(pns, { byId, numbers, view });
  const decisions = byStep({ decision_points: flow.decisions }, known, 'decision_points', 'activity_id');
  // A record made from a diagram names the step in attached_to, and the kind of event in trigger.
  const exceptions = byStep({ exception_paths: list(pns.exception_paths).filter((e) => e && !flow.told(e))
    .map((e) => (e.attached_to && !e.activity_id ? { ...e, activity_id: e.attached_to, trigger: e.description || e.trigger } : e)) }, known, 'exception_paths', 'activity_id');
  const notes = byStep({ notes: list(pns.activity_sequence.annotations) }, known, 'notes', 'about');

  const upper = (s) => s && s[0].toUpperCase() + s.slice(1);
  const starts = (parent) => flow.begins(parent).map(({ when, way }, _, every) => (every.length > 1 && when ? `when "${when}": ${way}` : way)).join('. Or ');
  const then = (act) => {
    const way = flow.then(act);
    if (way.includes(UNKNOWN)) warnings.push(`Step "${plain(act.id)}": the record doesn't say what comes next, so the skill says to stop and ask`);
    return way && `${way}.`;
  };
  const decide = (act, d) => {
    const ways = list(d.outcomes).map((o) => [o, flow.outcome(d, o)]);
    for (const [o, way] of ways) if (way.includes(UNKNOWN)) warnings.push(`Decision "${plain(d.id)}": the record doesn't say where "${plain(o?.label) || 'an outcome'}" leads`);
    const by = plain(d.owner_role_id) || act?.actor_role_id;
    const type = word(d.gateway_type);
    const decides = type === 'event-based' ? 'What happens first decides.' : by && by !== NOBODY ? `${role(by)} decides.` : 'The record doesn\'t say who decides.';
    return [`- **Decide**${tag(d.id)}: ${flow.waits(d) ? 'Wait until the work side by side is done. ' : ''}${sentence(view.question(d))} ${decides}${type === 'inclusive' ? ' More than one answer can apply.' : ''}${plain(d.criteria) ? ` Basis: ${sentence(d.criteria)}` : ''}`,
      ...ways.map(([o, way]) => `  - ${plain(o?.label) === '(default)' ? 'otherwise' : text(plain(o?.label) || 'unlabeled')}${o?.default === true && plain(o.label) !== '(default)' ? ' (when nothing else applies)' : ''}: ${way}.`)];
  };
  const note = (n) => `- **Note:** ${sentence(n.text || n.description)}`;
  const rule = (r) => `- **Rule**${tag(r.id)}: ${sentence(r.description || r.id)}`;
  const check = (c) => {
    const waiver = /^(?:|none|false|no|no waiver|n\/a)$/.test(word(c.waiver)) ? '' : ` A waiver is recorded: ${sentence(c.waiver)} Ask ${owner} whether it covers this case.`;
    return `- **Check**${tag(c.id)}: ${sentence(c.description || c.id)}${waiver}`;
  };
  const exception = (e) => {
    const way = flow.escape(e);
    // "Continues with" only names the place that the flow leads to. Anything else was written by a person.
    const own = way && /^Continues with:/.test(plain(e.handling)) ? '' : sentence(e.handling);
    if (!own && (!way || way.includes(UNKNOWN))) warnings.push(`Exception "${plain(e.id)}" has no handling, so the skill says to stop and ask`);
    const stay = way.startsWith('to undo') ? '' : e.interrupting === false ? 'Keep going with this step. At the same time:' : e.interrupting === true && way ? 'Stop this step.' : '';
    return [`- **If**${tag(e.id)}: ${sentence(e.trigger || e.description || e.id || 'not recorded')}`, plain(e.trigger) && plain(e.description) && plain(e.description) !== plain(e.trigger) && sentence(e.description), stay, own, way && `${stay.endsWith(':') && !own ? way : upper(way)}.`,
      !own && !way && 'The record says nothing about what to do. Stop and ask.',
      // On a diagram the role is only the lane that the event is drawn in. The flow says who goes on.
      e.owner_role_id && !(e.attached_to && way) && `Handled by: ${role(e.owner_role_id)}.`, e.escalation_path && `Escalation: ${sentence(e.escalation_path)}`].filter(Boolean).join(' ');
  };

  const title = plain(pns.process_name) || 'Unnamed process';
  const trigger = plain(pns.process_box?.trigger);
  // "Ask not recorded" would send nobody anywhere.
  const named = pns.process_owner ? role(pns.process_owner) : '';
  const owner = !named || NOTHING.test(named.toLowerCase()) ? 'the process owner' : named;
  if (!trigger) warnings.push('process_box.trigger is empty, so the description names no moment to use the skill');
  /** Does a role have the step, or one of the steps, that this belongs to? Then its step number says enough. */
  const hasStep = (id, ids) => list(ids).some((step) => byId.get(step)?.actor_role_id === id);
  const paths = list(pns.exception_paths).filter((e) => e && !flow.told(e));
  const handles = (id) => paths.filter((e) => e.owner_role_id === id && !hasStep(id, e.activity_id || e.attached_to)).map((e) => code(e.id));
  const decided = flow.decisions.filter((d) => word(d.gateway_type) !== 'event-based');
  const settles = (id) => decided.filter((d) => d.owner_role_id === id && !hasStep(id, d.activity_id)).map((d) => code(d.id));
  const does = (id) => steps.filter((a) => a.actor_role_id === id && !(byId.get(a.part_of)?.actor_role_id === id)).map((a) => number(a.id));
  /** Things that a role does without a step of its own. */
  const emits = (id) => list(pns.activity_sequence.events).filter((e) => e?.behavior === 'emits' && e.actor_role_id === id).map((e) => (plain(e.description) ? `"${text(e.description)}"` : code(e.id)));
  const who = [...new Set([...steps.map((a) => a.actor_role_id), ...paths.map((e) => e.owner_role_id), ...decided.map((d) => d.owner_role_id),
    ...list(pns.activity_sequence.events).filter((e) => e?.behavior === 'emits').map((e) => e.actor_role_id)])].filter((id) => plain(id));
  const people = who.filter((id) => id !== NOBODY);
  const nests = steps.some((a) => known.has(a.part_of));
  // Hosts read this line before anything else, so what matters most comes first and nothing long pushes it out.
  // Some of them refuse angle brackets here.
  const description = cut([!confirmed && 'Draft: do not rely on it yet.', `Follow the ${cut(title, 150)} process step by step, for one role at a time.`,
    trigger && `Use when: ${cut(ended(plain(trigger)), 450)}`, people.length && `For: ${cut(people.map((r) => view.roleName(r)).join(', '), 300)}.`]
    .filter(Boolean).join(' ').replace(/\s*<\s*/g, ' less than ').replace(/\s*>\s*/g, ' more than '), 1024);

  const lines = ['---', toYaml({ name: skillName }).trimEnd(), `description: ${JSON.stringify(description)}`, 'metadata:',
    `  process-id: ${JSON.stringify(plain(pns.process_id))}`, `  process-record-version: ${JSON.stringify(plain(pns.version))}`,
    `  process-record-status: ${JSON.stringify(plain(pns.status) || 'draft')}`, '---', '', `# ${text(title)}`, ''];
  if (!confirmed) {
    lines.push(`**Draft.** ${retired ? 'This process is retired. Ask what replaced it.' : blocking.length ? 'A question that has to be answered first is still open.' : problems.length && CONFIRMED.includes(pns.status) ? 'The record behind this skill has errors.' : 'Nobody has confirmed the record behind this skill.'} Use it to try the wording, not to do the work.`, '');
    if (problems.length) warnings.push(...problems);
    warnings.push(blocking.length ? `${blocking.length} question(s) that block publication are open: the skill says that it is a draft`
      : problems.length ? `The record has ${problems.length} validation error(s): the skill says that it is a draft` : `pns.status is "${plain(pns.status) || 'draft'}": the skill says that it is a draft`);
  }
  if (plain(pns.babok_core_concepts?.need)) lines.push(sentence(pns.babok_core_concepts.need), '');
  if (plain(pns.process_description)) lines.push(sentence(pns.process_description), '');
  if (trigger) lines.push(`- **Starts when:** ${sentence(trigger)}`);
  const criteria = list(pns.process_box?.criteria).map(plain).filter(Boolean).join('; ');
  if (criteria) lines.push(`- **Finished when:** ${sentence(criteria)}`);
  if (lines.at(-1) !== '') lines.push('');

  lines.push('## How to work', '',
    '1. Find out which role you are helping and which step they are at. Ask if you can\'t tell.',
    '2. Do only the steps of that role, and the exceptions it handles. For a step that belongs to another role, prepare what they need and hand it over.',
    '3. A decision belongs to the role named beside it. Show the facts and the rule that applies, and let that person decide.',
    '4. Before anything that approves, pays, sends, submits or deletes, show exactly what will happen and get a yes to that from the person whose step it is. If the step belongs to an agent or a system, get the yes from the person you work for. Handing work to one of the roles below is not sending, unless that role is outside the organization, such as a customer or a supplier.',
    `5. Where the steps don't cover the case, or an exception doesn't say whether the work goes on, stop and ask ${owner === named ? `the process owner (${owner})` : owner}. If that is who you are helping, say that the record has no answer. Don't fill the gap with what is usual elsewhere. You can still warn about a danger, if you say that the warning isn't from the record.`,
    '6. Go through every check of a step before you finish it. If one fails, or you can\'t tell, stop and ask.',
    '7. When you finish a step, name it by its id and say what came out of it.',
    ...(flow.drawn ? [] : ['8. Take the steps in order, unless a line says where to go. After the last step, the process ends.']),
    ...(nests ? [`${flow.drawn ? 8 : 9}. Step 2.1 is inside step 2. The rules and checks of a step also hold for the steps inside it.`] : []), '',
    '## Who does what', '', ...(who.some((id) => handles(id).length || settles(id).length) ? ['A decision or an exception is listed here only when it comes up at the step of another role.', ''] : []), ...who.map((id) => `- **${id === NOBODY ? 'Role not recorded' : role(id)}:** ${[does(id).length && several('step', does(id)), settles(id).length && several('decision', settles(id)), handles(id).length && several('exception', handles(id)), emits(id).length && emits(id).join(', ')].filter(Boolean).join('; ')}`), '', '## Steps');
  if (starts()) lines.push('', `**Begin:** ${starts()}.`);
  for (const act of steps) {
    lines.push('', `### ${number(act.id)}. ${text(act.description || act.id)} (${code(act.id)})`, '', `- **Who:** ${role(act.actor_role_id)}`, ...view.onlyWhen(act).map((l) => `- **Only when:** ${text(l.replace(/^- \*\*Only when:\*\* /, ''))}`));
    const parts = steps.filter((a) => a.part_of === act.id);
    const begin = starts(act.id);
    if (parts.length && !begin) lines.push(`- **Made up of:** ${several('step', parts.map((a) => number(a.id)))}. This is done when those that apply are.`);
    // This note only says that the steps are listed, which the skill does itself.
    if (plain(act.note) && !/^Sub-process; its steps are listed/.test(act.note)) {
      lines.push(`- **Note:** ${sentence(act.note)}${!parts.length && ['call_activity', 'subprocess'].includes(act.activity_type) ? ' Ask for those steps. They are not in this skill.' : ''}`);
    }
    lines.push(...notes.of(act.id).map(note));
    for (const g of list(pns.activity_sequence.groups)) if (list(g?.members).includes(act.id) && plain(g.name)) lines.push(`- **Part of:** ${text(g.name)}`);
    const raci = matrix.of(act.id);
    for (const [label, key] of [['Also responsible', 'responsible'], ['Accountable', 'accountable'], ['Consult', 'consulted'], ['Inform', 'informed']]) {
      const ids = [...new Set(raci.filter((m) => key !== 'accountable' || !m.accountable_confidence).flatMap((m) => [m[key]].flat()).flatMap((id) => plain(id).split(/\s*[,;]\s*/)))]
        .filter((id) => id && (!['responsible', 'accountable'].includes(key) || id !== act.actor_role_id));
      if (ids.length) lines.push(`- **${label}:** ${ids.map(role).join(', ')}`);
    }
    if (begin) lines.push(`- **Begin:** ${begin}.`);
    if (plain(act.repeats)) lines.push(`- **Repeat:** ${sentence(act.repeats)}`);
    if (plain(act.preconditions)) lines.push(`- **Before you start:** ${sentence(act.preconditions)}`);
    for (const [label, key] of [['Needs', 'inputs'], ['Produces', 'outputs'], ['Where', 'systems']]) {
      const items = list(act[key]).map(thing).filter((item) => item && !item.startsWith('(diagram hint only'));
      if (items.length) lines.push(`- **${label}:** ${items.map(text).join(', ')}`);
    }
    const related = list(pns.activity_sequence.data_objects).filter((d) => list(d?.related_to).includes(act.id)).map((d) => plain(d.name)).filter(Boolean);
    if (related.length) lines.push(`- **Uses:** ${related.map(text).join(', ')}`);
    if (flow.receives(act.id)) lines.push(`- **Receives:** ${flow.receives(act.id)}.`);
    if (flow.sends(act.id)) lines.push(`- **Sends:** ${flow.sends(act.id)}.`);
    // Questions that come up inside a step are answered before the one that follows it.
    const own = decisions.of(act.id).sort((a, b) => Number(!!b.inside) - Number(!!a.inside));
    if (!flow.drawn && own.length > 1) {
      lines.push(`- **${own.length} decisions:** The record doesn't say which one comes first. Get an answer to each before you go on. If they lead to different places, stop and ask.`);
      warnings.push(`Step "${plain(act.id)}" has ${own.length} decisions, and the record doesn't say which one comes first`);
    }
    // One that comes after a wait or another event stands after the line that says so.
    const later = own.filter((d) => d.extra && !d.inside);
    lines.push(...own.filter((d) => !later.includes(d)).flatMap((d) => decide(act, d)), ...rules.of(act.id).map(rule), ...checks.of(act.id).map(check), ...exceptions.of(act.id).map(exception));
    if (plain(act.postconditions)) lines.push(`- **Done when:** ${sentence(act.postconditions)}`);
    const next = then(act);
    if (next) lines.push(`- **Then:** ${next}`);
    lines.push(...later.flatMap((d) => decide(act, d)));
  }
  const targets = list(pns.kpis).filter((k) => plain(k?.target)).map((k) => `- **Target${plain(k.id) ? `** (${code(k.id)})` : '**'}: ${text(k.name || k.id)}: ${sentence(k.target)}`);
  const risks = [pns.process_box?.risks].flat().map((x) => plain(typeof x === 'object' ? x?.description ?? x?.name : x)).filter(Boolean).map((x) => `- **Risk:** ${sentence(x)}`);
  const whole = [...targets, ...risks, ...notes.rest.map(note), ...rules.rest.map(rule), ...checks.rest.map(check), ...exceptions.rest.map(exception)];
  if (whole.length) lines.push('', '## For the whole process', '', ...whole);
  if (decisions.rest.length) lines.push('', '## Decisions without a step', '', ...decisions.rest.flatMap((d) => decide(null, d)));
  const open = list(pns.open_questions).filter((q) => !settled(q));
  if (open.length) {
    lines.push('', '## Not settled yet', '', `Ask ${owner} before relying on a step that one of these touches.`, '',
      ...open.filter((q) => q !== null).map((q) => `- ${sentence(typeof q === 'object' ? q?.question || q?.description || q?.id : q)}`));
    warnings.push(`${open.length} open question(s) are listed in the skill`);
  }
  lines.push('', '## Where this comes from', '',
    'This skill was written from `references/process-record.yaml`. When the process changes, write the skill again from the new record. Don\'t edit the steps here.');

  if (list(stories).length) warnings.push(`${list(stories).length} step stories are left out of the skill and its copy of the record`);
  const length = lines.join('\n').split('\n').length;
  if (length > 500) warnings.push(`The skill has ${length} lines. An agent works better with 500 at most, so consider a record for each phase`);
  return { valid: true, errors: [], warnings: [...new Set(warnings)], name: skillName, skill: `${literal(lines).join('\n')}\n`, record: toYaml(rest) };
}

// ─── CLI entrypoint ──────────────────────────────────────────────────────────
if (process.argv[1]?.endsWith('generate-agent-skill.mjs')) {
  const args = process.argv.slice(2);
  const usage = () => {
    console.error('Usage: node generate-agent-skill.mjs <pns.yaml> --out <folder> [--name skill-name] [--draft]');
    process.exit(1);
  };
  const options = {};
  let filePath;
  while (args.length) {
    const arg = args.shift();
    if (arg === '--draft') options.draft = true;
    else if (arg === '--out' || arg === '--name') {
      const value = args.shift();
      if (!value || value.startsWith('--')) usage();
      options[arg.slice(2)] = value;
    } else if (arg.startsWith('--') || filePath) usage();
    else filePath = arg;
  }
  if (!filePath || !options.out) usage();
  let pns;
  try {
    pns = await loadDocument(filePath);
  } catch (error) {
    console.error(`Cannot read ${filePath}: ${error.message}`);
    process.exit(2);
  }
  let result;
  try {
    // The status is a word that anybody can type, so the rules are checked again.
    const { errors, warnings } = validatePns(pns);
    result = generateAgentSkill(pns, { ...options, problems: errors });
    result.warnings.push(...warnings);
  } catch (error) {
    console.error(`ERROR: ${filePath} is not a process record that can be read: ${error.message}`);
    process.exit(1);
  }
  for (const e of result.errors) console.error('ERROR:', e);
  if (!result.valid) process.exit(1);
  const folder = join(options.out, result.name);
  if (existsSync(folder) && (!statSync(folder).isDirectory() || readdirSync(folder).length)) {
    console.error(`ERROR: ${folder} is already there. Choose another --out or --name, so that nothing is overwritten`);
    process.exit(1);
  }
  try {
    mkdirSync(join(folder, 'references'), { recursive: true });
    writeFileSync(join(folder, 'SKILL.md'), result.skill);
    writeFileSync(join(folder, 'references', 'process-record.yaml'), result.record);
  } catch (error) {
    console.error(`ERROR: Cannot write ${folder}: ${error.message}`);
    process.exit(1);
  }
  for (const w of result.warnings) console.warn('WARN:', w);
  console.log(`Wrote ${folder}. Read it before you install it: an agent will act on every line.`);
}
