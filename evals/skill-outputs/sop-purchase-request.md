# Standard Operating Procedure: Purchase Order Approval

| Field | Value |
| --- | --- |
| Document ID | SOP-proc-purchase-approval-v1.0 |
| Version | 1.0 |
| Status | validated |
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
| Issue approved purchase order to vendor | I | **A** | **R** | - |
| Notify requester of approval or rejection outcome | I | **R**/**A** | - | - |

## 5. Procedure
### Step 1: Submit purchase request form with vendor quote attached
- **Actor:** Requester
- **Input:** Purchase Request Form, Vendor Quote
- **Output:** Submitted Request
- **System:** ERP Portal

### Step 2: Review purchase request for completeness and policy compliance
- **Actor:** Finance Manager
- **Input:** Submitted Request
- **Output:** Reviewed Request
- **System:** ERP Portal

**Exception (exc-001):** Purchase request submitted without a current vendor quote

### Step 3: Approve or reject the purchase request
- **Actor:** Finance Manager
- **Input:** Reviewed Request
- **Output:** Approval Decision
- **System:** ERP Portal

**Decision (gw-001):** Is the purchase amount within Finance Manager approval limit?
- If "Within limit": go to Step 4 (Issue approved purchase order to vendor)
- If "Exceeds limit": go to Step 5 (Notify requester of approval or rejection outcome)

**Exception (exc-002):** Purchase amount exceeds $10,000

### Step 4: Issue approved purchase order to vendor
- **Only when:** "Is the purchase amount within Finance Manager approval limit?" is "Within limit"
- **Actor:** Procurement Officer
- **Input:** Approved Purchase Order
- **Output:** Issued PO
- **System:** ERP Portal, Email

**After this step:** go to Step 5 (Notify requester of approval or rejection outcome)

### Step 5: Notify requester of approval or rejection outcome
- **Actor:** Finance Manager
- **Input:** Approval Decision
- **Output:** Requester Notification
- **System:** Email

## 6. Exception Handling
| Exception ID | Trigger | Handling | Escalation | Owner |
| --- | --- | --- | --- | --- |
| exc-001 | Purchase request submitted without a current vendor quote | Return request to requester with instruction to obtain a vendor quote dated within 30 days | None; requester must resubmit | Finance Manager |
| exc-002 | Purchase amount exceeds $10,000 | Escalate request to Director queue in ERP Portal; Director approves or rejects within 2 business days | Board approval for purchases over $100,000 | Director |

## 7. Business Rules
- **rule-001**: Purchases under $1,000 may be approved by Finance Manager without Director sign-off _(source: policy)_
- **rule-002**: Purchases over $10,000 require Director approval _(source: policy)_

## 8. Related Documents
Kept with this procedure in the same folder, where they exist: `pir.yaml`, `pns.yaml`, `bpmn-beta.mmd`, `raci.md`, `sipoc.md`.

## 9. Revision History
| Version | Date | Author | Summary |
| --- | --- | --- | --- |
| 1.0 | 2026-05-10 | Business Analyst | Initial validated version following elicitation and SME review |

