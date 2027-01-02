/**
 * Compare peer PNS records. Never modify a source or choose a baseline.
 * See references/comparison.md for the evidence and matching rules.
 */
import { loadDocument } from './parse-yaml-minimal.mjs';
import { END, normalizePns, pnsFlow } from './pns-shape.mjs';
import { validatePns } from './validate-pns.mjs';
import { toYaml } from './write-yaml-minimal.mjs';

const sections = {
  Process: 'process_box',
  Steps: 'activity_sequence.activities',
  Roles: 'roles_and_raci.raci_matrix',
  Decisions: 'decision_points',
  Exceptions: 'exception_paths',
  Controls: 'controls_and_compliance',
  Timing: 'kpis',
};
// Retain structured evidence (for example {value, unit}) in both reports.
// Calling String() on two different objects would falsely equate them.
const text = (value) => value && typeof value === 'object'
  ? Object.keys(value).length ? JSON.stringify(value) : ''
  : String(value ?? '').trim();
// A record may have to fill a required field its source is silent on. "Not recorded"
// there is a gap to ask about, never a fact that two sources can share.
const gap = /^(?:not (?:recorded|stated|documented|specified|known)|undocumented|unknown|tbd|to be (?:confirmed|decided|determined))\.?$/i;
const given = (value) => gap.test(text(value)) ? '' : text(value);
const gapsIn = (parts) => Object.keys(parts).filter((key) => gap.test(text(parts[key])));
const list = (value) => value == null ? [] : Array.isArray(value) ? value : [value];
const sorted = (values) => [...values].sort();
const names = (values) => sorted(list(values).map((v) => text(v?.name ?? v))).join(', ');
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const join = (values) => values.filter((v) => v !== false).map(text).filter(Boolean).join(' · ');

function citationId(item, index) {
  return text(item.id) || String(index);
}

// What an analyst can confirm as one item under two names, and where its IDs are.
const matchable = { steps: 'Step', roles: 'Role', decisions: 'Decision', exceptions: 'Exception', controls: 'Control', measures: 'Measure' };
const citedIn = {
  decisions: ['decision_points', 'description'],
  exceptions: ['exception_paths', 'trigger'],
  controls: ['controls_and_compliance', 'description'],
  measures: ['kpis', 'name'],
  rules: ['business_rules', 'description'],
};
function itemsOf(kind, record) {
  if (kind === 'steps') return record.activity_sequence.activities.map((a) => [a.id, a.description]);
  if (kind === 'roles') return record.roles_and_raci.roles.map((r) => [r.role_id, r.role_name]);
  const [section, field] = citedIn[kind];
  return record[section].map((item, index) => [citationId(item, index), item[field] || item.description]);
}

// What the record says about the process as a whole. A row appears only where the records
// differ. The first six also set the boundary, which needs confirming before a comparison.
const processTopics = {
  process_id: 'Process ID', process_name: 'Process name', trigger: 'Trigger', inputs: 'Inputs', outputs: 'Outputs',
  criteria: 'Completion criteria', resources: 'Resources', responsibilities: 'Responsibilities', risks: 'Risks',
};

function prepare({ label, pns }) {
  try {
    const record = normalizePns(pns);
    const { valid, errors, warnings } = validatePns(record);
    if (!valid) throw new Error(errors.join('\n'));
    for (const key of ['decision_points', 'business_rules', 'exception_paths', 'controls_and_compliance', 'kpis']) {
      const entries = record[key];
      if (!Array.isArray(entries) || entries.some((item) => !item || typeof item !== 'object')) {
        throw new Error(`Expected a list of records in ${key}.`);
      }
      const ids = new Set();
      for (const [index, item] of entries.entries()) {
        const id = citationId(item, index);
        if (ids.has(id)) throw new Error(`Duplicate ID "${id}" in ${key}.`);
        ids.add(id);
      }
    }
    const questionIds = new Set();
    const questions = list(record.open_questions).map((item, index) => {
      const id = text(item?.id) || String(index);
      if (questionIds.has(id)) throw new Error(`Duplicate ID "${id}" in open_questions.`);
      questionIds.add(id);
      return `${label}: open_questions [${id}] · ${text(item?.question ?? item)}`;
    });
    const flow = pnsFlow(record);
    const box = record.process_box;
    const scope = {
      process_id: text(record.process_id),
      process_name: text(record.process_name),
      trigger: text(box?.trigger?.description ?? box?.trigger),
      inputs: names(box?.inputs),
      outputs: names(box?.outputs),
      criteria: text(box?.criteria),
    };
    const source = {
      label, revision: text(record.version), process: scope.process_name,
      date: text(record.last_modified_date ?? record.created_date), status: text(record.status),
      provenance: text(record.narrative_provenance), scope, warnings,
    };
    const aliases = Object.fromEntries(Object.keys(matchable).map((kind) => [kind, new Map()]));
    return { record, source, flow, questions, aliases };
  } catch (error) {
    throw new Error(`${label}: ${error.message}`, { cause: error });
  }
}

