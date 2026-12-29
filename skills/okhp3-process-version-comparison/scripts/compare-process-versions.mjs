/**
 * Compare peer PNS records. Never modify a source or choose a baseline.
 * See references/comparison.md for the evidence and matching rules.
 */
import { loadDocument } from './parse-yaml-minimal.mjs';
import { END, normalizePns, pnsFlow } from './pns-shape.mjs';
import { validatePns } from './validate-pns.mjs';
import { toYaml } from './write-yaml-minimal.mjs';

const sections = {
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
const list = (value) => value == null ? [] : Array.isArray(value) ? value : [value];
const sorted = (values) => [...values].sort();
const names = (values) => sorted(list(values).map((v) => text(v?.name ?? v))).join(', ');
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const join = (values) => values.filter((v) => v !== false).map(text).filter(Boolean).join(' · ');

function citationId(item, index) {
  return text(item.id) || String(index);
}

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
    return { record, source, flow, questions, aliases: new Map() };
  } catch (error) {
    throw new Error(`${label}: ${error.message}`, { cause: error });
  }
}

// An analyst can confirm one-to-one renames. Never collapse a split or a join.
function applyMatches(records, matches) {
  if (!Array.isArray(matches)) throw new Error('Expected a list of confirmed step matches.');
  const used = new Set();
  for (const { name, steps } of matches) {
    if (typeof name !== 'string' || !text(name) || used.has(name) || !steps || Object.keys(steps).length < 2) {
      throw new Error('Give each match a unique name and at least two source labels.');
    }
    used.add(name);
    for (const [label, id] of Object.entries(steps)) {
      const peer = records.find((r) => r.source.label === label);
      if (!peer?.flow.activities.some((a) => a.id === id) || peer.aliases.has(id)) {
        throw new Error(`Unknown or reused step in match: ${label} / ${id}`);
      }
      peer.aliases.set(id, name);
    }
  }
}

// Matching text can still describe different inputs. Recycled IDs alone
// cannot justify a rename, and a duplicate description can conceal a split.
function uncertainSteps(peers) {
  const issues = new Set();
  const seen = new Map();
  const identities = new Map();
  for (const { flow, aliases } of peers) {
    const local = new Set();
    for (const activity of flow.activities) {
      const name = aliases.get(activity.id) ?? text(activity.description);
      if (local.has(name)) issues.add(name);
      local.add(name);
      if (aliases.has(activity.id)) continue;
      const signature = JSON.stringify([names(activity.inputs), names(activity.outputs)]);
      if (seen.has(name) && seen.get(name) !== signature) issues.add(name);
      seen.set(name, signature);
      const previous = identities.get(activity.id);
      if (previous && previous !== name) {
        issues.add(previous);
        issues.add(name);
      }
      identities.set(activity.id, name);
    }
  }
  return issues;
}

