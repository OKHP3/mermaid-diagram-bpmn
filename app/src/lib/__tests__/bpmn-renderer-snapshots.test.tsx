/**
 * bpmn-renderer-snapshots.test.tsx
 *
 * SVG snapshot tests for BpmnRenderer (TD-005).
 *
 * These tests render corpus fixtures through BpmnRenderer and snapshot the full
 * SVG output. Any change to shape geometry, CSS classes, node rendering, or flow
 * rendering will fail the snapshot — making regressions visible before they ship.
 *
 * When an intentional change is made to the renderer:
 *   1. Run: pnpm --filter @workspace/mermaid-diagram-bpmn run test -- --update-snapshots
 *   2. Review the diff to confirm only expected elements changed.
 *   3. Commit the updated snapshot.
 *
 * @vitest-environment happy-dom
 */

import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { BpmnRenderer } from '../bpmn-renderer';
import { EVENT_TRIGGERS, TASK_TYPES } from '../bpmn-parser';

const __dirname = dirname(fileURLToPath(import.meta.url));

vi.mock('wouter', () => ({
  useLocation: () => ['/', vi.fn()],
}));

function fixture(name: string): string {
  return readFileSync(resolve(__dirname, '../../../examples', name), 'utf-8');
}

// Helper: render BpmnRenderer and return the SVG element's outer HTML.
// We snapshot outerHTML rather than container.innerHTML so that the SVG
// element's own attributes (viewBox, role, aria-labelledby) are included.
function renderSvg(source: string): string {
  const { container } = render(<BpmnRenderer source={source} />);
  const svg = container.querySelector('svg');
  if (!svg) throw new Error('BpmnRenderer produced no <svg> element');
  return svg.outerHTML;
}

// ---------------------------------------------------------------------------
// Snapshot: 01-linear-process.mmd — flat diagram, user task
// ---------------------------------------------------------------------------
describe('BpmnRenderer snapshots', () => {
  it('01-linear-process: SVG matches snapshot', () => {
    const svg = renderSvg(fixture('01-linear-process.mmd'));
    expect(svg).toMatchSnapshot();
  });

  it('08-purchase-order-approval: SVG matches snapshot (pool/lane)', () => {
    const svg = renderSvg(fixture('08-purchase-order-approval.mmd'));
    expect(svg).toMatchSnapshot();
  });

  it('02-gateway-decision: SVG matches snapshot (gateway shapes)', () => {
    const svg = renderSvg(fixture('02-gateway-decision.mmd'));
    expect(svg).toMatchSnapshot();
  });

  it('04-multi-event: SVG matches snapshot (multiple events)', () => {
    const svg = renderSvg(fixture('04-multi-event.mmd'));
    expect(svg).toMatchSnapshot();
  });

  it('05-parallel-split: SVG matches snapshot (parallel flows)', () => {
    const svg = renderSvg(fixture('05-parallel-split.mmd'));
    expect(svg).toMatchSnapshot();
  });

  it('11-insurance-claim: SVG matches snapshot (sub-process, boundary event, data, black-box pool)', () => {
    expect(renderSvg(fixture('11-insurance-claim.mmd'))).toMatchSnapshot();
  });

  it('every event trigger and task type: SVG matches snapshot', () => {
    const events = Object.entries(EVENT_TRIGGERS).flatMap(([trigger, positions]) => positions
      .filter(position => position !== 'boundary')
      .map(position => `${position}:${trigger} ${position}_${trigger.replace('-', '_')} "${trigger}"`));
    const tasks = TASK_TYPES.map(type => `task:${type} ${type}_task "${type}"`);
    expect(renderSvg(['process-map', ...events, ...tasks].join('\n'))).toMatchSnapshot();
  });

  it('intermediate event: SVG matches snapshot', () => {
    const svg = renderSvg(`process-map
start s1 "Start"
intermediate wait1 "Waiting"
end e1 "Done"
s1 --> wait1
wait1 --> e1`);
    expect(svg).toMatchSnapshot();
  });

  it('collapsed subprocess: SVG matches snapshot', () => {
    const svg = renderSvg(`process-map
start s1 "Start"
subprocess review "Review subprocess"
end e1 "Done"
s1 --> review
review --> e1`);
    expect(svg).toMatchSnapshot();
  });

  it('annotation note: SVG matches snapshot', () => {
    const svg = renderSvg(`process-map
start s1 "Start"
task t1 "Review request"
note n1 "See SLA policy"
end e1 "Done"
s1 --> t1
t1 --> e1
t1 --- n1`);
    expect(svg).toMatchSnapshot();
  });
});

// ---------------------------------------------------------------------------
// Structural assertions: key CSS classes must always be present
// (These complement the snapshots — if a class is renamed the snapshot fails,
// but these give a clearer error message about what specifically broke.)
// ---------------------------------------------------------------------------
describe('BpmnRenderer structural class presence', () => {
  it('flat diagram has expected CSS classes', () => {
    const { container } = render(<BpmnRenderer source={fixture('01-linear-process.mmd')} />);
    expect(container.querySelector('.bpmn-event')).not.toBeNull();
    expect(container.querySelector('.bpmn-event-end')).not.toBeNull();
    expect(container.querySelector('.bpmn-task')).not.toBeNull();
    expect(container.querySelector('.bpmn-flow-sequence')).not.toBeNull();
    expect(container.querySelector('.bpmn-marker')).not.toBeNull();
  });

  it('pool/lane diagram has expected CSS classes', () => {
    const { container } = render(<BpmnRenderer source={fixture('08-purchase-order-approval.mmd')} />);
    expect(container.querySelector('.bpmn-pool')).not.toBeNull();
    expect(container.querySelector('.bpmn-pool-header')).not.toBeNull();
    expect(container.querySelector('.bpmn-lane')).not.toBeNull();
    expect(container.querySelector('.bpmn-gateway')).not.toBeNull();
    expect(container.querySelector('.bpmn-flow-conditional')).not.toBeNull();
  });

  it('annotation diagram has expected CSS classes', () => {
    const { container } = render(<BpmnRenderer source={`process-map
note n1 "See SLA policy"`} />);
    expect(container.querySelector('.bpmn-annotation')).not.toBeNull();
  });
});
