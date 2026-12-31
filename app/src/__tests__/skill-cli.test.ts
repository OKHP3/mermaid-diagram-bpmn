/** Skill scripts are run from a terminal, on any system, wherever the skill is installed. */
import { spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
/* eslint-disable @typescript-eslint/ban-ts-comment, @typescript-eslint/no-explicit-any */
// @ts-ignore plain JavaScript shipped inside portable skills
import { parseYaml } from '../../../skills/okhp3-process-narrative-authoring/scripts/parse-yaml-minimal.mjs';
// @ts-ignore
import { fileHash } from '../../../skills/okhp3-publication-handoff-packaging/scripts/file-hash.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const skills = join(root, 'skills');
const scripts = readdirSync(skills).flatMap((skill) => {
  const folder = join(skills, skill, 'scripts');
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter(file => file.endsWith('.mjs') && readFileSync(join(folder, file), 'utf8').includes('process.argv[1]'))
    .map(file => [skill, file]);
});

const home = mkdtempSync(join(tmpdir(), 'installed skills '));
afterAll(() => rmSync(home, { recursive: true, force: true }));

function run(skill: string, file: string, ...args: string[]) {
  // A link from a folder with a space in its name is how many agents see a skill.
  const link = join(home, skill);
  if (!existsSync(link)) symlinkSync(join(skills, skill), link, 'junction');
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(link, 'scripts', file), ...args], { encoding: 'utf8' });
  return { status, stdout, stderr };
}
const fixture = (skill: string, file: string) => join(skills, skill, 'assets/fixtures', file);
const yaml = (text: string) => parseYaml(text) as any;

