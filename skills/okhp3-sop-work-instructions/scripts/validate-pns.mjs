/**
 * validate-pns.mjs
 * Applies V1–V7 validation rules to a Process Narrative Specification (PNS).
 * No external dependencies: pure ESM, runs with Node.js built-ins.
 *
 * Usage: node scripts/validate-pns.mjs <pns.yaml>
 * Export: validatePns(pns: object) => { valid, errors[], warnings[], rules_fired[] }
 * Export: publicationBlockers(pns: object) => string[]
 * Export: isPlaceholder(value) => boolean
 */

import { loadDocument } from './parse-yaml-minimal.mjs';
import { END, normalizePns, pnsFlow } from './pns-shape.mjs';

const REQUIRED_TOP_LEVEL = ['pns_version', 'process_id', 'process_name', 'process_owner', 'department', 'version', 'status'];
const VALID_STATUSES = [
  'draft-intake',
  'scoped',
  'elicited',
  'documented-as-is',
  'modeled',
  'analyzed',
  'validated',
  'packaged',
  'published',
  'deprecated',
];
const REQUIRED_SECTIONS = [
  'process_box', 'activity_sequence', 'roles_and_raci',
  'business_rules', 'decision_points', 'exception_paths',
  'kpis', 'systems_and_integrations', 'controls_and_compliance',
  'open_questions', 'revision_history', 'validation',
];
const BABOK_FIELDS = ['change', 'need', 'solution', 'stakeholders', 'value', 'context'];
const SUBORDINATE_CONJUNCTIONS = ['When ', 'If ', 'After ', 'Before ', 'Once ', 'While '];

/**
 * True for text that only says the fact is missing, such as "Not recorded in the notes".
 * It keeps a gap visible, but it is not an answer.
 */
export function isPlaceholder(value) {
  // Only a short tail may follow, such as "in the notes" or ": ask finance". A longer text states a fact.
  return /^(?:not (?:yet )?(?:recorded|stated|known|given|provided|specified|mentioned|available|decided|captured|documented|confirmed|defined)|none recorded|unknown|tbd|tbc|n\/a|to be (?:decided|determined|confirmed|defined))(?: yet)?(?: (?:in|by|at|from|during|for|on)(?: [\w-]+){1,3})?(?:\W+ask\b[^.]*)?\W*$/i.test(String(value ?? '').trim());
}

/**
 * Open questions that must be answered before the process is published. A record that
 * has one is still valid, so it can be drawn and compared while the answer is pending.
 * @param {object} input
 * @returns {string[]}
 */
export function publicationBlockers(input) {
  const questions = normalizePns(input)?.open_questions;
  if (!Array.isArray(questions)) return [];
  const word = (value) => String(value ?? '').trim().toLowerCase();
  return questions.flatMap((item, index) => {
    // An unclear mark holds the record back. Only a plain yes releases it.
    if (['', 'false', 'no'].includes(word(item?.must_resolve_before_publish))) return [];
    if (['true', 'yes'].includes(word(item.resolved))) return [];
    const text = word(item.question) ? `: ${String(item.question).trim()}` : '';
    return [`[V1] Open question "${word(item.id) ? item.id : index}" must be resolved before publication${text}`];
  });
}

/** How the teller of a step's story agreed to have it passed on. */
const STORY_PERMISSIONS = ['quote', 'summary'];

/**
 * What is wrong with the stories people told about the steps. The section is optional,
 * but a story in the record has to say which step, which role, when, and how it may be shared.
 */
