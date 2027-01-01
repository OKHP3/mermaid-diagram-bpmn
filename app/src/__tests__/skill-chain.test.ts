/**
 * The whole BP-SKILL chain from the command line, for one made-up process with a
 * decision and an exception: each script reads the file the one before it wrote.
 * Where a SKILL.md leaves a document to the agent, this test writes it.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
/* eslint-disable @typescript-eslint/ban-ts-comment, @typescript-eslint/no-explicit-any */
// @ts-ignore plain JavaScript shipped inside portable skills
import { parseYaml } from '../../../skills/okhp3-process-narrative-authoring/scripts/parse-yaml-minimal.mjs';
// @ts-ignore
import { toYaml } from '../../../skills/okhp3-process-intake-and-scope/scripts/write-yaml-minimal.mjs';

const skills = join(resolve(dirname(fileURLToPath(import.meta.url)), '../../..'), 'skills');
const dir = mkdtempSync(join(tmpdir(), 'skill-chain-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function run(skill: string, script: string, ...args: string[]) {
  const file = join(skills, `okhp3-${skill}`, 'scripts', `${script}.mjs`);
  return spawnSync(process.execPath, [file, ...args], { cwd: dir, encoding: 'utf8' });
}
/** Runs a script that must succeed, and saves its output when a file is named, as a redirect would. */
function ok(skill: string, script: string, args: string[], redirectTo?: string): string {
  const { status, stdout, stderr } = run(skill, script, ...args);
  expect(status, `${script}: ${stderr}${stdout}`).toBe(0);
  if (redirectTo) write(redirectTo, stdout);
  return stdout;
}
const write = (file: string, text: string) => writeFileSync(join(dir, file), text);
const read = (file: string) => readFileSync(join(dir, file), 'utf8');
const yaml = (file: string) => parseYaml(read(file)) as any;

const diagram = `process-map
pool library "Town library" {
  lane desk "Desk clerk" {
    start s "Member asks for a book"
    task t1 "Check the member account"
    %% pns:gw-001
    xor g1 "Can the member borrow?"
    %% pns:act-003
    task t2 "Issue the book"
    %% pns:act-004
    task t3 "Explain the block"
    end e1 "Book lent"
    end e2 "Loan refused"
    boundary:error x1 "Scanner fails" on t2
    task t4 "Record the loan on paper"
    s --> t1
    t1 --> g1
    g1 -->|"Yes"| t2
    g1 -->|"No"| t3
    t2 --> e1
    t3 --> e2
    x1 --> t4
    t4 --> e1
  }
}
`;

const pir = {
  pir_version: '0.1', process_id: 'proc-book-loan', process_name: 'Lend a library book',
  process_owner: 'Head Librarian', department: 'Lending', elicitation_method: 'interview', status: 'complete',
  trigger: { description: 'A member asks to borrow a book.', event_type: 'message' },
  actors: [
    { role_id: 'role-member', role_name: 'Member', type: 'initiator' },
    { role_id: 'role-clerk', role_name: 'Desk Clerk', type: 'performer' },
    { role_id: 'role-head', role_name: 'Head Librarian', type: 'approver' },
  ],
  inputs: [{ id: 'inp-001', name: 'Library card', source: 'Member' }],
  outputs: [{ id: 'out-001', name: 'Loan receipt', consumer: 'Member' }],
  steps: [
    { id: 'step-001', description: 'Check the member account', actor_role_id: 'role-clerk' },
    { id: 'step-002', description: 'Decide whether the member can borrow', actor_role_id: 'role-clerk' },
    { id: 'step-003', description: 'Librarian lends the book', actor_role_id: 'role-clerk' },
    { id: 'step-004', description: 'Explain the block', actor_role_id: 'role-clerk' },
  ],
  exceptions: [{ id: 'exc-001', description: 'The scanner fails', trigger: 'The card does not scan', handling: 'Record the loan on paper' }],
  business_rules: [{ id: 'br-001', description: 'No loan while fines are unpaid', source: 'policy' }],
  systems: [{ name: 'Lending system' }],
  controls: [{ id: 'ctrl-001', type: 'validation', description: 'The account is checked before every loan' }],
  open_questions: ['Who waives a fine?'],
};

function pnsFrom(steps: { id: string; description: string; actor_role_id: string }[]) {
  const [check, decide, lend, explain] = steps;
  return {
    pns_version: '0.1', process_id: pir.process_id, process_name: pir.process_name,
    process_owner: 'role-head', department: pir.department, version: '1.0', status: 'validated',
    apqc_pcf_mapping: 'not mapped',
    babok_core_concepts: {
      change: 'Lending follows one recorded procedure.',
      need: 'Members must get the same answer from every clerk.',
      solution: 'A short lending procedure with one eligibility decision.',
      stakeholders: 'Members, desk clerks and the head librarian.',
      value: 'Fewer disputes about refused loans.',
      context: 'A town library with one lending desk.',
    },
    process_box: {
      trigger: pir.trigger.description, inputs: pir.inputs, outputs: pir.outputs,
      criteria: 'A loan receipt is given', resources: 'Lending system', responsibilities: 'The clerk lends', risks: 'Lost books',
    },
    activity_sequence: { activities: [check, decide, lend, explain].map(({ id, description, actor_role_id }) => ({ id, description, actor_role_id })) },
    roles_and_raci: {
      roles: pir.actors.map(({ role_id, role_name }) => ({ role_id, role_name })),
      raci_matrix: steps.map((step) => ({ activity_id: step.id, responsible: ['role-clerk'], accountable: 'role-head', consulted: [], informed: ['role-member'] })),
    },
    business_rules: [{ id: 'br-001', description: 'No loan while fines are unpaid', source: 'policy', applies_to: decide.id }],
    decision_points: [{
      id: 'gw-001', description: 'Can the member borrow?', activity_id: decide.id, criteria: 'No unpaid fines',
      outcomes: [{ label: 'Yes', next_activity: lend.id }, { label: 'No', next_activity: explain.id }],
    }],
    exception_paths: [{ id: 'exc-001', description: 'The scanner fails', trigger: 'The card does not scan', handling: 'Record the loan on paper', owner_role_id: 'role-head', escalation_path: 'Head Librarian' }],
    kpis: [{ id: 'kpi-001', name: 'Time to lend', formula: 'Receipt time minus request time', data_source: 'Lending system log', target: 'TBD', frequency: 'monthly' }],
    systems_and_integrations: [{ system_name: 'Lending system', role: 'processor', integration_type: 'ui', activities_supported: [lend.id] }],
    controls_and_compliance: [{ id: 'ctrl-001', type: 'preventive', description: 'The account is checked before every loan', standard_ref: 'Lending policy', activities_covered: steps.map((step) => step.id), waiver: '' }],
    open_questions: [],
    revision_history: [{ version: '1.0', date: '2026-01-05', author_role: 'role-head', summary: 'First version' }],
    validation: { pns_quality_score: 0, ready_for_publication: false, ready_for_bpmn_modeling: false },
  };
}

describe('the skill chain, script by script', () => {
  it('carries one process from a blank intake to a publication bundle', () => {
    // Intake
    ok('process-intake-and-scope', 'generate-pir', ['Lend a library book', '--out', 'blank.yaml']);
    expect(run('process-intake-and-scope', 'validate-pir', 'blank.yaml').status).toBe(1);
    write('pir.yaml', toYaml(pir));
    ok('process-intake-and-scope', 'validate-pir', ['pir.yaml']);
    expect(ok('process-intake-and-scope', 'score-intake-completeness', ['pir.yaml'])).toContain('100');
    ok('elicitation-interviews', 'generate-question-plan', ['pir.yaml'], 'question-plan.yaml');
    expect(read('question-plan.yaml')).toContain('Who waives a fine?');
    ok('stakeholder-and-role-mapping', 'generate-stakeholder-register', ['pir.yaml'], 'stakeholder-register.yaml');
    expect(yaml('stakeholder-register.yaml')).toBeTruthy();

    // As-is, gaps, future state
    const captured = yaml('pir.yaml');
    write('draft.yaml', toYaml({ process_id: captured.process_id, steps: captured.steps, exceptions: captured.exceptions, controls: captured.controls, identified_gaps: [{ description: 'Only one clerk knows the fine rules', severity: 'critical' }], open_questions: captured.open_questions }));
    ok('as-is-process-capture', 'assign-step-ids', ['draft.yaml'], 'as-is-process.yaml');
    const steps = yaml('as-is-process.yaml').steps;
    expect(steps.map((step: any) => step.id)).toEqual(['act-001', 'gw-001', 'act-002', 'act-003']);
    ok('process-gap-exception-analysis', 'analyze-gaps', ['as-is-process.yaml', '--exception-catalog', 'exception-catalog.yaml'], 'gap-analysis.yaml');
    expect(read('gap-analysis.yaml')).toContain('Only one clerk knows the fine rules');
    expect(yaml('exception-catalog.yaml')).toBeTruthy();
    ok('future-state-change-strategy', 'generate-future-state', ['gap-analysis.yaml'], 'future-state.yaml');
    expect(read('future-state.yaml')).toContain('Only one clerk knows the fine rules');

    // Narrative, diagram and decision, written by the agent on the captured steps
    const narrative = steps.map((step: any, i: number) => ({ ...step, id: `act-00${i + 1}` }));
    write('pns.yaml', toYaml(pnsFrom(narrative)));
    ok('process-narrative-authoring', 'validate-pns', ['pns.yaml']);
    ok('process-narrative-authoring', 'score-pns-quality', ['pns.yaml']);
    write('draft.mmd', diagram);
    ok('visual-process-modeling', 'normalize-bpmn-beta', ['draft.mmd', 'bpmn-beta.mmd']);
    ok('visual-process-modeling', 'validate-bpmn-beta', ['bpmn-beta.mmd']);
    ok('visual-process-modeling', 'lint-process-model', ['bpmn-beta.mmd']);
    write('decision-model.yaml', toYaml({
      decision_model_version: '0.1', process_id: pir.process_id,
      decisions: [{
        decision_id: 'gw-001', decision_name: 'Eligibility', activity_id: 'act-002', hit_policy: 'U',
        inputs: [{ name: 'Unpaid fines', type: 'boolean' }],
        outputs: [{ name: 'Can borrow', type: 'string', values: ['Yes', 'No'] }],
        rules: [
          { rule_id: 'r1', conditions: { fines: false }, output: { borrow: 'Yes' }, annotation: 'br-001' },
          { rule_id: 'r2', conditions: { fines: true }, output: { borrow: 'No' }, annotation: 'br-001' },
        ],
      }],
    }));
    ok('decision-model-authoring', 'validate-decision-model', ['decision-model.yaml', 'pns.yaml']);

    // Documents
    ok('raci-governance-matrix', 'generate-raci', ['pns.yaml', '--governance', 'governance-matrix.md'], 'raci.md');
    expect(read('raci.md')).toContain('| act-001: Check the member account |');
    expect(read('governance-matrix.md')).toContain('Head Librarian');
    ok('sipoc-generation', 'generate-sipoc', ['pns.yaml'], 'sipoc.md');
    expect(read('sipoc.md')).toContain('| Loan receipt |');
    ok('sop-work-instructions', 'generate-sop', ['pns.yaml', '--work-instructions', 'work-instructions.md'], 'sop.md');
    for (const text of ['Can the member borrow?', 'If "Yes"', 'If "No"', 'Only when', 'The card does not scan']) {
      expect(read('sop.md')).toContain(text);
    }
    expect(read('work-instructions.md')).toContain('Can the member borrow?');
    ok('process-measures-controls', 'generate-measures-register', ['pns.yaml', '--out-dir', '.']);
    expect(yaml('measures-register.yaml').kpis).toHaveLength(1);
    expect(yaml('controls-register.yaml').controls).toHaveLength(1);

    // Validation, recovery from the diagram, bundle
    ok('process-validation-scoring', 'run-validation-suite', ['--pir', 'pir.yaml', '--pns', 'pns.yaml', '--bpmn', 'bpmn-beta.mmd', '--out', 'validation-report.yaml', '--mark-validated']);
    expect(yaml('pns.yaml')).toMatchObject({ status: 'validated', validation: { ready_for_publication: true } });
    // The procedure is written from the validated PNS, and says so.
    ok('sop-work-instructions', 'generate-sop', ['pns.yaml', '--work-instructions', 'work-instructions.md'], 'sop.md');
    expect(read('sop.md')).toContain('| Process record status | validated |');
    expect(yaml('validation-report.yaml')).toMatchObject({ process_id: 'proc-book-loan', ready_for_publication: true, blocking_errors: [] });
    ok('bpmn-to-process-narrative', 'reverse-bpmn-beta', ['bpmn-beta.mmd', '--out-yaml', 'reversed.yaml']);
    ok('bpmn-recoverability-audit', 'audit-diagram-fidelity', ['--pns', 'reversed.yaml'], 'fidelity-report.yaml');
    expect(yaml('fidelity-report.yaml').completeness_verdict).toBe('partial-diagram-derived');
    // What the reversal left blank or marked as a placeholder is not reported as made up.
    expect(run('bpmn-recoverability-audit', 'audit-diagram-fidelity', '--pns', 'reversed.yaml').stderr).not.toContain('is populated despite');
    mkdirSync(join(dir, 'bundle'));
    for (const file of ['pir.yaml', 'pns.yaml', 'bpmn-beta.mmd', 'sop.md', 'validation-report.yaml', 'raci.md', 'sipoc.md', 'stakeholder-register.yaml']) {
      write(join('bundle', file), read(file));
    }
    ok('publication-handoff-packaging', 'build-publication-bundle', ['--dir', 'bundle']);
    expect(read('bundle/MANIFEST.yaml')).toContain('process_name: Lend a library book');

    // A Windows checkout of the same files is the same set.
    write('bundle/pns.yaml', read('pns.yaml').replace(/\n/g, '\r\n'));
    ok('publication-handoff-packaging', 'build-publication-bundle', ['--dir', 'bundle']);
    // Any edit after validation is named and refused.
    rmSync(join(dir, 'bundle/MANIFEST.yaml'));
    write('bundle/pns.yaml', read('pns.yaml').replace('Head Librarian', 'Deputy Librarian'));
    write('bundle/bpmn-beta.mmd', 'this is not a diagram\n');
    const stale = run('publication-handoff-packaging', 'build-publication-bundle', '--dir', 'bundle');
    expect(stale.status).toBe(1);
    expect(stale.stderr).toContain('Changed since validation: pns.yaml, bpmn-beta.mmd');
    expect(existsSync(join(dir, 'bundle/MANIFEST.yaml'))).toBe(false);
    write('bundle/validation-report.yaml', 'ready_for_publication: true\n');
    expect(run('publication-handoff-packaging', 'build-publication-bundle', '--dir', 'bundle').stderr)
      .toContain('Not recorded in validation-report.yaml, so not known to be validated: pir.yaml, pns.yaml, bpmn-beta.mmd');
  });
});

describe('verdicts that must be no', () => {
  const narrative = () => pnsFrom(pir.steps.map((step, i) => ({ ...step, id: `act-00${i + 1}` })));

  it('a diagram of another process is not ready', () => {
    write('other.mmd', diagram.replace(/Check the member account|Issue the book|Explain the block|Record the loan on paper/g, 'Hire out a drill'));
    write('a.yaml', toYaml(pir));
    write('b.yaml', toYaml(narrative()));
    const result = run('process-validation-scoring', 'run-validation-suite', '--pir', 'a.yaml', '--pns', 'b.yaml', '--bpmn', 'other.mmd', '--out', 'other-report.yaml', '--mark-validated');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('it draws another process');
    expect(yaml('other-report.yaml').ready_for_publication).toBe(false);
    // A set that fails is not left calling itself validated.
    expect(yaml('b.yaml').status).toBe('modeled');
  });

  it('the scorers do not say ready where the validators fail', () => {
    const bad = narrative();
    bad.roles_and_raci.raci_matrix.pop();
    write('c.yaml', toYaml(bad));
    const pns = run('process-narrative-authoring', 'score-pns-quality', 'c.yaml').stdout;
    expect(pns).toContain('Ready for Publication: NO');
    expect(pns).toContain('has no RACI entry');
    write('d.yaml', toYaml({ ...pir, process_owner: '' }));
    const intake = run('process-intake-and-scope', 'score-intake-completeness', 'd.yaml').stdout;
    expect(intake).toContain('Ready for Narrative: NO');
    expect(intake).toContain('Missing required field: process_owner');
    write('e.yaml', toYaml({ ...pir, inputs: [{ name: 'Library card' }] }));
    expect(run('process-intake-and-scope', 'score-intake-completeness', 'e.yaml').stdout)
      .toContain('inputs earned 0 of 10 points: full points need at least 1 input with id and name');
  });
});

describe('what the procedure says about order', () => {
  const step = (id: string, extra = {}) => ({ id, description: `Do the work of ${id}`, actor_role_id: 'role-a', ...extra });
  const decision = (id: string, activity_id: string, ...outcomes: [string, string][]) =>
    ({ id, description: `${id}?`, activity_id, outcomes: outcomes.map(([label, next_activity]) => ({ label, next_activity })) });
  function sections(activities: object[], decision_points: object[]) {
    write('f.yaml', toYaml({ process_id: 'p', process_name: 'P', roles_and_raci: { roles: [{ role_id: 'role-a', role_name: 'A' }] }, activity_sequence: { activities }, decision_points }));
    rmSync(join(dir, 'g.md'), { force: true }); // An existing file that differs is never replaced.
    const sop = ok('sop-work-instructions', 'generate-sop', ['f.yaml', '--work-instructions', 'g.md']);
    const of = (text: string) => Object.fromEntries(text.split(/^### /m).slice(1)
      .map((part) => [/act-\d/.exec(part)![0], /\*\*Only when:\*\* (.*)/.exec(part)?.[1] ?? '']));
    return { sop, conditions: of(sop.split('## 5. Procedure')[1].split('## 6.')[0]), instructions: of(read('g.md')) };
  }

  it('puts no condition on a step where branches meet again', () => {
    const { sop, conditions, instructions } = sections(
      [step('act-1'), step('act-2'), step('act-3')],
      [decision('damaged', 'act-1', ['Damaged', 'act-2'], ['Fine', 'act-3'])]);
    expect(conditions).toEqual({ 'act-1': '', 'act-2': '"damaged?" is "Damaged"', 'act-3': '' });
    expect(instructions).toEqual(conditions);
    expect(sop).toContain('- If "Fine": go to Step 3');
  });

  it('follows next_activity, "end", and every step of a branch', () => {
    const { sop, conditions } = sections(
      [step('act-1'), step('act-2'), step('act-3', { next_activity: 'act-5' }), step('act-4'), step('act-5')],
      [decision('ok', 'act-1', ['Yes', 'act-2'], ['No', 'act-4'])]);
    expect(conditions).toEqual({ 'act-1': '', 'act-2': '"ok?" is "Yes"', 'act-3': '"ok?" is "Yes"', 'act-4': '"ok?" is "No"', 'act-5': '' });
    expect(sop).toContain('**After this step:** go to Step 5');
    const gate = sections([step('act-1'), step('act-2'), step('act-3')], [decision('ok', 'act-1', ['Yes', 'act-2'], ['No', 'end'])]);
    expect(gate.sop).toContain('- If "No": the procedure ends here');
    expect(gate.conditions).toEqual({ 'act-1': '', 'act-2': '"ok?" is "Yes"', 'act-3': '' });
  });

  it('does not carry a retry branch into the steps after a later gate', () => {
    const { sop, conditions } = sections(
      [step('act-1'), step('act-2', { next_activity: 'act-1' }), step('act-3'), step('act-4'), step('act-5')],
      [decision('valid', 'act-1', ['Yes', 'act-3'], ['No', 'act-2']), decision('ok', 'act-3', ['Yes', 'act-4'], ['No', 'end'])]);
    expect(conditions).toEqual({
      'act-1': '', 'act-2': '"valid?" is "No"', 'act-3': '"valid?" is "Yes"', 'act-4': '"ok?" is "Yes"', 'act-5': '',
    });
    expect(sop).not.toContain('are received');
  });

  it('states no condition while an outcome does not say where it goes', () => {
    const { conditions } = sections([step('act-1'), step('act-2'), step('act-3')], [decision('ok', 'act-1', ['Yes', 'act-2'], ['No', ''])]);
    expect(Object.values(conditions)).toEqual(['', '', '']);
  });
});

describe('empty and broken input', () => {
  const inputs = { 'empty.yaml': '', 'broken.yaml': 'process_id: p\nsteps:\n\t- id: a\n', 'words.yaml': 'note: nothing was validated\n', 'empty.mmd': '', 'words.mmd': 'this is not a diagram\n' };
  const good = () => write('good.yaml', toYaml(pir));
  const steps: [string, string, (file: string) => string[], 'yaml' | 'mmd'][] = [
    ['process-intake-and-scope', 'validate-pir', (f) => [f], 'yaml'],
    ['process-intake-and-scope', 'score-intake-completeness', (f) => [f], 'yaml'],
    ['elicitation-interviews', 'generate-question-plan', (f) => [f], 'yaml'],
    ['stakeholder-and-role-mapping', 'generate-stakeholder-register', (f) => [f], 'yaml'],
    ['as-is-process-capture', 'assign-step-ids', (f) => [f], 'yaml'],
    ['process-gap-exception-analysis', 'analyze-gaps', (f) => [f], 'yaml'],
    ['future-state-change-strategy', 'generate-future-state', (f) => [f], 'yaml'],
    ['process-narrative-authoring', 'validate-pns', (f) => [f], 'yaml'],
    ['process-narrative-authoring', 'score-pns-quality', (f) => [f], 'yaml'],
    ['decision-model-authoring', 'validate-decision-model', (f) => [f], 'yaml'],
    ['raci-governance-matrix', 'generate-raci', (f) => [f, '--governance', 'out.md'], 'yaml'],
    ['sipoc-generation', 'generate-sipoc', (f) => [f], 'yaml'],
    ['sop-work-instructions', 'generate-sop', (f) => [f, '--work-instructions', 'out.md'], 'yaml'],
    ['process-measures-controls', 'generate-measures-register', (f) => [f, '--out-dir', 'out'], 'yaml'],
    ['bpmn-recoverability-audit', 'audit-diagram-fidelity', (f) => ['--pns', f], 'yaml'],
    ['process-validation-scoring', 'run-validation-suite', (f) => ['--pir', 'good.yaml', '--pns', f, '--out', 'out.yaml'], 'yaml'],
    ['visual-process-modeling', 'validate-bpmn-beta', (f) => [f], 'mmd'],
    ['visual-process-modeling', 'normalize-bpmn-beta', (f) => [f, 'out.mmd'], 'mmd'],
    ['visual-process-modeling', 'repair-bpmn-beta', (f) => [f], 'mmd'],
    ['visual-process-modeling', 'lint-process-model', (f) => [f], 'mmd'],
    ['bpmn-to-process-narrative', 'reverse-bpmn-beta', (f) => [f, '--out-yaml', 'out.yaml'], 'mmd'],
  ];

  it.each(steps)('%s/%s refuses it and writes nothing', (skill, script, args, kind) => {
    good();
    for (const [name, text] of Object.entries(inputs).filter(([name]) => name.endsWith(kind))) {
      write(name, text);
      const before = readdirSync(dir).sort();
      const result = run(skill, script, ...args(name));
      expect(result.status, `${name}: ${result.stdout}`).not.toBe(0);
      // The suite reports what failed; it must never call it ready.
      if (script === 'run-validation-suite') {
        if (existsSync(join(dir, 'out.yaml'))) expect(yaml('out.yaml').ready_for_publication, name).toBe(false);
        rmSync(join(dir, 'out.yaml'), { force: true });
      } else {
        expect(readdirSync(dir).sort(), name).toEqual(before);
      }
    }
  });

  it('build-publication-bundle refuses a report that says nothing, and an empty file', () => {
    const bundle = join(dir, 'refused');
    mkdirSync(bundle);
    const put = (file: string, text: string) => writeFileSync(join(bundle, file), text);
    put('pir.yaml', toYaml(pir));
    put('pns.yaml', 'process_id: proc-book-loan\n');
    put('bpmn-beta.mmd', diagram);
    put('sop.md', '# SOP\n');
    for (const report of ['', 'note: nothing was validated\n', 'ready_for_publication: false\n']) {
      put('validation-report.yaml', report);
      expect(run('publication-handoff-packaging', 'build-publication-bundle', '--dir', bundle).status, report).toBe(1);
    }
    put('validation-report.yaml', 'ready_for_publication: true\n');
    put('sop.md', '');
    expect(run('publication-handoff-packaging', 'build-publication-bundle', '--dir', bundle).status).toBe(1);
    expect(existsSync(join(bundle, 'MANIFEST.yaml'))).toBe(false);
  });
});