function observations({ record, flow, aliases }, issues, reviewedNames, ownerTopic) {
  // A match between two peers does not confirm the same label in a third.
  const uncertain = new Set(issues);
  for (const activity of flow.activities) {
    const name = text(activity.description);
    if (!aliases.has(activity.id) && reviewedNames.has(name)) uncertain.add(name);
  }
  const facts = [];
  function add(dimension, topic, value, evidence, state = 'documented') {
    if (!text(value)) state = 'undocumented';
    facts.push({ dimension, topic, value, evidence, state });
  }
  const roleNames = new Map(record.roles_and_raci.roles.map((r) => [r.role_id, text(r.role_name)]));
  const roleCounts = new Map();
  for (const name of roleNames.values()) roleCounts.set(name, (roleCounts.get(name) ?? 0) + 1);
  const unclearRole = (id) => !roleNames.get(id) || roleCounts.get(roleNames.get(id)) > 1;
  const roles = (ids) => sorted(list(ids).map((id) => {
    const name = roleNames.get(id);
    return unclearRole(id) ? `${name || 'Unnamed role'} [${id}]` : name;
  })).join(', ');
  const tasks = new Map(flow.activities.map((a) => [a.id, aliases.get(a.id) ?? text(a.description)]));
  const task = (id) => id === END ? 'End' : id === 'all' ? 'All activities' : tasks.get(id);
  const destinations = (values) => sorted(list(values).map(task)).join(', ');
  const raci = new Map(record.roles_and_raci.raci_matrix.map((r) => [r.activity_id, r]));
  const decisionSteps = new Set(record.decision_points.map((d) => d.activity_id));

  const owner = record.process_owner;
  const ownerIsRole = roleNames.has(owner);
  add('Roles', ownerTopic, ownerIsRole ? roles(owner) : text(owner),
    ownerIsRole ? 'process_owner, roles_and_raci.roles' : 'process_owner',
    ownerIsRole && unclearRole(owner) ? 'unresolved' : 'documented');

  for (const [i, a] of flow.activities.entries()) {
    const topic = task(a.id);
    const following = task(a.next_activity || flow.activities[i + 1]?.id || END);
    const route = decisionSteps.has(a.id) ? 'See decisions' : `Next: ${following}`;
    const value = join([
      i === 0 && 'Start', text(a.description),
      text(a.preconditions) && `Preconditions: ${text(a.preconditions)}`,
      names(a.inputs) && `Inputs: ${names(a.inputs)}`,
      names(a.outputs) && `Outputs: ${names(a.outputs)}`,
      text(a.postconditions) && `Postconditions: ${text(a.postconditions)}`,
      flow.stated ? route : 'Check source routing',
    ]);
    const evidence = `${sections.Steps} [${a.id}]`;
    const unresolved = uncertain.has(topic);
    const nextUnclear = !decisionSteps.has(a.id) && uncertain.has(following);
    add('Steps', topic, value, evidence, flow.stated && !unresolved && !nextUnclear ? 'documented' : 'unresolved');
    const r = raci.get(a.id);
    const fields = ['responsible', 'accountable', 'consulted', 'informed'].filter((k) => list(r[k]).length);
    const assignments = fields.map((k) => `${k}: ${roles(r[k])}`);
    const unclear = unresolved || unclearRole(a.actor_role_id) || fields.some((k) => list(r[k]).some(unclearRole));
    add('Roles', topic, join([`Actor: ${roles(a.actor_role_id)}`, ...assignments]),
      `${sections.Roles} [${a.id}], roles_and_raci.roles, ${evidence}`, unclear ? 'unresolved' : 'documented');
    for (const field of ['duration', 'cycle_time', 'deadline', 'sla', 'timeout']) {
      if (text(a[field])) add('Timing', `${topic} / ${field}`, text(a[field]), `${evidence}.${field}`,
        unresolved ? 'unresolved' : 'documented');
    }
  }

  for (const [index, d] of record.decision_points.entries()) {
    const topic = join([task(d.activity_id), d.description]) || 'Unlocated decision';
    const outcomes = d.outcomes.map((o) => `${text(o.label) || '?'} → ${task(o.next_activity) ?? '?'}`);
    const unclear = !text(d.criteria) || !tasks.has(d.activity_id) || uncertain.has(task(d.activity_id))
      || d.outcomes.some((o) => !text(o.label) || !task(o.next_activity) || uncertain.has(task(o.next_activity)));
    add('Decisions', topic, join([text(d.criteria) || 'Criteria undocumented', ...sorted(outcomes)]),
      `decision_points [${citationId(d, index)}]`, unclear ? 'unresolved' : 'documented');
  }
  for (const [index, rule] of record.business_rules.entries()) {
    const unclear = !text(rule.description) || !list(rule.applies_to).length
      || list(rule.applies_to).some((id) => uncertain.has(task(id)));
    add('Decisions', `Rule / ${destinations(rule.applies_to) || 'Scope unspecified'}`,
      join([rule.description, rule.source]), `business_rules [${citationId(rule, index)}]`, unclear ? 'unresolved' : 'documented');
  }
  for (const [index, ex] of record.exception_paths.entries()) {
    add('Exceptions', text(ex.trigger || ex.description) || 'Unnamed exception',
      join([ex.description, ex.handling, roles(ex.owner_role_id), ex.escalation_path]),
      `exception_paths [${citationId(ex, index)}]`,
      !text(ex.trigger) || unclearRole(ex.owner_role_id) ? 'unresolved' : 'documented');
  }
  for (const [index, control] of record.controls_and_compliance.entries()) {
    const waiver = text(control.waiver);
    const noWaiver = !waiver || /^(?:none|false|no|no waiver|n\/a)$/i.test(waiver);
    const waived = /^(?:true|yes|waived|approved|granted|waived under [\w .-]+)$/i.test(waiver)
      && !/\b(?:unknown|pending|requested|unverified|unclear|proposed|expired|revoked|rescinded|withdrawn|denied)\b/i.test(waiver);
    const coverage = destinations(control.activities_covered);
    const value = join([control.type, control.description, coverage && `Covers: ${coverage}`,
      control.standard_ref, waiver && `Waiver: ${waiver}`]);
    add('Controls', text(control.description) || 'Unnamed control', value,
      `controls_and_compliance [${citationId(control, index)}]`,
      !text(control.description) || (!noWaiver && !waived) || list(control.activities_covered).some((id) => uncertain.has(task(id)))
        ? 'unresolved' : waived ? 'waiver recorded' : 'documented');
  }
  for (const [index, kpi] of record.kpis.entries()) {
    const title = text(kpi.name);
    // Reporting frequency alone says nothing about how long the work takes.
    const amounts = join([kpi.target, kpi.observed, kpi.actual]);
    const measure = join([title, kpi.formula, kpi.unit, amounts]);
    const timeTerm = /\b(?:time|timing|duration|elapsed|latency|turnaround|delay|sla|seconds|minutes?|hours?|days?|weeks?|months?|hrs?|mins?)\b/i;
    // Check compact units in amounts, where "5S audit" cannot be a KPI title.
    // "Second review" alone identifies a stage, while "one second" is a duration.
    const duration = /(?:\b(?:one|a) second|\d\s*(?:ms|s|secs?|seconds?|mins?|minutes?|h|hrs?|hours?|d|days?))\b/i;
    const unit = /^(?:ms|s|secs?|second|h|d)$/i;
    if (!timeTerm.test(measure) && !duration.test(amounts) && !unit.test(text(kpi.unit))) continue;
    const fields = ['target', 'observed', 'actual'].filter((k) => text(kpi[k]));
    for (const field of fields.length ? fields : ['target']) {
      const kind = field === 'target' ? 'target' : 'observed';
      const value = join([text(kpi[field]), kpi.unit, kpi.formula,
        text(kpi.data_source) && `Data source: ${text(kpi.data_source)}`]);
      add('Timing', `${title || 'Unnamed measure'} / ${kind}`, text(kpi[field]) ? value : '',
        `kpis [${citationId(kpi, index)}].${field}`, text(kpi[field]) ? 'documented' : 'undocumented');
    }
  }
  return facts;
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
      dimension, topic, state: 'confirmed absent',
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

function rowFor(dimension, topic, peers, questions) {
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
    return { source: source.label, revision: source.revision, state, values, evidence };
  });
  const known = cells.filter((c) => ['documented', 'waiver recorded', 'confirmed absent'].includes(c.state));
  const findings = [];
  if (new Set(known.map((c) => JSON.stringify([c.state, c.values]))).size > 1) findings.push('different');
  for (const state of ['conflicting', 'unresolved', 'undocumented']) {
    if (cells.some((c) => c.state === state)) findings.push(state);
  }
  if (!findings.length) findings.push('shared');
  return { dimension, topic, findings, cells };
}

