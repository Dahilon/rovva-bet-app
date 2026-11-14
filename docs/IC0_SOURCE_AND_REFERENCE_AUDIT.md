# IC-0 — source and reference audit

Started 20 October 2026; scratch-record validation added 21 October 2026. Scope: existing fake-money PostgreSQL paths, Chapa **Test** interface, and local bet execution. This is **not** certification of a Chapa payment, a BetConstruct integration, or real-money readiness. `rovva_dev` was not queried, migrated or modified. The record validation below uses isolated synthetic `_test` databases, not live provider or bank evidence.

Read with [the internal-control-plane plan](ROVVA_INTERNAL_CONTROL_PLANE_BUILD_PLAN.md) and [supplier ownership plan](TURNKEY_SUPPLIER_ROVVA_OWNERSHIP_AND_BUILD_PLAN.md). The latter is a proposed boundary, not an executed supplier contract.

## 0.1 Implementation update — 22 October 2026

**25 October follow-up:** [Payment verification evidence](PAYMENT_VERIFICATION_EVIDENCE_REVIEW.md) now adds retained normalized responses, explicit provenance, immutable database observations and digest links on provider-driven financial state events. This partially addresses G4; independent provider/bank validation and retained raw event-version contracts remain separate gaps.

The next slice, the read-only staff payment investigation page, is implemented and browser-tested on 25 October. See [IC-1 research, implementation and verification](IC1_PAYMENT_INVESTIGATION_RESEARCH_AND_BUILD.md) for the source research, permission model, PostgreSQL evidence query, exact test counts and remaining deployed/provider limits.

### PostgreSQL verification — 25 October 2026

Created the isolated `rovva_payment_20261025_test` database on the healthy local PostgreSQL container and applied migrations 001–015 there. `rovva_dev` was not queried or migrated.

Ran `paymentEvidence.postgres.test.js`, `ledger.postgres.test.js` and `reconciliation.postgres.test.js` serially: **17 passed, 0 failed, 0 skipped**. The new route-level payment test verifies a signed duplicate webhook calls provider verification once, credits once and persists the exact `webhook_inbox.transaction_id`; another account receives 404; deposit and withdrawal amount mismatches return 409 and persist two review cases; the withdrawal hold survives reopening the store; the internal ledger verifies.

Extended and reran the payment test: **1 passed, 0 failed**. A separate fresh Node process reads both pending intents, confirms the withdrawal reservation and verifies the ledger before the recreated route handler completes the deposit and withdrawal. Later mismatches and their holds/cases also survive store recreation. This proves process-independent persistence and recovery after a clean close; it does not simulate SIGKILL during a database commit or interrupt an actual Chapa request.

These checks use simulated Chapa responses and real PostgreSQL. They do not prove Chapa sandbox delivery, bank settlement or real payout completion. The full backend suite and migration-conversion suite were not rerun in this verification pass. The test database remains available for inspection.

The first payment-evidence integrity slice is now implemented in the backend:

- processed Chapa webhook inbox records retain the linked financial transaction ID (with the JSON development store using the intent ID as its equivalent test trace);
- deposit callback/status amount, currency, mode and reference mismatches open durable reconciliation items and return `reconciliationRequired`;
- withdrawal submission/status mismatches open durable reconciliation items and retain the withdrawal hold;
- reversal/refund webhook processing also retains the linked transaction when the reference is known;
- focused Chapa route regression tests cover the linkage, mismatch cases and hold-preservation behavior.

The code and fixture tests are passing. Real Chapa Test checkout/webhook delivery, provider payout behavior, independent bank evidence and PostgreSQL restart verification remain unverified. Live money remains disabled.

## 1. Source-of-truth register

