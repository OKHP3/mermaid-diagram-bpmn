---
name: purchase-order-approval
description: "Follow the Purchase Order Approval process step by step, for one role at a time. Use when: Staff member submits a purchase request requiring approval before payment. For: Requester, Finance Manager, Director, Procurement Officer."
metadata:
  process-id: "proc-purchase-approval"
  process-record-version: "1.0"
  process-record-status: "validated"
---

# Purchase Order Approval

The organisation needs to prevent unauthorised spending while enabling timely procurement.

- **Starts when:** Staff member submits a purchase request requiring approval before payment.
- **Finished when:** Purchase Order issued to vendor or rejection notice sent to requester.

## How to work

1. Find out which role you are helping and which step they are at. Ask if you can't tell.
2. Do only the steps of that role, and the exceptions it handles. For a step that belongs to another role, prepare what they need and hand it over.
3. A decision belongs to the role named beside it. Show the facts and the rule that applies, and let that person decide.
4. Before anything that approves, pays, sends, submits or deletes, show exactly what will happen and get a yes to that from the person whose step it is. If the step belongs to an agent or a system, get the yes from the person you work for. Handing work to one of the roles below is not sending, unless that role is outside the organization, such as a customer or a supplier.
5. Where the steps don't cover the case, or an exception doesn't say whether the work goes on, stop and ask the process owner (Finance Manager). If that is who you are helping, say that the record has no answer. Don't fill the gap with what is usual elsewhere. You can still warn about a danger, if you say that the warning isn't from the record.
6. Go through every check of a step before you finish it. If one fails, or you can't tell, stop and ask.
7. When you finish a step, name it by its id and say what came out of it.
8. Take the steps in order, unless a line says where to go. After the last step, the process ends.

## Who does what

A decision or an exception is listed here only when it comes up at the step of another role.

- **Requester:** step 1
- **Finance Manager:** steps 2, 3, 6
- **Director:** step 4; exception `exc-002`
- **Procurement Officer:** step 5

## Steps

### 1. Submit purchase request form with vendor quote attached (`act-001`)

- **Who:** Requester
- **Accountable:** Finance Manager
- **Before you start:** Vendor quote dated within 30 days.
- **Needs:** Purchase Request Form, Vendor Quote
- **Produces:** Submitted Request
- **Where:** ERP Portal
- **Done when:** Request confirmation number issued.

### 2. Review purchase request for completeness and policy compliance (`act-002`)

- **Who:** Finance Manager
- **Consult:** Procurement Officer
- **Before you start:** Request received in ERP Portal queue.
- **Needs:** Submitted Request
- **Produces:** Reviewed Request
- **Where:** ERP Portal
- **Decide** (`gw-001`): Is the purchase amount within Finance Manager approval limit? Finance Manager decides. Basis: Purchase amount compared against \$10,000 threshold.
  - Within limit: go to step 3, Approve or reject the purchase request.
  - Exceeds limit: go to step 4, Approve or reject a purchase request over \$10,000.
- **Check** (`ctrl-002`): Requester cannot approve their own purchase request.
- **If** (`exc-001`): Purchase request submitted without a current vendor quote. Vendor quote is missing or expired. Return request to requester with instruction to obtain a vendor quote dated within 30 days. Handled by: Finance Manager. Escalation: None; requester must resubmit.
- **If** (`exc-002`): Purchase amount exceeds \$10,000. Purchase exceeds Finance Manager approval limit. Escalate request to Director queue in ERP Portal; Director approves or rejects within 2 business days. Handled by: Director. Escalation: None; the Director's decision is final.
- **If** (`exc-003`): The Finance Manager submitted a request of \$10,000 or less, or the Director submitted one over \$10,000. The person who would approve the request also submitted it. Do not follow the usual route. The Director decides on the Finance Manager's own request, and the Board of Directors on the Director's own. If approved, continue with issuing the order; if rejected, with notifying the requester. Handled by: Finance Manager. Escalation: Board of Directors.
- **Done when:** Compliance status recorded.

### 3. Approve or reject the purchase request (`act-003`)

- **Who:** Finance Manager
- **Only when:** "Is the purchase amount within Finance Manager approval limit?" is "Within limit"
- **Consult:** Director
- **Inform:** Requester
- **Before you start:** Review complete.
- **Needs:** Reviewed Request
- **Produces:** Approval Decision
- **Where:** ERP Portal
- **Decide** (`gw-002`): Does the Finance Manager approve the purchase request? Finance Manager decides. Basis: Policy compliance recorded in the review.
  - Approved: go to step 5, Issue approved purchase order to vendor.
  - Rejected: go to step 6, Notify requester of approval or rejection outcome.
- **Rule** (`rule-001`): Purchases of \$10,000 or less may be approved by Finance Manager without Director sign-off.
- **Check** (`ctrl-001`): Every purchase request needs a recorded approval before the PO is issued, by the Finance Manager up to \$10,000 and by the Director above that, except when that person is the requester (exc-003).
- **Check** (`ctrl-002`): Requester cannot approve their own purchase request.
- **Done when:** Decision recorded; PO generated if approved.

### 4. Approve or reject a purchase request over \$10,000 (`act-006`)

- **Who:** Director
- **Only when:** "Is the purchase amount within Finance Manager approval limit?" is "Exceeds limit"
- **Accountable:** Finance Manager
- **Inform:** Requester
- **Before you start:** Review complete; request in the Director queue.
- **Needs:** Reviewed Request
- **Produces:** Approval Decision
- **Where:** ERP Portal
- **Decide** (`gw-003`): Does the Director approve the purchase request? Director decides. Basis: Policy compliance recorded in the review.
  - Approved: go to step 5, Issue approved purchase order to vendor.
  - Rejected: go to step 6, Notify requester of approval or rejection outcome.
- **Rule** (`rule-002`): Purchases over \$10,000 require Director approval, except when the Director is the requester (exc-003).
- **Check** (`ctrl-001`): Every purchase request needs a recorded approval before the PO is issued, by the Finance Manager up to \$10,000 and by the Director above that, except when that person is the requester (exc-003).
- **Check** (`ctrl-002`): Requester cannot approve their own purchase request.
- **Done when:** Decision recorded within 2 business days; PO generated if approved.

### 5. Issue approved purchase order to vendor (`act-004`)

- **Who:** Procurement Officer
- **Accountable:** Finance Manager
- **Inform:** Requester
- **Before you start:** PO in Approved status.
- **Needs:** Approved Purchase Order
- **Produces:** Issued PO
- **Where:** ERP Portal, Email
- **Done when:** Vendor confirmation received.
- **Then:** go to step 6, Notify requester of approval or rejection outcome.

### 6. Notify requester of approval or rejection outcome (`act-005`)

- **Who:** Finance Manager
- **Inform:** Requester
- **Before you start:** Decision recorded.
- **Needs:** Approval Decision
- **Produces:** Requester Notification
- **Where:** Email
- **Done when:** Requester notified within 1 business day.

## For the whole process

- **Target** (`kpi-001`): PO Approval Cycle Time: 2 business days.
- **Target** (`kpi-002`): PO Rejection Rate: \< 5%.
- **Risk:** Budget overrun if approval controls are bypassed; vendor delay if SLA is breached.

## Where this comes from

This skill was written from `references/process-record.yaml`. When the process changes, write the skill again from the new record. Don't edit the steps here.