export function compareVersions(inputs, { scope = '', matches = [], absences = [] } = {}) {
  if (!Array.isArray(inputs) || inputs.length < 2) throw new Error('Provide at least two labeled PNS records.');
  const labels = inputs.map((r) => text(r.label).toLowerCase());
  if (labels.includes('') || new Set(labels).size !== inputs.length) throw new Error('Source labels must be distinct and nonempty.');
  const peers = inputs.map(prepare).sort((a, b) => order(a.source.label, b.source.label));
  const sources = peers.map((peer) => peer.source);
  const scopeChecks = Object.keys(sources[0].scope).filter((key) => {
    const values = sources.map((s) => s.scope[key]);
    return new Set(values).size > 1 || values.every((v) => !v);
  });
  if (scopeChecks.length && !text(scope)) {
    throw new Error(`Confirm the common scope for ${sources.map((s) => s.label).join(', ')}. Check ${scopeChecks.join(', ')}.`);
  }
  applyMatches(peers, matches);
  const uncertain = uncertainSteps(peers);
  const reviewedNames = new Set(matches.map((match) => match.name));
  const stepNames = new Set(peers.flatMap(({ flow, aliases }) =>
    flow.activities.map((a) => aliases.get(a.id) ?? text(a.description))));
  let ownerTopic = 'Process owner';
  while (stepNames.has(ownerTopic)) ownerTopic += ' (process_owner)';
  for (const peer of peers) peer.facts = observations(peer, uncertain, reviewedNames, ownerTopic);
  applyAbsences(peers, absences);
  const questions = peers.flatMap((peer) => peer.questions);
  const rows = [];
  for (const dimension of Object.keys(sections)) {
    const topics = new Set(peers.flatMap((peer) => peer.facts.filter((item) => item.dimension === dimension).map((item) => item.topic)));
    if (!topics.size) topics.add(`${dimension} evidence`);
    for (const topic of sorted(topics)) rows.push(rowFor(dimension, topic, peers, questions));
  }
  const summary = {
    shared: rows.filter((row) => row.findings.includes('shared')).length,
    different: rows.filter((row) => row.findings.includes('different')).length,
    open: rows.filter((row) => row.findings.some((value) => !['different', 'shared'].includes(value))).length,
  };
  return { sources, confirmed_scope: text(scope), scope_checks: scopeChecks, summary, rows, questions };
}

const escape = (value) => text(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replace(/([\\$`*_[\]~])/g, '\\$1').replaceAll('|', '&#124;').replace(/\r?\n/g, '<br>');

export function toMarkdown(report) {
  const lines = ['# Process version comparison', ''];
  const { shared, different, open } = report.summary;
  lines.push(`Shared rows: ${shared}. Rows with differences: ${different}. Rows with open questions: ${open}.`,
    'A difference between two records can still leave a question for another.', '');
  if (report.confirmed_scope) lines.push(`Confirmed scope: ${escape(report.confirmed_scope)}`, '');
  if (report.scope_checks.length) lines.push(`Scope fields reviewed: ${escape(report.scope_checks.join(', '))}`, '');
  for (const source of report.sources) {
    lines.push(`- **${escape(source.label)}** · ${escape(join([source.process, source.scope.process_id, source.revision, source.date, source.status, source.provenance]))}`);
    lines.push(`  - Trigger: ${escape(source.scope.trigger)}. Inputs: ${escape(source.scope.inputs)}. Outputs: ${escape(source.scope.outputs)}. Completion: ${escape(source.scope.criteria)}.`);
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
    lines.push(`| ${row.dimension} | ${escape(row.topic)} | ${cells.join(' | ')} | ${row.findings.join(', ')} |`);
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