function storyProblems(pns, activityIds, roleIds) {
  const stories = pns.step_stories;
  if (stories === undefined || stories === null || stories === '') return [];
  if (!Array.isArray(stories)) return ['[V2] step_stories must be a list'];
  const text = (value) => String(value ?? '').trim();
  const ids = stories.map((item) => text(item?.id));
  return stories.flatMap((item, index) => {
    const name = `Story "${ids[index] || index}"`;
    const problems = [];
    if (!ids[index]) problems.push(`${name} has no id`);
    else if (ids.indexOf(ids[index]) !== index) problems.push(`${name} uses an id that another story has`);
    if (!text(item?.story)) problems.push(`${name} is empty`);
    if (!activityIds.has(text(item?.activity_id))) problems.push(`${name} refers to unknown activity "${text(item?.activity_id)}"`);
    if (!roleIds.has(text(item?.told_by_role_id))) problems.push(`${name} told_by_role_id "${text(item?.told_by_role_id)}" is not defined in roles_and_raci.roles`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text(item?.told_on))) problems.push(`${name} needs told_on, the date it was told, as YYYY-MM-DD`);
    if (!STORY_PERMISSIONS.includes(text(item?.permission))) {
      problems.push(`${name} needs permission: ${STORY_PERMISSIONS.join(' or ')}. Without the teller's agreement, keep it out of this record`);
    }
    return problems.map((problem) => `[V2] ${problem}`);
  });
}

/** What is wrong with the steps that say which larger step they belong to. Saying so is optional. */
function levelProblems(activities) {
  const partOf = new Map(activities.map((act) => [act?.id, String(act?.part_of ?? '').trim()]));
  return activities.flatMap((act) => {
    const parent = partOf.get(act?.id);
    if (!act?.id || !parent) return [];
    if (!partOf.has(parent)) return [`[V2] Activity "${act.id}" part_of refers to unknown activity "${parent}"`];
    const above = new Set();
    for (let at = parent; at && !above.has(at); at = partOf.get(at)) above.add(at);
    return above.has(act.id) ? [`[V2] Activity "${act.id}" is part of itself, by way of part_of`] : [];
  });
}

/**
 * Validate a parsed PNS object against V1–V7 rules.
 * @param {object} pns
 * @returns {{ valid: boolean, errors: string[], warnings: string[], rules_fired: string[] }}
 */