// An analyst can confirm one-to-one renames. Never collapse a split or a join.
function applyMatches(records, matches) {
  if (!Array.isArray(matches)) throw new Error('Expected a list of confirmed matches.');
  const used = new Set();
  return matches.map((match) => {
    const { name, ...groups } = match ?? {};
    const kinds = Object.keys(groups);
    const [kind] = kinds;
    if (kinds.length !== 1 || !Object.hasOwn(matchable, kind)) {
      throw new Error(`Give each match a name and one of these: ${Object.keys(matchable).join(', ')}.`);
    }
    const ids = groups[kind];
    const key = `${kind} ${name}`;
    if (typeof name !== 'string' || !text(name) || used.has(key) || !ids || Object.keys(ids).length < 2) {
      throw new Error('Give each match a unique name and at least two source labels.');
    }
    used.add(key);
    const items = records.filter((r) => Object.hasOwn(ids, r.source.label)).map((peer) => {
      const id = text(ids[peer.source.label]);
      const item = itemsOf(kind, peer.record).find(([own]) => text(own) === id);
      if (!item || peer.aliases[kind].has(id)) {
        throw new Error(`Unknown or reused ${matchable[kind].toLowerCase()} in match: ${peer.source.label} / ${id}`);
      }
      peer.aliases[kind].set(id, name);
      return { source: peer.source.label, id, recorded_as: text(item[1]) };
    });
    const unknown = Object.keys(ids).find((label) => !items.some((item) => item.source === label));
    if (unknown) throw new Error(`Unknown source in match "${name}": ${unknown}`);
    return { kind: matchable[kind], name, items };
  });
}

const stepName = ({ aliases }, activity) => aliases.steps.get(text(activity.id)) ?? text(activity.description);

// Every separate record starts at act-001, so a shared ID means nothing by itself.
// It hints at a rename only where most of the IDs two records share name the same thing,
// as in two revisions of one record. All kinds of items count, so that a revision which
// rewords most of its steps is still known by its roles, rules and controls. Each source's
// own words decide, because a pair that an analyst confirms says nothing about numbering.
const numbered = [...Object.keys(matchable), 'rules'];
function sharesNumbering(a, b) {
  const [ours, theirs] = [a, b].map(({ record }) => new Map(numbered.flatMap((kind) =>
    itemsOf(kind, record).filter(([, wording]) => given(wording)).map(([id, wording]) => [`${kind} ${text(id)}`, text(wording)]))));
  const common = [...ours.keys()].filter((key) => theirs.has(key));
  const same = common.filter((key) => ours.get(key) === theirs.get(key));
  return same.length > 0 && same.length * 2 >= common.length;
}

const unmatchedSteps = ({ flow, aliases }) => flow.activities.filter((step) => !aliases.steps.has(text(step.id)));

// Matching text can still describe different inputs. A source that records none is
// silent, which is no mismatch. Recycled IDs alone cannot justify a rename, and a
// duplicate description can conceal a split.
function uncertainSteps(peers) {
  const issues = new Set();
  const seen = new Map();
  for (const peer of peers) {
    const local = new Set();
    for (const activity of peer.flow.activities) {
      const name = stepName(peer, activity);
      if (local.has(name)) issues.add(name);
      local.add(name);
      if (peer.aliases.steps.has(text(activity.id))) continue;
      for (const field of ['inputs', 'outputs']) {
        const recorded = given(names(activity[field]));
        const key = JSON.stringify([field, name]);
        if (recorded && seen.has(key) && seen.get(key) !== recorded) issues.add(name);
        if (recorded) seen.set(key, recorded);
      }
    }
  }
  for (const [index, one] of peers.entries()) {
    for (const other of peers.slice(index + 1).filter((peer) => sharesNumbering(one, peer))) {
      const previous = new Map(unmatchedSteps(one).map((step) => [step.id, stepName(one, step)]));
      const reused = unmatchedSteps(other).filter((step) => previous.has(step.id));
      // The same words in both records say more than an ID does.
      const both = [one, other].map((peer) => new Set(peer.flow.activities.map((step) => stepName(peer, step))));
      for (const name of reused.flatMap((step) => [previous.get(step.id), stepName(other, step)])) {
        if (!both.every((set) => set.has(name))) issues.add(name);
      }
    }
  }
  return issues;
}

