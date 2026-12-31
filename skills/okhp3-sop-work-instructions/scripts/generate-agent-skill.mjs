#!/usr/bin/env node
/**
 * generate-agent-skill.mjs
 * Turns a validated process record into an Agent Skill: a SKILL.md that an agent
 * follows step by step, and a copy of the record that the skill was written from.
 *
 * The copy is what makes the skill checkable later. When the process changes, compare
 * it with the new record (okhp3-process-version-comparison) to see what is out of date.
 * Stories people told about the process stay out of both files.
 *
 * Usage: node generate-agent-skill.mjs <pns.yaml> --out <folder> [--name skill-name] [--draft]
 * Named export: generateAgentSkill(pns, { name, draft, problems }) → { valid, errors, warnings, name, skill, record }
 */

import { loadDocument } from './parse-yaml-minimal.mjs';
import { reader } from './generate-sop.mjs';
import { byStep, list, plain, sentence, text } from './generate-story-page.mjs';
import { END, normalizePns } from './pns-shape.mjs';
import { validatePns } from './validate-pns.mjs';
import { toYaml } from './write-yaml-minimal.mjs';

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const CONFIRMED = ['validated', 'packaged', 'published'];

/** An id as code. A backtick in it would end the code early. */
const code = (id) => '`' + plain(id).replace(/`/g, "'") + '`';
/** Cut at a word, so that a header field stays inside its limit. */
const cut = (value, max) => {
  const s = plain(value);
  return s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
};
const word = (value) => plain(value).toLowerCase();
/** An open question that has to be answered before anyone relies on the process. validate-pns.mjs reads the marks the same way. */
const blocks = (q) => !['', 'false', 'no'].includes(word(q?.must_resolve_before_publish)) && !['true', 'yes'].includes(word(q?.resolved));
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
  if (!confirmed && !draft) {
    return fail(`pns.status is "${plain(pns.status) || 'draft'}". An agent would act on steps that nobody has confirmed. Validate the record first, or pass --draft to get a skill that says so`);
  }
  const skillName = name ?? slug(pns.process_name);
  if (!NAME.test(skillName) || skillName.length > 64) {
    return fail(`"${skillName}" can't be a skill name. Pass --name with lowercase letters, digits and single hyphens, 64 characters at most`);
  }

  const warnings = [];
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
  const role = (id) => text(view.roleName(id));
  const split = byStep(pns, known);
  const rules = split('business_rules', 'applies_to');
  const checks = split('controls_and_compliance', 'activities_covered');
  // A record made from a diagram names the step in attached_to, and the kind of event in trigger.
  const exceptions = byStep({ exception_paths: list(pns.exception_paths).map((e) => (e?.attached_to && !e.activity_id ? { ...e, activity_id: e.attached_to, trigger: e.description || e.trigger } : e)) }, known)('exception_paths', 'activity_id');

  // A record made from a diagram keeps its order in flows. There, the next step listed can be another branch,
  // and a flow can lead to an event or a gateway, which has no step number.
  const sequence = pns.activity_sequence;
  const flows = Array.isArray(sequence.flows) ? sequence.flows.filter((f) => ['sequence', 'conditional', 'default'].includes(f?.kind)) : null;
  const starts = (id) => list(sequence.events).find((e) => e?.id === id && e.behavior === 'starts');
  /** The step that leads to a gateway, or the one that begins with it. */
  const asker = (id, seen = new Set()) => {
    for (const { from } of (flows ?? []).filter((f) => f.to === id)) {
      if (known.has(from)) return from;
      const inside = starts(from)?.part_of;
      if (known.has(inside)) return inside;
      if (seen.has(from)) continue;
      const found = asker(from, seen.add(from));
      if (found) return found;
    }
    return undefined;
  };
  // A question that no step claims goes where it comes up, and doesn't replace what that step says comes next.
  const placed = list(pns.decision_points).map((d) => (d && !known.has(d.activity_id) && asker(d.id) ? { ...d, activity_id: asker(d.id), extra: true } : d));
  const decisions = byStep({ decision_points: placed }, known)('decision_points', 'activity_id');
  const find = (section, id) => list(section).find((e) => e?.id === id);
  const UNKNOWN = 'not recorded. Stop and ask';
  const out = (id, seen) => {
    const to = (flows ?? []).filter((f) => f.from === id).map((f) => follow(f.to, seen));
    return to.length > 1 ? `do all of these, side by side: ${to.join('; ')}` : to[0] ?? UNKNOWN;
  };
  /** What a flow leads to, in words. `seen` stops at a loop that has no step in it. */
  const follow = (id, seen = []) => {
    if (known.has(id)) return `go to step ${number(id)}, ${text(byId.get(id).description || id)}`;
    if (!id || seen.includes(id)) return UNKNOWN;
    const past = [...seen, id];
    const event = find(sequence.events, id);
    const name = event && text(event.description || event.name);
    if (event?.behavior === 'ends' || event?.type === 'end') {
      const label = name && name !== 'end event' ? ` (${name})` : '';
      const whole = byId.get(event.part_of);
      if (!whole) return `the process ends${label}`;
      if (plain(whole.repeats)) return `step ${number(whole.id)} is done once${label}. Repeat it, or go on from there`;
      const asks = decisions.of(whole.id).filter((q) => !q.extra);
      const next = asks.length ? `answer "${text(view.question(asks[0]))}" (${code(asks[0].id)}, at step ${number(whole.id)})` : whole.next_activity ? leadsTo(whole) : out(whole.id, past);
      return `step ${number(whole.id)} is done${label}${next === UNKNOWN ? '' : `, then ${next}`}`;
    }
    if (event) return `${event.behavior === 'emits' ? 'this happens' : 'wait for this'}: ${name || code(id)}. Then ${out(id, past)}`;
    const gate = find(sequence.structural_gateways, id);
    if (gate) return `${gate.behavior === 'join' && gate.gateway_type === 'parallel' ? 'wait until the work side by side is done, then ' : ''}${out(id, past)}`;
    const d = find(placed, id);
    if (d) return `answer "${text(view.question(d))}" (${code(id)}, ${known.has(d.activity_id) ? `at step ${number(d.activity_id)}` : 'under Decisions without a step'})`;
    return UNKNOWN;
  };
  /** Where the work begins: the first start event inside a step, or of the whole process. */
  const begins = (parent) => {
    const start = flows && list(sequence.events).find((e) => e?.behavior === 'starts' && plain(e.part_of) === parent);
    const way = start && out(start.id, []);
    return way && !way.includes(UNKNOWN) ? `${way}.` : '';
  };
  const leadsTo = (from) => (from?.next_activity === END ? 'the process ends' : follow(from?.next_activity || from?.next_step));
  const then = (act) => {
    const way = act.next_activity ? leadsTo(act) : flows ? out(act.id, []) : '';
    if (way.includes(UNKNOWN)) warnings.push(`Step "${plain(act.id)}": the record doesn't say what comes next, so the skill says to stop and ask`);
    return way && `${way}.`;
  };
  const decide = (act, d) => {
    const ways = list(d.outcomes).map((o) => [o, leadsTo(o)]);
    for (const [o, way] of ways) if (way.includes(UNKNOWN)) warnings.push(`Decision "${plain(d.id)}": the record doesn't say where "${plain(o?.label) || 'an outcome'}" leads`);
    return [`- **Decide** (${code(d.id)}): ${sentence(view.question(d))}${word(d.gateway_type) === 'event-based' ? ' What happens first decides.' : act ? ` ${role(act.actor_role_id)} decides.` : ''}${word(d.gateway_type) === 'inclusive' ? ' More than one answer can apply.' : ''}${plain(d.criteria) ? ` Basis: ${sentence(d.criteria)}` : ''}`,
      ...ways.map(([o, way]) => `  - ${text(o?.label ?? 'unlabeled')}: ${way}.`)];
  };
  const rule = (r) => `- **Rule** (${code(r.id)}): ${sentence(r.description || r.id)}`;
  const check = (c) => {
    const waiver = /^(?:|none|false|no|no waiver|n\/a)$/.test(word(c.waiver)) ? '' : ` A waiver is recorded: ${sentence(c.waiver)} Ask whether it covers this case.`;
    return `- **Check** (${code(c.id)}): ${sentence(c.description || c.id)}${waiver}`;
  };
  const exception = (e) => {
    // The flow that leaves a boundary event says where to go. The words beside it only name the place.
    const way = flows?.some((f) => f.from === e.id) ? out(e.id, []) : UNKNOWN;
    const handling = way.includes(UNKNOWN) ? sentence(e.handling) : `${way[0].toUpperCase()}${way.slice(1)}.`;
    if (!handling) warnings.push(`Exception "${plain(e.id)}" has no handling, so the skill says to stop and ask`);
    return [`- **If** (${code(e.id)}): ${sentence(e.trigger || e.description || e.id)}`,
      handling || 'The record says nothing about what to do. Stop and ask.',
      e.owner_role_id && `Handled by: ${role(e.owner_role_id)}.`, e.escalation_path && `Escalation: ${sentence(e.escalation_path)}`].filter(Boolean).join(' ');
  };

  const title = plain(pns.process_name) || 'Unnamed process';
  const trigger = plain(pns.process_box?.trigger);
  const owner = pns.process_owner ? role(pns.process_owner) : 'the process owner';
  if (!trigger) warnings.push('process_box.trigger is empty, so the description names no moment to use the skill');
  const handles = (id) => list(pns.exception_paths).filter((e) => e?.owner_role_id === id && !steps.some((a) => a.actor_role_id === id)).map((e) => code(e.id));
  const does = (id) => steps.filter((a) => a.actor_role_id === id && !(byId.get(a.part_of)?.actor_role_id === id)).map((a) => number(a.id));
  const who = [...new Set([...steps.map((a) => a.actor_role_id), ...list(pns.exception_paths).map((e) => e?.owner_role_id)])].filter((id) => plain(id));
  const nests = steps.some((a) => known.has(a.part_of));
  const description = cut([`Follow the ${title} process step by step, for one role at a time.`,
    who.length && `For: ${cut(who.map((r) => view.roleName(r)).join(', '), 300)}.`, trigger && `Use when: ${sentence(trigger).replace(/\\(.)/g, '$1')}`, !confirmed && 'Draft: do not rely on it yet.'].filter(Boolean).join(' '), 1024);

  const lines = ['---', `name: ${skillName}`, `description: ${JSON.stringify(description)}`, 'metadata:',
    `  process-id: ${JSON.stringify(plain(pns.process_id))}`, `  process-record-version: ${JSON.stringify(plain(pns.version))}`,
    `  process-record-status: ${JSON.stringify(plain(pns.status) || 'draft')}`, '---', '', `# ${text(title)}`, ''];
  if (!confirmed) {
    lines.push(`**Draft.** ${blocking.length ? 'A question that has to be answered first is still open.' : problems.length && CONFIRMED.includes(pns.status) ? 'The record behind this skill has errors.' : 'Nobody has confirmed the record behind this skill.'} Use it to try the wording, not to do the work.`, '');
    warnings.push(blocking.length ? `${blocking.length} question(s) that block publication are open: the skill says that it is a draft`
      : problems.length ? `The record has ${problems.length} validation error(s): the skill says that it is a draft` : `pns.status is "${plain(pns.status) || 'draft'}": the skill says that it is a draft`);
  }
  if (plain(pns.babok_core_concepts?.need)) lines.push(sentence(pns.babok_core_concepts.need), '');
  if (trigger) lines.push(`- **Starts when:** ${sentence(trigger)}`);
  const criteria = list(pns.process_box?.criteria).map(plain).filter(Boolean).join('; ');
  if (criteria) lines.push(`- **Finished when:** ${sentence(criteria)}`);
  if (lines.at(-1) !== '') lines.push('');

  lines.push('## How to work', '',
    '1. Find out which role you are helping and which step they are at. Ask if you can\'t tell.',
    '2. Do only the steps of that role, and the exceptions it handles. For a step that belongs to another role, prepare what they need and hand it over.',
    '3. A decision belongs to the role named beside it. Show the facts and the rule that applies, and let that person decide.',
    '4. Before anything that approves, pays, sends, submits or deletes, show exactly what will happen and get a yes to that.',
    `5. Where the steps don't cover the case, stop and ask ${pns.process_owner ? `the process owner (${owner})` : owner}. If that is who you are helping, say that the record has no answer. Don't fill the gap with what is usual elsewhere.`,
    '6. When you finish a step, name it by its id and say what came out of it.',
    ...(nests ? ['7. Step 2.1 is inside step 2. The rules and checks of a step also hold for the steps inside it.'] : []), '',
    '## Who does what', '', ...who.map((id) => `- **${role(id)}:** ${[does(id).length && `step ${does(id).join(', ')}`, handles(id).length && `exception ${handles(id).join(', ')}`].filter(Boolean).join('; ')}`), '', '## Steps');
  if (begins('')) lines.push('', `**Begin:** ${begins('')}`);
  for (const act of steps) {
    lines.push('', `### ${number(act.id)}. ${text(act.description || act.id)} (${code(act.id)})`, '', `- **Who:** ${role(act.actor_role_id)}`, ...view.onlyWhen(act).map((l) => `- **Only when:** ${text(l.replace(/^- \*\*Only when:\*\* /, ''))}`));
    const parts = steps.filter((a) => a.part_of === act.id);
    if (parts.length && !flows) lines.push(`- **Made up of:** step ${parts.map((a) => number(a.id)).join(', ')}. This is done when they are.`);
    if (begins(act.id)) lines.push(`- **Begin:** ${begins(act.id)}`);
    if (plain(act.repeats)) lines.push(`- **Repeat:** ${sentence(act.repeats)}`);
    if (plain(act.preconditions)) lines.push(`- **Before you start:** ${sentence(act.preconditions)}`);
    for (const [label, key] of [['Needs', 'inputs'], ['Produces', 'outputs'], ['Where', 'systems']]) {
      const items = list(act[key]).filter((item) => !plain(item).startsWith('(diagram hint only'));
      if (items.length) lines.push(`- **${label}:** ${items.map(text).join(', ')}`);
    }
    const own = decisions.of(act.id);
    lines.push(...own.flatMap((d) => decide(act, d)), ...rules.of(act.id).map(rule), ...checks.of(act.id).map(check), ...exceptions.of(act.id).map(exception));
    if (plain(act.postconditions)) lines.push(`- **Done when:** ${sentence(act.postconditions)}`);
    const next = own.some((d) => !d.extra) ? '' : then(act);
    if (next) lines.push(`- **Then:** ${next}`);
  }
  const whole = [...rules.rest.map(rule), ...checks.rest.map(check), ...exceptions.rest.map(exception)];
  if (whole.length) lines.push('', '## For the whole process', '', ...whole);
  if (decisions.rest.length) lines.push('', '## Decisions without a step', '', ...decisions.rest.flatMap((d) => decide(null, d)));
  const open = list(pns.open_questions).filter((q) => plain(q?.resolved).toLowerCase() !== 'true');
  if (open.length) {
    lines.push('', '## Not settled yet', '', `Ask ${owner} before relying on a step that one of these touches.`, '',
      ...open.map((q) => `- ${sentence(typeof q === 'object' ? q?.question || q?.description || q?.id : q)}`));
    warnings.push(`${open.length} open question(s) are listed in the skill`);
  }
  lines.push('', '## Where this comes from', '',
    'This skill was written from `references/process-record.yaml`. When the process changes, compare that file with the new record and write the skill again. Don\'t edit the steps here.');

  // Stories were told for a purpose their teller agreed to. An agent's instructions are not that purpose.
  const { step_stories: stories, ...rest } = pns;
  if (list(stories).length) warnings.push(`${list(stories).length} step stories are left out of the skill and its copy of the record`);
  const length = lines.join('\n').split('\n').length;
  if (length > 500) warnings.push(`The skill has ${length} lines. An agent works better with 500 at most, so consider a record for each phase`);
  return { valid: true, errors: [], warnings: [...new Set(warnings)], name: skillName, skill: `${lines.join('\n')}\n`, record: toYaml(rest) };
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
  // The status is a word that anybody can type, so the rules are checked again.
  const result = generateAgentSkill(pns, { ...options, problems: validatePns(pns).errors });
  for (const e of result.errors) console.error('ERROR:', e);
  if (!result.valid) process.exit(1);
  const fs = await import('node:fs');
  const { join } = await import('node:path');
  const folder = join(options.out, result.name);
  if (fs.existsSync(folder) && fs.readdirSync(folder).length) {
    console.error(`ERROR: ${folder} already has files in it. Choose another --out or --name, so that nothing is overwritten`);
    process.exit(1);
  }
  fs.mkdirSync(join(folder, 'references'), { recursive: true });
  fs.writeFileSync(join(folder, 'SKILL.md'), result.skill);
  fs.writeFileSync(join(folder, 'references', 'process-record.yaml'), result.record);
  for (const w of result.warnings) console.warn('WARN:', w);
  console.log(`Wrote ${folder}. Read it before you install it: an agent will act on every line.`);
}