export function validatePns(input) {
  const pns = normalizePns(input);
  const errors = [];
  const warnings = [];
  const rules_fired = [];

  if (!pns || typeof pns !== 'object') {
    errors.push('[V1] PNS is not a valid object');
    return { valid: false, errors, warnings, rules_fired: ['V1'] };
  }

  // ─── V1: Schema Completeness ──────────────────────────────────────────────
  rules_fired.push('V1');

  const missing = REQUIRED_TOP_LEVEL.filter((field) => pns[field] == null || pns[field] === '');
  // Report all required values together. The section check below handles an absent box.
  if (Object.hasOwn(pns, 'process_box')) {
    const box = pns.process_box;
    const hasText = (value) => typeof value === 'string' && value.trim().length > 0;
    for (const field of ['trigger', 'criteria', 'resources', 'responsibilities', 'risks']) {
      if (!hasText(box?.[field])) missing.push(`process_box.${field} (nonblank text)`);
    }
    for (const field of ['inputs', 'outputs']) {
      const entries = box?.[field];
      if (!Array.isArray(entries) || !entries.length) {
        missing.push(`process_box.${field} (nonempty list)`);
        continue;
      }
      // Comparisons also accept a plain name in place of a named record.
      for (const [index, entry] of entries.entries()) {
        if (!hasText(entry?.name ?? entry)) missing.push(`process_box.${field}[${index}] (nonblank name)`);
      }
    }
  }
  if (missing.length) {
    errors.push(`[V1] Missing required field${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}`);
  }

  if (pns.status && !VALID_STATUSES.includes(String(pns.status))) {
    errors.push(`[V1] status must be one of: ${VALID_STATUSES.join(', ')}, got "${pns.status}"`);
  }

  const babok = pns.babok_core_concepts || {};
  const populatedBabok = BABOK_FIELDS.filter((f) => babok[f] && String(babok[f]).trim().length >= 20 && !isPlaceholder(babok[f]));
  if (populatedBabok.length < 4) {
    errors.push(`[V1] babok_core_concepts requires at least 4 of 6 fields populated (≥20 chars each, and a placeholder such as "Not recorded" counts as blank), found ${populatedBabok.length}`);
  }

  const sections = pns;
  for (const sectionKey of REQUIRED_SECTIONS) {
    if (!Object.prototype.hasOwnProperty.call(sections, sectionKey)) {
      errors.push(`[V1] Missing required section: ${sectionKey}`);
    }
  }

  warnings.push(...publicationBlockers(pns));
  for (const [section, fields] of [['process_box', ['trigger', 'criteria', 'resources', 'responsibilities', 'risks']], ['babok_core_concepts', BABOK_FIELDS]]) {
    for (const field of fields) {
      if (isPlaceholder(pns[section]?.[field])) warnings.push(`[V1] ${section}.${field} only says that the fact is missing: ask for it, and keep an open question until it is answered`);
    }
  }
  for (const item of Array.isArray(pns.open_questions) ? pns.open_questions : []) {
    const yes = (value) => ['true', 'yes'].includes(String(value ?? '').trim().toLowerCase());
    if (yes(item?.must_resolve_before_publish) && yes(item.resolved) && (!String(item.answer ?? '').trim() || isPlaceholder(item.answer))) {
      warnings.push(`[V1] Open question "${item.id || item.question || '(no id)'}" is marked resolved without an answer: add the answer and the role that gave it`);
    }
  }

  // ─── V2: Traceability ─────────────────────────────────────────────────────
  rules_fired.push('V2');

  const activities = (sections.activity_sequence && sections.activity_sequence.activities) || [];
  const definedRoleIds = new Set(
    ((sections.roles_and_raci && sections.roles_and_raci.roles) || [])
      .map((r) => r && r.role_id ? String(r.role_id).trim() : '')
      .filter(Boolean)
  );

  if (activities.length < 3) {
    errors.push(`[V1] activity_sequence.activities needs at least 3 entries, found ${activities.length}`);
  }
  if (!definedRoleIds.size) errors.push('[V1] roles_and_raci.roles is empty');
  const listOf = (value) => (Array.isArray(value) ? value : value === undefined || value === null || value === '' ? [] : [value]);
  const repeated = (ids) => [...new Set(ids.filter((id, i) => id && ids.indexOf(id) !== i))];
  for (const id of repeated(activities.map((a) => a?.id))) errors.push(`[V2] Activity id "${id}" is used more than once`);
  for (const id of repeated((sections.roles_and_raci?.roles || []).map((r) => r?.role_id))) errors.push(`[V2] Role id "${id}" is used more than once`);

  for (const act of activities) {
    if (!act?.id) errors.push('[V2] An activity has no id');
    const desc = String(act.description || '').trim();
    if (!desc) {
      errors.push(`[V2] Activity "${act.id || '(no id)'}" is missing a description`);
    } else if (desc.length < 10) {
      errors.push(`[V2] Activity "${act.id || '(no id)'}" description is too short to be substantive (< 10 chars)`);
    }
    const roleId = String(act.actor_role_id || '').trim();
    if (!roleId) {
      errors.push(`[V2] Activity "${act.id || '(no id)'}" is missing actor_role_id`);
    } else if (!definedRoleIds.has(roleId)) {
      errors.push(`[V2] Activity "${act.id || '(no id)'}" actor_role_id "${roleId}" is not defined in roles_and_raci.roles`);
    }
  }

  errors.push(...levelProblems(activities));

  const businessRules = Array.isArray(sections.business_rules) ? sections.business_rules : [];
  for (const rule of businessRules) {
    if (!rule.source || String(rule.source).trim() === '') {
      errors.push(`[V2] Business rule "${rule.id || '(no id)'}" is missing a source citation`);
    }
  }

  // ─── V3: RACI Integrity ───────────────────────────────────────────────────
  rules_fired.push('V3');

  const raciData = sections.roles_and_raci || {};
  const raciMatrix = Array.isArray(raciData.raci_matrix) ? raciData.raci_matrix : [];
  const raciActivityIds = new Set(raciMatrix.map((r) => r.activity_id));
  const activityIds = activities.map((a) => a.id).filter(Boolean);
  if (!raciMatrix.length) errors.push('[V3] roles_and_raci.raci_matrix is empty');
  for (const id of repeated(raciMatrix.map((r) => r?.activity_id))) {
    errors.push(`[V3] Activity "${id}" has more than one RACI entry, so it can have two Accountable roles`);
  }
  for (const entry of raciMatrix) {
    if (!activityIds.includes(entry.activity_id)) errors.push(`[V3] RACI entry refers to unknown activity "${entry.activity_id}"`);
    if (listOf(entry.accountable).flatMap((a) => String(a).split(/[,;]/)).filter((a) => a.trim()).length > 1) {
      errors.push(`[V3] RACI entry for activity "${entry.activity_id}" has more than one Accountable role`);
    }
    for (const role of ['responsible', 'accountable', 'consulted', 'informed'].flatMap((key) => listOf(entry[key]))) {
      const names = String(role).split(/[,;]/).map((name) => name.trim()).filter(Boolean);
      for (const name of names) {
        if (!definedRoleIds.has(name)) errors.push(`[V3] RACI entry for activity "${entry.activity_id}" names unknown role "${name}"`);
      }
    }
  }

  for (const entry of raciMatrix) {
    if (!entry.accountable || String(entry.accountable).trim() === '') {
      errors.push(`[V3] RACI entry for activity "${entry.activity_id || '(no id)'}" is missing an Accountable role`);
    }
    const responsible = Array.isArray(entry.responsible) ? entry.responsible : [];
    const validResponsible = responsible.filter((r) => r && String(r).trim() !== '');
    if (validResponsible.length === 0) {
      errors.push(`[V3] RACI entry for activity "${entry.activity_id || '(no id)'}" has no Responsible role`);
    }
  }

  for (const id of activityIds) {
    if (!raciActivityIds.has(id)) {
      errors.push(`[V3] Activity "${id}" has no RACI entry`);
    }
  }

  // All defined roles must appear somewhere in the RACI matrix (R, A, C, or I)
  if (raciMatrix.length > 0 && definedRoleIds.size > 0) {
    const rolesInMatrix = new Set();
    for (const entry of raciMatrix) {
      if (entry.accountable) rolesInMatrix.add(String(entry.accountable).trim());
      for (const r of (Array.isArray(entry.responsible) ? entry.responsible : [])) {
        if (r) rolesInMatrix.add(String(r).trim());
      }
      for (const r of (Array.isArray(entry.consulted) ? entry.consulted : [])) {
        if (r) rolesInMatrix.add(String(r).trim());
      }
      for (const r of (Array.isArray(entry.informed) ? entry.informed : [])) {
        if (r) rolesInMatrix.add(String(r).trim());
      }
    }
    // An external participant performs no activity here, so RACI need not name it.
    const external = new Set(sections.roles_and_raci.roles.filter((r) => r?.external).map((r) => String(r.role_id).trim()));
    for (const roleId of definedRoleIds) {
      if (!rolesInMatrix.has(roleId) && !external.has(roleId)) {
        errors.push(`[V3] Role "${roleId}" is defined in roles_and_raci.roles but does not appear in any RACI entry`);
      }
    }
  }

  // ─── V4: Singular Activity Statements (warning) ───────────────────────────
  rules_fired.push('V4');

  for (const act of activities) {
    const desc = String(act.description || '');
    if (desc.includes(';')) {
      warnings.push(`[V4] Activity "${act.id}" description contains a semicolon: consider splitting into separate activities`);
    }
    if (desc.length > 200) {
      warnings.push(`[V4] Activity "${act.id}" description exceeds 200 characters: it may be a compound statement`);
    }
    for (const conj of SUBORDINATE_CONJUNCTIONS) {
      if (desc.startsWith(conj)) {
        warnings.push(`[V4] Activity "${act.id}" description starts with subordinate conjunction "${conj.trim()}": use an imperative verb`);
        break;
      }
    }
  }

  // ─── V5: Verifiable KPIs ─────────────────────────────────────────────────
  rules_fired.push('V5');

  const kpis = Array.isArray(sections.kpis) ? sections.kpis : [];
  for (const kpi of kpis) {
    if (!kpi.formula || String(kpi.formula).trim() === '') {
      errors.push(`[V5] KPI "${kpi.id || kpi.name || '(no id)'}" is missing a formula`);
    }
    if (!kpi.data_source || String(kpi.data_source).trim() === '') {
      errors.push(`[V5] KPI "${kpi.id || kpi.name || '(no id)'}" is missing a data_source`);
    }
  }

  // ─── V6: Exception and Decision Coverage ─────────────────────────────────
  rules_fired.push('V6');

  const decisionPoints = Array.isArray(sections.decision_points) ? sections.decision_points : [];
  const exceptionPaths = Array.isArray(sections.exception_paths) ? sections.exception_paths : [];
  const activityIdSet = new Set(activityIds);

  // If decision points exist, at least one exception path must be documented
  if (decisionPoints.length > 0 && exceptionPaths.length === 0) {
    errors.push('[V6] Process has decision points but no exception paths: document at least one exception path');
  }

  for (const dp of decisionPoints) {
    const outcomes = Array.isArray(dp.outcomes) ? dp.outcomes : [];
    if (outcomes.length < 2) {
      errors.push(`[V6] Decision point "${dp.id || '(no id)'}" must have at least 2 outcomes, found ${outcomes.length}`);
    }
    // Each outcome says where it goes: an activity, or "end". A reversed diagram
    // may name another element in next_step instead.
    for (const outcome of outcomes) {
      const nextAct = outcome && outcome.next_activity ? String(outcome.next_activity).trim() : '';
      if (nextAct && nextAct !== END && !activityIdSet.has(nextAct)) {
        errors.push(`[V6] Decision "${dp.id || '(no id)'}" outcome "${outcome.label || ''}" references unknown activity "${nextAct}"`);
      } else if (!nextAct && !outcome?.next_step) {
        errors.push(`[V6] Decision "${dp.id || '(no id)'}" outcome "${outcome?.label || ''}" does not say where it goes: set next_activity to an activity id, or to ${END}`);
      }
    }
  }

  // ─── What follows each step ──────────────────────────────────────────────
  if (activityIdSet.has(END)) errors.push(`[V2] "${END}" means the end of the process and cannot be an activity id`);
  for (const act of activities) {
    const next = act?.next_activity;
    if (!next) continue;
    if (next !== END && !activityIdSet.has(next)) errors.push(`[V6] Activity "${act.id}" next_activity refers to unknown activity "${next}"`);
    if (decisionPoints.some((dp) => dp.activity_id === act.id)) {
      warnings.push(`[V6] Activity "${act.id}" has a decision, so its next_activity is not used: the outcomes say what follows`);
    }
  }
  const flow = pnsFlow(sections);
  if (flow.stated && decisionPoints.length) {
    activities.forEach((act, i) => {
      if (!act?.id) return;
      if (!flow.reached(act.id)) warnings.push(`[V6] No step or outcome leads to activity "${act.id}"`);
      const after = activities[i + 1]?.id;
      if (!after || act.next_activity || decisionPoints.some((dp) => dp.activity_id === act.id)) return;
      // The end of one branch is listed just before the start of another.
      const mixed = decisionPoints.some((dp) => {
        const starts = (dp.outcomes || []).filter((o) => o.next_activity === after);
        return starts.length && flow.conditions(act.id).some((c) => c.decision === dp && !c.outcomes.some((o) => starts.includes(o)));
      });
      if (mixed) warnings.push(`[V6] Activity "${act.id}" ends a branch and "${after}", listed next, starts another: set next_activity on "${act.id}"`);
    });
  }

  // Every reference to an activity or a role has to lead somewhere.
  const unknownActivity = (id, where) => {
    if (id !== 'all' && !activityIdSet.has(id)) errors.push(`[V2] ${where} refers to unknown activity "${id}"`);
  };
  for (const rule of businessRules) listOf(rule.applies_to).forEach((id) => unknownActivity(id, `Business rule "${rule.id}"`));
  for (const dp of decisionPoints) listOf(dp.activity_id).forEach((id) => unknownActivity(id, `Decision point "${dp.id}"`));
  for (const entry of listOf(sections.systems_and_integrations)) {
    listOf(entry?.activities_supported).forEach((id) => unknownActivity(id, `System "${entry.system_name}"`));
  }
  for (const control of listOf(sections.controls_and_compliance)) {
    listOf(control?.activities_covered).forEach((id) => unknownActivity(id, `Control "${control.id}"`));
  }
  for (const ep of exceptionPaths) listOf(ep.activity_id).forEach((id) => unknownActivity(id, `Exception path "${ep.id}"`));
  errors.push(...storyProblems(sections, activityIdSet, definedRoleIds));
  for (const ep of exceptionPaths) {
    if (ep.owner_role_id && !definedRoleIds.has(String(ep.owner_role_id).trim())) {
      errors.push(`[V6] Exception path "${ep.id}" owner_role_id "${ep.owner_role_id}" is not defined in roles_and_raci.roles`);
    }
  }

  for (const ep of exceptionPaths) {
    if (!ep.handling || String(ep.handling).trim() === '') {
      errors.push(`[V6] Exception path "${ep.id || '(no id)'}" is missing a handling procedure`);
    }
  }

  // ─── V7: Controls Coverage (warning) ─────────────────────────────────────
  rules_fired.push('V7');

  const controls = Array.isArray(sections.controls_and_compliance) ? sections.controls_and_compliance : [];
  if (controls.length === 0) {
    warnings.push('[V7] controls_and_compliance is empty: add at least one control or document a waiver');
  } else {
    const coveredActivities = new Set();
    let hasGlobalWaiver = false;
    for (const ctrl of controls) {
      const covered = Array.isArray(ctrl.activities_covered) ? ctrl.activities_covered : [];
      for (const id of covered) coveredActivities.add(id);
      if (!/^(?:(?:none|nothing|not|no waiver)(?: needed| required| recorded)|none|nothing|[^a-z0-9]+|waived|nil|false|true|yes|no|no waiver|n\/?a|n\.a|not applicable|not known|to be (?:decided|determined|confirmed)|not yet decided|pending(?: approval)?|tbd|tbc|unknown)?\.?$/i.test(String(ctrl.waiver ?? '').trim())) hasGlobalWaiver = true;
    }
    if (!hasGlobalWaiver) {
      for (const id of activityIds) {
        if (!coveredActivities.has(id)) {
          warnings.push(`[V7] Activity "${id}" is not covered by any control entry`);
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    rules_fired,
  };
}

// ─── CLI runner ───────────────────────────────────────────────────────────────
if (process.argv[1]?.endsWith('validate-pns.mjs')) {
  const file = process.argv[2];
  if (!file) {
    console.log('Usage: node scripts/validate-pns.mjs <pns.yaml>');
    console.log('Validates a PNS file against V1–V7 rules.');
    process.exit(0);
  }
  loadDocument(file).then((pns) => {
    const result = validatePns(pns);
    if (result.valid) {
      console.log('PNS Validation: PASS');
    } else {
      console.log(`PNS Validation: FAIL (${result.errors.length} error(s), ${result.warnings.length} warning(s))`);
    }
    console.log(`Rules fired: [${result.rules_fired.join(', ')}]`);
    if (result.errors.length > 0) {
      console.log('Errors:');
      result.errors.forEach((e) => console.log(`  ${e}`));
    }
    if (result.warnings.length > 0) {
      console.log('Warnings:');
      result.warnings.forEach((w) => console.log(`  ${w}`));
    }
    process.exit(result.valid ? 0 : 1);
  }).catch((err) => {
    console.error(`Error reading file: ${err.message}`);
    process.exit(1);
  });
}