/**
 * The facts of one record. Each fact holds its parts by name, so that a row can say
 * which part differs. `unknown` lists the parts that the record itself marks as a gap.
 */
function observations({ record, source, flow, aliases }, issues, reviewed, ownerTopic, processFields) {
  // A match between two peers does not confirm the same label in a third.
  const unconfirmed = (kind, id, name) => !aliases[kind].has(text(id)) && reviewed[kind].has(name);
  const uncertain = new Set(issues);
  for (const activity of flow.activities) {
    const name = text(activity.description);
    if (unconfirmed('steps', activity.id, name)) uncertain.add(name);
  }
  const facts = [];
  function add(dimension, topic, parts, evidence, state = 'documented', unknown = []) {
    const value = join(Object.values(parts));
    const missing = unknown.filter((key) => key in parts);
    const silent = !value || (missing.length && missing.length === Object.keys(parts).filter((key) => parts[key]).length);
    facts.push(silent
      ? { dimension, topic, value: '', parts: {}, unknown: [], evidence, state: 'undocumented' }
      : { dimension, topic, value, parts, unknown: missing, evidence, state });
  }
  const originalRole = new Map(record.roles_and_raci.roles.map((r) => [r.role_id, text(r.role_name)]));
  const roleNames = new Map([...originalRole].map(([id, name]) => [id, aliases.roles.get(text(id)) ?? name]));
  const roleCounts = new Map();
  for (const name of roleNames.values()) roleCounts.set(name, (roleCounts.get(name) ?? 0) + 1);
  const unnamed = (id) => gap.test(roleNames.get(id) ?? '');
  const unclearRole = (id) => !roleNames.get(id) || roleCounts.get(roleNames.get(id)) > 1
    || unconfirmed('roles', id, roleNames.get(id));
  const roles = (ids) => sorted(list(ids).map((id) => {
    const name = roleNames.get(id);
    return unclearRole(id) ? `${name || 'Unnamed role'} [${id}]` : name;
  })).join(', ');
  const tasks = new Map(flow.activities.map((a) => [a.id, stepName({ aliases }, a)]));
  const task = (id) => id === END ? 'End' : id === 'all' ? 'All activities' : tasks.get(id);
  const destinations = (values) => sorted(list(values).map(task)).join(', ');
  const raci = new Map(record.roles_and_raci.raci_matrix.map((r) => [r.activity_id, r]));
  const decisionSteps = new Set(record.decision_points.map((d) => d.activity_id));

  for (const { topic, key, evidence } of processFields) {
    add('Process', topic, { wording: given(source.scope[key] ?? record.process_box?.[key]) }, evidence);
  }

  const owner = record.process_owner;
  const ownerIsRole = roleNames.has(owner);
  add('Roles', ownerTopic, { owner: ownerIsRole ? (unnamed(owner) ? '' : roles(owner)) : given(owner) },
    ownerIsRole ? 'process_owner, roles_and_raci.roles' : 'process_owner',
    ownerIsRole && unclearRole(owner) ? 'unresolved' : 'documented');

  // Only a record reversed from a diagram leaves its order unstated. One outcome with
  // no known destination concerns that decision, not every other step.
  const ordered = !record.activity_sequence.flows;
  for (const [i, a] of flow.activities.entries()) {
    const topic = task(a.id);
    const following = task(a.next_activity || flow.activities[i + 1]?.id || END);
    const route = decisionSteps.has(a.id) ? 'See decisions' : `Next: ${following}`;
    const stated = (label, value) => text(value) && `${label}: ${text(value)}`;
    const { preconditions, postconditions } = a;
    const [inputs, systems, outputs] = [a.inputs, a.systems, a.outputs].map(names);
    const parts = {
      position: i === 0 && 'Start',
      wording: text(a.description),
      preconditions: stated('Preconditions', preconditions),
      inputs: stated('Inputs', inputs),
      systems: stated('Systems', systems),
      outputs: stated('Outputs', outputs),
      postconditions: stated('Postconditions', postconditions),
      'next step': ordered ? route : 'Check source routing',
    };
    const evidence = `${sections.Steps} [${a.id}]`;
    const unresolved = uncertain.has(topic);
    const nextUnclear = !decisionSteps.has(a.id) && uncertain.has(following);
    add('Steps', topic, parts, evidence, ordered && !unresolved && !nextUnclear ? 'documented' : 'unresolved',
      gapsIn({ preconditions, inputs, systems, outputs, postconditions }));
    const r = raci.get(a.id);
    const fields = ['responsible', 'accountable', 'consulted', 'informed'].filter((k) => list(r[k]).length);
    const assignments = [['actor', a.actor_role_id], ...fields.map((k) => [k, r[k]])];
    const unclear = unresolved || assignments.some(([, ids]) => list(ids).some((id) => !unnamed(id) && unclearRole(id)));
    add('Roles', topic,
      Object.fromEntries(assignments.map(([k, ids]) => [k, `${k === 'actor' ? 'Actor' : k}: ${roles(ids)}`])),
      `${sections.Roles} [${a.id}], roles_and_raci.roles, ${evidence}`, unclear ? 'unresolved' : 'documented',
      assignments.filter(([, ids]) => list(ids).some(unnamed)).map(([k]) => k));
    for (const field of ['duration', 'cycle_time', 'deadline', 'sla', 'timeout']) {
      if (text(a[field])) add('Timing', `${topic} / ${field}`, { amount: given(a[field]) }, `${evidence}.${field}`,
        unresolved ? 'unresolved' : 'documented');
    }
  }

  for (const [index, d] of record.decision_points.entries()) {
    const id = citationId(d, index);
    const alias = aliases.decisions.get(id);
    const topic = alias ?? (join([task(d.activity_id), d.description]) || 'Unlocated decision');
    // A reversed diagram, or a source that does not say, names the destination in next_step.
    const outcomes = d.outcomes.map((o) => `${text(o.label) || '?'} → ${task(o.next_activity) ?? (text(o.next_step) || '?')}`);
    const unclear = !given(d.criteria) || !tasks.has(d.activity_id) || uncertain.has(task(d.activity_id))
      || unconfirmed('decisions', id, topic)
      || d.outcomes.some((o) => !text(o.label) || !task(o.next_activity) || uncertain.has(task(o.next_activity)));
    add('Decisions', topic, {
      wording: alias && text(d.description),
      criteria: given(d.criteria) || 'Criteria undocumented',
      outcomes: join(sorted(outcomes)),
      // One way out, or several at once. Most hand-written records don't say.
      'gateway type': given(d.gateway_type) && `Gateway type: ${given(d.gateway_type)}`,
    }, `decision_points [${id}]`, unclear ? 'unresolved' : 'documented');
  }
  for (const [index, rule] of record.business_rules.entries()) {
    const unclear = !text(rule.description) || !list(rule.applies_to).length
      || list(rule.applies_to).some((id) => uncertain.has(task(id)));
    add('Decisions', `Rule / ${destinations(rule.applies_to) || 'Scope unspecified'}`,
      { wording: text(rule.description), 'cited source': text(rule.source) },
      `business_rules [${citationId(rule, index)}]`, unclear ? 'unresolved' : 'documented', gapsIn({ 'cited source': rule.source }));
  }
  for (const [index, ex] of record.exception_paths.entries()) {
    const id = citationId(ex, index);
    const alias = aliases.exceptions.get(id);
    const topic = alias ?? (text(ex.trigger || ex.description) || 'Unnamed exception');
    const handler = ex.owner_role_id;
    add('Exceptions', topic, {
      trigger: alias && text(ex.trigger),
      wording: text(ex.description),
      handling: text(ex.handling),
      owner: handler ? (unnamed(handler) ? roleNames.get(handler) : roles(handler)) : '',
      escalation: text(ex.escalation_path),
    }, `exception_paths [${id}]`,
    !text(ex.trigger) || (handler && !unnamed(handler) && unclearRole(handler)) || unconfirmed('exceptions', id, topic)
      ? 'unresolved' : 'documented', gapsIn({ handling: ex.handling, owner: roleNames.get(handler), escalation: ex.escalation_path }));
  }
  for (const [index, control] of record.controls_and_compliance.entries()) {
    const id = citationId(control, index);
    const topic = aliases.controls.get(id) ?? (text(control.description) || 'Unnamed control');
    const waiver = text(control.waiver);
    const noWaiver = !waiver || /^(?:none|false|no|no waiver|n\/a)$/i.test(waiver);
    const waived = /^(?:true|yes|waived|approved|granted|waived under [\w .-]+)$/i.test(waiver)
      && !/\b(?:unknown|pending|requested|unverified|unclear|proposed|expired|revoked|rescinded|withdrawn|denied)\b/i.test(waiver);
    const coverage = destinations(control.activities_covered);
    add('Controls', topic, {
      type: text(control.type),
      wording: text(control.description),
      coverage: coverage && `Covers: ${coverage}`,
      standard: text(control.standard_ref),
      waiver: waiver && `Waiver: ${waiver}`,
    }, `controls_and_compliance [${id}]`,
    !text(control.description) || (!noWaiver && !waived) || unconfirmed('controls', id, topic)
      || list(control.activities_covered).some((step) => uncertain.has(task(step)))
      ? 'unresolved' : waived ? 'waiver recorded' : 'documented', gapsIn({ type: control.type, standard: control.standard_ref }));
  }
  const otherMeasures = [];
  for (const [index, kpi] of record.kpis.entries()) {
    const id = citationId(kpi, index);
    const alias = aliases.measures.get(id);
    const title = alias ?? text(kpi.name);
    // Reporting frequency alone says nothing about how long the work takes.
    const amounts = join([kpi.target, kpi.observed, kpi.actual]);
    const measure = join([kpi.name, kpi.formula, kpi.unit, amounts]);
    const timeTerm = /\b(?:time|timing|duration|elapsed|latency|turnaround|delay|sla|seconds|minutes?|hours?|days?|weeks?|months?|hrs?|mins?)\b/i;
    // Check compact units in amounts, where "5S audit" cannot be a KPI title.
    // "Second review" alone identifies a stage, while "one second" is a duration.
    const duration = /(?:\b(?:one|a) second|\d\s*(?:ms|s|secs?|seconds?|mins?|minutes?|h|hrs?|hours?|d|days?))\b/i;
    const unit = /^(?:ms|s|secs?|second|h|d)$/i;
    if (!timeTerm.test(measure) && !duration.test(amounts) && !unit.test(text(kpi.unit))) {
      otherMeasures.push(id);
      continue;
    }
    const fields = ['target', 'observed', 'actual'].filter((k) => text(kpi[k]));
    for (const field of fields.length ? fields : ['target']) {
      const topic = title || 'Unnamed measure';
      add('Timing', `${topic} / ${field === 'target' ? 'target' : 'observed'}`, given(kpi[field]) ? {
        wording: alias && text(kpi.name),
        amount: text(kpi[field]),
        unit: text(kpi.unit),
        formula: text(kpi.formula),
        'data source': text(kpi.data_source) && `Data source: ${text(kpi.data_source)}`,
      } : {}, `kpis [${id}].${field}`, unconfirmed('measures', id, topic) ? 'unresolved' : 'documented',
      gapsIn({ unit: kpi.unit, formula: kpi.formula, 'data source': kpi.data_source }));
    }
  }
  return { facts, notCompared: notCompared(record, otherMeasures) };
}

