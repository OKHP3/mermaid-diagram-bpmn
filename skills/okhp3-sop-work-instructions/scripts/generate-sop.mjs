#!/usr/bin/env node
/**
 * generate-sop.mjs
 * Generates sop.md from a validated PNS YAML.
 * The headings follow references/sop-structure-rules.md. Approval and compliance are for people to decide.
 *
 * Usage: node generate-sop.mjs <pns.yaml> [--work-instructions work-instructions.md]
 * Named exports: generateSop(pns) → { valid, errors, warnings, sop }, generateWorkInstructions(pns) → string
 * check-work-instructions.mjs checks that the work instructions still lead back to the SOP and the record.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { loadDocument } from './parse-yaml-minimal.mjs';
import { END, normalizePns, pnsFlow } from './pns-shape.mjs';

function heading(level, text) {
  return `${'#'.repeat(level)} ${text}`;
}

function table(headers, rows) {
  const cell = (value) => String(value ?? '').replace(/\|/g, '\\|').replace(/\s*[\r\n]+\s*/g, ' ').trim();
  return [headers, headers.map(() => '---'), ...rows].map(row => `| ${row.map(cell).join(' | ')} |`).join('\n');
}

/** The SOP's draft document ID, in the pattern of references/sop-structure-rules.md. The work instructions name it as their parent. */
export const sopDocumentId = (pns) => `ORG-SOP-${pns.process_id ?? ''}-v0.1`;

const listOf = (value) => (Array.isArray(value) ? value : []);

/** The decisions, exceptions and names that the documents share. generate-story-page.mjs uses it too. */
export function reader(pns) {
  const activities = listOf(pns.activity_sequence?.activities);
  const roles = listOf(pns.roles_and_raci?.roles);
  const roleName = (id) => roles.find(r => r.role_id === id)?.role_name || id || 'Unspecified';
  const stepOf = (id) => {
    const at = activities.findIndex(a => a.id === id);
    return at < 0 ? undefined : `Step ${at + 1} (${activities[at].description || id})`;
  };
  const events = listOf(pns.activity_sequence?.events);
  /** Where an outcome or a step leads, as far as the PNS says. */
  const leadsTo = (from) => {
    if (from?.next_activity === END) return 'the procedure ends here';
    const event = events.find(e => e.id === from?.next_step);
    if (event?.type === 'end') return `the procedure ends here (${event.name || event.id})`;
    const to = stepOf(from?.next_activity) || from?.next_step || from?.next_activity;
    return to ? `go to ${to}` : 'not recorded';
  };
  const flow = pnsFlow(pns);
  const decisions = listOf(pns.decision_points);
  const question = (d) => d.description || d.id;
  return {
    activities, roles, roleName, stepOf, leadsTo, decisions, question,
    exceptions: listOf(pns.exception_paths),
    outcomes: (d) => listOf(d.outcomes).map(o => `- If "${o.label ?? 'unlabeled'}": ${leadsTo(o)}`),
    /** The line that says when a step applies, if the PNS makes it depend on a decision. */
    onlyWhen: (act) => {
      const needs = flow.conditions(act.id).map(({ decision, outcomes }) =>
        `"${question(decision)}" is ${outcomes.map(o => `"${o.label ?? 'unlabeled'}"`).join(' or ')}`);
      return needs.length ? [`- **Only when:** ${needs.join(', and ')}`] : [];
    },
    /** What a step takes, gives and uses. */
    needs: (act) => [['Input', act.inputs], ['Output', act.outputs], ['System', act.systems]]
      .filter(([, value]) => listOf(value).length).map(([name, value]) => `- **${name}:** ${value.join(', ')}`),
    /** What to do after a step, where the PNS says it is not simply the next one. */
    then: (act) => (act.next_activity && !decisions.some(d => d.activity_id === act.id)
      ? ['', `**After this step:** ${leadsTo(act)}`] : []),
  };
}

