/**
 * bpmn-lint.test.ts
 *
 * Unit tests for the process-map domain-rule lint pass.
 *
 * Each describe block targets one lint rule and covers:
 *   - A fixture that produces the warning (with message and code assertions)
 *   - Fixtures that must NOT produce the warning (no false positives)
 *
 * Tests deliberately parse real process-map source via `parse()` so the
 * db passed to `lint()` reflects the same state the Playground sees.
 *
 * @vitest-environment node
 */

import { describe, it, expect } from 'vitest';
import { parse } from '../bpmn-parser';
import { BPMN_EXAMPLES } from '../bpmn-examples';
import { lint } from '../bpmn-lint';
import type { LintWarning } from '../bpmn-lint';

// ── Helpers ───────────────────────────────────────────────────────────────────

function lintSource(source: string): LintWarning[] {
  return lint(parse(source));
}

function warningCodes(source: string) {
  return lintSource(source).map((w) => w.code);
}

// ── The examples ──────────────────────────────────────────────────────────────

it('has nothing to say about the canonical examples', () => {
  for (const example of BPMN_EXAMPLES) {
    expect(lintSource(example.source).map((w) => w.message), example.name).toEqual([]);
  }
});

it('accepts a pool without lanes, with or without its process', () => {
  expect(warningCodes(`process-map
pool shop "Shop" {
  start s1 "Order received"
  task t1 "Pack"
  end e1 "Sent"
  s1 --> t1 --> e1
}
pool customer "Customer"
customer ~~> s1`)).toEqual([]);
});

// ── GATEWAY_SINGLE_OUTFLOW ────────────────────────────────────────────────────

describe('lint rule: GATEWAY_SINGLE_OUTFLOW', () => {
  const GW_ZERO_OUTFLOWS = `process-map
start s1 "Start"
xor g1 "Decision?"
end e1 "End"
s1 --> g1`;

  const GW_ONE_OUTFLOW = `process-map
start s1 "Start"
xor g1 "Decision?"
end e1 "End"
s1 --> g1
g1 --> e1`;

  const GW_TWO_OUTFLOWS = `process-map
start s1 "Start"
xor g1 "Approved?"
task t1 "Process"
end e1 "End"
end e2 "Rejected"
s1 --> g1
g1 --> t1: "yes"
g1 --> e2: "no"
t1 --> e1`;

  const MULTIPLE_GW_MIXED = `process-map
start s1 "Start"
xor g1 "Gate A"
or g2 "Gate B"
end e1 "End"
s1 --> g1
g1 --> g2: "yes"
g1 --> e1: "no"
g2 --> e1`;

  it('emits GATEWAY_SINGLE_OUTFLOW when gateway has zero outgoing flows', () => {
    expect(warningCodes(GW_ZERO_OUTFLOWS)).toContain('GATEWAY_SINGLE_OUTFLOW');
  });

  it('emits GATEWAY_SINGLE_OUTFLOW when gateway has exactly one outgoing flow', () => {
    expect(warningCodes(GW_ONE_OUTFLOW)).toContain('GATEWAY_SINGLE_OUTFLOW');
  });

  it('warning message mentions the gateway label', () => {
    const warnings = lintSource(GW_ONE_OUTFLOW);
    const w = warnings.find((w) => w.code === 'GATEWAY_SINGLE_OUTFLOW');
    expect(w?.message).toContain('Decision?');
  });

  it('warning nodeId matches the gateway id', () => {
    const warnings = lintSource(GW_ONE_OUTFLOW);
    const w = warnings.find((w) => w.code === 'GATEWAY_SINGLE_OUTFLOW');
    expect(w?.nodeId).toBe('g1');
  });

  it('warning carries the source line of the single-outflow gateway', () => {
    const warnings = lintSource(GW_ONE_OUTFLOW);
    const w = warnings.find((w) => w.code === 'GATEWAY_SINGLE_OUTFLOW');
    expect(w?.sourceLine).toBe(3);
  });

  it('no GATEWAY_SINGLE_OUTFLOW for a gateway that joins several paths into one', () => {
    for (const gateway of ['xor', 'and', 'or']) {
      expect(warningCodes(`process-map
start s1
${gateway} split "Split"
task t1 "A"
task t2 "B"
${gateway} join "Join"
end e1
s1 --> split
split --> t1 --> join
split --> t2 --> join
join --> e1`)).toEqual([]);
    }
  });

  it('counts sequence flows only', () => {
    expect(warningCodes(`process-map
start s1
xor g1 "Which?"
task t1
end e1
note n1 "Ask finance"
s1 --> g1 --> t1 --> e1
g1 --- n1`)).toEqual(['GATEWAY_SINGLE_OUTFLOW']);
  });

  it('no GATEWAY_SINGLE_OUTFLOW when gateway has 2 outgoing flows', () => {
    expect(warningCodes(GW_TWO_OUTFLOWS)).not.toContain('GATEWAY_SINGLE_OUTFLOW');
  });

  it('only the single-outflow gateway triggers the warning when there are two gateways and one branches correctly', () => {
    const warnings = lintSource(MULTIPLE_GW_MIXED);
    const gwWarnings = warnings.filter((w) => w.code === 'GATEWAY_SINGLE_OUTFLOW');
    // g1 has 2 outflows (correct), g2 has 1 outflow (warning)
    expect(gwWarnings).toHaveLength(1);
    expect(gwWarnings[0].nodeId).toBe('g2');
  });

  it('no GATEWAY_SINGLE_OUTFLOW when the diagram has no gateways', () => {
    const src = `process-map
start s1 "Start"
task t1 "Task"
end e1 "End"
s1 --> t1
t1 --> e1`;
    expect(warningCodes(src)).not.toContain('GATEWAY_SINGLE_OUTFLOW');
  });
});

