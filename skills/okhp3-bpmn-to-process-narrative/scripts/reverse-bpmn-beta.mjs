/**
 * reverse-bpmn-beta.mjs
 * Parses a process-map diagram (.mmd) and reconstructs a pns.yaml-shaped object.
 * No external dependencies: runs with: node scripts/reverse-bpmn-beta.mjs <file.mmd>
 *
 * Reads the canonical process-map spelling through ./bpmn-beta-reader.mjs, the
 * same reader the other skills carry. Lines it cannot read are listed in
 * source_diagram.parse_errors and in open_questions; they are never dropped
 * without a trace.
 */

import { readBpmnBeta } from './bpmn-beta-reader.mjs';

const ACTIVITY_KINDS = ['task', 'subprocess', 'call'];
const SEQUENCE_KINDS = ['sequence', 'conditional', 'default'];
/** What a repeat marker on an activity says, in words. */
const REPEATS = { loop: 'As often as needed', sequential: 'Once for each item, one after another', parallel: 'Once for each item, all at the same time' };
/** End events that report a failure rather than a result. */
const FAILURE_ENDS = ['error', 'escalation', 'cancel'];

/** The diagram as read, plus the problems as printable lines. */
export function parseBpmnBeta(source) {
  const model = readBpmnBeta(source);
  return {
    ...model,
    parseErrors: model.issues.filter((i) => i.severity === 'error').map((i) => `Line ${i.line}: ${i.message}`),
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '') || 'unnamed';
}

function todayIso() {
  return new Date().toLocaleDateString('sv-SE'); // the local date, as YYYY-MM-DD
}

/** Order elements by a walk from the start events, following boundary events and sub-process contents. */
function orderElements(nodes, flows) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const next = (node) => [
    ...nodes.filter((n) => n.attachedTo === node.id || (n.parentId === node.id && n.position === 'start')).map((n) => n.id),
    ...flows.filter((f) => f.source === node.id && SEQUENCE_KINDS.includes(f.kind)).map((f) => f.target),
  ];
  const visited = new Set();
  const ordered = [];
  const queue = nodes.filter((n) => n.position === 'start' && !n.parentId).map((n) => n.id);
  while (queue.length) {
    const id = queue.shift();
    const node = byId.get(id);
    if (!node || visited.has(id)) continue;
    visited.add(id);
    ordered.push(node);
    queue.push(...next(node));
  }
  return [...ordered, ...nodes.filter((n) => !visited.has(n.id))];
}

/** The closest activity feeding a gateway directly, if any. */
function nearestUpstreamActivity(gatewayId, byId, flows) {
  return flows
    .filter((f) => f.target === gatewayId && SEQUENCE_KINDS.includes(f.kind))
    .map((f) => byId.get(f.source))
    .find((n) => n && ACTIVITY_KINDS.includes(n.kind))?.id ?? null;
}

// ─── Reversal ────────────────────────────────────────────────────────────────

/**
 * Reconstruct a pns.yaml-shaped object from process-map source.
 *
 * Populates every section the diagram can support. Every section (or field
 * within a section) it cannot support is present but explicit: either an
 * empty array with an `_unrecoverable_from_diagram` note, or a value paired
 * with an inline `_note`: never a fabricated fact. See
 * references/reversal-mapping.md for the full field-by-field mapping table.
 *
 * @param {string} source - raw process-map .mmd file contents
 * @param {object} [opts]
 * @param {string} [opts.sourceFile] - path to the source file, recorded for traceability
 * @param {string} [opts.processId] - override the derived process_id
 * @param {string} [opts.date] - override today's ISO date (for reproducible tests/fixtures)
 * @returns {{ pns: object, warnings: string[], parseErrors: string[] }}
 */
