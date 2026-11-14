# IC-2 slice: case ownership and permanent investigation notes

Follow-up: the legacy HTTP resolution description below is superseded by [safe case resolution](IC2_SAFE_CASE_RESOLUTION.md). The staff work queue is now implemented as described in [IC3 queue status](IC3_QUEUE_IMPLEMENTATION.md). This document preserves the original slice's evidence and remaining-work list at its implementation date.

Implemented 26 October 2026. Local fake-money PostgreSQL evidence only. Actual Chapa sandbox delivery remains **unverified**. This slice adds operational case history; no provider, bank, sportsbook or ELS connection was activated.

## What staff can do

On the existing `/staff/payments` page, look up a payment reference. Its review cards show case ID, status, assigned staff ID, version and action history. Authorized staff can append notes or change assignment. A correction is a new note linked to the original ID; both remain visible with their authors and timestamps. Closed cases show history and have no mutation forms.

| Role | View history | Append notes/corrections | Assign/unassign |
|---|---|---|---|
| support | Yes, account identity remains pseudonymous | Yes | No |
| finance | Yes | Yes | Yes |
| auditor | Yes | No | No |
| ordinary customer / simulation principal | No staff access | No | No |

Roles come from backend `ROVVA_PAYMENT_STAFF_ROLES`, never request bodies or profile metadata. Only configured support/finance staff are eligible assignees. Assignment does not grant access or change role. These remain coarse, cross-customer staff roles, not tenant or assigned-case-only authorization.

Example local backend configuration, replacing placeholders with actual authorized account IDs:

```dotenv
ROVVA_PAYMENT_STAFF_ROLES={"support-account-id":"support","finance-account-id":"finance","auditor-account-id":"auditor"}
```

The existing `/resolve` route retains its separate legacy operator gate. If an operator is explicitly assigned a support/auditor payment role, resolution is denied. Finance membership alone does not grant legacy resolution permission. No new resolution button, approval process, payout retry or money adjustment was added; the payment staff permission response exposes `resolve:false`. Legacy operators without a payment-role assignment retain their existing behavior. Replacing that legacy gate and adding approved resolution/reopen flows remains separate work.

## Backend contract

- `POST /api/operator/reconciliation/:caseId/notes`: body `{ "body": "finding and next action", "correctsActionId": null }`.
- `POST /api/operator/reconciliation/:caseId/assignment`: body `{ "assigneeId": "configured-staff-id-or-null", "expectedVersion": 0 }`.
- Both require the authenticated staff principal and an `Idempotency-Key` of 8–120 letters/digits/colon/underscore/hyphen. The actor ID is always taken from the principal, never the body.
- First success returns 201; identical same-actor/same-case/same-key replay returns 200 with the original action ID/version. Different normalized content with the same key returns 409.
- Assignment requires the version the staff member viewed. A stale version returns 409 instead of overwriting another investigator's changes. Note appends serialize and advance the case version without requiring the client to predict the next version.
- Invalid input/correction/assignee returns 400; anonymous is 401; wrong role is 403; unknown case is 404; closed case is 409. Lock/statement timeouts return retryable 503.
- Existing `GET /api/operator/payments/investigation` now includes permissions, finance-only assignee choices, per-case assignment/version and bounded action history. Missing/truncated history is indicated by the existing evidence coverage system.

Notes are bounded to 2,000 characters and reject control characters and common credential formats. This is not comprehensive sensitive-data detection: investigators must avoid passwords, bank details and unnecessary personal information. HTML is escaped when shown. Corrections must point to an existing note on the same case. There are no edit/delete endpoints.

## Persistence and atomicity

Migration `018_reconciliation_case_actions.sql` adds `assigned_to` and `case_version` to existing reconciliation items plus append-only `reconciliation_case_actions`. Each action stores its case, authenticated actor, kind, note or assignee, optional correction link, version, retry key, request fingerprint and database time.