// ── NO_START_EVENT ────────────────────────────────────────────────────────────

describe('lint rule: NO_START_EVENT', () => {
  const TASKS_NO_START = `process-map
task t1 "Review"
task t2 "Approve"
end e1 "Done"
t1 --> t2
t2 --> e1`;

  const GATEWAY_NO_START = `process-map
xor g1 "Gate"
task t1 "Path A"
end e1 "Done"
g1 --> t1
t1 --> e1`;

  const TASKS_WITH_START = `process-map
start s1 "Begin"
task t1 "Review"
end e1 "Done"
s1 --> t1
t1 --> e1`;

  const ONLY_EVENTS = `process-map
start s1 "Start"
end e1 "End"
s1 --> e1`;

  it('emits NO_START_EVENT when diagram has tasks but no start node', () => {
    expect(warningCodes(TASKS_NO_START)).toContain('NO_START_EVENT');
  });

  it('emits NO_START_EVENT when diagram has gateways but no start node', () => {
    expect(warningCodes(GATEWAY_NO_START)).toContain('NO_START_EVENT');
  });

  it('no NO_START_EVENT when a start node is present', () => {
    expect(warningCodes(TASKS_WITH_START)).not.toContain('NO_START_EVENT');
  });

  it('no NO_START_EVENT for a diagram with only event nodes (no tasks or gateways)', () => {
    expect(warningCodes(ONLY_EVENTS)).not.toContain('NO_START_EVENT');
  });

  it('NO_START_EVENT has a descriptive message with syntax example', () => {
    const warnings = lintSource(TASKS_NO_START);
    const w = warnings.find((w) => w.code === 'NO_START_EVENT');
    expect(w?.message).toContain('start');
    expect(w?.message.length).toBeGreaterThan(20);
  });
});

// ── NO_END_EVENT ──────────────────────────────────────────────────────────────

describe('lint rule: NO_END_EVENT', () => {
  const TASKS_NO_END = `process-map
start s1 "Begin"
task t1 "Review"
task t2 "Approve"
s1 --> t1
t1 --> t2`;

  const TASKS_WITH_END = `process-map
start s1 "Begin"
task t1 "Review"
end e1 "Done"
s1 --> t1
t1 --> e1`;

  const ONLY_EVENTS = `process-map
start s1 "Start"
end e1 "End"
s1 --> e1`;

  it('emits NO_END_EVENT when diagram has tasks but no end node', () => {
    expect(warningCodes(TASKS_NO_END)).toContain('NO_END_EVENT');
  });

  it('no NO_END_EVENT when an end node is present', () => {
    expect(warningCodes(TASKS_WITH_END)).not.toContain('NO_END_EVENT');
  });

  it('no NO_END_EVENT for a diagram with only event nodes', () => {
    expect(warningCodes(ONLY_EVENTS)).not.toContain('NO_END_EVENT');
  });

  it('NO_END_EVENT message contains a syntax example', () => {
    const warnings = lintSource(TASKS_NO_END);
    const w = warnings.find((w) => w.code === 'NO_END_EVENT');
    expect(w?.message).toContain('end');
    expect(w?.message.length).toBeGreaterThan(20);
  });
});

// ── OUTCOME_NOT_USED, OUTCOME_NOT_NAMED ───────────────────────────────────────

