/**
 * One skill's output is the next one's input: every script that reads a PNS
 * must read the same document the same way.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-ignore plain JavaScript shipped inside portable skills and scripts
import { parseYaml } from '../../../skills/okhp3-process-narrative-authoring/scripts/parse-yaml-minimal.mjs';
// @ts-ignore
import { validatePns } from '../../../skills/okhp3-process-narrative-authoring/scripts/validate-pns.mjs';
// @ts-ignore
import { scorePnsQuality } from '../../../skills/okhp3-process-narrative-authoring/scripts/score-pns-quality.mjs';
// @ts-ignore
import { generateRaci } from '../../../skills/okhp3-raci-governance-matrix/scripts/generate-raci.mjs';
// @ts-ignore
import { generateSipoc } from '../../../skills/okhp3-sipoc-generation/scripts/generate-sipoc.mjs';
// @ts-ignore
import { generateSop } from '../../../skills/okhp3-sop-work-instructions/scripts/generate-sop.mjs';
// @ts-ignore
import { generateMeasuresRegister } from '../../../skills/okhp3-process-measures-controls/scripts/generate-measures-register.mjs';
// @ts-ignore
import { runValidationSuite } from '../../../skills/okhp3-process-validation-scoring/scripts/run-validation-suite.mjs';
// @ts-ignore
import { auditDiagramFidelity } from '../../../skills/okhp3-bpmn-recoverability-audit/scripts/audit-diagram-fidelity.mjs';
// @ts-ignore
import { validateDecisionModel } from '../../../skills/okhp3-decision-model-authoring/scripts/validate-decision-model.mjs';
// @ts-ignore
import { validateDmnTraceability } from '../../../scripts/validate-dmn-traceability.mjs';
// @ts-ignore
import { checkPnsStatusTransitionFromFile } from '../../../scripts/check-pns-status-transition.mjs';

/* eslint-disable @typescript-eslint/no-explicit-any */
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const dir = mkdtempSync(join(tmpdir(), 'pns-chain-'));
const skill = (name: string, script: string) => join(root, 'skills', name, 'scripts', script);
const node = (...args: string[]) => spawnSync(process.execPath, args, { encoding: 'utf8' });

const example = join(root, 'skills/okhp3-process-narrative-authoring/assets/fixtures/pns-example.yaml');
const reversed = join(dir, 'reversed.yaml');

/** What each script says about one parsed PNS. */
function readAll(pns: any) {
  // The two decision-model checkers name the decision's id differently.
  const id = (pns.sections ?? pns).decision_points[0].id;
  const dm = { process_id: pns.process_id, decisions: [{ id, decision_id: id }] };
  return {
    validate: validatePns(pns),
    score: scorePnsQuality(pns),
    raci: generateRaci(pns).raci,
    sipoc: generateSipoc(pns).sipoc,
    sop: generateSop(pns).sop as string,
    measures: generateMeasuresRegister(pns),
    suite: runValidationSuite({ pns }),
    audit: auditDiagramFidelity({ pns }).report,
    decision: validateDecisionModel(dm, pns),
    dmn: validateDmnTraceability(dm, pns),
  };
}

/** The errors that say a script could not find something the document holds. */
const notFound = /Missing required section|required section .* is missing|not found in pns|is not defined in|has no RACI entry|decision_point.*not found/i;