describe('skill scripts', () => {
  it.each(scripts)('%s/%s starts when it is called through a link', (skill, file) => {
    const { stdout, stderr } = run(skill, file);
    expect(stdout + stderr).toMatch(/usage|pir_version/i);
  });

  it('never compare a URL path with a file path, which fails on Windows', () => {
    for (const folder of [join(root, 'scripts'), ...scripts.map(([skill]) => join(skills, skill, 'scripts'))]) {
      for (const file of readdirSync(folder).filter(name => name.endsWith('.mjs'))) {
        expect(readFileSync(join(folder, file), 'utf8'), join(folder, file)).not.toMatch(/import\.meta\.url\)\.pathname|import\((?:resolve|join)\(/);
      }
    }
  });

  it('analyze-gaps reports on the steps in the file', () => {
    const file = join(home, 'as-is.yaml');
    writeFileSync(file, 'process_id: proc-x\ncontrols: [approval]\nsteps:\n  - id: act-001\n    description: Check order\n  - id: act-002\n    actor_role_id: role-a\nexceptions:\n  - id: exc-001\n    description: Late delivery\n');
    const { status, stdout } = run('okhp3-process-gap-exception-analysis', 'analyze-gaps.mjs', file);
    const result = yaml(stdout);
    expect(status).toBe(0);
    expect(result).toMatchObject({ process_id: 'proc-x', source_artifact: 'as-is.yaml', exception_catalog: [{ exception_id: 'exc-001' }] });
    expect(result.gaps.map((gap: { affected_steps: string[] }) => gap.affected_steps[0])).toEqual(['act-001', 'act-002']);
    expect(result.summary).toMatchObject({ critical_count: 2, major_count: 1, ready_for_future_state: false });
  });

  it('analyze-gaps gives no analysis of an empty capture', () => {
    const file = join(home, 'empty.yaml');
    writeFileSync(file, 'process_id: proc-x\ncontrols: [approval]\nsteps: []\n');
    expect(run('okhp3-process-gap-exception-analysis', 'analyze-gaps.mjs', file)).toMatchObject({ status: 1, stdout: '' });
  });

  it('generate-future-state turns the gaps in the file into change items', () => {
    const { stdout } = run('okhp3-future-state-change-strategy', 'generate-future-state.mjs', fixture('okhp3-process-gap-exception-analysis', 'gap-analysis-example.yaml'));
    expect(yaml(stdout).change_items[0]).toMatchObject({ source_gap_id: 'gap-001', change_type: 'modify' });
  });

  it('generate-question-plan asks only about what the file leaves open', () => {
    const { stdout, stderr } = run('okhp3-elicitation-interviews', 'generate-question-plan.mjs', fixture('okhp3-process-intake-and-scope', 'intake-purchase-approval.yaml'));
    expect(yaml(stdout)).toMatchObject({ process_id: 'proc-purchase-approval', question_count: 0 });
    expect(stderr).toContain('PIR appears complete');
  });

  it('validate-decision-model checks the decisions in the file, and their ids against a PNS', () => {
    const model = fixture('okhp3-decision-model-authoring', 'decision-model-example.yaml');
    const pns = fixture('okhp3-process-narrative-authoring', 'pns-example.yaml');
    const check = (...args: string[]) => run('okhp3-decision-model-authoring', 'validate-decision-model.mjs', ...args);
    expect(check(model)).toMatchObject({ status: 0, stdout: expect.stringContaining('Traceability to the PNS was not checked') });
    expect(check(model, pns)).toMatchObject({ status: 0, stdout: expect.stringContaining('PASS: 4') });
    const renamed = join(home, 'model.yaml');
    writeFileSync(renamed, readFileSync(model, 'utf8').replace('decision_id: gw-001', 'decision_id: gw-009'));
    expect(check(renamed, pns)).toMatchObject({ status: 1, stderr: expect.stringContaining('"gw-009" not found') });
  });

  it.each([
    ['okhp3-process-gap-exception-analysis', 'analyze-gaps.mjs'],
    ['okhp3-future-state-change-strategy', 'generate-future-state.mjs'],
    ['okhp3-elicitation-interviews', 'generate-question-plan.mjs'],
    ['okhp3-decision-model-authoring', 'validate-decision-model.mjs'],
    ['okhp3-process-intake-and-scope', 'validate-pir.mjs'],
    ['okhp3-process-intake-and-scope', 'score-intake-completeness.mjs'],
    ['okhp3-stakeholder-and-role-mapping', 'generate-stakeholder-register.mjs'],
  ])('%s/%s names the line of a file it cannot read', (skill, script) => {
    const file = join(home, 'broken.yaml');
    writeFileSync(file, 'process_id: proc-x\nsteps:\n\t- id: act-001\n');
    expect(run(skill, script, file)).toMatchObject({ status: 1, stderr: expect.stringContaining('YAML line 3') });
  });

  it('build-publication-bundle writes the records, and never over an approval', () => {
    const bundle = mkdtempSync(join(home, 'proc '));
    const build = () => run('okhp3-publication-handoff-packaging', 'build-publication-bundle.mjs', '--dir', bundle);
    copyFileSync(fixture('okhp3-process-intake-and-scope', 'intake-purchase-approval.yaml'), join(bundle, 'pir.yaml'));
    copyFileSync(fixture('okhp3-process-narrative-authoring', 'pns-example.yaml'), join(bundle, 'pns.yaml'));
    copyFileSync(fixture('okhp3-process-validation-scoring', 'validation-report-example.yaml'), join(bundle, 'validation-report.yaml'));
    writeFileSync(join(bundle, 'bpmn-beta.mmd'), 'process-map\n');
    const hash = (file: string) => fileHash(readFileSync(join(bundle, file), 'utf8'));
    appendFileSync(join(bundle, 'validation-report.yaml'),
      `input_hashes:\n  pir: ${hash('pir.yaml')}\n  pns: ${hash('pns.yaml')}\n  bpmn: ${hash('bpmn-beta.mmd')}\n`);
    expect(build()).toMatchObject({ status: 1, stderr: expect.stringContaining('Missing required artifacts: sop.md') });
    expect(existsSync(join(bundle, 'MANIFEST.yaml'))).toBe(false);

    writeFileSync(join(bundle, 'sop.md'), '# SOP\n');
    expect(build().status).toBe(0);
    const manifest = readFileSync(join(bundle, 'MANIFEST.yaml'), 'utf8');
    expect(manifest).toContain('process_name: Purchase Order Approval\n');
    expect(manifest).toContain('quality_band: A\ncomposite_score: 100\n');
    expect(manifest.match(/status: present\n\s+sha256: "?[0-9a-f]{64}"?/g)).toHaveLength(5);

    const signed = readFileSync(join(bundle, 'APPROVALS.yaml'), 'utf8').replace('status: pending', 'status: approved');
    writeFileSync(join(bundle, 'APPROVALS.yaml'), signed);
    expect(build()).toMatchObject({ status: 0, stdout: expect.stringContaining('Kept the existing APPROVALS.yaml') });
    expect(readFileSync(join(bundle, 'APPROVALS.yaml'), 'utf8')).toBe(signed);
    writeFileSync(join(bundle, 'APPROVALS.yaml'), signed.replace('status: approved', 'status: rejected'));
    expect(build()).toMatchObject({ status: 1, stderr: expect.stringContaining('rejected approval') });
  });
});