export function reverseBpmnBeta(source, opts = {}) {
  const { nodes, flows, pools, lanes, groups, links: pages, strayTraces, title, accTitle, accDescr, parseErrors, issues } = parseBpmnBeta(source);
  const warnings = [];
  const date = opts.date || todayIso();

  if (issues.some((i) => i.code === 'MISSING_HEADER')) {
    warnings.push("Source does not start with 'process-map': reconstruction proceeded but the file may not be a valid process-map diagram.");
  }
  if (parseErrors.length) {
    warnings.push(`${parseErrors.length} problem(s) in the source: the narrative may be incomplete. See source_diagram.parse_errors.`);
  }
  warnings.push(...issues.filter((i) => i.severity === 'warning').map((i) => `Line ${i.line}: ${i.message}`));

  for (const trace of strayTraces) warnings.push(`The trace "${trace}" stands above no step, event, gateway, note or data, so it is left out.`);
  if (title && accTitle && title !== accTitle) warnings.push(`The accTitle "${accTitle}" differs from the title and is left out.`);

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const ordered = orderElements(nodes, flows);
  /** PNS id of a diagram element: the traced id when there is one. */
  const tracedBy = new Map();
  const taken = new Set([...nodes, ...pools, ...groups].map((el) => el.id));
  // An event or gateway can carry the trace of the activity beside it. The activity is the one the id belongs to.
  const activitiesFirst = [...nodes].sort((a, b) => ACTIVITY_KINDS.includes(b.kind) - ACTIVITY_KINDS.includes(a.kind));
  for (const n of activitiesFirst) if (n.trace && !tracedBy.has(n.trace) && (n.trace === n.id || !taken.has(n.trace))) tracedBy.set(n.trace, n.id);
  const ref = (id) => {
    const trace = byId.get(id)?.trace;
    return trace && tracedBy.get(trace) === id ? trace : id;
  };
  for (const n of nodes) {
    if (n.trace && tracedBy.get(n.trace) !== n.id) warnings.push(`Line ${n.line}: "${n.trace}" ${tracedBy.has(n.trace) ? `already traces "${tracedBy.get(n.trace)}"` : 'is the id of another element'}, so "${n.id}" keeps its own id.`);
  }
  /** The page behind an element, as the author linked it. */
  const linkOf = (id) => {
    const link = pages.findLast((l) => l.id === id && l.href);
    return link ? { link: { href: link.href, ...(link.tip ? { about: link.tip } : {}) } } : {};
  };
  /** The sub-process or call around an element, where an activity or event does not already say it. */
  const partOf = (n) => (n.parentId ? { part_of: ref(n.parentId) } : {});
  const poolName = (id) => pools.find((p) => p.id === id)?.label;
  const nameOf = (id) => byId.get(id)?.label || poolName(id) || id;

  const activityNodes = ordered.filter((n) => ACTIVITY_KINDS.includes(n.kind));
  const gateways = ordered.filter((n) => n.kind === 'gateway');
  const boundaryEvents = ordered.filter((n) => n.attachedTo !== undefined);
  const events = ordered.filter((n) => n.kind === 'event' && n.attachedTo === undefined);
  const startEvents = events.filter((n) => n.position === 'start' && !n.parentId);
  const endEvents = events.filter((n) => n.position === 'end' && !n.parentId && !FAILURE_ENDS.includes(n.subtype));
  const dataNodes = ordered.filter((n) => n.kind === 'data' || n.kind === 'store');
  const notes = ordered.filter((n) => n.kind === 'note');
  const eventName = (n) => n.label || `${n.subtype ? `${n.subtype} ` : ''}${n.position} event`;

  if (startEvents.length === 0) warnings.push('No start event found in source: process_box.trigger is unrecoverable.');
  if (endEvents.length === 0) warnings.push('No end event found in source: process_box.outputs is empty.');
  if (activityNodes.length === 0) warnings.push('No task nodes found in source: activity_sequence is empty.');

  // ── roles_and_raci (lane-derivable ownership only) ──────────────────────
  const roleName = (el) => lanes.find((l) => l.id === el.laneId && l.poolId === el.poolId && l.parentId === el.laneParentId)?.label
    || poolName(el.poolId);
  // One name in two pools is two roles, and so are two names that only differ in signs, such as C++ and C#.
  const roleIds = new Map();
  const roleId = (name, poolId) => {
    const key = `${poolId ?? ''}\0${name}`;
    if (!roleIds.has(key)) {
      const taken = new Set(roleIds.values());
      const options = [`role-${slugify(name)}`, `role-${slugify(`${poolName(poolId) ?? ''} ${name}`)}`];
      for (let n = 2; options.every((id) => taken.has(id)); n++) options.push(`role-${slugify(name)}-${n}`);
      roleIds.set(key, options.find((id) => !taken.has(id)));
    }
    return roleIds.get(key);
  };
  const roleForElement = (el) => (roleName(el) ? roleId(roleName(el), el.poolId) : 'role-unassigned-lane');

  const rolesById = new Map();
  const addRole = (name, poolId, extra = {}) => {
    const role_id = roleId(name, poolId);
    const pool = poolName(poolId);
    // Later skills find a role by its name too, so no two have the same.
    if (rolesById.has(role_id)) return;
    const twice = pool !== name && (pools.some((p) => p.label === name) || lanes.some((l) => l.label === name && (l.poolId ?? byId.get(l.parentId)?.poolId) !== poolId));
    const names = new Set([...rolesById.values()].map((r) => r.role_name));
    let role_name = twice && pool ? `${name} (${pool})` : name;
    if (names.has(role_name) && poolId) role_name = twice ? `${name} (${pool}, ${poolId})` : `${name} (${poolId})`;
    for (let n = 2; names.has(role_name); n++) role_name = `${name} (${n})`;
    rolesById.set(role_id, { role_id, role_name, ...(pool && pool !== name ? { participant: pool } : {}), ...extra });
  };
  for (const pool of pools) {
    const own = nodes.filter((n) => n.poolId === pool.id);
    if (!own.length && !lanes.some((l) => l.poolId === pool.id)) {
      addRole(pool.label, pool.id, { external: true, note: 'Participant whose process is not shown.', source_element_id: pool.id });
    } else if (own.some((n) => !n.laneId)) {
      addRole(pool.label, pool.id, { source_element_id: pool.id });
    }
  }
  for (const lane of lanes) {
    const poolId = lane.poolId ?? byId.get(lane.parentId)?.poolId;
    const name = lane.label || poolName(poolId);
    if (name) addRole(name, poolId);
  }
  if (activityNodes.some((n) => !roleName(n))) {
    rolesById.set('role-unassigned-lane', {
      role_id: 'role-unassigned-lane',
      role_name: 'Unassigned (no pool or lane in the diagram to derive a role from)',
    });
    warnings.push('Some activities have no pool or lane: they are assigned to a single placeholder role.');
  }

  const raci_matrix = activityNodes.map((t) => {
    const role_id = roleForElement(t);
    return {
      activity_id: ref(t.id),
      responsible: [role_id],
      // accountable is a schema-required single value (V3). The diagram only
      // encodes *who performs* a task via lane assignment, not who is
      // accountable for the outcome: those are frequently the same person in
      // a flat org, but this is an inferred placeholder, not a confirmed
      // governance decision. Confirm with the process owner before treating
      // this as a real RACI.
      accountable: role_id,
      accountable_confidence: 'inferred_from_lane_placeholder',
      consulted: [],
      informed: [],
      unrecoverable_from_diagram: ['consulted', 'informed', 'accountable (confirmed)'],
    };
  });

  // ── data, stores, notes and groups ───────────────────────────────────────
  const links = (id, kinds) => flows.filter((f) => kinds.includes(f.kind) && (f.source === id || f.target === id));
  const data_objects = dataNodes.map((d) => {
    const associations = links(d.id, ['association']);
    return {
      id: ref(d.id),
      name: d.label,
      type: d.kind === 'store' ? 'data store' : 'data object',
      role: d.subtype || null,
      ...partOf(d),
      used_by: associations.filter((f) => f.directed && f.source === d.id).map((f) => ref(f.target)),
      produced_by: associations.filter((f) => f.directed && f.target === d.id).map((f) => ref(f.source)),
      related_to: associations.filter((f) => !f.directed).map((f) => ref(f.source === d.id ? f.target : f.source)),
    };
  });
  const annotations = notes.map((n) => ({
    id: ref(n.id),
    text: n.label,
    ...partOf(n),
    about: links(n.id, ['association']).map((f) => ref(f.source === n.id ? f.target : f.source)),
  }));
  const group_list = groups.map((g) => ({
    id: g.id,
    name: g.label,
    members: nodes.filter((n) => n.groupId === g.id).map((n) => ref(n.id)),
  }));

  // ── process_box ──────────────────────────────────────────────────────────
  const trigger = startEvents[0] ? eventName(startEvents[0]) : null;
  if (startEvents.length > 1) {
    warnings.push(`Diagram has ${startEvents.length} start events: only the first ("${trigger}") was used as process_box.trigger; the rest are recorded in open_questions.`);
  }
  const outputs = [
    ...endEvents.map((e) => {
      const message = flows.find((f) => f.kind === 'message' && f.source === e.id);
      const consumer = message ? poolName(byId.get(message.target)?.poolId ?? message.target) ?? nameOf(message.target) : null;
      return { name: eventName(e), consumer, ...(consumer ? {} : { unrecoverable_from_diagram: ['consumer'] }) };
    }),
    ...dataNodes.filter((d) => d.subtype === 'output').map((d) => ({ name: d.label, consumer: null, unrecoverable_from_diagram: ['consumer'] })),
  ];
  const inputs = dataNodes.filter((d) => d.subtype === 'input').map((d) => ({ name: d.label }));

  // ── activity_sequence ─────────────────────────────────────────────────────
  const activities = activityNodes.map((t) => {
    const touching = (key) => data_objects.filter((d) => d[key].includes(ref(t.id))).map((d) => d.name);
    return {
      id: ref(t.id),
      description: t.label,
      activity_type: t.kind === 'call' ? 'call_activity' : t.kind,
      task_type: t.subtype ?? null,
      part_of: t.parentId ? ref(t.parentId) : null,
      note: t.kind === 'call' ? (t.subtype ? `Runs a reusable ${t.subtype === 'task' ? '' : `${t.subtype} `}task that is defined elsewhere.` : t.expanded ? 'Runs a process of its own; its steps are listed with part_of set to this id.' : 'Runs a process that is defined elsewhere.')
        : t.kind === 'subprocess' ? (t.expanded ? 'Sub-process; its steps are listed with part_of set to this id.' : 'Sub-process; its steps are in another diagram.')
          : null,
      ...(REPEATS[t.repeat] ? { repeats: REPEATS[t.repeat] } : {}),
      actor_role_id: roleForElement(t),
      inputs: touching('used_by'),
      outputs: touching('produced_by'),
      systems: t.kind === 'task' && t.subtype ? [`(diagram hint only, not a resolved system: task type "${t.subtype}")`] : [],
      preconditions: null,
      postconditions: null,
      unrecoverable_from_diagram: ['inputs', 'outputs', 'preconditions', 'postconditions']
        .filter((field) => !(field === 'inputs' && touching('used_by').length) && !(field === 'outputs' && touching('produced_by').length)),
      source_element_id: t.id,
      ...(t.compensation ? { compensation: true, compensation_note: 'Only runs to undo another activity.' } : {}),
      ...linkOf(t.id),
    };
  });

  const eventEntries = events.map((e) => ({
    id: ref(e.id),
    description: eventName(e),
    behavior: e.position === 'start' ? 'starts' : e.position === 'end' ? 'ends' : e.throwing ? 'emits' : 'waits_for',
    trigger: e.subtype ?? null,
    part_of: e.parentId ? ref(e.parentId) : null,
    actor_role_id: roleForElement(e),
    source_element_id: e.id,
    ...linkOf(e.id),
  }));
  const flowEntries = flows.map((f) => ({
    from: ref(f.source),
    to: ref(f.target),
    kind: f.kind,
    ...(f.kind === 'association' ? { directed: Boolean(f.directed) } : {}),
    label: f.label ?? null,
  }));

  // ── decision_points (gateways that choose; "and" runs every branch) ──────
  const sequenceFrom = (id) => flows.filter((f) => f.source === id && SEQUENCE_KINDS.includes(f.kind));
  const isJoin = (g) => sequenceFrom(g.id).length < 2
    && flows.filter((f) => f.target === g.id && SEQUENCE_KINDS.includes(f.kind)).length > 1;
  const decision_points = gateways
    .filter((g) => g.subtype !== 'and' && !isJoin(g))
    .map((g) => {
      const outcomes = sequenceFrom(g.id).map((f) => ({
        label: f.label || (f.kind === 'default' ? '(default)' : g.subtype === 'event' ? nameOf(f.target) : '(unlabeled branch)'),
        // next_activity names activities only; any other target goes in next_step.
        ...(activityNodes.some((a) => a.id === f.target)
          ? { next_activity: ref(f.target) }
          : { next_activity: null, next_step: ref(f.target) }),
        ...(f.kind === 'default' ? { default: true } : {}),
      }));
      const upstream = nearestUpstreamActivity(g.id, byId, flows);
      return {
        id: ref(g.id),
        description: g.label || (g.subtype === 'event' ? 'Whichever event happens first' : g.id),
        ...partOf(g),
        activity_id: upstream ? ref(upstream) : null,
        // Only where the step before it does not say who decides: it is in another lane, or there is no such step.
        ...(roleName(g) && (!upstream || roleForElement(g) !== roleForElement(byId.get(upstream))) ? { owner_role_id: roleForElement(g) } : {}),
        criteria: null,
        outcomes: outcomes.length ? outcomes : [{ label: '(no outgoing flows found)', next_activity: null }],
        gateway_type: { xor: 'exclusive', or: 'inclusive', event: 'event-based', complex: 'complex' }[g.subtype],
        unrecoverable_from_diagram: ['criteria'],
        ...linkOf(g.id),
      };
    });

  // Kept with their type: an "and" that joins waits for every path, an "xor" does not.
  const structural_gateways = [];
  for (const g of gateways.filter((n) => n.subtype === 'and' || isJoin(n))) {
    structural_gateways.push({
      id: ref(g.id),
      gateway_type: { and: 'parallel', xor: 'exclusive', or: 'inclusive', event: 'event-based', complex: 'complex' }[g.subtype],
      behavior: isJoin(g) ? 'join' : 'split',
      label: g.label || null,
      ...partOf(g),
      ...linkOf(g.id),
    });
    warnings.push(`${g.subtype === 'and' ? 'A parallel ("and") gateway' : 'A joining gateway'} "${g.label || g.id}" splits or joins paths without choosing one, so it is not a decision point; it is in activity_sequence.structural_gateways and its flows in activity_sequence.flows.`);
  }

  // ── exception_paths (boundary events, and ends that report a failure) ────
  const exception_paths = [
    ...boundaryEvents,
    ...events.filter((e) => e.position === 'end' && FAILURE_ENDS.includes(e.subtype)),
  ].map((e) => {
    const after = sequenceFrom(e.id).map((f) => `${nameOf(f.target)}${f.label ? ` (${f.label})` : ''}`);
    const host = e.attachedTo;
    const undoes = host && e.subtype === 'compensation';
    const handlers = undoes ? flows.filter((f) => f.kind === 'association' && (f.source === e.id || f.target === e.id))
      .map((f) => byId.get(f.source === e.id ? f.target : f.source)).filter((n) => n?.compensation).map((n) => nameOf(n.id)) : [];
    const handling = handlers.length ? `Undone by: ${handlers.join(', ')}` : after.length ? `Continues with: ${after.join(', ')}` : null;
    return {
      id: ref(e.id),
      description: e.label || (host ? `${e.subtype ?? 'interrupting'} event on ${nameOf(host)}` : eventName(e)),
      trigger: e.subtype ?? null,
      attached_to: host ? ref(host) : null,
      interrupting: host && !undoes ? !e.nonInterrupting : null,
      handling,
      owner_role_id: roleForElement(e),
      escalation_path: null,
      unrecoverable_from_diagram: [...(handling ? [] : ['handling']), 'escalation_path'],
      ...linkOf(e.id),
    };
  });

  const systems_and_integrations = data_objects.filter((d) => d.type === 'data store').map((d) => ({
    id: d.id,
    system_name: d.name,
    integration_type: 'data store',
    activities_supported: [...d.used_by, ...d.produced_by, ...d.related_to],
  }));

  // ── open_questions: an explicit ledger of what this reconstruction cannot answer ─
  const open_questions = [
    {
      id: 'oq-diagram-001',
      question: 'What is the business rationale, policy source, and approval authority behind each business rule implied by this process? None is encoded in process-map source.',
      owner_role_id: null,
      target_resolution_date: null,
    },
    {
      id: 'oq-diagram-002',
      question: 'What are the true RACI accountable/consulted/informed assignments for each activity? The diagram only encodes lane-based task ownership (used here as a placeholder "responsible"/"accountable"), not full governance RACI.',
      owner_role_id: null,
      target_resolution_date: null,
    },
    {
      id: 'oq-diagram-003',
      question: 'What KPIs, formulas, data sources, and targets apply to this process? None is encoded in process-map source.',
      owner_role_id: null,
      target_resolution_date: null,
    },
    {
      id: 'oq-diagram-004',
      question: 'What controls, compliance standards, and systems/integrations govern this process? process-map encodes at most data stores and task-type hints (e.g. "task:service").',
      owner_role_id: null,
      target_resolution_date: null,
    },
    {
      id: 'oq-diagram-005',
      question: `What is the business criteria behind each decision point's branches? The diagram only encodes the outcome labels (${decision_points.map((d) => `"${d.description}"`).join(', ') || 'none present'}), not the underlying rule.`,
      owner_role_id: null,
      target_resolution_date: null,
    },
  ];
  if (startEvents.length > 1) {
    open_questions.push({
      id: 'oq-diagram-006',
      question: `Diagram declares ${startEvents.length} start events. Only "${trigger}" was used as process_box.trigger. Are the others alternate triggers, or a modeling error?`,
      owner_role_id: null,
      target_resolution_date: null,
    });
  }

  if (parseErrors.length) {
    open_questions.push({
      id: 'oq-diagram-007',
      question: `These source problems must be fixed before the narrative can be trusted as complete: ${parseErrors.join(' | ')}`,
      owner_role_id: null,
      target_resolution_date: null,
    });
  }

  // ── babok_core_concepts: not encoded in a diagram at all ─────────────────
  const babok_core_concepts = {
    change: null,
    need: null,
    solution: null,
    stakeholders: null,
    value: null,
    context: null,
    unrecoverable_from_diagram: ['change', 'need', 'solution', 'stakeholders', 'value', 'context'],
  };

  // ── revision_history ──────────────────────────────────────────────────────
  const revision_history = [
    {
      version: '0.1',
      date,
      author_role: 'okhp3-bpmn-to-process-narrative (automated)',
      summary: `Reconstructed from process-map source${opts.sourceFile ? ` (${opts.sourceFile})` : ''} by parsing the diagram's own DSL text. Not human-authored; not elicited. Treat as a first-draft skeleton requiring SME review before narrative-authored status.`,
    },
  ];

  const processId = opts.processId
    || (title && `proc-${slugify(title)}`)
    || (accTitle && `proc-${slugify(accTitle)}`)
    || (pools[0] && `proc-${slugify(pools[0].label)}`)
    || 'proc-unknown-diagram-derived';

  const pns = {
    pns_version: '0.1',
    process_id: processId,
    process_name: title || accTitle || pools[0]?.label || null,
    process_description: accDescr,
    process_owner: null,
    version: '0.1.0',
    department: null,
    status: 'draft-intake',
    created_date: date,
    last_modified_date: date,
    pir_ref: null,
    apqc_pcf_mapping: null,
    // Provenance tag: see references/reversal-mapping.md and the SKILL.md
    // "Provenance tagging, not schema-breaking" section. This is an OPTIONAL
    // frontmatter-style field, not a new required section or lifecycle value;
    // its implicit default for any PNS produced the normal way (intake +
    // narrative-authoring) is "elicitation-derived".
    narrative_provenance: 'diagram-derived',
    source_diagram: {
      file: opts.sourceFile || null,
      parsed_date: date,
      element_count: nodes.length,
      flow_count: flows.length,
      pool_count: pools.length,
      lane_count: lanes.length,
      parse_errors: parseErrors,
    },

    process_box: {
      trigger,
      inputs,
      outputs,
      criteria: null,
      resources: null,
      responsibilities: null,
      risks: null,
      unrecoverable_from_diagram: [...(inputs.length ? [] : ['inputs']), 'criteria', 'resources', 'responsibilities', 'risks'],
    },

    activity_sequence: {
      activities,
      events: eventEntries,
      flows: flowEntries,
      structural_gateways,
      data_objects,
      annotations,
      groups: group_list,
    },

    roles_and_raci: {
      roles: [...rolesById.values()],
      raci_matrix,
    },

    business_rules: [],
    business_rules_unrecoverable_from_diagram: true,

    decision_points,

    exception_paths,

    kpis: [],
    kpis_unrecoverable_from_diagram: true,

    systems_and_integrations,
    systems_and_integrations_unrecoverable_from_diagram: systems_and_integrations.length === 0,

    controls_and_compliance: [],
    controls_and_compliance_unrecoverable_from_diagram: true,

    open_questions,

    babok_core_concepts,

    revision_history,

    validation: {
      pns_quality_score: null,
      ready_for_publication: false,
      ready_for_bpmn_modeling: false,
      // A diagram-derived PNS has no pir.yaml, so the V8 gate in
      // okhp3-process-validation-scoring (error severity: PIR
      // completeness_score >= 70; ready_for_narrative = true) will fail by
      // construction, not by defect. See SKILL.md "Known limitations".
      note: 'diagram-derived: not eligible for the standard okhp3-process-validation-scoring V8 gate (no pir.yaml exists). Route to okhp3-bpmn-recoverability-audit for a diagram-appropriate completeness assessment instead.',
    },
  };

  return { pns, warnings, parseErrors };
}