/** work-instructions.md: the steps, decisions and exceptions of each role. */
export function generateWorkInstructions(input) {
  const pns = normalizePns(input);
  const view = reader(pns);
  const lines = [
    heading(1, `Work Instructions: ${pns.process_name || 'Unnamed Process'}`), '',
    table(['Field', 'Value'], [
      ['Parent procedure', `[${sopDocumentId(pns)}](sop.md)`],
      ['Process ID', String(pns.process_id ?? '') || 'Not recorded'],
    ]), '',
  ];
  for (const role of view.roles) {
    const responsible = new Set(listOf(pns.roles_and_raci?.raci_matrix)
      .filter(entry => listOf(entry?.responsible).includes(role.role_id)).map(entry => entry.activity_id));
    const own = view.activities.filter(a => a.actor_role_id === role.role_id || responsible.has(a.id));
    const owned = view.exceptions.filter(e => e.owner_role_id === role.role_id);
    if (!own.length && !owned.length) continue;
    lines.push(heading(2, role.role_name || role.role_id), '');
    for (const act of own) {
      lines.push(heading(3, view.stepOf(act.id)), `- **Procedure step:** ${act.id}`, ...view.onlyWhen(act), ...view.needs(act));
      for (const r of listOf(pns.business_rules).filter(r => [r.applies_to].flat().some(id => id === act.id || id === 'all'))) {
        lines.push(`- **Rule:** ${r.description || r.id}`);
      }
      for (const d of view.decisions.filter(d => d.activity_id === act.id)) {
        lines.push('', `**Then decide:** ${view.question(d)}`, ...view.outcomes(d));
      }
      lines.push(...view.then(act), '');
    }
    for (const e of owned) {
      lines.push(heading(3, `Exception ${e.id}: ${e.description || e.trigger || ''}`), `- **When:** ${e.trigger || 'not recorded'}`, `- **Do:** ${e.handling || 'not recorded'}`, '');
    }
  }
  return lines.join('\n');
}

/**
 * @param {object} pns - Parsed pns.yaml object
 * @returns {{ valid: boolean, errors: string[], warnings: string[], sop: string }}
 */
