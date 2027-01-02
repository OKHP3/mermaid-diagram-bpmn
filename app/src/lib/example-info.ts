/**
 * What the workbench examples are called, without their text. The build reads this
 * in Node, where the `?raw` imports of bpmn-examples.ts don't work.
 */
export interface ExampleInfo {
  id: string;
  name: string;
  description: string;
}

export const EXAMPLE_INFO = [
  {
    id: '01-linear',
    name: 'Linear process',
    description: 'A single user task between a start event and an end event.',
  },
  {
    id: '02-gateway',
    name: 'Gateway decision',
    description: 'Exclusive gateway branching an approval flow into two outcomes.',
  },
  {
    id: '03-pool-lane',
    name: 'Pool & lanes',
    description: 'A buyer sends an approved purchase order to a supplier as a message flow.',
  },
  {
    id: '04-multi-event',
    name: 'Multi-event order',
    description: 'Order fulfillment with validation, inventory check, and multiple end events.',
  },
  {
    id: '05-parallel',
    name: 'Parallel split',
    description: 'AND gateway splitting work across two parallel service tasks, then joining.',
  },
  {
    id: '07-employee-onboarding',
    name: 'Employee onboarding',
    description: 'HR, IT, and a hiring manager route a new hire through a failed check or parallel setup.',
  },
  {
    id: '06-vendor-collaboration',
    name: 'Vendor collaboration',
    description: 'Procurement and vendor operations exchange a purchase order and route acceptance or rejection.',
  },
  {
    id: '09-quote-to-order',
    name: 'Quote to order',
    description: 'Sales, management, and finance collaborate from customer inquiry through accepted or declined quote.',
  },
  {
    id: '10-support-ticket-triage',
    name: 'Support ticket triage',
    description: 'A support team prioritizes a ticket, handles escalation in parallel, and confirms resolution.',
  },
  {
    id: '08-purchase-order-approval',
    name: 'Purchase order approval',
    description: 'One pool with three lanes routes a purchase order to approval or rejection.',
  },
  {
    id: '11-insurance-claim',
    name: 'Insurance claim',
    description: 'Three participants, a timer on a task, an expanded sub-process, a call activity, a data object and a note.',
  },
  {
    id: '12-payment-retry',
    name: 'Payment with retry',
    description: 'An error that interrupts a task, a timer that does not, and a loop back to try again.',
  },
  {
    id: '13-event-based-gateway',
    name: 'Event-based gateway',
    description: 'A reply, a timeout or a cancellation: whichever happens first decides the path.',
  },
  {
    id: '14-refund-agent',
    name: 'Refund with an AI agent',
    description: 'An AI agent and a team lead in one process: skills as calls, a repeated check, a loop and an undo step.',
  },
  {
    id: '15-order-to-cash',
    name: 'Order to cash, level by level',
    description: 'Five stages that open into workflows with lanes, and one task that opens down to the system calls. Pick a page under Show.',
  },
  {
    id: '16-chocolate-chip-cookies',
    name: 'Chocolate chip cookies, level by level',
    description: 'Buy, bake, share and eat. Each of the four phases opens three more times, down to single actions. Steps with a link come from a published recipe.',
  },
] as const satisfies readonly ExampleInfo[];

export type ExampleId = (typeof EXAMPLE_INFO)[number]['id'];

/** The last part of an example's own address, /examples/<slug>. The number in the id is only for sorting. */
export const exampleSlug = (id: string) => id.replace(/^\d+-/, '');