| Fact | Current authority and evidence | Future decision / caveat |
|---|---|---|
| Account owner | `requestPrincipal.js` resolves authenticated, local development, or internal simulation principal. Account routes require it; store reads require `userId`. | Real KYC/account authority is not established here. Staff privileges need separate action-scoped authorization. |
| Deposit/withdrawal request | `chapa_payment_intents` (`id`, `user_id`, `tx_ref`, `idempotency_key`, `direction`, `amount_minor`, `status`). | Intent is Rovva's request, **not** proof that external money moved. |
| External payment status | Chapa Test verification response, interpreted by `server/index.js`; signed webhook body enters `webhook_inbox`. | Sandbox behavior remains unverified in this audit. Provider response and bank cash are distinct evidence. |
| Fake-money movement | `financial_transactions` and append-only `financial_transaction_events`; balanced `ledger_entries` and account caches. `verifyLedger()` checks internal consistency. | This ledger is not a decision that Rovva will own the live spendable wallet. It does not prove PSP or bank settlement. |
| Accepted bet / rejection | `bet_operations` keyed by `(user_id, environment, execution_source, operation_key)`; accepted row points to `bets.id`, rejection/cancellation has a reason. | Live acceptance and odds would need supplier-confirmed identity/terms. A local accepted ticket is fake-money evidence only. |
| Local bet settlement | `settlements`, `original_settlement_receipts`, bet status, and linked ledger transactions. The receipt records the supplied result identity and fingerprint. | Historical pre-015 settlements are deliberately not given fabricated provider receipts. BetConstruct grading authority is not yet integrated. |
| Operational exception | `reconciliation_items` plus operator route; a resolution note closes an item but does not post money. | No full assignment, reviewer approval, source-file comparison, or independent bank/supplier reconciliation exists. |
| Audit trail | `audit_events` (`entity_id`, action, metadata JSONB). | Metadata is not a universal relational reference; some writes are best-effort after the primary decision. It is supporting evidence, not a substitute for source records. |
| ELS submission | None. | Local reporting lab may be built; no confirmed ELS API/schema or acceptance may be claimed. |

## 2. Reference and event inventory

| Reference | Generated / stored at | Joins and limitations |
|---|---|---|
| `user_id` | Principal; `users`, `wallets`, intents, financial transactions, bets, bet operations | Account reads are owner-scoped. System-account ledger legs need transaction/wallet joins, not a direct user field. |
| Payment `id` and `tx_ref` | `chapa_payment_intents`; deposit/withdrawal routes | `transaction_id` links to `financial_transactions.id`; the latter also stores `intent_id`, `provider='chapa'`, `provider_ref=tx_ref`. `provider_reference` from Chapa is separate. |
| Payment idempotency key | Request header; intent and financial transaction | Intent unique by `(user_id, idempotency_key)`; `financial_transactions` unique by `(user_id, kind, idempotency_key)`. Confirm that scope remains correct if a future provider changes. |
| Provider webhook hash | SHA-256 of signed raw body; `webhook_inbox.event_hash` | Inbox unique by `(provider, event_hash)`. `transaction_id` is nullable; normal webhook completion calls do not pass it, so this join is often absent. |
| Financial transaction `id` | `financial_transactions` | State changes in `financial_transaction_events.transaction_id`; ledger legs in `ledger_entries.transaction_id`; payment exceptions in `reconciliation_items.transaction_id`. |
| Bet operation key | Bet request header/body; `bet_operations.operation_key`; `bets.idempotency_key` | Composite operation scope has environment and execution source; accepted operation has `bet_id`. `not_seen` is no terminal decision and no row. |
| Bet and quote IDs | `bets.id`, `bets.quote_id`; `quotes` → selections → markets → events | `provider_bet_id` may be null. A local quote or event ID is not supplier acceptance evidence. |
| Result source identity | `original_settlement_receipts` `(environment, source, bet_id, source_result_id)` and fingerprint | Receipt points to `settlement_id`, which points to `bet_id`; ledger transaction points to `bet_id`. Pre-015 rows may have no original receipt. |
| Exception and audit IDs | `reconciliation_items.id`; `audit_events.id`/`entity_id` | Exception links directly only when `transaction_id` is present. Audit metadata carries assorted request IDs, not a standardized correlation ID enforced across all paths. |