// Say what the report leaves out, so that nobody reads silence as agreement.
function notCompared(record, measures) {
  const levels = record.activity_sequence.activities.filter((a) => text(a.part_of)).map((a) => a.id);
  return [
    list(record.systems_and_integrations).length && 'systems_and_integrations',
    list(record.step_stories).length && 'step_stories',
    levels.length && `activity_sequence.activities.part_of [${levels.join(', ')}]`,
    measures.length && `kpis without a time measure [${measures.join(', ')}]`,
  ].filter(Boolean);
}

// A person, not a keyword search, identifies a cited rule as evidence of
// absence. A waiver or an empty section alone can never create this state.
function applyAbsences(peers, absences) {
  if (!Array.isArray(absences)) throw new Error('Expected a list of reviewed absences.');
  for (const { source, dimension, topic, rule } of absences) {
    const peer = peers.find((p) => p.source.label === source);
    const rules = peer?.record.business_rules.filter((r) => text(r.id) === text(rule));
    const exists = peers.some((p) => p.facts.some((f) => f.dimension === dimension && f.topic === topic));
    if (!exists || !text(rule) || rules?.length !== 1 || !text(rules[0].description) || !text(rules[0].source)) {
      throw new Error(`Check the comparison item and cited rule for ${source} / ${topic} / ${rule}.`);
    }
    peer.facts.push({
      dimension, topic, state: 'confirmed absent', parts: {}, unknown: [],
      value: join([rules[0].description, rules[0].source]), evidence: `business_rules [${text(rule)}]`,
    });
  }
}

