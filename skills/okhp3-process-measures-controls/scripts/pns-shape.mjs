/**
 * pns-shape.mjs
 * One PNS shape for every script that reads a PNS: the sections are top-level
 * keys (see okhp3-process-narrative-authoring/references/pns-schema.md).
 *
 * Two older spellings are still read and mapped onto it: sections nested under
 * `sections:`, and the field names of the 0.3.0 blank template.
 *
 * Skills stay portable, so identical copies of this file live in each skill
 * that reads a PNS. A repository test keeps the copies identical.
 */

const TOP = {
  pns_schema_version: 'pns_version',
  process_title: 'process_name',
  process_owner_role_id: 'process_owner',
  apqc_id: 'apqc_pcf_mapping',
  exceptions: 'exception_paths',
  controls: 'controls_and_compliance',
  system_touchpoints: 'systems_and_integrations',
  version_history: 'revision_history',
};
const ENTRIES = {
  business_rules: { rule_id: 'id', source_authority: 'source' },
  kpis: { kpi_id: 'id' },
  controls_and_compliance: { control_id: 'id', source_framework: 'standard_ref' },
};

const isMap = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

/** A copy of `source` with old names moved to new ones, unless the new one is already there. */
function rename(source, names) {
  if (!isMap(source)) return source;
  const out = { ...source };
  for (const [from, to] of Object.entries(names)) {
    if (!(from in out)) continue;
    if (out[to] === undefined || out[to] === null || out[to] === '') out[to] = out[from];
    delete out[from];
  }
  return out;
}

function activity(step) {
  const out = rename(step, { step_id: 'id', action: 'description' });
  if (!isMap(out)) return out;
  for (const [from, to] of [['input', 'inputs'], ['output', 'outputs'], ['system_id', 'systems']]) {
    if (!(from in out)) continue;
    if (out[from] && !out[to]) out[to] = [out[from]];
    delete out[from];
  }
  return out;
}

/** @returns the PNS in the current shape. Anything that is not a map is returned as it is. */
export function normalizePns(doc) {
  if (!isMap(doc)) return doc;
  const { sections, ...top } = doc;
  const pns = rename({ ...top, ...(isMap(sections) ? sections : {}) }, TOP);
  if (Array.isArray(pns.activity_sequence)) pns.activity_sequence = { activities: pns.activity_sequence };
  if (Array.isArray(pns.activity_sequence?.activities)) {
    pns.activity_sequence = { ...pns.activity_sequence, activities: pns.activity_sequence.activities.map(activity) };
  }
  for (const [section, names] of Object.entries(ENTRIES)) {
    if (Array.isArray(pns[section])) pns[section] = pns[section].map((entry) => rename(entry, names));
  }
  return pns;
}

/**
 * Where each step leads, as far as the PNS says. A step with a decision goes where
 * its outcomes say. Any other step goes to its `next_activity`, or else to the next
 * one listed. `next_activity: end` ends the process.
 *
 * `conditions(id)` gives the decision outcomes that every path to a step runs
 * through. It gives none when an outcome does not say where it goes, or when the
 * PNS was reversed from a diagram and its flows, not its list, give the order.
 */
export const END = 'end';
export function pnsFlow(pns) {
  const list = (value) => (Array.isArray(value) ? value : []);
  const activities = list(pns?.activity_sequence?.activities);
  const ids = activities.map((a) => a?.id);
  const known = (id) => ids.includes(id);
  const decisions = list(pns?.decision_points).filter((d) => known(d?.activity_id));
  const stated = !pns?.activity_sequence?.flows
    && decisions.every((d) => list(d.outcomes).every((o) => o?.next_activity === END || known(o?.next_activity)));
  const edges = activities.flatMap((act, i) => {
    const own = decisions.filter((d) => d.activity_id === act.id);
    if (own.length) return own.flatMap((d) => list(d.outcomes).map((o) => ({ from: act.id, to: o?.next_activity, d, o })));
    return [{ from: act.id, to: act.next_activity || ids[i + 1] || END }];
  });
  const reach = (skip) => {
    const seen = new Set(ids.slice(0, 1));
    for (const id of seen) for (const e of edges) if (e.from === id && known(e.to) && !skip(e)) seen.add(e.to);
    return seen;
  };
  const all = reach(() => false);
  const closes = (d, outcome) => {
    if (outcome.next_activity === END) return true;
    const seen = new Set([outcome.next_activity]);
    for (const id of seen) {
      if (id === d.activity_id) return true;
      for (const e of edges) if (e.from === id && known(e.to)) seen.add(e.to);
    }
    return false;
  };
  const conditions = (id) => {
    if (!stated || !all.has(id)) return [];
    return decisions.flatMap((d) => {
      if (reach((e) => e.d === d).has(id)) return [];
      const outcomes = list(d.outcomes);
      const through = outcomes.filter((o) => reach((e) => e.d === d && e.o !== o).has(id));
      const others = outcomes.filter((o) => !through.includes(o));
      // Past a gate whose other outcomes all end the process or come back to the
      // decision (a retry), only its first step needs saying.
      const direct = through.some((o) => o.next_activity === id);
      if (!others.length || (!direct && others.every((o) => closes(d, o)))) return [];
      return [{ decision: d, outcomes: through }];
    });
  };
  return { activities, stated, conditions, reached: (id) => all.has(id) };
}
