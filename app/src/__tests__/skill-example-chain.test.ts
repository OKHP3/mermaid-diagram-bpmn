/** The purchase approval example is spread over the skills. These records must describe one process. */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
// @ts-ignore
import { parseYaml } from '../../../skills/okhp3-process-narrative-authoring/scripts/parse-yaml-minimal.mjs';
// @ts-ignore
import { runValidationSuite } from '../../../skills/okhp3-process-validation-scoring/scripts/run-validation-suite.mjs';
// @ts-ignore
import { generateSipoc } from '../../../skills/okhp3-sipoc-generation/scripts/generate-sipoc.mjs';
// @ts-ignore
import { generateRaci } from '../../../skills/okhp3-raci-governance-matrix/scripts/generate-raci.mjs';

/* eslint-disable @typescript-eslint/no-explicit-any */
const skills = resolve(dirname(fileURLToPath(import.meta.url)), '../../../skills');
const text = (skill: string, file: string) => readFileSync(resolve(skills, `okhp3-${skill}/assets/fixtures/${file}`), 'utf8');
const yaml = (skill: string, file: string): any => parseYaml(text(skill, file));

const pir = yaml('process-intake-and-scope', 'intake-purchase-approval.yaml');
const pns = yaml('process-narrative-authoring', 'pns-example.yaml');
const bpmn = text('visual-process-modeling', 'purchase-approval.mmd');
const { report } = runValidationSuite({ pir, pns, bpmn, validatedByRole: 'Business Analyst' });

describe('the purchase approval example', () => {
  it('has the scores that the scripts give, and is ready', () => {
    const { validation_date: _now, ...result } = report;
    const { validation_date: _then, ...example } = yaml('process-validation-scoring', 'validation-report-example.yaml');
    expect(example).toEqual(result);
    expect(result.ready_for_publication).toBe(true);
    expect(pir.validation.completeness_score).toBe(result.artifact_scores.pir.completeness_score);
    expect(pns.validation.pns_quality_score).toBe(result.artifact_scores.pns.quality_score);
  });

  it('leads a rejected request away from the order, and a large one to the Director', () => {
    const to = (id: string) => Object.fromEntries(pns.decision_points.find((d: any) => d.activity_id === id).outcomes.map((o: any) => [o.label, o.next_activity]));
    expect(to('act-002')).toEqual({ 'Within limit': 'act-003', 'Exceeds limit': 'act-006' });
    for (const id of ['act-003', 'act-006']) expect(to(id)).toEqual({ Approved: 'act-004', Rejected: 'act-005' });
    expect(pns.activity_sequence.activities.find((a: any) => a.id === 'act-006').actor_role_id).toBe('role-director');
  });

  it('has the same steps, roles and decisions in the RACI, SIPOC and diagram examples', () => {
    const raci = yaml('raci-governance-matrix', 'raci-example.yaml').matrix;
    expect(raci.map((r: any) => [r.activity_id, r.responsible, r.accountable, r.consulted, r.informed]))
      .toEqual(generateRaci(pns).raci.matrix.map((r: any) => [r.activity_id, r.R, r.A, r.C, r.I]));
    expect(yaml('sipoc-generation', 'sipoc-example.yaml').process_steps)
      .toEqual(generateSipoc(pns).sipoc.process.map(({ id, description }: any) => ({ id, description })));
    const model = yaml('visual-process-modeling', 'process-model-example.yaml');
    expect(model.validation.gateway_count).toBe(pns.decision_points.length);
    expect(model.pools[0].lanes.flatMap((l: any) => l.activities).sort()).toEqual(pns.activity_sequence.activities.map((a: any) => a.id).sort());
    expect([...bpmn.matchAll(/%% pns:(\S+)/g)].map((m) => m[1]).sort())
      .toEqual([...pns.activity_sequence.activities, ...pns.decision_points].map((x: any) => x.id).sort());
  });

  it('labels the gateway with the name of its decision table', () => {
    const [decision] = yaml('decision-model-authoring', 'decision-model-example.yaml').decisions;
    expect(bpmn).toContain(`%% pns:${decision.decision_id}\n    xor g1 "${decision.decision_name}"`);
    expect(decision.activity_id).toBe(pns.decision_points.find((d: any) => d.id === decision.decision_id).activity_id);
  });

  it('means the same step by the same ID before, during and after the redesign', () => {
    const actors = Object.fromEntries(pns.activity_sequence.activities.map((a: any) => [a.id, a.actor_role_id]));
    const asIs = yaml('as-is-process-capture', 'as-is-process-example.yaml');
    const gaps = yaml('process-gap-exception-analysis', 'gap-analysis-example.yaml');
    const future = yaml('future-state-change-strategy', 'future-state-example.yaml');
    for (const steps of [asIs.steps.filter((s: any) => s.id.startsWith('act-')), future.to_be_steps]) {
      expect(Object.fromEntries(steps.map((s: any) => [s.id, s.actor_role_id]))).toEqual(actors);
    }
    expect(gaps.gaps.slice(0, 2).map((g: any) => g.affected_steps)).toEqual(asIs.identified_gaps.map((g: any) => g.affected_steps));
    // Every major gap or exception has a change item.
    const major = [...gaps.gaps, ...gaps.exception_catalog].filter((g: any) => g.severity === 'major').map((g: any) => g.gap_id ?? g.exception_id);
    const changed = future.change_items.map((c: any) => c.source_gap_id ?? c.source_exception_id);
    expect(changed).toEqual(expect.arrayContaining(major));
  });
});
