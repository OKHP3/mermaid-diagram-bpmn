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

export interface BpmnExample {
  id: string;
  name: string;
  description: string;
  source: string;
}

export const BPMN_EXAMPLES: BpmnExample[] = [
  {
    id: '01-linear',
    name: 'Linear process',
    description: 'A single user task between a start event and an end event.',
    source: example01,
  },
  {
    id: '02-gateway',
    name: 'Gateway decision',
    description: 'Exclusive gateway branching an approval flow into two outcomes.',
    source: example02,
  },
  {
    id: '03-pool-lane',
    name: 'Pool & lanes',
    description: 'A buyer sends an approved purchase order to a supplier as a message flow.',
    source: example03,
  },
  {
    id: '04-multi-event',
    name: 'Multi-event order',
    description: 'Order fulfillment with validation, inventory check, and multiple end events.',
    source: example04,
  },
  {
    id: '05-parallel',
    name: 'Parallel split',
    description: 'AND gateway splitting work across two parallel service tasks, then joining.',
    source: example05,
  },
  {
    id: '07-employee-onboarding',
    name: 'Employee onboarding',
    description: 'HR, IT, and a hiring manager route a new hire through a failed check or parallel setup.',
    source: example07,
  },
  {
    id: '06-vendor-collaboration',
    name: 'Vendor collaboration',
    description: 'Procurement and vendor operations exchange a purchase order and route acceptance or rejection.',
    source: example06,
  },
  {
    id: '09-quote-to-order',
    name: 'Quote to order',
    description: 'Sales, management, and finance collaborate from customer inquiry through accepted or declined quote.',
    source: example09,
  },
  {
    id: '10-support-ticket-triage',
    name: 'Support ticket triage',
    description: 'A support team prioritizes a ticket, handles escalation in parallel, and confirms resolution.',
    source: example10,
  },
  {
    id: '08-purchase-order-approval',
    name: 'Purchase order approval',
    description: 'One pool with three lanes routes a purchase order to approval or rejection.',
    source: example08,
  },
  {
    id: '11-insurance-claim',
    name: 'Insurance claim',
    description: 'Three participants, a timer on a task, an expanded sub-process, a call activity, a data object and a note.',
    source: example11,
  },
  {
    id: '12-payment-retry',
    name: 'Payment with retry',
    description: 'An error that interrupts a task, a timer that does not, and a loop back to try again.',
    source: example12,
  },
  {
    id: '13-event-based-gateway',
    name: 'Event-based gateway',
    description: 'A reply, a timeout or a cancellation: whichever happens first decides the path.',
    source: example13,
  },
  {
    id: '14-refund-agent',
    name: 'Refund with an AI agent',
    description: 'An AI agent and a team lead in one process: skills as calls, a repeated check, a loop and an undo step.',
    source: example14,
  },
  {
    id: '15-order-to-cash',
    name: 'Order to cash, level by level',
    description: 'Five stages that open into workflows with lanes, and one task that opens down to the system calls. Pick a page under Show.',
    source: example15,
  },
  {
    id: '16-chocolate-chip-cookies',
    name: 'Chocolate chip cookies, level by level',
    description: 'Buy, bake, share and eat. Each of the four phases opens three more times, down to single actions. Steps with a link come from a published recipe.',
    source: example16,
  },
];

export const DEFAULT_EXAMPLE_ID = '02-gateway';