describe.each([
  ['the worked example', example, 4],
  ['the PNS reversed from example 08', reversed, 0],
])('every script reads %s', (name, path) => {
  let pns: any;
  let out: ReturnType<typeof readAll>;
  beforeAll(() => {
    const run = node(skill('okhp3-bpmn-to-process-narrative', 'reverse-bpmn-beta.mjs'), join(root, 'app/examples/08-purchase-order-approval.mmd'), '--out-yaml', reversed);
    expect(run.status, run.stderr).toBe(0);
    pns = parseYaml(readFileSync(path, 'utf8'));
    out = readAll(pns);
  });

  it('finds every section, activity and role', async () => {
    const activities = pns.activity_sequence.activities;
    expect(activities.length).toBeGreaterThan(3);
    expect(out.raci.matrix.map((row: any) => row.activity_id)).toEqual(activities.map((a: any) => a.id));
    expect(out.raci.roles).toHaveLength(pns.roles_and_raci.roles.length);
    expect(out.raci.process_name).toBe(pns.process_name);
    expect(JSON.stringify(out.sipoc)).toContain(pns.process_box.outputs[0].name);
    for (const activity of activities) expect(out.sop).toContain(activity.description);
    expect(out.measures.measuresRegister.kpis).toHaveLength(pns.kpis.length);
    expect(out.measures.controlsRegister.controls).toHaveLength(pns.controls_and_compliance.length);
    expect(out.audit.source_pns.process_id).toBe(pns.process_id);
    expect(out.score.breakdown.activity_sequence).toBe('15/15');
    expect(out.decision.errors.filter((e: string) => e.startsWith('DM-6'))).toEqual([]);
    expect(out.dmn.errors).toEqual([]);
    // V8 is about the PIR, which this test does not give the suite.
    for (const error of [...out.validate.errors, ...out.suite.errors.filter((e: string) => !e.startsWith('V8'))]) expect(error).not.toMatch(notFound);
    const status = await checkPnsStatusTransitionFromFile(path, pns.status);
    expect(status.errors).toEqual([]);
  });

  it('can be read by every command line', () => {
    for (const [owner, script] of [
      ['okhp3-raci-governance-matrix', 'generate-raci.mjs'],
      ['okhp3-sipoc-generation', 'generate-sipoc.mjs'],
      ['okhp3-sop-work-instructions', 'generate-sop.mjs'],
      ['okhp3-process-measures-controls', 'generate-measures-register.mjs'],
      ['okhp3-process-narrative-authoring', 'score-pns-quality.mjs'],
    ]) {
      const run = node(skill(owner, script), path);
      // A diagram holds no KPIs and no controls, so there is nothing to register.
      if (script.includes('measures') && !pns.kpis.length && !pns.controls_and_compliance.length) {
        expect(run).toMatchObject({ status: 1, stdout: '' });
        continue;
      }
      expect(run.status, `${script}: ${run.stderr}`).toBe(0);
      // Each output names the process's first step, or the process for the registers.
      const first = pns.activity_sequence.activities[0];
      if (script !== 'score-pns-quality.mjs') expect(run.stdout, script).toContain(
        script.includes('measures') ? pns.process_id : script.includes('raci') ? first.id : first.description);
    }
  });

  it(name === 'the worked example' ? 'passes every gate' : 'fails only for what a diagram cannot hold', () => {
    if (name === 'the worked example') {
      expect(out.validate.errors).toEqual([]);
      expect(out.suite.report.rules_run.filter((r: any) => !['V8', 'V9'].includes(r.rule_id) && r.status === 'fail')).toEqual([]);
      expect(out.score.ready_for_publication).toBe(true);
    } else {
      const fields = [...out.validate.errors, ...out.suite.errors.filter((e: string) => !/^V[89]:/.test(e))];
      expect(fields.length).toBeGreaterThan(0);
      for (const error of fields) expect(error).toMatch(/process_owner|department|babok_core_concepts|no exception paths/);
    }
  });

  it('gives the same results in the older spellings', () => {
    const { pns_version, process_id, process_name, process_owner, department, version, status, babok_core_concepts, apqc_pcf_mapping, narrative_provenance, unrecoverable_fields, ...sections } = pns;
    const older = {
      pns_schema_version: pns_version, process_id, process_title: process_name, process_owner_role_id: process_owner,
      department, version, status, babok_core_concepts, apqc_id: apqc_pcf_mapping, narrative_provenance, unrecoverable_fields,
      sections: {
        ...sections,
        activity_sequence: sections.activity_sequence,
        business_rules: sections.business_rules.map(({ id, source, ...rest }: any) => ({ rule_id: id, source_authority: source, ...rest })),
      },
    };
    const again = readAll(older);
    expect(again.validate).toEqual(out.validate);
    expect(again.score).toEqual(out.score);
    expect(again.raci).toEqual(out.raci);
    expect(again.sop).toBe(out.sop);
    expect(again.suite.errors).toEqual(out.suite.errors);
  });
});

describe('blank template', () => {
  it('is readable YAML with every section the validators require', () => {
    const run = node(join(root, 'app/scripts/generate-skill-files.mjs'));
    expect(run.status, run.stderr).toBe(0);
    const template = parseYaml(readFileSync(join(root, 'app/public/pns-template.yaml'), 'utf8'));
    expect(validatePns(template).errors.filter((e: string) => /section/.test(e))).toEqual([]);
    expect(runValidationSuite({ pns: template }).errors.filter((e: string) => /section/.test(e) && !e.startsWith('V8'))).toEqual([]);
    const worked = Object.keys(parseYaml(readFileSync(example, 'utf8')));
    expect(Object.keys(template)).toEqual(expect.arrayContaining(worked));
  });
});

describe('command lines given a missing file', () => {
  it.each(['okhp3-sop-work-instructions:generate-sop.mjs', 'okhp3-process-measures-controls:generate-measures-register.mjs'])('%s exits 2 and says so', (target) => {
    const [owner, script] = target.split(':');
    writeFileSync(join(dir, 'bad.yaml'), 'a: 1\nnot yaml\n');
    for (const [file, message] of [['none.yaml', /Cannot read .*ENOENT/], ['bad.yaml', /YAML line 2/]] as const) {
      const run = node(skill(owner, script), join(dir, file));
      expect(run.status).toBe(2);
      expect(run.stderr).toMatch(message);
    }
  });
});