function missingQuestion(dimension, topic, evidence) {
  if (dimension === 'Steps') return `Is the step “${topic}” recorded elsewhere, absent, or described differently?`;
  if (dimension === 'Roles') {
    if (evidence.includes('process_owner')) return 'Who, if anyone, owns this process?';
    return `Which roles, if any, are assigned to “${topic}”?`;
  }
  if (dimension === 'Timing') {
    // The activity or measure name can itself contain a slash.
    const split = topic.lastIndexOf(' / ');
    if (split < 0) return 'Are any time estimates, targets or measurements recorded?';
    const field = topic.slice(split + 3);
    const measure = {
      cycle_time: 'cycle time', sla: 'service level agreement', target: 'time target', observed: 'observed time',
    }[field] ?? field;
    return `What ${measure}, if any, is recorded for “${topic.slice(0, split)}”?`;
  }
  return `Is “${topic}” recorded elsewhere, absent, or described differently?`;
}

/** Which parts of a row agree, which differ, and which only some of the documented cells record. */
function compareParts(known) {
  const agrees = [];
  const differs = [];
  const silent = new Map();
  const states = new Set(known.map(({ cell }) => cell.state));
  if (states.size > 1) differs.push(states.has('confirmed absent') ? 'confirmed absence' : 'waiver');
  const documented = known.filter(({ cell }) => cell.state !== 'confirmed absent');
  const keys = new Set(documented.flatMap(({ entries }) => entries.flatMap((e) =>
    Object.keys(e.parts).filter((key) => text(e.parts[key] || '')))));
  for (const key of keys) {
    const recorded = documented.filter(({ entries }) => entries.some((e) => text(e.parts[key]) && !e.unknown.includes(key)));
    // The first step of a record is a fact. An unmentioned output or adviser is not.
    const peers = key === 'position' ? documented : recorded;
    const values = new Set(peers.map(({ entries }) => JSON.stringify(entries.map((e) => text(e.parts[key] || '')))));
    if (values.size > 1 && !differs.includes(key)) differs.push(key);
    if (values.size === 1 && recorded.length === known.length && known.length > 1) agrees.push(key);
    if (key === 'position' || (key === 'waiver' && differs.includes('waiver'))) continue;
    const marked = documented.filter(({ entries }) => entries.some((e) => e.unknown.includes(key)));
    for (const { cell } of recorded.length ? documented.filter((item) => !recorded.includes(item)) : marked) {
      silent.set(cell, [...silent.get(cell) ?? [], key]);
    }
  }
  // An item with a single part needs no name for it.
  return keys.size > 1 ? { agrees, differs, silent } : { agrees: [], differs: [], silent, single: differs.length > 0 };
}