describe('lint rules: the ends of a sub-process and the step after it', () => {
  const process = (ends: [string, string], after: string, split = 'xor g1 "Within the limit?"') => `process-map
start s1 "Order arrives"
subprocess credit "Check credit" {
  start c1
  ${split}
  end c2${ends[0]}
  end c3${ends[1]}
  c1 --> g1
  g1 --> c2: "yes"
  g1 --> c3: "no"
}
s1 --> credit
${after}`;
  const SAME = 'task t1 "Ship"\nend e1 "Shipped"\ncredit --> t1 --> e1';
  const ASKED = 'xor g2 "Approved?"\nend e1 "Shipped"\nend e2 "Declined"\ncredit --> g2\ng2 --> e1: "yes"\ng2 --> e2: "no"';
  const NAMED: [string, string] = [' "Approved"', ' "Refused"'];
  const outcomes = (source: string) => lintSource(source).filter(({ code }) => code.startsWith('OUTCOME'));

  it('reports two different ends that the next step does not tell apart', () => {
    const [warning, ...others] = outcomes(process(NAMED, SAME));
    expect(others).toEqual([]);
    expect(warning).toMatchObject({ code: 'OUTCOME_NOT_USED', nodeId: 'credit', sourceLine: 3 });
    expect(warning.message).toContain('"Approved" or "Refused"');
  });

  it('is content when a decision follows, at once or after a step', () => {
    expect(outcomes(process(NAMED, ASKED))).toEqual([]);
    expect(outcomes(process(NAMED, ASKED.replace('credit --> g2', 'task t1 "Write it down"\ncredit --> t1 --> g2')))).toEqual([]);
  });

  it('reports a decision after ends of which only some have a name', () => {
    const [warning] = outcomes(process([' "Approved"', ''], ASKED));
    expect(warning).toMatchObject({ code: 'OUTCOME_NOT_NAMED', nodeId: 'credit' });
    expect(warning.message).toContain('"Approved?"');
  });

  it('takes ends with one name, or none, as one outcome', () => {
    for (const after of [SAME, ASKED]) {
      expect(outcomes(process([' "Done"', ' "Done"'], after))).toEqual([]);
      expect(outcomes(process(['', ''], after))).toEqual([]);
    }
  });

  it('knows that parallel paths reach both of their ends', () => {
    expect(outcomes(process([' "Invoice sent"', ' "Parcel sent"'], SAME, 'and g1'))).toEqual([]);
  });

  it('leaves out an end that something else catches', () => {
    const source = process(NAMED, `${SAME}\nboundary:error b1 "Refused" on credit\nend e2 "Declined"\nb1 --> e2`);
    expect(outcomes(source.replace('end c3', 'end:error c3'))).toEqual([]);
  });

  it('survives a loop after the sub-process', () => {
    const loop = 'xor j1\ntask t1 "Wait"\ncredit --> j1 --> t1 --> j1';
    expect(outcomes(process(NAMED, loop)).map(({ code }) => code)).toEqual(['OUTCOME_NOT_USED']);
  });
});

// ── Multiple warnings ─────────────────────────────────────────────────────────

describe('lint — multiple simultaneous warnings', () => {
  it('returns warnings from multiple rules for a diagram that violates several rules', () => {
    // Violates: NO_START_EVENT, NO_END_EVENT, GATEWAY_SINGLE_OUTFLOW
    const source = `process-map
xor g1 "Approve?"
task t1 "Process"
g1 --> t1: "yes"`;
    const codes = warningCodes(source);
    expect(codes).toContain('NO_START_EVENT');
    expect(codes).toContain('NO_END_EVENT');
    expect(codes).toContain('GATEWAY_SINGLE_OUTFLOW');
  });

  it('returns an empty array for a clean well-formed diagram', () => {
    const source = `process-map
start s1 "Request Raised"
task t1 "Review"
xor g1 "Approved?"
task t2 "Process Order"
end e1 "Done"
end e2 "Rejected"
s1 --> t1
t1 --> g1
g1 --> t2: "yes"
g1 --> e2: "no"
t2 --> e1`;
    expect(lintSource(source)).toHaveLength(0);
  });
});

// ── Robustness ────────────────────────────────────────────────────────────────

describe('lint — robustness', () => {
  it('returns an empty array for an empty source (no nodes)', () => {
    // parse('') returns an empty db — lint should return []
    const db = parse('process-map');
    expect(lint(db)).toHaveLength(0);
  });

  it('lint() never throws — even with an empty db', () => {
    const db = parse('process-map');
    expect(() => lint(db)).not.toThrow();
  });
});
