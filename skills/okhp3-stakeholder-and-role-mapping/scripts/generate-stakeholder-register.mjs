/**
 * generate-stakeholder-register.mjs
 * Derives a Stakeholder Register from a PIR actors array.
 * Pure ESM, no external dependencies.
 *
 * Usage: node scripts/generate-stakeholder-register.mjs <pir.yaml>
 * Exports: generateStakeholderRegister(pir: object): { valid, errors[], warnings[], register: object|null }
 */

import { loadDocument } from './parse-yaml-minimal.mjs';
import { toYaml } from './write-yaml-minimal.mjs';

/** The register copies the PIR. What the PIR does not hold is said to be missing. */
const NOT_RECORDED = 'not recorded';

// ─── Engagement strategy derivation ──────────────────────────────────────────

const ENGAGEMENT_STRATEGIES = {
  initiator:  'Collaborate: include in process design sessions',
  performer:  'Collaborate: include in process design sessions',
  approver:   'Consult: involve in decision gates',
  reviewer:   'Consult: include in review cycles',
  notified:   'Inform: keep updated on outcomes',
  system:     'Monitor: track integration points and error conditions',
};

const INFLUENCE_LEVELS = ['high', 'medium', 'low', NOT_RECORDED];

function deriveEngagement(type) {
  return Object.hasOwn(ENGAGEMENT_STRATEGIES, type) ? ENGAGEMENT_STRATEGIES[type] : 'Not determined: set the actor type in the PIR';
}

// ─── Generator ────────────────────────────────────────────────────────────────

/**
 * Generate a Stakeholder Register from a parsed PIR.
 * @param {object} pir
 * @returns {{ valid: boolean, errors: string[], warnings: string[], register: object|null }}
 */
export function generateStakeholderRegister(pir) {
  const errors = [];
  const warnings = [];

  if (!pir || typeof pir !== 'object') {
    return { valid: false, errors: ['PIR must be a non-null object'], warnings: [], register: null };
  }

  if (!Array.isArray(pir.actors) || pir.actors.length === 0) {
    return {
      valid: false,
      errors: ['PIR actors array is required and must have at least one entry'],
      warnings: [],
      register: null,
    };
  }

  if (!pir.process_id) {
    errors.push('PIR process_id is required for the stakeholder register');
  }

  const stakeholders = [];

  for (let i = 0; i < pir.actors.length; i++) {
    const actor = pir.actors[i];

    if (!actor.role_id || !actor.role_name) {
      errors.push(`actors[${i}]: role_id and role_name are required to generate a stakeholder entry`);
      continue;
    }

    if (!actor.type) warnings.push(`actors[${i}] "${actor.role_name}" has no type, so no engagement strategy was derived`);
    else if (!Object.hasOwn(ENGAGEMENT_STRATEGIES, actor.type)) warnings.push(`actors[${i}] "${actor.role_name}" has the unknown type "${actor.type}", so no engagement strategy was derived`);
    if (actor.influence && !INFLUENCE_LEVELS.includes(actor.influence)) warnings.push(`actors[${i}] "${actor.role_name}" has influence "${actor.influence}", which is not high, medium or low`);

    stakeholders.push({
      stakeholder_id: actor.role_id,
      name: actor.role_name,
      department: actor.department || 'Unspecified',
      primary_role: actor.type || 'unspecified',
      interest: actor.interest || NOT_RECORDED,
      influence: actor.influence || NOT_RECORDED,
      engagement_strategy: deriveEngagement(actor.type),
      notes: '',
    });
  }

  // The owner answers for the process, also when no step is theirs.
  const plain = (value) => String(value ?? '').trim().toLowerCase();
  const owner = plain(pir.process_owner);
  if (owner && !stakeholders.some(s => [s.stakeholder_id, s.role_name].some(name => plain(name) === owner))) {
    warnings.push('The process owner "' + pir.process_owner + '" is not in actors, so the register leaves this role out. Ask how the role takes part and add it to the PIR');
  }

  // Warn if minimum composition is not met
  const hasInitiator = stakeholders.some(s => s.primary_role === 'initiator');
  const hasStrategy = (word) => stakeholders.some(s => s.engagement_strategy.startsWith(word));

  if (!hasInitiator) {
    warnings.push('No initiator role in actors: the stakeholder register may be incomplete');
  }
  if (!hasStrategy('Collaborate')) {
    warnings.push('No initiator or performer in actors, so nobody has the Collaborate strategy. Ask who does the work');
  }
  if (!hasStrategy('Consult')) {
    warnings.push('No approver or reviewer in actors, so nobody has the Consult strategy. Ask whether anyone approves or checks the work');
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings, register: null };
  }

  const now = new Date().toLocaleDateString('sv-SE'); // the local date, as YYYY-MM-DD
  const register = {
    stakeholder_register_version: '0.1',
    process_id: pir.process_id || '',
    generated_from_pir: pir.process_id || '',
    generated_date: now,
    stakeholders,
  };

  return { valid: true, errors: [], warnings, register };
}

// ─── CLI ──────────────────────────────────────────────────────────────────────

if (process.argv[1]?.endsWith('generate-stakeholder-register.mjs')) {
  const file = process.argv[2];
  if (!file) {
    console.log('Usage: node scripts/generate-stakeholder-register.mjs <pir.yaml>');
    console.log('Prints stakeholder-register.yaml to stdout.');
    process.exit(0);
  }
  try {
    const pir = await loadDocument(file);
    const result = generateStakeholderRegister(pir);
    if (!result.valid) {
      console.error('Error generating register:');
      result.errors.forEach(e => console.error(`  ${e}`));
      process.exit(1);
    }
    if (result.warnings.length > 0) {
      result.warnings.forEach(w => console.warn(`[WARN] ${w}`));
    }
    process.stdout.write(toYaml(result.register));
    process.exit(0);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}