// ─── YAML / Markdown serialisation (hand-rolled: no external dependencies) ──

function yamlScalar(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'boolean' || typeof v === 'number') return String(v);
  const s = String(v);
  // Text that starts with a digit or a dash can read as a number, a date or a list, so it keeps its quotes.
  if (/^[a-z_][\w.\-]*$/i.test(s) && !/^(true|false|null|~|yes|no|on|off|y|n)$/i.test(s)) return s;
  // A JSON string is a valid YAML double-quoted scalar, apart from these control characters.
  return JSON.stringify(s).replace(/[\u007f-\u009f\u2028\u2029\ufeff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

function toYamlNode(value, indent) {
  const pad = '  '.repeat(indent);
  if (Array.isArray(value)) {
    if (value.length === 0) return ' []\n';
    let out = '\n';
    for (const item of value) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const entries = Object.entries(item);
        entries.forEach(([k, v], i) => {
          const prefix = i === 0 ? `${pad}- ` : `${pad}  `;
          out += `${prefix}${k}:${toYamlNode(v, indent + 2).replace(/^\n/, v && typeof v === 'object' ? '\n' : ' ')}`;
          if (typeof v !== 'object' || v === null) out = out.replace(/\n$/, '') + '\n';
        });
      } else {
        out += `${pad}- ${yamlScalar(item)}\n`;
      }
    }
    return out;
  }
  if (value && typeof value === 'object') {
    let out = '\n';
    for (const [k, v] of Object.entries(value)) {
      if (v && typeof v === 'object') {
        out += `${pad}${k}:${toYamlNode(v, indent + 1)}`;
      } else {
        out += `${pad}${k}: ${yamlScalar(v)}\n`;
      }
    }
    return out;
  }
  return ` ${yamlScalar(value)}\n`;
}

