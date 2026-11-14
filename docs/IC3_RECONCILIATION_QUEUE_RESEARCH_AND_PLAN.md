# IC3: Reconciliation investigation queue — research and implementation plan

Research date: October 26, 2026. Planning only; no product code changed for this research.

Implementation follow-up: slices 3.1 and 3.2 are now implemented; see [IC3 implementation status](IC3_QUEUE_IMPLEMENTATION.md). The original research and proposed later slices remain below as a dated specification, not a claim that every slice is done.

## 1. Decision and evidence

Build a bounded, permission-controlled staff work queue over existing reconciliation cases. Do not build a new ledger, payout engine, sportsbook settlement engine or automatic money correction tool. The queue answers: what needs attention, who owns it, how old is it, and what evidence can we inspect?

This is an operational case queue, not full bank reconciliation. A closed case and a balanced internal ledger do not prove external funds settled.

Primary sources reviewed:

| Source | Confirmed pattern | Rovva decision (our design, not a vendor requirement) |
| --- | --- | --- |
| [Modern Treasury manual reconciliation](https://docs.moderntreasury.com/payments/docs/manual-reconciliation) | Filtered matching, retained reconciliation history and validation guardrails | Show the case and its evidence; do not offer unconditional “mark paid” or bulk close |
| [Modern Treasury exception handling](https://docs.moderntreasury.com/payments/docs/exception-handling-manual-reconciliation) | Unmatched items need explicit human review | Preserve ambiguity and missing links rather than guessing a payment |
| [Stripe payout reconciliation](https://docs.stripe.com/reports/payout-reconciliation) | Payouts can relate to batches; itemized records include fees, refunds and disputes; report applicability depends on payout configuration | Future reconciliation must model batch/net settlement, not assume deposit amount equals bank credit |
| [Formance reconciliation repository](https://github.com/formancehq/reconciliation) | Separates comparison of ledger records and external cash pools | Keep source reconciliation separate from case workflow. Repository overview reviewed; no source-code audit, benchmark or adoption endorsement |
| [OWASP authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) | Deny by default, least privilege and authorization on every request | Reuse explicit staff permissions; list access must not inherit legacy operator membership |
| [OWASP logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html) | Protect logs, minimize sensitive information, test logging failures | Audit queue access without logging raw search terms or case-note bodies |

These sources support engineering patterns, not a claim that this is the objectively “best” queue or ELS-approved. No vendor behavior should be copied without checking our financial authority and contracts.

## 2. Current code and gaps

Inspected `server/ledger/ledgerService.js`, `server/paymentInvestigation.js`, reconciliation migration 013, case migrations 018–019 and IC2 docs.

- `listReconciliationItems` currently defaults to 100 rows, orders only by opened time, filters status and returns raw detail/user fields. It is not an adequate staff queue API: no continuation cursor, assignment fields, queue projection or explicit stable tie-breaker.
- The legacy GET `/api/operator/reconciliation` uses `ROVVA_OPERATOR_IDS`, unlike investigation staff roles. Do not expose its raw output as the new queue.
- Existing cases support open/resolved/dismissed, assignment/version, permanent notes and atomic resolutions. Reuse those; do not duplicate state machines.
- Payment investigation already provides exact reference lookup, evidence limitations, access audit and redacted support identity. Its timeline is bounded; preserve truncation warnings.
- Cases may lack transaction or payment links. Such cases must remain visible; requiring an inner join would hide the cases most in need of investigation.
- Staff roles are presently coarse and cross-customer. Assignment is workflow ownership, not an authorization boundary. Production provisioning/MFA and future tenant scope remain separate prerequisites.

## 3. Build slices, in order

### 3.1 Safe queue read model

Proposed route: `GET /api/operator/reconciliation/queue`; explicit account route policy followed by staff-role authorization. New store/query service, rather than changing customer wallet reads.

Allowlisted filters: status, case kind, provider, assignee (`me`, `unassigned`, configured staff ID), direction and minimum age. Unknown or malformed filters return 400, not a silent fallback. Limit defaults to 25, maximum 100. No arbitrary SQL sorting or broad personal-data search.

Initial order: oldest opened first, then immutable case ID. This prevents new work continuously pushing old cases off the front. Use keyset pagination over `(opened_at,id)` with a versioned, validated cursor bound to the normalized filters and a first-page cutoff. No claim of frozen membership: cases can close/change assignment between pages. Show captured time; refresh restarts pagination. Exact stable historical snapshots require a separate saved-run feature.

Return per case: ID, kind, status, opened/closed times, assignee, case version, provider, linked transaction ID, direction, amount in minor units/currency when known, transaction state, safe investigation reference and link availability. Unknown amount/direction is null, never zero or invented. Include capture time, page size, next cursor and `hasMore`.

One case is one row, even if it has multiple payment/source links. Resolve joins deliberately: return an unambiguous link or flag ambiguity, not duplicate rows. Do not expose raw `detail`, full notes, credentials, phone/account numbers or customer identity in the list. Do not fabricate provider provenance.

Read and its access audit use a consistent transaction; audit failure returns an error rather than an unaudited result. Parameterized SQL, bounded statement time, rate limits and `Cache-Control: no-store`. Audit actor, filter digest, count and outcome; do not store raw references in generic logs. Recheck role on every page.

### 3.2 Queue UI in existing Operations surface

Reuse `/staff/payments` design; proposed queue route `/staff/reconciliation`. Desktop table; compact mobile cards with identical fields and permissions. Existing investigation stays the detail view, not a second case editor.

Controls: Open/Resolved/Dismissed, All/Mine/Unassigned, reason, provider, direction and age. Preserve nonsensitive filters in URL; do not put note contents or personal identifiers there. Allow clear/reset and explicit refresh. Abort previous fetches and ignore stale responses after filter/account changes.

Rows show reason in plain language, age plus absolute Addis Ababa timestamp, owner, known amount/currency, financial state and an Open investigation link. Age is a fact; “overdue” requires an approved policy. Display no-link/ambiguous cases clearly with case ID and an explanation; do not drop them or invent a valid deep link. Links carry only opaque references and are escaped/encoded. Investigation must explicitly consume the supplied reference and still authorize its request.

Loading, truly empty, filtered-empty, forbidden, storage unavailable and retryable failure are distinct. Do not show a failed request as “no cases.” No silent auto-refresh that moves a row while staff acts; offer refresh when stale. Ensure keyboard labels/focus, non-color status, readable touch targets and no horizontal overflow at 390px.

No inline money action, bulk resolution, payout retry or delete. Assignment and resolution continue through existing versioned audited detail actions.

### 3.3 Trustworthy summaries

After the list works, add open-case and unassigned counts plus oldest age, computed over the full authorized/filter scope in the same read snapshot, not only the first page. A case count is not a distinct-payment count. If amount summaries are added, separate currencies, unknown amounts and duplicate cases for one payment; call them case-associated amounts, not lost money or financial exposure.

Do not label a case urgent solely because of size or age. Define a versioned policy with explainable reasons before adding priority bands or SLA badges. Initial aging filters are operational choices, not regulatory deadlines or Chapa promises. Test starvation before introducing priority-first sorting.

### 3.4 Monitoring, later slice

Add explicit run-health and missing-data monitoring after queue correctness. A failed/never-run reconciliation must not look healthy because there are zero cases. Track last successful cutoff, input completeness, run status and overdue operational work independently.

Alert deduplication, backoff, acknowledgement and recovery belong in a later durable worker, not browser polling. No automatic close or hold release from an alert.

## 4. Independent reconciliation, later but designed for now

Future three-way comparison: internal ledger versus processor report versus bank settlement. Retain source identity, environment, currency, period/cutoff, received time, content digest, ingestion result and original source storage reference. Runs need immutable IDs, input manifests, rule version, totals, unmatched records and replayable results. Duplicate files/events must not duplicate breaks.

Explicitly distinguish fees, gross/net settlement, batches, reversals, partial amounts, late arrivals, timezones and missing reports. “No discrepancy” requires complete expected inputs, not merely a successful query. Validate externally supplied data and restrict uploads/storage before enabling imports.

Synthetic fixtures can test the comparison contract now; do not label them bank evidence. Chapa report formats and supplier wallet authority require written specifications. BetConstruct settlement decisions remain supplier responsibilities under the eventual contract; Rovva must not independently regrade bets. ELS export/API requirements remain unconfirmed; retain traceable records without claiming compliance or inventing submission fields.

## 5. Acceptance and failure tests

1. Anonymous 401; customer/simulation/nonstaff 403; support/finance/auditor read allowed. Role removal applies to subsequent requests. Assignment never grants permission.
2. More than 100 cases, identical timestamps and null payment links: every eligible case reachable, deterministic tie order, no join duplication. Cursor tampering/filter changes rejected. Concurrent membership changes documented, not claimed as snapshot consistency.
3. Null/unknown amounts, currency mismatch, partial evidence and malformed details: honest labels, no leaking sensitive fields, no assumed zero.
4. Search/filter injection, oversized limit, malformed cursor and unknown provider: fail safely with bounded queries. Query-plan review with representative volumes before setting latency targets.
5. Audit insert failure rolls back access; no data returned. No queue endpoint issues payment-provider calls or ledger writes. Verify wallet amounts/holds and ledger before/after browsing.
6. Case assigned/closed in another session: refresh shows current version; stale detail mutation conflicts. Same key still replays the original receipt.
7. Desktop/mobile browser tests: filters, pagination, back navigation, unavailable service, keyboard navigation, stale network response, sign-out/account switch, no retained staff content after identity change.
8. Default tests/build plus isolated PostgreSQL suite; never use JSON replay as evidence of financial safety. Never query/migrate development database as part of queue tests.

## 6. Delivery and stop conditions

First implement 3.1 with PostgreSQL authorization/pagination tests, then 3.2 and browser checks; add 3.3 only after counts and query plans are verified. Do not promise a fixed delivery time before data volumes and joins are measured. No new queue migration until indexes are justified by EXPLAIN on scratch fixtures.

Progress means a permitted investigator can locate an old or unassigned case without knowing its payment reference, open the correct evidence, and retain an auditable decision with no unintended money movement. Stop expansion if we hide orphan cases, leak private fields, misstate completeness or cannot preserve safe pagination. Independent reconciliation remains incomplete until genuine external sources are integrated and tested.

No product implementation or database writes occurred during this research. Chapa and sportsbook integration remain last, as agreed.