The existing `financial_transaction_events` and `ledger_entries` are append-only. That gives internal chronology, not an independent external statement. Do not create a second spendable balance in IC-1.

## 3. Flow traces from code (expected joins, not observed customer rows)

### Deposit

1. `POST /api/wallet/chapa/deposits` validates account, amount, phone and key. `createChapaIntent` atomically inserts an intent and a `financial_transactions(kind='deposit', state='created')` row and joins them by `transaction_id`/`intent_id`.
2. Chapa Test initialization supplies checkout URL and possibly provider reference. Intent/transaction become pending. A callback, signed webhook, or owner-scoped `GET /api/wallet/chapa/deposits/:txRef` calls provider verification.
3. Verified success with matching mode/reference/amount/currency calls `completeChapaIntent`. The state event becomes `succeeded` and two ledger legs move fake ETB from provider clearing to `user_available`. Repeating a completed status does not credit again.
4. An operator investigating it needs `tx_ref` → intent → financial transaction → state events and legs → inbox/exception, plus any actual provider evidence. The last link is incomplete for normal webhooks (see G1).

### Withdrawal

1. `POST /api/wallet/chapa/withdrawals` checks account, destination, idempotency and available funds, then creates intent/financial transaction.
2. `reserveChapaWithdrawal` moves fake ETB from `user_available` to `user_held` before provider transfer submission. A pending/uncertain response keeps the hold.
3. Provider-verified success consumes held funds into provider clearing; verified failure releases held funds back to available. Duplicate terminal calls do not repeat the movement.
4. Trace by `tx_ref` and `transaction_id`; if provider response is uncertain, do not infer failure or re-send a payout based on a timeout.

### Bet and result

1. `POST /api/bets` fingerprints request + idempotency key. `bet_operations` holds a terminal accepted/rejected/cancelled decision. An accepted operation joins to `bets.id`; `GET /api/bet-operations/:key` is owner-scoped.
2. `acceptBetTransaction` persists accepted ticket, stake-hold financial movement and an audit event within its transaction. Rejected decisions are durable; the rejection audit write is best-effort after the decision.
3. `POST /api/bets/:id/settle` requires an authorized operator outside replay. `original_settlement_receipts` records source/result ID and a stable receipt; `settlements` and ledger release/credit rows are linked through the bet. Identical delivery replays the receipt; conflicting results are rejected.
4. These are **local simulated bet decisions/results**. They do not show that a future supplier accepted or graded a real ticket.

## 4. Trust boundaries and failure register