export function generateSop(input) {
  const pns = normalizePns(input);
  const errors = [];
  const warnings = [];

  if (!pns || typeof pns !== 'object') {
    errors.push('pns must be a non-null object');
    return { valid: false, errors, warnings, sop: '' };
  }

  const processId = String(pns.process_id ?? '');
  const processName = pns.process_name || 'Unnamed Process';
  const processOwner = pns.process_owner || '';
  const department = pns.department || '';
  const status = pns.status || 'draft';

  if (!processId) warnings.push('pns.process_id is empty');
  if (!['validated', 'packaged', 'published'].includes(status)) warnings.push(`pns.status is "${status}": an SOP should be generated from a validated PNS`);

  warnings.push('The document ID starts with the placeholder ORG and the version is a draft: set both by hand');

  const view = reader(pns);
  const lines = [];

  // Header
  lines.push(heading(1, `Standard Operating Procedure: ${processName}`));
  lines.push('');
  lines.push(table(
    ['Field', 'Value'],
    [
      ['Document ID', sopDocumentId(pns)],
      ['Version', '0.1 (draft)'],
      ['Process record status', status],
      ['Process Owner', processOwner ? view.roleName(processOwner) : 'Not recorded'],
      ['Department', department],
      ['Process ID', processId],
      ['Effective date', 'Not recorded'],
      ['Review date', 'Not recorded'],
      ['Approved by', 'Not yet approved'],
    ]
  ));
  lines.push('');

  // Purpose
  lines.push(heading(2, '1. Purpose'));
  const need = pns.babok_core_concepts?.need || '';
  const trigger = pns.process_box?.trigger || '';
  if (need) {
    lines.push(need);
  } else if (trigger) {
    lines.push(`This procedure governs the ${processName} process, triggered when: ${trigger}`);
  } else {
    lines.push(`This procedure governs the ${processName} process.`);
    warnings.push('No babok_core_concepts.need or process_box.trigger, so the purpose section is minimal');
  }
  lines.push('');

  // Scope
  lines.push(heading(2, '2. Scope'));
  const inputs = Array.isArray(pns.process_box?.inputs) ? pns.process_box.inputs : [];
  const outputs = Array.isArray(pns.process_box?.outputs) ? pns.process_box.outputs : [];
  // Each line repeats one process_box field. Inputs and outputs are not turned
  // into start or end conditions, because the PNS does not state them as such.
  const criteria = pns.process_box?.criteria || '';
  const names = (list) => list.map(x => (typeof x === 'string' ? x : x?.name)).filter(Boolean).join(', ');
  if (trigger) lines.push(`- **Trigger:** ${trigger}`);
  if (inputs.length > 0) lines.push(`- **Inputs:** ${names(inputs)}`);
  if (outputs.length > 0) lines.push(`- **Outputs:** ${names(outputs)}`);
  if (criteria) lines.push(`- **Criteria:** ${Array.isArray(criteria) ? criteria.join('; ') : criteria}`);
  lines.push('');

  // Definitions: the names the PNS uses. Meanings are for a person to add.
  lines.push(heading(2, '3. Definitions'));
  const terms = [
    ...view.roles.map(r => [r.role_name || r.role_id, `Role (${r.role_id})`]),
    ...listOf(pns.systems_and_integrations).map(s => [s.system_name, `System${s.role ? `, ${s.role}` : ''}`]),
  ];
  lines.push(terms.length ? table(['Term', 'Meaning'], terms) : '_The PNS names no roles or systems._');
  lines.push('');

  // Responsibilities
  lines.push(heading(2, '4. Responsibilities (RACI Summary)'));
  const roles = (pns.roles_and_raci?.roles || []).map(r => r.role_name || r.role_id);
  const matrix = pns.roles_and_raci?.raci_matrix || [];
  const activities = pns.activity_sequence?.activities || [];

  if (roles.length > 0 && matrix.length > 0) {
    const headers = ['Activity', ...roles];
    const rows = matrix.map(entry => {
      const act = activities.find(a => a.id === entry.activity_id);
      const desc = act?.description || entry.activity_id;
      return [
        desc,
        ...roles.map(role => {
          const roleId = (pns.roles_and_raci?.roles || []).find(r => r.role_name === role)?.role_id || role;
          const r = (entry.responsible || []).includes(roleId) ? '**R**' : '';
          const a = entry.accountable === roleId ? '**A**' : '';
          const c = (entry.consulted || []).includes(roleId) ? 'C' : '';
          const i_ = (entry.informed || []).includes(roleId) ? 'I' : '';
          return [r, a, c, i_].filter(Boolean).join('/') || '-';
        }),
      ];
    });
    lines.push(table(headers, rows));
  } else {
    lines.push('_RACI matrix not available: complete roles_and_raci in the PNS._');
    warnings.push('roles_and_raci is empty, so the RACI table not generated');
  }
  lines.push('');

  // Procedure steps
  lines.push(heading(2, '5. Procedure'));
  if (activities.length === 0) {
    lines.push('_No activities defined in activity_sequence, so procedure steps not generated._');
    warnings.push('activity_sequence.activities is empty');
  } else {
    for (let i = 0; i < activities.length; i++) {
      const act = activities[i];
      lines.push(heading(3, `Step ${i + 1}: ${act.description || act.id}`));
      lines.push(`- **Step ID:** ${act.id}`, ...view.onlyWhen(act));
      lines.push(`- **Actor:** ${view.roleName(act.actor_role_id)}`);
      lines.push(...view.needs(act));
      for (const d of view.decisions.filter(d => d.activity_id === act.id)) {
        lines.push('', `**Decision (${d.id}):** ${view.question(d)}`, ...view.outcomes(d));
      }
      for (const e of view.exceptions.filter(e => e.activity_id === act.id)) lines.push('', `**Exception (${e.id}):** ${e.trigger || e.description || ''}`, `- **Do:** ${e.handling || 'not recorded'}`, '- **Who handles it:** see section 6');
      lines.push(...view.then(act), '');
    }
  }
  // A decision that no step claims is still part of the procedure.
  for (const d of view.decisions.filter(d => !view.stepOf(d.activity_id))) {
    lines.push(heading(3, `Decision (${d.id}): ${view.question(d)}`), ...view.outcomes(d), '');
  }

  // Exception handling
  lines.push(heading(2, '6. Exception Handling'));
  const exceptions = Array.isArray(pns.exception_paths) ? pns.exception_paths : [];
  if (exceptions.length > 0) {
    lines.push(table(
      ['Exception ID', 'Trigger', 'Handling', 'Escalation', 'Owner'],
      exceptions.map(e => [e.id || '', e.trigger || e.description || '', e.handling || '', e.escalation_path || '', view.roleName(e.owner_role_id)])
    ));
  } else {
    lines.push('_No exception paths defined in PNS._');
    warnings.push('exception_paths is empty, so the exception table not generated');
  }
  lines.push('');

  // Business rules
  lines.push(heading(2, '7. Business Rules'));
  const rules = Array.isArray(pns.business_rules) ? pns.business_rules : [];
  if (rules.length > 0) {
    for (const r of rules) {
      lines.push(`- **${r.id || ''}**: ${r.description || ''} _(source: ${r.source || 'unknown'})_`);
    }
  } else {
    lines.push('_No business rules defined in PNS._');
    warnings.push('business_rules is empty, so the rules section minimal');
  }
  lines.push('');

  lines.push(heading(2, '8. Related Documents'));
  lines.push('Kept with this procedure in the same folder, where they exist: `pir.yaml`, `pns.yaml`, `bpmn-beta.mmd`, `raci.md`, `sipoc.md`.');
  lines.push('');

  // Revision history
  lines.push(heading(2, '9. Revision History'));
  const history = Array.isArray(pns.revision_history) ? pns.revision_history : [];
  if (history.length > 0) {
    lines.push('Versions of the process record that this procedure was written from:', '');
    lines.push(table(
      ['Version', 'Date', 'Author', 'Summary'],
      history.map(h => [h.version || '', h.date || '', h.author_role || '', h.summary || ''])
    ));
  } else {
    lines.push('_No revision history recorded._');
    warnings.push('revision_history is empty');
  }
  lines.push('');

  // validate-pns.mjs reads the same two words as an answer.
  const questions = listOf(pns.open_questions).filter(q => !['true', 'yes'].includes(String(q?.resolved ?? '').trim().toLowerCase()));
  if (questions.length) {
    lines.push(heading(2, '10. Open Questions'), 'Not yet settled. Ask the process owner before relying on a step that one of these touches.', '');
    for (const q of questions) lines.push(`- ${typeof q === 'string' ? q : `${q.id ? `**${q.id}**: ` : ''}${q.question || q.description || ''}`}`);
    lines.push('');
  }

  if (!activities.length) errors.push('activity_sequence.activities is empty, so there is no procedure to write');

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    sop: lines.join('\n'),
  };
}

