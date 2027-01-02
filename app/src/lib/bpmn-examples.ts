import example01 from '../../examples/01-linear-process.mmd?raw';
import example02 from '../../examples/02-gateway-decision.mmd?raw';
import example03 from '../../examples/03-pool-lane-collaboration.mmd?raw';
import example04 from '../../examples/04-multi-event.mmd?raw';
import example05 from '../../examples/05-parallel-split.mmd?raw';
import example07 from '../../examples/07-employee-onboarding.mmd?raw';
import example09 from '../../examples/09-quote-to-order.mmd?raw';
import example10 from '../../examples/10-support-ticket-triage.mmd?raw';
import example06 from '../../examples/06-cross-pool-collaboration.mmd?raw';
import example08 from '../../examples/08-purchase-order-approval.mmd?raw';
import example11 from '../../examples/11-insurance-claim.mmd?raw';
import example12 from '../../examples/12-payment-retry.mmd?raw';
import example13 from '../../examples/13-event-based-gateway.mmd?raw';
import example14 from '../../examples/14-refund-agent.mmd?raw';
import example15 from '../../examples/15-order-to-cash.mmd?raw';
import example16 from '../../examples/16-chocolate-chip-cookies.mmd?raw';
import { EXAMPLE_INFO } from './example-info';
import type { ExampleId, ExampleInfo } from './example-info';

export interface BpmnExample extends ExampleInfo {
  source: string;
}

const SOURCES: Record<ExampleId, string> = {
  '01-linear': example01,
  '02-gateway': example02,
  '03-pool-lane': example03,
  '04-multi-event': example04,
  '05-parallel': example05,
  '07-employee-onboarding': example07,
  '06-vendor-collaboration': example06,
  '09-quote-to-order': example09,
  '10-support-ticket-triage': example10,
  '08-purchase-order-approval': example08,
  '11-insurance-claim': example11,
  '12-payment-retry': example12,
  '13-event-based-gateway': example13,
  '14-refund-agent': example14,
  '15-order-to-cash': example15,
  '16-chocolate-chip-cookies': example16,
};

/** The names and descriptions are in example-info.ts. */
export const BPMN_EXAMPLES: BpmnExample[] = EXAMPLE_INFO.map(info => ({ ...info, source: SOURCES[info.id] }));

export const DEFAULT_EXAMPLE_ID = '02-gateway';