function rowFor(dimension, topic, peers, questions, gaps) {
  const cellEntries = new Map();
  const cells = peers.map(({ source, facts }) => {
    const entries = facts.filter((item) => item.dimension === dimension && item.topic === topic);
    // Compare all cited rules for the same activities, keeping each citation
    // with its text. A reviewed absence or unclear rule still requires review.
    const ruleGroup = dimension === 'Decisions' && topic.startsWith('Rule / ')
      && entries.every((e) => e.state === 'documented' && e.evidence.startsWith('business_rules ['));
    if (ruleGroup) entries.sort((a, b) => order(a.value, b.value));
    const evidence = entries.map((entry) => entry.evidence);
    const values = entries.map((entry) => entry.value);
    let state = entries[0]?.state ?? 'undocumented';
    if (entries.length > 1 && !ruleGroup) {
      state = (dimension === 'Controls' || entries.some((e) => e.state === 'confirmed absent'))
        && new Set(entries.map((e) => e.state)).size > 1
        ? 'conflicting' : 'unresolved';
    }
    if (!entries.length) {
      evidence.push(dimension === 'Decisions' && topic.startsWith('Rule / ') ? 'business_rules' : sections[dimension]);
      if (dimension === 'Timing') evidence.push(sections.Steps);
    }
    if (state === 'undocumented') {
      questions.push(`${source.label} (${dimension}): ${missingQuestion(dimension, topic, evidence)}`);
    } else if (state === 'unresolved' && dimension === 'Steps') {
      questions.push(`${source.label}: Was “${topic}” renamed, split, combined, or routed differently?`);
    } else if (state === 'unresolved' || state === 'conflicting') {
      questions.push(`${source.label}: Can you reconcile the ${dimension.toLowerCase()} evidence for “${topic}”?`);
    }
    const cell = { source: source.label, revision: source.revision, state, values, evidence };
    cellEntries.set(cell, entries);
    return cell;
  });
  const known = cells.filter((c) => ['documented', 'waiver recorded', 'confirmed absent'].includes(c.state));
  const { agrees, differs, silent, single } = compareParts(known.map((cell) => ({ cell, entries: cellEntries.get(cell) })));
  for (const [cell, keys] of silent) {
    cell.not_recorded = keys;
    for (const key of keys) gaps.push({ source: cell.source, dimension, key, topic });
  }
  const findings = [];
  if (differs.length || single) findings.push('different');
  for (const state of ['conflicting', 'unresolved', 'undocumented']) {
    if (cells.some((c) => c.state === state) || (state === 'undocumented' && silent.size)) findings.push(state);
  }
  if (!findings.length) findings.push('shared');
  return { dimension, topic, findings, agrees, differs, cells };
}