| ID / priority | Code-observed condition and reproduction | Consequence / IC-1 or later requirement |
|---|---|---|
| G1 / high — fixed in code | For a valid signed Chapa webhook, the inbox completion now receives the intent's linked financial transaction ID. The JSON test store records the intent ID as its equivalent trace identifier. Focused regression coverage confirms normal success and duplicate delivery retain one link and one credit. | Still requires a real PostgreSQL and Chapa Test delivery check. Do not treat raw webhook text as authoritative status. |
| G2 / high — fixed in code | Deposit callback/status verification now opens a durable `amount_mismatch`, `currency_mismatch` or `manual_review` reconciliation item before returning 409. No credit occurs. Focused tests cover amount and currency mismatches. | Still requires sandbox evidence and a PostgreSQL persistence/restart check. Repeated checks are deduplicated by the reconciliation item identity. |
| G3 / high — fixed in code | Immediate and later withdrawal verification mismatches now open a durable reconciliation item and preserve the held funds. Focused tests cover amount mismatch and the ambiguous transport path. | Still requires a real payout/status test and PostgreSQL persistence/restart check. Do not retry a held payout automatically. |
| G4 / medium | `webhook_inbox` stores hash, signature-valid flag, processing result and optional transaction ID, not a normalized event ID/version or retained verified provider snapshot. `financial_transaction_events.provider_event_hash` is set for flagged discrepancies, not visibly for every ordinary success. | A generic operator timeline cannot prove exactly which authenticated provider event caused each normal state transition. Define minimal retained evidence, access and redaction policy before adding a registry; never store secrets in the broad timeline. |
| G5 / medium | `audit_events` uses free-form JSON metadata. Bet rejection audit may fail after the immutable bet-operation decision; duplicate replay audit is also best-effort. Inspect a deliberately failed audit write in tests. | Audit rows may be absent even when decisions exist. Treat bet operations/receipts as primary evidence; add an explicit completeness check rather than claiming an audit event always exists. |
| G6 / medium | `reconciliation_items` links to a financial transaction optionally, has open/resolved/dismissed and a note, but no assigned owner, SLA, reviewer or append-only case comments. Unknown reference items can have no `user_id` in the operator list. | Operator case workflow and safe resolution are not yet complete. IC-1 can show immutable source timeline first; IC-2 adds stable ownership/escalation. Never guess an account for an unknown reference. |
| G7 / medium | `verifyLedger()` checks internal balance, sequence, cached wallet and state-event consistency only. Run it on an internally balanced fixture with no external PSP/bank line: it can still return `ok`. | IC-4 must compare independent source files. “Ledger verified” must not appear as “payment reconciled”. |
| G8 / decision | Live wallet ownership, BetConstruct event/settlement contracts and ELS reporting schema are not in the current code. | Keep source authority conditional. Do not create a second live wallet, invent provider signatures/results, or call an ELS mock acknowledgement regulatory acceptance. |

**Identity boundary note:** `server/security/requestPrincipal.js` and `routePolicy.js` already guard account endpoints. The operator reconciliation route also checks `ROVVA_OPERATOR_IDS` or an injected predicate. This is a basic privilege gate, not a complete staff role/export system. IC-1 must have explicit account-vs-staff scopes and object-level authorization; it does not begin by replacing principal resolution.

## 5. Baseline test manifest and evidence level

On 20 October 2026, ran `node --test` against `chapaRoutes.test.js`, `betOperations.postgres.test.js`, `originalSettlement.postgres.test.js`, `identityBoundary.test.js`, and `reconciliation.postgres.test.js`: **23 passed, 0 failed, 29 skipped**. The passing payment/identity cases are fixture-based; PostgreSQL bet-operation, original-settlement and reconciliation cases skipped because `ROVVA_TEST_DATABASE_URL` / `ROVVA_TASK16_DATABASE_URL` was not set. This is **not** a PostgreSQL, restart, Chapa sandbox, or current-customer-data sign-off.

Relevant suites to rerun later on a dedicated database ending in `_test`: `test/ledger.postgres.test.js`, `test/reconciliation.postgres.test.js`, `test/betOperations.postgres.test.js`, `test/originalSettlement.postgres.test.js`, `test/stakeHolds.postgres.test.js`, plus all backend tests. `originalSettlement.postgres.test.js` separately requires its named scratch URL. Never rely on an implicit default to `rovva_dev`; validate the URL target before any test. Never run fixture migrations against `rovva_dev`.

On 21 October 2026, the local PostgreSQL container was healthy. Created only `rovva_ic0_20261021_test` and `rovva_task16_ic0_20261021_test`, explicitly validated their names, and applied migrations 001–015 **there**. The ledger/reconciliation/bet-operation suites passed **31/31**; original-settlement passed **12/12**. The dedicated `rovva-bet-backend/test/ic0Trace.postgres.test.js` fixture passed **1/1**. These results are PostgreSQL fixture evidence, **not** a Chapa sandbox run. Tests were run serially and did not use `rovva_dev`.

## 6. Scratch-record validation and remaining limits

The following are database-observed aggregate joins, with test-only IDs deliberately omitted from this document:

