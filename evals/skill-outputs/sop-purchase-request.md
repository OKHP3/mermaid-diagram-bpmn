# Standard Operating Procedure: Purchase Order Approval

| Field | Value |
| --- | --- |
| Document ID | ORG-SOP-proc-purchase-approval-v0.1 |
| Version | 0.1 (draft) |
| Process record status | validated |
| Process Owner | Finance Manager |
| Department | Finance |
| Process ID | proc-purchase-approval |
| Effective date | Not recorded |
| Review date | Not recorded |
| Approved by | Not yet approved |

## 1. Purpose
The organisation needs to prevent unauthorised spending while enabling timely procurement

## 2. Scope
- **Trigger:** Staff member submits a purchase request requiring approval before payment
- **Inputs:** Purchase Request Form, Vendor Quote
- **Outputs:** Approved Purchase Order, Rejection Notice
- **Criteria:** Purchase Order issued to vendor or rejection notice sent to requester

## 3. Definitions
| Term | Meaning |
| --- | --- |
| Requester | Role (role-requester) |
| Finance Manager | Role (role-finance-manager) |
| Procurement Officer | Role (role-procurement) |
| Director | Role (role-director) |
| ERP Portal | System, processor |
| Email | System, notification |

## 4. Responsibilities (RACI Summary)
| Activity | Requester | Finance Manager | Procurement Officer | Director |
| --- | --- | --- | --- | --- |
| Submit purchase request form with vendor quote attached | **R** | **A** | - | - |
| Review purchase request for completeness and policy compliance | - | **R**/**A** | C | - |
| Approve or reject the purchase request | I | **R**/**A** | - | C |
| Approve or reject a purchase request over $10,000 | I | **A** | - | **R** |
| Issue approved purchase order to vendor | I | **A** | **R** | - |
| Notify requester of approval or rejection outcome | I | **R**/**A** | - | - |

## 5. Procedure
### Step 1: Submit purchase request form with vendor quote attached
- **Step ID:** act-001
- **Actor:** Requester
- **Input:** Purchase Request Form, Vendor Quote
- **Output:** Submitted Request
- **System:** ERP Portal

### Step 2: Review purchase request for completeness and policy compliance
- **Step ID:** act-002
- **Actor:** Finance Manager
- **Input:** Submitted Request
- **Output:** Reviewed Request
- **System:** ERP Portal

**Decision (gw-001):** Is the purchase amount within Finance Manager approval limit?
- If "Within limit": go to Step 3 (Approve or reject the purchase request)
- If "Exceeds limit": go to Step 4 (Approve or reject a purchase request over $10,000)

**Exception (exc-001):** Purchase request submitted without a current vendor quote
- **Do:** Return request to requester with instruction to obtain a vendor quote dated within 30 days
- **Who handles it:** see section 6

**Exception (exc-002):** Purchase amount exceeds $10,000
- **Do:** Escalate request to Director queue in ERP Portal; Director approves or rejects within 2 business days
- **Who handles it:** see section 6

**Exception (exc-003):** The Finance Manager submitted a request of $10,000 or less, or the Director submitted one over $10,000
- **Do:** Do not follow the usual route. The Director decides on the Finance Manager's own request, and the Board of Directors on the Director's own. If approved, continue with issuing the order; if rejected, with notifying the requester
- **Who handles it:** see section 6

### Step 3: Approve or reject the purchase request
- **Step ID:** act-003
- **Only when:** "Is the purchase amount within Finance Manager approval limit?" is "Within limit"
- **Actor:** Finance Manager
- **Input:** Reviewed Request
- **Output:** Approval Decision
- **System:** ERP Portal

**Decision (gw-002):** Does the Finance Manager approve the purchase request?
- If "Approved": go to Step 5 (Issue approved purchase order to vendor)
- If "Rejected": go to Step 6 (Notify requester of approval or rejection outcome)

### Step 4: Approve or reject a purchase request over $10,000
- **Step ID:** act-006
- **Only when:** "Is the purchase amount within Finance Manager approval limit?" is "Exceeds limit"
- **Actor:** Director
- **Input:** Reviewed Request
- **Output:** Approval Decision
- **System:** ERP Portal

**Decision (gw-003):** Does the Director approve the purchase request?
- If "Approved": go to Step 5 (Issue approved purchase order to vendor)
- If "Rejected": go to Step 6 (Notify requester of approval or rejection outcome)

### Step 5: Issue approved purchase order to vendor
- **Step ID:** act-004
- **Actor:** Procurement Officer
- **Input:** Approved Purchase Order
- **Output:** Issued PO
- **System:** ERP Portal, Email

**After this step:** go to Step 6 (Notify requester of approval or rejection outcome)

### Step 6: Notify requester of approval or rejection outcome
- **Step ID:** act-005
- **Actor:** Finance Manager
- **Input:** Approval Decision
- **Output:** Requester Notification
- **System:** Email

## 6. Exception Handling
| Exception ID | Trigger | Handling | Escalation | Owner |
| --- | --- | --- | --- | --- |
| exc-001 | Purchase request submitted without a current vendor quote | Return request to requester with instruction to obtain a vendor quote dated within 30 days | None; requester must resubmit | Finance Manager |
| exc-002 | Purchase amount exceeds $10,000 | Escalate request to Director queue in ERP Portal; Director approves or rejects within 2 business days | None; the Director's decision is final | Director |
| exc-003 | The Finance Manager submitted a request of $10,000 or less, or the Director submitted one over $10,000 | Do not follow the usual route. The Director decides on the Finance Manager's own request, and the Board of Directors on the Director's own. If approved, continue with issuing the order; if rejected, with notifying the requester | Board of Directors | Finance Manager |

## 7. Business Rules
- **rule-001**: Purchases of $10,000 or less may be approved by Finance Manager without Director sign-off _(source: policy)_
- **rule-002**: Purchases over $10,000 require Director approval, except when the Director is the requester (exc-003) _(source: policy)_

## 8. Related Documents
Kept with this procedure in the same folder, where they exist: `pir.yaml`, `pns.yaml`, `bpmn-beta.mmd`, `raci.md`, `sipoc.md`.

## 9. Revision History
Versions of the process record that this procedure was written from:

| Version | Date | Author | Summary |
| --- | --- | --- | --- |
| 1.0 | 2026-05-10 | Business Analyst | Initial validated version following elicitation and SME review |