/**
 * Serialise a pns.yaml-shaped object (as returned by reverseBpmnBeta) to a
 * YAML string. Deliberately minimal: no external YAML library dependency,
 * matching the "no external dependencies" pattern used across this repo's
 * other scripts/*.mjs. Sufficient for this fixed, known object shape; not a
 * general-purpose YAML dumper.
 * @param {object} pns
 */
export function toYaml(pns) {
  let out = '';
  for (const [k, v] of Object.entries(pns)) {
    if (v && typeof v === 'object') {
      out += `${k}:${toYamlNode(v, 1)}`;
    } else {
      out += `${k}: ${yamlScalar(v)}\n`;
    }
  }
  return out;
}

/**
 * Render a pns.yaml-shaped object as PNS.md. Section headings match the
 * pns.yaml field names (process_box, activity_sequence, ...) because those
 * are the names this repository's actual downstream skills and fixtures use
 * (see references/reversal-mapping.md): not the prose section titles in
 * docs/pns-schema.md, which describe a differently shaped artifact.
 * @param {object} pns
 */
export function toMarkdown(pns) {
  const lines = [];
  lines.push(`# PNS: ${pns.process_name || pns.process_id}`);
  lines.push('');
  lines.push(`- **process_id**: ${pns.process_id}`);
  lines.push(`- **status**: ${pns.status}`);
  lines.push(`- **narrative_provenance**: ${pns.narrative_provenance}`);
  lines.push(`- **created_date**: ${pns.created_date}`);
  lines.push('');
  lines.push('> Diagram-derived reconstruction. Sections below marked `unrecoverable_from_diagram` were not encoded in the source `process-map` file and were left explicitly empty rather than invented. See `open_questions` for what still needs elicitation.');
  lines.push('');

  const within = (e) => (e.part_of ? ` [part of \`${e.part_of}\`]` : '');
  const one = (text) => String(text ?? '').replace(/\s*\n\s*/g, ' ');
  const section = (heading, items) => {
    lines.push(`## ${heading}`);
    lines.push(...(items.length ? items.map(one) : ['_none found_']));
    lines.push('');
  };
  const seq = pns.activity_sequence;

  if (pns.process_description) lines.push(one(pns.process_description), '');

  section('process_box', [
    `- trigger: ${pns.process_box.trigger ?? '_null (unrecoverable_from_diagram)_'}`,
    ...pns.process_box.inputs.map((i) => `- input: ${i.name}`),
    `- outputs: ${pns.process_box.outputs.length ? pns.process_box.outputs.map((o) => (o.consumer ? `${o.name} (to ${o.consumer})` : o.name)).join('; ') : '_none found_'}`,
  ]);

  section('activity_sequence', seq.activities.map((a) => [
    `1. \`${a.id}\`: ${a.description} (actor_role_id: ${a.actor_role_id})`,
    a.activity_type !== 'task' ? ` [${a.activity_type}: ${a.note}]` : '',
    within(a),
    a.inputs.length ? ` [uses: ${a.inputs.join(', ')}]` : '',
    a.outputs.length ? ` [produces: ${a.outputs.join(', ')}]` : '',
    a.repeats ? ` [repeats: ${a.repeats}]` : '',
    a.compensation ? ' [only runs to undo another activity]' : '',
  ].join('')));

  section('events', seq.events.map((e) => `- \`${e.id}\`: ${e.behavior.replace('_', ' ')}: ${e.description}${e.trigger ? ` (${e.trigger})` : ''}${within(e)}`));

  section('flows', seq.flows.map((f) => `- \`${f.from}\` → \`${f.to}\` (${f.kind}${f.label ? `: ${f.label}` : ''})`));

  section('structural_gateways', seq.structural_gateways.map((g) => `- \`${g.id}\`: ${g.gateway_type} ${g.behavior}${g.label ? `: ${one(g.label)}` : ''}${within(g)}`));

  section('decision_points', pns.decision_points.map((d) => [
    `- \`${d.id}\`: ${one(d.description)} (${d.gateway_type})${within(d)}`,
    ...d.outcomes.map((o) => `  - ${one(o.label)} → ${o.next_activity ?? o.next_step ?? '(unresolved)'}`),
  ].join('\u0000')));
  // Outcomes are kept on their own lines.
  lines.splice(0, lines.length, ...lines.flatMap((l) => l.split('\u0000')));

  section('exception_paths', pns.exception_paths.map((e) => `- \`${e.id}\`: ${e.description}${e.attached_to ? ` (on \`${e.attached_to}\`, ${e.interrupting === null ? 'when it has to be undone' : e.interrupting ? 'stops the activity' : 'the activity continues'})` : ''}. ${e.handling ?? 'Handling not shown.'}`));

  section('data_and_annotations', [
    ...seq.data_objects.map((d) => `- \`${d.id}\`: ${d.type}: ${d.name}${within(d)}`),
    ...seq.annotations.map((n) => `- \`${n.id}\`: note: ${n.text}${within(n)}`),
    ...seq.groups.map((g) => `- group "${g.name}": ${g.members.join(', ')}`),
  ]);

  section('roles_and_raci', pns.roles_and_raci.roles.map((r) => `- ${r.role_id}: ${r.role_name}${r.participant && !r.role_name.endsWith(`(${r.participant})`) ? ` (in ${r.participant})` : ''}${r.external ? ' (external; process not shown)' : ''}`));

  const linked = [...seq.activities, ...seq.events, ...pns.decision_points, ...seq.structural_gateways, ...pns.exception_paths].filter((e, i, all) => e.link && all.findIndex((o) => o.id === e.id) === i);
  if (linked.length) section('links', linked.map((e) => `- \`${e.id}\`: ${e.link.about ? `${e.link.about}: ` : ''}${e.link.href}`));

  if (pns.source_diagram.parse_errors.length) {
    section('Source problems (the narrative may be incomplete)', pns.source_diagram.parse_errors.map((e) => `- ${e}`));
  }

  lines.push('## open_questions');
  for (const q of pns.open_questions) lines.push(`- \`${q.id}\`: ${q.question}`);
  lines.push('');

  lines.push('## Sections not recoverable from a process-map diagram');
  lines.push('business_rules, kpis, controls_and_compliance, and babok_core_concepts are present in `pns.yaml` but empty/null, each flagged `unrecoverable_from_diagram: true`. systems_and_integrations lists only data stores shown in the diagram. Do not populate them from inference: elicit from a process owner via okhp3-elicitation-interviews.');
  lines.push('');

  return lines.join('\n');
}

