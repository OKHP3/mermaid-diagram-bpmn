#!/usr/bin/env node
/**
 * generate-story-page.mjs
 * Writes one Markdown page that shows each step of a process with what lies behind it:
 * the rules, the checks, what can go wrong, and the stories people told about it.
 *
 * Each step has a fixed address on the page, its id in the PNS (`#act-003`), so links to
 * it still work after steps are added or moved.
 *
 * Usage: node generate-story-page.mjs <pns.yaml> [--picture process.svg]
 * Named export: generateStoryPage(pns, { picture }) → { valid, errors, warnings, page }
 */

import { loadDocument } from './parse-yaml-minimal.mjs';
import { reader } from './generate-sop.mjs';
import { END, normalizePns } from './pns-shape.mjs';

export const list = (value) => (Array.isArray(value) ? value : value === undefined || value === null || value === '' ? [] : [value]);
export const plain = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const escape = (value) => value.replace(/[\\`*_[\]<>&~|]/g, '\\$&');
/**
 * A command between single backticks. No backtick may follow an exclamation mark, neither the first nor the last,
 * because some hosts of agent skills run what comes after the two.
 */
const CODE = /(?<![\\`!])(`[^`]*[^`!]`)(?!`)/;
/**
 * Text from the record, shown as it was written: none of it is read as Markdown or HTML. Only a command between
 * backticks stays one, because a reader copies it and a backslash in it would be copied too.
 */
export const text = (value) => plain(value).split(CODE).map((part, i) => (i % 2 ? part : escape(part))).join('')
  .replace(/^([#+=-])/, '\\$1').replace(/^(\d+)([.)])/, '$1\\$2');
/** A full stop at the end, where there is none. */
export const ended = (s) => (!s || /[.!?…]["”’)]?$/.test(s) ? s : `${s}.`);
export const sentence = (value) => ended(text(value));
/** An id as an address on the page. */
const anchor = (id) => encodeURIComponent(plain(id)).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);

/** The entries of a section that belong to one step, and those that belong to none in particular. */
export const byStep = (pns, known, section, key) => {
  const entries = list(pns[section]).filter((e) => e && typeof e === 'object');
  return {
    of: (id) => entries.filter((e) => list(e[key]).includes(id)),
    rest: entries.filter((e) => list(e[key]).includes('all') || !list(e[key]).some((id) => known.has(id))),
  };
};

/**
 * @param {object} input - Parsed pns.yaml object
 * @param {{ picture?: string }} [options] - Path or address of a drawing of the process
 */
export function generateStoryPage(input, { picture } = {}) {
  const pns = normalizePns(input);
  const fail = (error) => ({ valid: false, errors: [error], warnings: [], page: '' });
  if (!pns || typeof pns !== 'object' || Array.isArray(pns)) return fail('pns must be a non-null object');
  const view = reader(pns);
  const steps = view.activities.filter((a) => a?.id);
  if (!steps.length) return fail('activity_sequence.activities is empty, so there are no steps to show');

  const warnings = [];
  const known = new Set(steps.map((a) => a.id));
  const number = (id) => steps.findIndex((a) => a.id === id) + 1;
  const link = (id) => `[step ${number(id)}](#${anchor(id)})`;
  const role = (id) => text(view.roleName(id));
  const rules = byStep(pns, known, 'business_rules', 'applies_to');
  const checks = byStep(pns, known, 'controls_and_compliance', 'activities_covered');
  const exceptions = byStep(pns, known, 'exception_paths', 'activity_id');
  const decisions = byStep(pns, known, 'decision_points', 'activity_id');

  // Only what its teller agreed to share is shown. validate-pns.mjs reports the rest as errors.
  const stories = list(pns.step_stories).filter((s, i) => {
    const problem = !known.has(s?.activity_id) ? 'names no step of this process'
      : !plain(s.story) ? 'is empty'
        : !['quote', 'summary'].includes(plain(s.permission)) ? 'has no permission to be shared' : '';
    if (problem) warnings.push(`Story "${plain(s?.id) || i}" ${problem}, so it is left out`);
    return !problem;
  });
  const told = (id) => stories.filter((s) => s.activity_id === id);

  /** Where an outcome or a step leads, as a link. */
  const leadsTo = (from) => (known.has(from?.next_activity) ? `go to ${link(from.next_activity)}`
    : from?.next_activity === END ? 'the process ends' : text(view.leadsTo(from)));
  const ways = (d) => list(d.outcomes).map((o) => `${text(o?.label ?? 'unlabeled')}: ${leadsTo(o)}`).join('. ');

  const rule = (r) => [`- **Rule:** ${sentence(r.description || r.id)}`,
    r.rationale && `Basis: ${sentence(r.rationale)}`, r.source && `Source: ${sentence(r.source)}`].filter(Boolean).join(' ');
  const check = (c) => [`- **Check:** ${sentence(c.description || c.id)}`,
    c.standard_ref && `Basis: ${sentence(c.standard_ref)}`].filter(Boolean).join(' ');
  const exception = (e) => [`- **If it goes wrong:** ${sentence(e.trigger || e.description || e.id)}`, sentence(e.handling),
    e.owner_role_id && `Handled by: ${role(e.owner_role_id)}.`, e.escalation_path && `Escalation: ${sentence(e.escalation_path)}`].filter(Boolean).join(' ');
  const story = (s) => {
    const who = `${role(s.told_by_role_id)}${plain(s.told_on) ? `, ${text(s.told_on)}` : ''}`;
    return plain(s.permission) === 'quote' ? ['> “' + text(s.story) + '”', '>', `> Told by: ${who}, in their own words`]
      : ['> ' + sentence(s.story), '>', `> Told by: ${who}, summarized`];
  };

  const lines = [`# ${text(pns.process_name) || 'Unnamed process'}: how it works, and why`, ''];
  if (plain(pns.process_box?.trigger)) lines.push(`**Starts when:** ${sentence(pns.process_box.trigger)}`, '');
  if (!['validated', 'packaged', 'published'].includes(pns.status)) {
    lines.push(`**Not yet confirmed.** The status of this record is “${text(pns.status) || 'draft'}”.`, '');
    warnings.push(`pns.status is "${plain(pns.status) || 'draft'}": the page says that the record is not yet confirmed`);
  }
  // Parentheses, spaces and angle brackets would end the address early.
  if (picture) lines.push(`![Drawing of the process. The steps below say the same in words.](${plain(picture).replace(/[ ()<>]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)})`, '');

  lines.push('## The steps', '');
  for (const act of steps) {
    const next = decisions.of(act.id).map((d) => ` ${sentence(view.question(d))} ${ways(d)}.`).join('');
    const then = !next && act.next_activity ? ` Then ${leadsTo(act)}.` : '';
    lines.push(`${number(act.id)}. [${text(act.description || act.id)}](#${anchor(act.id)}). ${role(act.actor_role_id)}.${next}${then}`);
  }

  lines.push('', '## Behind each step');
  for (const act of steps) {
    lines.push('', `<a id="${anchor(act.id)}"></a>`, '', `### Step ${number(act.id)}: ${text(act.description || act.id)}`, '');
    lines.push(`- **Who:** ${role(act.actor_role_id)}`);
    if (list(act.systems).length) lines.push(`- **Where:** ${list(act.systems).map(text).join(', ')}`);
    if (plain(act.preconditions)) lines.push(`- **Before you start:** ${sentence(act.preconditions)}`);
    lines.push(...decisions.of(act.id).map((d) => `- **Decide:** ${sentence(view.question(d))} ${ways(d)}.`));
    lines.push(...rules.of(act.id).map(rule), ...checks.of(act.id).map(check), ...exceptions.of(act.id).map(exception));
    lines.push('', '**Why it is done this way**', '');
    const own = told(act.id);
    if (!own.length) lines.push('Nobody has told this story yet.');
    own.forEach((s, i) => lines.push(...(i ? [''] : []), ...story(s)));
  }

  const whole = [...rules.rest.map(rule), ...checks.rest.map(check), ...exceptions.rest.map(exception)];
  if (whole.length) lines.push('', '## For the whole process', '', ...whole);
  const loose = decisions.rest;
  if (loose.length) lines.push('', '## Decisions without a step', '', ...loose.map((d) => `- ${sentence(view.question(d))} ${ways(d)}.`));
  const open = list(pns.open_questions).filter((q) => !['true', 'yes'].includes(plain(q?.resolved).toLowerCase()));
  if (open.length) lines.push('', '## Still open', '', ...open.map((q) => `- ${sentence(typeof q === 'object' ? q?.question || q?.description || q?.id : q)}`));

  const missing = steps.filter((a) => !told(a.id).length).length;
  if (missing) warnings.push(`${missing} of ${steps.length} steps have no story yet`);
  return { valid: true, errors: [], warnings, page: `${lines.join('\n')}\n` };
}

// ─── CLI entrypoint ──────────────────────────────────────────────────────────
if (process.argv[1]?.endsWith('generate-story-page.mjs')) {
  const [filePath, flag, picture, ...more] = process.argv.slice(2);
  if (!filePath || more.length || (flag && (flag !== '--picture' || !picture))) {
    console.error('Usage: node generate-story-page.mjs <pns.yaml> [--picture process.svg]');
    process.exit(1);
  }
  let pns;
  try {
    pns = await loadDocument(filePath);
  } catch (error) {
    console.error(`Cannot read ${filePath}: ${error.message}`);
    process.exit(2);
  }
  const result = generateStoryPage(pns, { picture });
  for (const w of result.warnings) console.warn('WARN:', w);
  for (const e of result.errors) console.error('ERROR:', e);
  if (!result.valid) process.exit(1);
  process.stdout.write(result.page);
}