export function compareVersions(inputs, { scope = '', matches = [], absences = [] } = {}) {
  if (!Array.isArray(inputs) || inputs.length < 2) throw new Error('Provide at least two labeled PNS records.');
  const labels = inputs.map((r) => text(r.label).toLowerCase());
  if (labels.includes('') || new Set(labels).size !== inputs.length) throw new Error('Source labels must be distinct and nonempty.');
  const peers = inputs.map(prepare).sort((a, b) => order(a.source.label, b.source.label));
  const sources = peers.map((peer) => peer.source);
  const scopeChecks = Object.keys(sources[0].scope).filter((key) => {
    const values = sources.map((s) => given(s.scope[key]));
    return new Set(values).size > 1 || values.every((v) => !v);
  });
  if (scopeChecks.length && !text(scope)) {
    throw new Error(`Confirm the common scope for ${sources.map((s) => s.label).join(', ')}. Check ${scopeChecks.join(', ')}.`
      + ' Separate authors rarely word these alike. If they mean the same boundary, say why with --scope "...".');
  }
  const confirmed = applyMatches(peers, matches);
  const uncertain = uncertainSteps(peers);
  const reviewed = Object.fromEntries(Object.keys(matchable).map((kind) =>
    [kind, new Set(matches.filter((match) => match[kind]).map((match) => match.name))]));
  const processFields = Object.entries(processTopics)
    .filter(([key]) => new Set(peers.map(({ source, record }) => given(source.scope[key] ?? record.process_box?.[key]))).size > 1)
    .map(([key, topic]) => ({ topic, key, evidence: key.startsWith('process_') ? key : `process_box.${key}` }));
  const stepNames = new Set(peers.flatMap((peer) => peer.flow.activities.map((a) => stepName(peer, a))));
  let ownerTopic = 'Process owner';
  while (stepNames.has(ownerTopic)) ownerTopic += ' (process_owner)';
  for (const peer of peers) {
    const { facts, notCompared: left } = observations(peer, uncertain, reviewed, ownerTopic, processFields);
    peer.facts = facts;
    peer.source.not_compared = left;
  }
  applyAbsences(peers, absences);
  const questions = peers.flatMap((peer) => peer.questions);
  const rows = [];
  const gaps = [];
  for (const dimension of Object.keys(sections)) {
    const topics = new Set(peers.flatMap((peer) => peer.facts.filter((item) => item.dimension === dimension).map((item) => item.topic)));
    if (!topics.size && dimension !== 'Process') topics.add(`${dimension} evidence`);
    for (const topic of sorted(topics)) rows.push(rowFor(dimension, topic, peers, questions, gaps));
  }
  questions.push(...gapQuestions(gaps));
  const summary = {
    shared: rows.filter((row) => row.findings.includes('shared')).length,
    partly_shared: rows.filter((row) => row.agrees.length && !row.findings.includes('shared')).length,
    different: rows.filter((row) => row.findings.includes('different')).length,
    open: rows.filter((row) => row.findings.some((value) => !['different', 'shared'].includes(value))).length,
  };
  return { sources, confirmed_scope: text(scope), scope_checks: scopeChecks, confirmed_matches: confirmed, summary, rows, questions };
}

const gapNames = {
  actor: 'who acts', responsible: 'who is responsible', accountable: 'who is accountable',
  consulted: 'who is consulted', informed: 'who is informed', owner: 'who handles it',
  standard: 'the standard or policy', coverage: 'the steps it covers', waiver: 'a waiver',
};

/** One question for each gap in each source, however many rows it touches. */
function gapQuestions(gaps) {
  const groups = new Map();
  for (const { source, dimension, key, topic } of gaps) {
    const start = `${source} (${dimension}): Is anything recorded about ${gapNames[key] ?? key}`;
    groups.set(start, [...groups.get(start) ?? [], `“${topic}”`]);
  }
  return [...groups].map(([start, topics]) => `${start} for ${topics.join(', ')}?`);
}