The service locks the case, checks an existing retry receipt before considering the current version, validates the change, inserts history, updates the assignment/version and inserts a body-free access/action audit in one PostgreSQL transaction. Audit failure rolls back the history and projection. UPDATE, DELETE and TRUNCATE triggers protect action history against ordinary database writes; privileged administrators can disable triggers, so this is not independent tamper-proof archival. Assignment/version fields are projections; the action rows retain earlier values and authors.

Financial balances, holds, payout intents and ledger legs are not written by case actions. Existing resolution operates separately. Cases with retained action history cannot be silently removed through ordinary cascading fixture cleanup.

## Review-state correction

The PostgreSQL completion path previously could return `success` when the financial transaction was parked in `reconciliation_required`. It now returns pending/review-required. Owner/provider intent reads expose the financial state; owner status checks return a review-required projection rather than re-verifying or displaying a legacy successful intent as final success. The original stored intent status is preserved as `intentStatus` in this projection. Customer withdrawal notices explicitly say under review. The staff page still displays both the legacy request status and authoritative local financial state, so the disagreement is visible rather than overwritten.

This correction does not move money, grade a payment, or claim that a refund occurred. JSON replay has no real ledger and is not evidence of this PostgreSQL behavior.

## Browser recovery

The staff page keeps one pending action's original body and key in memory. An uncertain network/server outcome exposes an explicit retry button; retry sends exactly that saved action. New mutations are blocked until that action is resolved or the investigator reloads the evidence. New searches, sign-out and account changes clear the local display and abort outstanding client requests. Server authorization is checked again on retry.

Pending action state is not persisted across a full page reload or device change. Committed history remains in PostgreSQL; reload the payment to inspect it before manually submitting another note. There is no blind retry loop. Case notes may intentionally repeat when submitted as new actions with new keys; idempotency protects retries of the same action, not semantic text similarity.

## Verification

All database changes and fixture actions were confined to `rovva_cases_20261026_test`. `rovva_dev` was not queried or migrated.

- Six dedicated PostgreSQL case tests pass: persisted assignment/note/correction/replay; stale assignment race; twenty concurrent retries producing one note; forbidden/invalid/closed-case actions; audit failure rollback; and honest projection of a previously successful deposit parked for review. The persistence test reads the history from a separate fresh Node process.
- Final combined case/payment/ledger/reconciliation selection: **25 passed, 0 failed, 0 skipped**. Frontend: **52 passed**, production build passed. The default backend suite ran **184 passed, 0 failed, 67 skipped** before the final bounded timeout/auditor-test refinements, which passed in the final combined selection. Default backend suites skip database tests without their explicit test environment variables. Both repositories passed `git diff --check`.
- Chrome with real PostgreSQL fixtures, injected staff authentication and temporary loopback servers passed assignment, note append, correction linking and stale assignment rejection. A committed note's POST response was deliberately dropped: the page's explicit retry recovered the same action without adding another note. The first fault-test attempt accidentally dropped the CORS preflight and did not exercise a committed action; the harness was corrected to intercept POST responses and the intended test passed.
- Desktop 1440×1000 and mobile 390×844: screenshots inspected, no horizontal overflow, no browser exceptions, wallet balances/holds unchanged. Fixture servers stopped afterward. Deployed staff login/MFA and actual Chapa delivery were not tested.

## Remaining work

1. Assignment is manual; there is no escalation worker, SLA policy, case queue or staff directory display-name integration yet.
2. Add explicit approved resolution/reopen permissions and an atomic resolution audit before exposing a new resolution UI. Closing a case cannot be treated as payment settlement or automatic financial correction.
3. Build reconciliation from independent processor/bank inputs with source hashes, cutoffs, reproducible runs and separately reviewed breaks. An internally balanced ledger is insufficient evidence of external settlement.
4. Retain deployment controls already identified: staff provisioning/MFA, rate limits, protected audit retention, brand/tenant scoping when needed, and actual provider/ELS contracts. Chapa sandbox verification remains open.

Code: backend `server/reconciliationCaseActions.js`, `server/security/paymentStaff.js`, route/store integrations and migration 018; frontend `src/staff/paymentInvestigation*`, API client and customer review notices. No sportsbook/trading engine was expanded.
