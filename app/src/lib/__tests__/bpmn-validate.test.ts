/**
 * bpmn-validate.test.ts
 *
 * Unit tests for the post-parse semantic validation pass.
 *
 * Each describe block targets one validation rule and covers:
 *   - At least one fixture that triggers the violation (with code + message assertions)
 *   - Edge cases that must NOT trigger false positives
 *
 * Corpus regression tests (at the bottom) assert that all 10 shipped example
 * diagrams produce zero validation errors after the validation pass runs.
 * This guards against rules that are too aggressive and would break valid diagrams.
 *
 * @vitest-environment node
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { BpmnDb } from '../bpmn-db';
import { parse } from '../bpmn-parser';
import { validate } from '../bpmn-validate';
import type { ValidationError, ValidationErrorCode } from '../bpmn-validate';

// ── Helpers ───────────────────────────────────────────────────────────────────

function validateSource(source: string): ValidationError[] {
  return validate(parse(source));
}

function errorCodes(source: string): ValidationErrorCode[] {
  return validateSource(source).map(e => e.code);
}

function errorsWithCode(source: string, code: ValidationErrorCode): ValidationError[] {
  return validateSource(source).filter(e => e.code === code);
}

// ── UNDEFINED_NODE_REF ────────────────────────────────────────────────────────

describe('validation rule: UNDEFINED_NODE_REF', () => {
  const GHOST_TARGET = `process-map
start s1 "Start"
task t1 "Task"
end e1 "End"
s1 --> t1
t1 --> ghost
ghost --> e1`;

  const GHOST_SOURCE = `process-map
start s1 "Start"
task t1 "Task"
end e1 "End"
s1 --> t1
nobody --> e1`;

  const VALID = `process-map
start s1 "Start"
task t1 "Task"
end e1 "End"
s1 --> t1
t1 --> e1`;

  it('emits UNDEFINED_NODE_REF when flow target does not exist', () => {
    expect(errorCodes(GHOST_TARGET)).toContain('UNDEFINED_NODE_REF');
  });

  it('error message names the missing target node ID', () => {
    const errs = errorsWithCode(GHOST_TARGET, 'UNDEFINED_NODE_REF');
    expect(errs.some(e => e.message.includes('ghost'))).toBe(true);
  });

  it('emits UNDEFINED_NODE_REF when flow source does not exist', () => {
    expect(errorCodes(GHOST_SOURCE)).toContain('UNDEFINED_NODE_REF');
  });

  it('error message names the missing source node ID', () => {
    const errs = errorsWithCode(GHOST_SOURCE, 'UNDEFINED_NODE_REF');
    expect(errs.some(e => e.message.includes('nobody'))).toBe(true);
  });

  it('no UNDEFINED_NODE_REF when all flow endpoints are declared nodes', () => {
    expect(errorCodes(VALID)).not.toContain('UNDEFINED_NODE_REF');
  });

  it('no errors on a diagram with no flows at all', () => {
    const src = `process-map
start s1 "Start"
end e1 "End"`;
    // No flows means no undefined refs (and two orphans — separate rule)
    expect(errorsWithCode(src, 'UNDEFINED_NODE_REF')).toHaveLength(0);
  });

  it('error line matches the physical source line of the offending flow', () => {
    // GHOST_TARGET: t1 --> ghost is on physical line 6
    const errs = errorsWithCode(GHOST_TARGET, 'UNDEFINED_NODE_REF');
    const targetErr = errs.find(e => e.message.includes('"ghost"') && e.message.includes('target'));
    expect(targetErr?.line).toBe(6);
  });
});

// ── ORPHAN_NODE ───────────────────────────────────────────────────────────────

describe('validation rule: ORPHAN_NODE', () => {
  const ORPHANED_TASK = `process-map
start s1 "Start"
task t1 "Connected Task"
task t2 "Orphaned Task"
end e1 "End"
s1 --> t1
t1 --> e1`;

  const ORPHANED_GATEWAY = `process-map
start s1 "Start"
xor g1 "Decision"
end e1 "End"
s1 --> e1`;

  const ORPHANED_START = `process-map
start s1 "Orphaned Start"
start s2 "Connected Start"
task t1 "Task"
end e1 "End"
s2 --> t1
t1 --> e1`;

  const VALID_LINEAR = `process-map
start s1 "Start"
task t1 "Task"
end e1 "End"
s1 --> t1
t1 --> e1`;

  const VALID_GATEWAY = `process-map
start s1 "Start"
xor g1 "Decision"
end e1 "End A"
end e2 "End B"
s1 --> g1
g1 --> e1: "yes"
g1 --> e2: "no"`;

  it('emits ORPHAN_NODE for a task with zero incoming and outgoing flows', () => {
    expect(errorCodes(ORPHANED_TASK)).toContain('ORPHAN_NODE');
  });

  it('orphan error nodeId matches the disconnected node', () => {
    const errs = errorsWithCode(ORPHANED_TASK, 'ORPHAN_NODE');
    expect(errs).toHaveLength(1);
    expect(errs[0].nodeId).toBe('t2');
  });

  it('orphan error message mentions the node label', () => {
    const errs = errorsWithCode(ORPHANED_TASK, 'ORPHAN_NODE');
    expect(errs[0].message).toContain('Orphaned Task');
  });

  it('orphan error message mentions the node kind', () => {
    const errs = errorsWithCode(ORPHANED_TASK, 'ORPHAN_NODE');
    expect(errs[0].message).toContain('task');
  });

  it('emits ORPHAN_NODE for a gateway with no connections', () => {
    expect(errorCodes(ORPHANED_GATEWAY)).toContain('ORPHAN_NODE');
    expect(errorsWithCode(ORPHANED_GATEWAY, 'ORPHAN_NODE')[0].nodeId).toBe('g1');
  });

  it('emits ORPHAN_NODE for a disconnected start event', () => {
    expect(errorCodes(ORPHANED_START)).toContain('ORPHAN_NODE');
    expect(errorsWithCode(ORPHANED_START, 'ORPHAN_NODE')[0].nodeId).toBe('s1');
  });

  it('no ORPHAN_NODE for a well-connected linear diagram', () => {
    expect(errorCodes(VALID_LINEAR)).not.toContain('ORPHAN_NODE');
  });

  it('no ORPHAN_NODE for start/end events in a valid gateway diagram', () => {
    expect(errorCodes(VALID_GATEWAY)).not.toContain('ORPHAN_NODE');
  });

  it('a start event that has outflow but no inflow is not an orphan', () => {
    // Start events legitimately have no incoming flows
    const src = `process-map
start s1 "Start"
task t1 "Task"
end e1 "End"
s1 --> t1
t1 --> e1`;
    expect(errorCodes(src)).not.toContain('ORPHAN_NODE');
  });

  it('an end event that has inflow but no outflow is not an orphan', () => {
    // End events legitimately have no outgoing flows
    const src = `process-map
start s1 "Start"
task t1 "Task"
end e1 "End"
s1 --> t1
t1 --> e1`;
    expect(errorCodes(src)).not.toContain('ORPHAN_NODE');
  });

  it('counts every kind of connector, messages included', () => {
    const src = `process-map
pool customer "Customer" {
  task c1 "Send order"
}
pool shop "Shop" {
  start:message s1 "Order received"
  task t1 "Pack"
  end e1 "Sent"
  s1 --> t1 --> e1
}
c1 ~~> s1`;
    expect(errorCodes(src)).toEqual([]);
  });

  it('lets a note stand on its own', () => {
    expect(errorCodes(`${VALID_LINEAR}\nnote n1 "Draft for review"`)).toEqual([]);
  });

  it('error line matches the physical source line of the orphaned node', () => {
    // ORPHANED_TASK: t2 "Orphaned Task" is declared on physical line 4
    const errs = errorsWithCode(ORPHANED_TASK, 'ORPHAN_NODE');
    const t2Err = errs.find(e => e.nodeId === 't2');
    expect(t2Err?.line).toBe(4);
  });

  it('no ORPHAN_NODE for an intermediate event wired to a task via an association flow', () => {
    const db = new BpmnDb();
    db.addNode({ id: 's1', kind: 'event', position: 'start', label: 'Start' });
    db.addNode({ id: 't1', kind: 'task', label: 'Review' });
    db.addNode({ id: 'e1', kind: 'event', position: 'end', label: 'End' });
    db.addNode({ id: 'ie1', kind: 'event', position: 'intermediate', label: 'Error caught' });
    db.addFlow({ id: 'f1', source: 's1', target: 't1', kind: 'sequence' });
    db.addFlow({ id: 'f2', source: 't1', target: 'e1', kind: 'sequence' });
    db.addFlow({ id: 'f3', source: 't1', target: 'ie1', kind: 'association' });
    const orphans = validate(db).filter(e => e.code === 'ORPHAN_NODE');
    expect(orphans.some(e => e.nodeId === 'ie1')).toBe(false);
  });

  it('no ORPHAN_NODE for a note annotation attached to a task via association', () => {
    const src = `process-map
start s1 "Start"
task t1 "Task"
end e1 "End"
note n1 "See SLA policy"
s1 --> t1
t1 --> e1
t1 --- n1`;
    const orphans = errorsWithCode(src, 'ORPHAN_NODE');
    expect(orphans.some(e => e.nodeId === 'n1')).toBe(false);
  });
});

// ── Default flows ─────────────────────────────────────────────────────────────

describe('validation rule: default flows', () => {
  const FROM = (source: string, ...flows: string[]) => `process-map\nstart s1\n${source}\ntask a\ntask b\nend e1\n${flows.join('\n')}\na --> e1\nb --> e1`;

  it('warns when the default flow is the only way out', () => {
    const errors = errorsWithCode(FROM('task t1 "Check"', 's1 --> t1', 't1 ==> a', 's1 --> b'), 'DEFAULT_FLOW_ALONE');
    expect(errors).toMatchObject([{ line: 8, message: expect.stringContaining('"Check"') }]);
  });

  it('accepts a default flow beside another path', () => {
    for (const source of ['task t1', 'xor t1', 'or t1', 'complex t1', 'call t1']) {
      expect(errorCodes(FROM(source, 's1 --> t1', 't1 --> a: "yes"', 't1 ==> b: "otherwise"')), source).toEqual([]);
    }
  });

  it('warns where nothing is chosen by condition', () => {
    for (const source of ['and t1', 'intermediate t1']) {
      expect(errorCodes(FROM(source, 's1 --> t1', 't1 --> a', 't1 ==> b')), source).toEqual(['DEFAULT_FLOW_NOT_ALLOWED']);
    }
    expect(errorCodes(FROM('event-gateway t1', 's1 --> t1', 't1 --> a', 't1 ==> b'))).toContain('DEFAULT_FLOW_NOT_ALLOWED');
  });
});

// ── More than one default, and joins that never complete ──────────────────────

describe('validation rules: two defaults, and a join after a choice', () => {
  const lines = (...body: string[]) => ['process-map', ...body].join('\n');

  it('warns about the second default flow and every one after it', () => {
    for (const source of ['xor g "Which way?"', 'or g', 'complex g', 'task g']) {
      const errors = validateSource(lines('start s', source, 'task a "Ship"', 'task b', 'task c', 's --> g', 'g ==> a', 'g ==> b', 'g ==> c'));
      expect(errors.map(({ code, line }) => [code, line]), source).toEqual([['DEFAULT_FLOW_TWICE', 9], ['DEFAULT_FLOW_TWICE', 10]]);
      expect(errors[0].message).toContain('"Ship"');
    }
  });

  const join = (...flows: string[]) =>
    errorsWithCode(lines('start s', 'xor g "Paid?"', 'xor m', 'and p', 'and j "Both done"', 'task a', 'task b', 'task c', 'end e', ...flows, 'j --> e'), 'JOIN_NEVER_COMPLETES');

  it('warns when a parallel gateway waits for two ways out of one choice', () => {
    const [warning, ...others] = join('s --> g', 'g --> a: "yes"', 'g --> b: "no"', 'a --> j', 'b --> j');
    expect(others).toEqual([]);
    expect(warning).toMatchObject({ nodeId: 'j', line: 6, message: expect.stringMatching(/"Both done".*"Paid\?"/) });
    expect(join('s --> g', 'g --> j: "yes"', 'g --> a: "no"', 'a --> j'), 'one path goes straight there').toHaveLength(1);
    expect(join('s --> g', 'g --> a: "yes"', 'g --> b: "no"', 'g --> c: "ask again"', 'c --> g', 'a --> j', 'b --> j'), 'with a loop').toHaveLength(1);
    expect(join('s --> p', 'p --> g', 'p --> c', 'g --> a: "yes"', 'g --> b: "no"', 'a --> j', 'b --> j', 'c --> j'), 'beside a third path').toHaveLength(1);
    const event = lines('start s', 'event-gateway g', 'intermediate:timer t', 'intermediate:message n', 'and j', 'end e', 's --> g', 'g --> t', 'g --> n', 't --> j', 'n --> j', 'j --> e');
    expect(errorCodes(event)).toEqual(['JOIN_NEVER_COMPLETES']);
  });

  it('accepts joins whose paths can all arrive', () => {
    expect(join('s --> p', 'p --> a', 'p --> b', 'a --> j', 'b --> j'), 'split by a parallel gateway').toEqual([]);
    expect(join('s --> p', 'p --> g', 'p --> c', 'g --> a: "yes"', 'g --> b: "no"', 'a --> m', 'b --> m', 'm --> j', 'c --> j'), 'the choice is closed first').toEqual([]);
    expect(join('s --> g', 'g --> p: "yes"', 'g --> e: "no"', 'p --> a', 'p --> b', 'a --> j', 'b --> j'), 'both paths follow one answer').toEqual([]);
    expect(join('s --> p', 'p --> g', 'p --> c', 'g --> a: "yes"', 'g --> c: "no"', 'a --> j', 'c --> j'), 'one path can be reached another way').toEqual([]);
    expect(join('g --> a', 'g --> b', 'a --> j', 'b --> j', 'c --> g', 'b --> c'), 'nothing starts it').toEqual([]);
    expect(join('s --> p', 'p --> m', 'p --> c', 'c --> m', 'm --> g', 'g --> a: "yes"', 'g --> b: "no"', 'a --> j', 'b --> j'), 'parallel work comes to the choice twice').toEqual([]);
    expect(join('s --> g', 'g --> p: "yes"', 'g --> b: "no"', 'p --> a', 'p --> g', 'a --> j', 'b --> j'), 'one part goes back while the other waits').toEqual([]);
  });

  it('still warns when only work that nothing starts comes to the choice twice', () => {
    expect(join('s --> g', 'g --> a: "yes"', 'g --> b: "no"', 'a --> j', 'b --> j', 'p --> c', 'c --> p', 'p --> g', 'c --> g')).toHaveLength(1);
  });

  it('still warns when parallel work is joined before the choice', () => {
    const source = lines('start s', 'and p', 'task a', 'task b', 'and k', 'xor g', 'task c', 'task d', 'and j', 's --> p', 'p --> a', 'p --> b', 'a --> k', 'b --> k', 'k --> g', 'g --> c: "yes"', 'g --> d: "no"', 'c --> j', 'd --> j');
    expect(errorCodes(source)).toEqual(['JOIN_NEVER_COMPLETES']);
  });
});

// ── What may connect to what ──────────────────────────────────────────────────

describe('validation rules: what may connect to what', () => {
  const POOLS = (a: string, b: string) => `process-map\npool p {\n${a}\n}\npool q {\n${b}\n}\na ~~> b`;

  it('treats everything outside the pools as one participant', () => {
    expect(errorCodes('process-map\ntask a\ntask b\na ~~> b')).toEqual(['MESSAGE_FLOW_SAME_POOL']);
    expect(errorCodes('process-map\ntask a\npool p {\ntask b\n}\na --> b')).toEqual(['CROSS_POOL_SEQUENCE_FLOW']);
    expect(errorCodes('process-map\ntask a\npool p {\ntask b\n}\na ~~> b')).toEqual([]);
  });

  it('knows which boundary events BPMN allows (table 10.90)', () => {
    const on = (host: string, event: string, ...flows: string[]) => errorCodes(['process-map', `${host} h`, `boundary${event} b on h`, 'task x', 'h --> x', ...flows].join('\n'));
    expect(on('task', ':timer', 'b --> x')).toEqual([]);
    expect(on('task', '', 'b --> x')).toEqual(['BOUNDARY_EVENT_MISUSED']);
    expect(on('task', ':cancel', 'b --> x')).toEqual(['BOUNDARY_EVENT_MISUSED']);
    expect(on('subprocess', ':cancel', 'b --> x')).toEqual([]);
    expect(on('task', ':compensation', 'b --> x')).toEqual(['BOUNDARY_EVENT_MISUSED']);
    expect(on('task', ':compensation', 'b --- x')).toEqual([]);
  });

  it('keeps a compensation activity out of the flow (10.7.1)', () => {
    const undo = (...flows: string[]) => errorCodes(['process-map', 'task a', 'boundary:compensation b on a', 'task u "Undo" compensation', 'task z', 'a --> z', ...flows].join('\n'));
    expect(undo('b ..> u')).toEqual([]);
    expect(undo('b ..> u', 'u --> z')).toEqual(['COMPENSATION_IN_FLOW']);
    expect(undo('b ..> u', 'a --> u')).toEqual(['COMPENSATION_IN_FLOW']);
  });

  it('names the border a sequence flow crosses', () => {
    const crossing = (block: string) => validate(parse(`process-map\n${block} s {\n  task a\n}\ntask b\na --> b`)).find(({ code }) => code === 'FLOW_CROSSES_SUBPROCESS')?.message;
    expect(crossing('subprocess')).toContain('Connect the sub-process itself');
    expect(crossing('call')).toContain('Connect the call itself');
  });

  it('lets events send and receive messages where BPMN does (table 7.4)', () => {
    for (const [from, to] of [
      ['task a', 'start:message b'], ['task a', 'intermediate:message b'], ['end:message a', 'task b'], ['throw:message a', 'task b'],
      ['task a', 'task h\nboundary:message b on h\ntask x\nb --> x'], ['end:multiple a', 'start:multiple b'],
    ]) {
      expect(errorCodes(POOLS(from, to)).filter(code => code.startsWith('MESSAGE')), `${from} to ${to}`).toEqual([]);
    }
    for (const [from, to] of [
      ['task a', 'start b'], ['task a', 'start:timer b'], ['task a', 'end:message b'], ['task a', 'throw:message b'],
      ['start:message a', 'task b'], ['intermediate:message a', 'task b'], ['end a', 'task b'],
    ]) {
      expect(errorCodes(POOLS(from, to)).filter(code => code.startsWith('MESSAGE')), `${from} to ${to}`).toEqual(['MESSAGE_FLOW_ON_EVENT']);
    }
  });

  it('keeps sequence and message flows away from data and notes', () => {
    for (const artifact of ['data d1', 'store d1', 'note d1 "N"']) {
      expect(errorCodes(`process-map\ntask t1\n${artifact}\nt1 --> d1`), artifact).toEqual(['FLOW_ON_ARTIFACT']);
      expect(errorCodes(`process-map\ntask t1\n${artifact}\nt1 --- d1`), artifact).toEqual([]);
    }
    expect(errorCodes('process-map\ntask t1\ndata d1\nt1 ..> d1')).toEqual([]);
  });

  it('asks what happens after a boundary event', () => {
    const after = (event: string, flow = '') => errorCodes(`process-map\ntask t1\ntask t2\n${event} on t1\nt1 --> t2${flow}`);
    expect(after('boundary:timer b1')).toEqual(['BOUNDARY_EVENT_NO_OUTFLOW']);
    expect(after('boundary:timer b1', '\nb1 --> t2')).toEqual([]);
    expect(after('boundary:compensation b1')).toEqual([]);
  });

  it('wants an event after an event-based gateway (10.6.6)', () => {
    const next = (target: string) => errorCodes(`process-map\nstart s1\nevent-gateway g1\n${target} a\nintermediate:timer b\nend e1\ns1 --> g1\ng1 --> a --> e1\ng1 --> b --> e1`);
    for (const target of ['intermediate:message', 'task:receive']) expect(next(target), target).toEqual([]);
    for (const target of ['task', 'throw:message', 'xor']) expect(next(target), target).toEqual(['EVENT_GATEWAY_TARGET']);
  });
});

// ── CROSS_POOL_SEQUENCE_FLOW ──────────────────────────────────────────────────

describe('validation rule: CROSS_POOL_SEQUENCE_FLOW', () => {
  const CROSS_POOL_SEQ = `process-map
pool p1 "Pool A" {
  start s1 "Start"
  task t1 "Task A"
}
pool p2 "Pool B" {
  task t2 "Task B"
  end e1 "End"
}
s1 --> t1
t1 --> t2
t2 --> e1`;

  const CROSS_POOL_CONDITIONAL = `process-map
pool p1 "Pool A" {
  xor g1 "Decision"
}
pool p2 "Pool B" {
  end e1 "End"
}
g1 --> e1: "approved"`;

  const CROSS_POOL_DEFAULT = `process-map
pool p1 "Pool A" {
  xor g1 "Decision"
}
pool p2 "Pool B" {
  end e1 "End"
}
g1 ==> e1`;

  const CORRECT_MESSAGE_FLOW = `process-map
pool p1 "Buyer" {
  lane req "Requester" {
    start s1 "Start"
    task:user t1 "Submit"
    end e2 "Done"
  }
  s1 --> t1
  t1 --> e2
}
pool p2 "Supplier" {
  task:receive t2 "Receive"
  end e1 "Done"
  t2 --> e1
}
t1 ~~> t2`;

  const SAME_POOL_FLOW = `process-map
pool p1 "Single Pool" {
  start s1 "Start"
  task t1 "Task"
  end e1 "End"
  s1 --> t1
  t1 --> e1
}`;

  it('emits CROSS_POOL_SEQUENCE_FLOW for sequence flow crossing pools', () => {
    expect(errorCodes(CROSS_POOL_SEQ)).toContain('CROSS_POOL_SEQUENCE_FLOW');
  });

  it('error message names both the source and target nodes', () => {
    const errs = errorsWithCode(CROSS_POOL_SEQ, 'CROSS_POOL_SEQUENCE_FLOW');
    expect(errs.length).toBeGreaterThan(0);
    const msg = errs[0].message;
    expect(msg).toContain('Task A');
    expect(msg).toContain('Task B');
    expect(msg).toMatch(/pool/i);
  });

  it('error message mentions the correct fix (message flow)', () => {
    const errs = errorsWithCode(CROSS_POOL_SEQ, 'CROSS_POOL_SEQUENCE_FLOW');
    expect(errs[0].message).toContain('~~>');
  });

  it('emits CROSS_POOL_SEQUENCE_FLOW for conditional flow crossing pools', () => {
    expect(errorCodes(CROSS_POOL_CONDITIONAL)).toContain('CROSS_POOL_SEQUENCE_FLOW');
  });

  it('emits CROSS_POOL_SEQUENCE_FLOW for default flow crossing pools', () => {
    expect(errorCodes(CROSS_POOL_DEFAULT)).toContain('CROSS_POOL_SEQUENCE_FLOW');
  });

  it('no CROSS_POOL_SEQUENCE_FLOW for a correct message flow between pools', () => {
    expect(errorCodes(CORRECT_MESSAGE_FLOW)).not.toContain('CROSS_POOL_SEQUENCE_FLOW');
  });

  it('no CROSS_POOL_SEQUENCE_FLOW for flows within the same pool', () => {
    expect(errorCodes(SAME_POOL_FLOW)).not.toContain('CROSS_POOL_SEQUENCE_FLOW');
  });

  it('no CROSS_POOL_SEQUENCE_FLOW for top-level nodes (no pool)', () => {
    const src = `process-map
start s1 "Start"
task t1 "Task"
end e1 "End"
s1 --> t1
t1 --> e1`;
    expect(errorCodes(src)).not.toContain('CROSS_POOL_SEQUENCE_FLOW');
  });

  it('only flags the cross-pool flow, not the same-pool flows', () => {
    // CROSS_POOL_SEQ has two same-pool flows (s1→t1 inside p1 and t2→e1 inside p2)
    // and one cross-pool flow (t1→t2). Only the cross-pool one should be flagged.
    const errs = errorsWithCode(CROSS_POOL_SEQ, 'CROSS_POOL_SEQUENCE_FLOW');
    expect(errs).toHaveLength(1);
  });

  it('error line matches the physical source line of the cross-pool flow', () => {
    // CROSS_POOL_SEQ: t1 --> t2 (the cross-pool flow) is on physical line 11
    const errs = errorsWithCode(CROSS_POOL_SEQ, 'CROSS_POOL_SEQUENCE_FLOW');
    expect(errs).toHaveLength(1);
    expect(errs[0].line).toBe(11);
  });
});

// ── UNBALANCED_GATEWAY ────────────────────────────────────────────────────────

describe('validation rule: UNBALANCED_GATEWAY', () => {
  const MIXED_XOR = `process-map
start s1 "Start A"
start s2 "Start B"
xor g1 "Mixed Decision"
end e1 "End A"
end e2 "End B"
s1 --> g1
s2 --> g1
g1 --> e1: "path a"
g1 --> e2: "path b"`;

  const MIXED_AND = `process-map
start s1 "Input 1"
start s2 "Input 2"
and g1 "Mixed AND"
end e1 "Output 1"
end e2 "Output 2"
s1 --> g1
s2 --> g1
g1 --> e1
g1 --> e2`;

  const VALID_SPLIT = `process-map
start s1 "Start"
xor g1 "Decision"
end e1 "End A"
end e2 "End B"
s1 --> g1
g1 --> e1: "yes"
g1 --> e2: "no"`;

  const VALID_JOIN = `process-map
start s1 "Start A"
start s2 "Start B"
and g1 "Join"
end e1 "End"
s1 --> g1
s2 --> g1
g1 --> e1`;

  const VALID_PARALLEL = `process-map
start s1 "Start"
and g1 "Split"
task t1 "Task A"
task t2 "Task B"
and g2 "Join"
end e1 "End"
s1 --> g1
g1 --> t1
g1 --> t2
t1 --> g2
t2 --> g2
g2 --> e1`;

  it('emits UNBALANCED_GATEWAY for XOR gateway with 2 inflows and 2 outflows', () => {
    expect(errorCodes(MIXED_XOR)).toContain('UNBALANCED_GATEWAY');
  });

  it('error nodeId points to the mixed gateway', () => {
    const errs = errorsWithCode(MIXED_XOR, 'UNBALANCED_GATEWAY');
    expect(errs).toHaveLength(1);
    expect(errs[0].nodeId).toBe('g1');
  });

  it('error message names the gateway label', () => {
    const errs = errorsWithCode(MIXED_XOR, 'UNBALANCED_GATEWAY');
    expect(errs[0].message).toContain('Mixed Decision');
  });

  it('error message states the inflow and outflow counts', () => {
    const errs = errorsWithCode(MIXED_XOR, 'UNBALANCED_GATEWAY');
    expect(errs[0].message).toContain('2 incoming');
    expect(errs[0].message).toContain('2 outgoing');
  });

  it('error message suggests splitting into join + split', () => {
    const errs = errorsWithCode(MIXED_XOR, 'UNBALANCED_GATEWAY');
    expect(errs[0].message.toLowerCase()).toMatch(/join|split/);
  });

  it('emits UNBALANCED_GATEWAY for AND gateway acting as mixed', () => {
    expect(errorCodes(MIXED_AND)).toContain('UNBALANCED_GATEWAY');
  });

  it('no UNBALANCED_GATEWAY for a pure split gateway (1 in, 2 out)', () => {
    expect(errorCodes(VALID_SPLIT)).not.toContain('UNBALANCED_GATEWAY');
  });

  it('no UNBALANCED_GATEWAY for a pure join gateway (2 in, 1 out)', () => {
    expect(errorCodes(VALID_JOIN)).not.toContain('UNBALANCED_GATEWAY');
  });

  it('no UNBALANCED_GATEWAY for balanced AND split/join pair', () => {
    expect(errorCodes(VALID_PARALLEL)).not.toContain('UNBALANCED_GATEWAY');
  });

  it('no UNBALANCED_GATEWAY for gateway with exactly 1 in and 1 out', () => {
    const src = `process-map
start s1 "Start"
xor g1 "Pass-through"
end e1 "End"
s1 --> g1
g1 --> e1`;
    expect(errorCodes(src)).not.toContain('UNBALANCED_GATEWAY');
  });

  it('error line matches the physical source line of the unbalanced gateway node', () => {
    // MIXED_XOR: xor g1 "Mixed Decision" is declared on physical line 4
    const errs = errorsWithCode(MIXED_XOR, 'UNBALANCED_GATEWAY');
    expect(errs).toHaveLength(1);
    expect(errs[0].line).toBe(4);
  });
});

// ── validate() robustness ─────────────────────────────────────────────────────

describe('validate() — general robustness', () => {
  it('returns an empty array for a minimal valid diagram', () => {
    const src = `process-map
start s1 "Start"
task t1 "Task"
end e1 "End"
s1 --> t1
t1 --> e1`;
    expect(validateSource(src)).toHaveLength(0);
  });

  it('returns ValidationError objects with required fields', () => {
    const src = `process-map
start s1 "Start"
task orphan "Floating"
end e1 "End"
s1 --> e1`;
    const errs = validateSource(src);
    expect(errs.length).toBeGreaterThan(0);
    for (const e of errs) {
      expect(typeof e.code).toBe('string');
      expect(typeof e.message).toBe('string');
      expect(e.message.length).toBeGreaterThan(10);
    }
  });

  it('can accumulate multiple violation types simultaneously', () => {
    // Orphan node + cross-pool sequence flow in one diagram
    const src = `process-map
pool p1 "Pool A" {
  start s1 "Start"
  task orphan "Orphan"
}
pool p2 "Pool B" {
  end e1 "End"
}
s1 --> e1`;
    const codes = errorCodes(src);
    expect(codes).toContain('ORPHAN_NODE');
    expect(codes).toContain('CROSS_POOL_SEQUENCE_FLOW');
  });
});

// ── Corpus regression tests ───────────────────────────────────────────────────

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const EXAMPLES_DIR = join(__dirname, '../../../examples');

const mmdFiles = readdirSync(EXAMPLES_DIR)
  .filter(f => f.endsWith('.mmd'))
  .sort();

describe('corpus regression: validate() produces zero errors on all shipped examples', () => {
  for (const file of mmdFiles) {
    it(`${file} — no validation errors`, () => {
      const source = readFileSync(join(EXAMPLES_DIR, file), 'utf-8');
      const db = parse(source);
      const errors = validate(db);
      expect(errors).toHaveLength(0);
    });
  }
});