const escape = (value) => text(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replace(/([\\$`*_[\]~])/g, '\\$1').replaceAll('|', '&#124;').replace(/\r?\n/g, '<br>');

export function toMarkdown(report) {
  const lines = ['# Process version comparison', ''];
  const { shared, partly_shared: partly, different, open } = report.summary;
  lines.push(`Shared rows: ${shared}. Rows that agree in part: ${partly}. Rows with differences: ${different}. Rows with open questions: ${open}.`,
    'A difference between two records can still leave a question for another.', '');
  if (report.confirmed_scope) lines.push(`Confirmed scope: ${escape(report.confirmed_scope)}`, '');
  if (report.scope_checks.length) lines.push(`Scope fields reviewed: ${escape(report.scope_checks.join(', '))}`, '');
  if (report.confirmed_matches.length) {
    lines.push('Matches confirmed by the analyst, with the wording each source uses:', '');
    for (const { kind, name, items } of report.confirmed_matches) {
      lines.push(`- ${kind} **${escape(name)}**: ${items.map((i) => `${escape(i.source)} \\[${escape(i.id)}\\] ${escape(i.recorded_as)}`).join('; ')}`);
    }
    lines.push('');
  }
  for (const source of report.sources) {
    lines.push(`- **${escape(source.label)}** · ${escape(join([source.process, source.scope.process_id, source.revision, source.date, source.status, source.provenance]))}`);
    lines.push(`  - Trigger: ${escape(source.scope.trigger)}. Inputs: ${escape(source.scope.inputs)}. Outputs: ${escape(source.scope.outputs)}. Completion: ${escape(source.scope.criteria)}.`);
    if (source.not_compared.length) lines.push(`  - Recorded but not compared: ${escape(source.not_compared.join(', '))}.`);
    for (const warning of source.warnings) lines.push(`  - ${escape(warning)}`);
  }
  const columns = report.sources.map((s) => `${escape(s.label)} v${escape(s.revision)}`);
  lines.push('', `| Dimension | Item | ${columns.join(' | ')} | Finding |`, `|${'---|'.repeat(columns.length + 3)}`);
  for (const row of report.rows) {
    const cells = row.cells.map((cell) => {
      const values = cell.values.filter(Boolean).map(escape);
      const status = cell.state === 'documented' ? '' : `**${cell.state}**`;
      return `${join([status, ...values])}<br>${cell.evidence.map(escape).join(', ')}`;
    });
    const silent = [...new Set(row.cells.flatMap((cell) => cell.not_recorded ?? []))];
    const detail = { different: row.differs, undocumented: silent };
    const findings = row.findings.map((f) => detail[f]?.length ? `${f} (${detail[f].join(', ')})` : f);
    if (row.agrees.length && !row.findings.includes('shared')) findings.unshift(`same (${row.agrees.join(', ')})`);
    lines.push(`| ${row.dimension} | ${escape(row.topic)} | ${cells.join(' | ')} | ${findings.join(', ')} |`);
  }
  if (report.questions.length) lines.push('', '## Questions', '', ...report.questions.map((q) => `- ${escape(q)}`));
  return lines.join('\n') + '\n';
}

async function main(args) {
  const usage = 'Usage: node scripts/compare-process-versions.mjs [--format markdown|yaml] [--scope "confirmed boundary"] [--review review.json] North=one.yaml South=two.yaml [...]';
  if (!args.length || args.includes('--help')) return console.log(usage);
  let format = 'markdown';
  const options = {};
  const inputs = [];
  while (args.length) {
    const arg = args.shift();
    if (arg === '--format') format = args.shift();
    else if (arg === '--scope') options.scope = args.shift();
    else if (arg === '--review') {
      const review = await loadDocument(args.shift(), ['matches', 'absences']);
      options.matches = review.matches;
      options.absences = review.absences;
    } else {
      const split = arg.indexOf('=');
      if (split < 1 || arg.startsWith('--')) throw new Error(usage);
      const label = arg.slice(0, split).trim();
      try {
        inputs.push({ label, pns: await loadDocument(arg.slice(split + 1)) });
      } catch (error) {
        throw new Error(`${label}: ${error.message}`, { cause: error });
      }
    }
  }
  if (!['markdown', 'yaml'].includes(format)) throw new Error(usage);
  const report = compareVersions(inputs, options);
  process.stdout.write(format === 'yaml' ? toYaml(report) : toMarkdown(report));
}

if (process.argv[1]?.endsWith('compare-process-versions.mjs')) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
