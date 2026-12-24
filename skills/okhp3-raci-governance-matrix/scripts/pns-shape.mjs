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