// ─── CLI entrypoint ──────────────────────────────────────────────────────────
if (process.argv[1]?.endsWith('generate-sop.mjs')) {
  const [filePath, flag, instructionsPath] = process.argv.slice(2);
  if (!filePath || (flag && (flag !== '--work-instructions' || !instructionsPath))) {
    console.error('Usage: node generate-sop.mjs <pns.yaml> [--work-instructions work-instructions.md]');
    process.exit(1);
  }
  let pns;
  try {
    pns = await loadDocument(filePath);
  } catch (error) {
    console.error(`Cannot read ${filePath}: ${error.message}`);
    process.exit(2);
  }
  const result = generateSop(pns);
  for (const w of result.warnings) console.warn('WARN:', w);
  if (!result.valid) {
    for (const e of result.errors) console.error('ERROR:', e);
    process.exit(1);
  }
  if (instructionsPath) {
    // People add their own steps to this file, so an edited one is never replaced.
    const text = generateWorkInstructions(pns);
    if (existsSync(instructionsPath) && readFileSync(instructionsPath, 'utf8') !== text) {
      console.error(`ERROR: ${instructionsPath} is not what this script would write, so it was not replaced. The SOP was written. For new work instructions, give another file name and bring your own steps over`);
      process.exitCode = 1;
    } else writeFileSync(instructionsPath, text);
  }
  console.log(result.sop);
}
