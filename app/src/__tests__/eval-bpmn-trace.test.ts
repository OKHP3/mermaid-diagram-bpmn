/** The traceability eval must not pass on a diagram that does not parse. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JavaScript used by scripts/run-eval-suite.mjs
import { checkBpmnTraceability } from '../../../scripts/src/check-bpmn-trace.mjs';

const d = (...lines: string[]) => ['process-map', ...lines].join('\n');

describe('bpmn-traceability eval check', () => {
  it.each([
    'start:message s', 'intermediate:timer i', 'throw:signal t', 'end:error e', 'task:user a',
    'subprocess p', 'call c', 'xor x', 'and n', 'or o', 'event-gateway g', 'complex k',
  ])('requires a trace comment on %s', (declaration) => {
    expect(checkBpmnTraceability(d(declaration)).valid).toBe(false);
    expect(checkBpmnTraceability(d('%% pns:act-001', declaration)).valid).toBe(true);
  });

  it('requires one on a boundary event and on the contents of a sub-process', () => {
    const { errors } = checkBpmnTraceability(d('%% pns:a', 'subprocess p {', 'task inner', '}', 'boundary:timer b on p'));
    expect(errors).toHaveLength(2);
  });

  it('exempts data, stores, notes and containers', () => {
    expect(checkBpmnTraceability(d('pool p "P" {', '}', 'group g {', '}', 'data x', 'store y', 'note z "N"')).valid).toBe(true);
  });

  it.each([d('# pns:act-001', 'task a'), 'task a', d('taks a')])('throws on a diagram that does not parse: %j', (source) => {
    expect(() => checkBpmnTraceability(source)).toThrow('does not parse');
  });
});