| Trace | Observed result on 21 October 2026 | Limit |
|---|---|---|
| Ordinary deposit fixture | One fresh 2,500-minor-unit intent joined bidirectionally to its financial transaction. States were `created → pending → succeeded`, with two ledger legs. The owner's available balance increased; duplicate-credit protection and ledger verification passed. | `completeChapaIntent` received a **simulated** success. No Chapa Test checkout or bank statement was involved. |
| Pending withdrawal fixture | One fresh 700-minor-unit intent joined to a `held` financial transaction, `created → held`, two reserve legs and `funds_reserved=true`. Wallet available/held became 101,800/700 minor units after the deposit and hold. | No payout was sent. This tests the reserve boundary, not Chapa payout completion. |
| Other user | The same payment references returned no intent when queried as a different owner; the other user's available/held balances were unchanged. | This is the tested store path, not a complete staff-role authorization test. |
| Bet operation | 33 stored `accepted` decisions each joined to a bet and a stake transaction. The scratch suite also produced 22 `rejected` and 21 `cancelled` decisions; the owner-scope and process-restart tests passed. | Local fake-money sportsbook only; no supplier ticket or trading decision. |
| Result/settlement | Eight stored original-result receipts joined to eight settlements and their bets. The suite exercised won, lost, void, cancelled, duplicates, conflict and process restart; ledger verification passed. | Results were trusted local fixtures, not official supplier grading. |
| Reversal/exception | Existing reconciliation tests left nine reversal items open and one refund item dismissed. Their associated payment intents still showed `success` while their financial transactions were `reconciliation_required`; this is a **post-success review state**, not an ordinary successful-deposit mismatch. | Do not display intent `success` alone as final spendable status. The timeline must show the current financial state and exception. |
| Webhook inbox | One fixture inbox record had a transaction link. | This was not a normal signed Chapa callback. It does **not** disprove G1; normal-webhook linkage still needs its own fixture or sandbox verification. |

The IC-0 exit criterion is met **for synthetic PostgreSQL records**: an engineer can trace the named payment and bet paths without guessing keys, and the remaining gaps are explicit. It is **not** met for a real Chapa Test transaction, independent PSP/bank reconciliation, or external supplier ticket. G1–G3 are fixed in code and fixture coverage; they still require PostgreSQL and provider verification before being called operationally proven. IC-1 must render missing evidence/needs-review honestly and should not silently backfill a provider link by parsing unverified payloads.

Before implementing IC-1, retain this as the acceptance fixture. The first case-timeline vertical slice should read the existing intent → financial transaction → state events → ledger legs → exception chain by exact reference, enforce owner/staff scope at the query, and show source/evidence labels. Bet/settlement joins can follow in the same read model without introducing a second wallet or automatic correction.

### Further validation when provider access is available

With Chapa Test or supplier access, select **test-owned** example IDs and capture redacted results for:

1. One successful test deposit: intent `tx_ref`, `transaction_id`, state-event IDs, two ledger leg IDs, webhook hash/processed state if delivered, wallet before/after. Run `verifyLedger()` and distinguish it from provider reconciliation.
2. One pending or failed test withdrawal: intent status and `funds_reserved`, available/held legs, verification result and any open exception.
3. One accepted and one rejected bet operation: composite scope/key, ticket ID or reason, request fingerprint version, stake financial transaction, audit event presence/absence.
4. One settled bet: `source_result_id`, immutable original receipt, settlement, stake release, winnings or zero credit, and wallet projection. Mark pre-015 rows `receipt unavailable` rather than constructing one.
5. Two users: confirm every account-oriented join and eventual case query returns only its owner; an unknown provider reference remains unassigned. Record actual IDs only in a private, redacted test report, not this document.

When provider records arrive, do not mix them with these synthetic fixture IDs. IC-1 can begin now using the proven local joins; G1–G3 must be represented as missing evidence or needs-review until fixed and independently verified.