// ─── CLI runner ───────────────────────────────────────────────────────────────

if (process.argv[1]?.endsWith('reverse-bpmn-beta.mjs')) {
  const fs = await import('node:fs');

  const args = process.argv.slice(2);
  const file = args[0];
  if (!file || file.startsWith('--')) {
    console.log('Usage: node scripts/reverse-bpmn-beta.mjs <file.mmd> [--out-yaml pns.yaml] [--out-md PNS.md]');
    console.log('Reconstructs a pns.yaml-shaped object from process-map DSL source and prints a summary.');
    process.exit(0);
  }
  const outYamlIdx = args.indexOf('--out-yaml');
  const outMdIdx = args.indexOf('--out-md');
  const outYaml = outYamlIdx !== -1 ? args[outYamlIdx + 1] : null;
  const outMd = outMdIdx !== -1 ? args[outMdIdx + 1] : null;

  try {
    const code = fs.readFileSync(file, 'utf8');
    const { pns, warnings, parseErrors } = reverseBpmnBeta(code, { sourceFile: file });

    console.log(`Reversed ${file} -> process_id: ${pns.process_id}`);
    console.log(`  activities: ${pns.activity_sequence.activities.length}`);
    console.log(`  decision_points: ${pns.decision_points.length}`);
    console.log(`  roles: ${pns.roles_and_raci.roles.length}`);
    console.log(`  open_questions: ${pns.open_questions.length}`);
    if (parseErrors.length) {
      console.log(`Parse issues: ${parseErrors.length}`);
      parseErrors.forEach((e) => console.log(`  [PARSE] ${e}`));
    }
    if (warnings.length) {
      console.log(`Warnings: ${warnings.length}`);
      warnings.forEach((w) => console.log(`  [WARN] ${w}`));
    }

    // A narrative made from part of a diagram, or from none, would look complete.
    if (parseErrors.length || !pns.activity_sequence.activities.length) {
      console.error(parseErrors.length ? 'ERROR: the diagram does not read; nothing was written' : 'ERROR: the diagram has no activities; nothing was written');
      process.exit(1);
    }
    if (outYaml) {
      fs.writeFileSync(outYaml, toYaml(pns), 'utf8');
      console.log(`Wrote ${outYaml}`);
    }
    if (outMd) {
      fs.writeFileSync(outMd, toMarkdown(pns), 'utf8');
      console.log(`Wrote ${outMd}`);
    }
    process.exit(0);
  } catch (err) {
    console.error(`Error reading file: ${err.message}`);
    process.exit(1);
  }
}
