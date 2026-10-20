# Rovva internal build execution plan

**Scope update, 19 October 2026:** [Product scope and supplier boundaries](PRODUCT_SCOPE_AND_SUPPLIER_BOUNDARIES.md) governs new work. This plan's local PostgreSQL and simulation architecture remains a test harness; its production finance ownership and fixed sequencing assumptions are superseded. Preserve dated implementation results below.

Date: 18 October 2026  
Status: active implementation. The internal payment simulator is implemented on an isolated PostgreSQL test database; Chapa remains a separate, unverified provider path.  
Parent: [Rovva launch master plan](BETCONSTRUCT_ROVVA_LAUNCH_MASTER_PLAN.md)

Numbered task specification: [Rovva internal build and supplier integration](ROVVA_NUMBERED_DELIVERY_SPECIFICATION.md), updated 18 October 2026. Use its task IDs for new work; this document preserves dated execution evidence. Task **1.1 audit is complete; 1.2 contract specification is complete; 1.3 quote freshness/customer consent is next**. See [contracts and protected-owner requests](LAUNCH1_BET_CONTRACTS_V1.md); implementation of those contracts remains pending. Existing test adapters are scaffolding; a new standalone sportsbook simulator is not a required product deliverable.

Planning expansion, 18 October: [Phase 1 bet lifecycle execution plan](LAUNCH1_BET_LIFECYCLE_EXECUTION_PLAN.md) now provides the detailed 1.1–1.10 sequence, primary-source research, static code findings and acceptance matrix. No application code, database or test execution was changed/performed in that planning task. First execution deliverable is 1.1's route/store map and coverage/gap register. The currently suspected mobile retry-identity and PostgreSQL correction gaps require focused reproductions before implementation claims.

## Decision

Build and prove the parts Rovva must own before connecting another money or sportsbook provider. The immediate product is a fake-money system running on PostgreSQL, with repeatable payment and betting simulations, a customer interface, staff controls, and a local reporting/integrity lab. Chapa remains Test Mode and is not the foundation for local payment tests. BetConstruct remains the last vendor integration.

This is not authorization to accept real funds, offer real wagering, or claim regulatory readiness. The current Chapa checkout error is a provider/configuration issue to diagnose after our internal flow is deterministic. Do not switch Chapa to Live.

## What we are building

```text
Customer app ── authenticated Rovva API ── PostgreSQL source of truth
                         │                         │
             fake payment/betting adapters     ledger + domain events
                         │                         │
                         └──── test controls     reporting outbox
                                                   │
                                      local mock receiver + verifier
                                                   │
                                  restricted operator/finance console
```

The deterministic adapters imitate provider outcomes but never call Chapa, a bank, a wallet, BetConstruct, or ELS. They are available only in a development/test environment, use synthetic users and fake ETB, and must fail closed in production. They must use PostgreSQL for financial acceptance evidence; the JSON replay launcher is for UI/demo work only.

## Build order and work packages

Effort estimates are focused engineering days, not calendar promises. Run work serially where it changes shared backend/ledger files. Frontend work can proceed against documented API contracts once those contracts are agreed.

### 0. Establish a safe, reproducible baseline — first

**Build/do:** inspect the current route and data flow for signup/fake funding, deposit, withdrawal, bet acceptance, settlement/void, wallet history, and staff reporting. Record which paths use PostgreSQL and which are JSON/demo-only. Verify the actual migration state and test commands. Confirm database backup/restore and use a scratch database whose name ends in `_test` for destructive test setup.

**Likely areas:** `rovva-bet-backend/server/index.js`, `server/chapa.js`, `server/ledger/`, `server/postgresStore.js`, relevant migrations/tests; frontend `src/api/client.js`, `src/main.js`, `src/domain/`, wallet/bets screens.

**Done when:** a short route/data-flow inventory, reproducible baseline test report with skipped tests called out, PostgreSQL scratch DB and restore evidence, and named owners for shared backend files exist. Do not reset or migrate `rovva_dev` as a shortcut. If Docker/PostgreSQL cannot start, stop database-backed work and report the precise blocker rather than treating JSON tests as financial proof.

### 1. Freeze the internal money and provider contracts

**Build/do:** specify stable internal operations and state vocabulary for payment intents and sportsbook tickets, independent of vendor payloads. Keep the already-built ledger/state machine; this is an integration boundary and gap-closing pass, not a ledger rewrite.

Minimum operation contract:

- Deposit: create intent → pending → verified success/failure/cancel/expiry or needs-review.
- Withdrawal: validate destination and available funds → reserve/hold → submit once → paid, verified failure/release, or pending/unknown/needs-review.
- Bet: quote/validate → accept or reject → reserve stake → settle, void, or correct through explicit compensating entries.
- Every external-like operation has an internal ID, idempotency key, environment, provider name, provider reference when applicable, timestamps, and a correlation ID. Same key/same request is safe to replay; same key/different request is rejected.
- Timeout means outcome unknown, not failed. Recover by status/reference before any retry that could move money or create a second ticket.

**Done when:** request/response and state-transition examples are written; each field has one owner; browser return URLs cannot change balances; pending-out/held amounts are not double-counted; API errors are stable and safe to display.

**Coordination gate:** the current backend contains Chapa-specific routes and ledger provider labels. Before making payment provider identity generic, agree ownership with the backend/ledger owner. Do not edit the currently owner-restricted ledger/store/migration files without reassignment. If a migration is genuinely needed, write the proposed schema diff and tests first for review.

### 2. Make fake payments deterministic on PostgreSQL

**Build:** a test-only payment adapter (name proposal: `FakePaymentProvider`) behind the same internal contract as Chapa. Test controls choose a provider outcome without relying on phone geolocation, merchant currency configuration, network reachability, or a real payment dashboard. It must be impossible to invoke when `NODE_ENV=production`; additionally require an explicit test flag and a local/test principal.

**Required deposit scenarios:** verified success credits once; failed/cancelled/expired never credit; pending remains pending; duplicate client request, duplicate webhook, and out-of-order event do not double-credit; amount/currency/reference mismatch opens review and does not credit; restart/status recovery finishes correctly; two users remain isolated.

**Required withdrawal scenarios:** insufficient available balance makes no provider call; reservation moves spendable funds to held; verified success consumes the hold once; verified failure releases exactly once; pending/timeout stays held; repeat-submit does not send a second payout; restart/status recovery and two-user isolation work.

**Done when:** all scenarios are proven against PostgreSQL and ledger verification succeeds after each case. Capture IDs and before/after available, held, pending-in, pending-out values. The fake adapter must not fabricate Chapa dashboard references or claim that Chapa passed.

### 3. Prove sportsbook money flows without BetConstruct

**Verify/complete:** trace the existing sportsbook routes, test providers and PostgreSQL acceptance/settlement. Reuse existing controlled fixtures and add only missing controls needed for an identified scenario. Close demonstrated gaps in the existing path; do not create another standalone sportsbook simulator or rebuild the purchased engine. Keep synthetic test data labelled and exercise financial acceptance through PostgreSQL. Detailed tasks: 1.1–1.10 in the numbered specification.

**Required lifecycle:** current quote → accepted ticket with immutable accepted odds → stake held → win/loss/void/correction settlement → wallet activity/receipt. Exercise price change/reoffer, market suspension, stale quote, duplicate placement, timeout with unknown result, provider outage, settlement correction, and restart. No ticket may be shown accepted before the authoritative simulated acceptance transaction commits.

**Done when:** ticket, wallet ledger, customer receipt, and finance view agree by stable IDs; all retries are idempotent; synthetic status is visible; corrections append history rather than rewrite it. Exclude cash-out, accumulators, bet builder, and unsupported markets unless the internal simulator already proves them and the future supplier contract confirms support.

### 4. Complete the customer web/mobile experience against those contracts

**Build:** one coherent customer account experience using server state as authority. Consolidate My Bets and wallet activity as planned, with no duplicate balance store. Provide separate deposit and withdrawal entry points even if they share a wallet screen; do not confuse a tab switch with a completed transaction.

**Customer scope:** session/login and private-data recovery; available/held/pending balances; deposit amount entry with stable two-decimal ETB formatting; clear test-only payment outcome; withdrawal amount/destination/review state; ticket status and accepted odds; searchable/filterable receipts/activity for deposits, withdrawals, stakes, returns, refunds/reversals and corrections; accessible pending/failure/retry messaging; mobile, slow-network, reload, logout and re-login states.

**Done when:** refresh and backend restart preserve state; client cache does not leak across users; displayed amount and server-submitted minor-unit value match; no clipping/caret jump on input; failed or pending operations are never described as successful; frontend tests/build pass.

### 5. Build the restricted operator and finance console

**Build:** staff-only screens backed by server-side roles, not hidden buttons. Start with payment/bet search by internal ID/reference, customer support case, pending queue age, provider/simulator trace, ledger verification, reconciliation queue, and daily close. Staff views are read-only by default.

**Controls:** mask personal data; log staff access and decisions; require reason/evidence to close exceptions; prohibit balance-edit controls; separate investigation from corrective posting; require a second authorized approver for any future manual financial correction. Retry only by reusing the original operation ID after outcome recovery.

**Done when:** authorization is tested server-side; support staff cannot mutate money; finance can trace one customer-visible amount to transaction, ledger entries, and provider/simulator evidence; daily totals reconcile exactly in minor units with a defined cutoff/timezone.

### 6. Build the local regulatory reporting and integrity lab

**Build:** extend the existing LAUNCH-3 design, not a second source of financial truth. Emit committed money/ticket domain events to a transactional outbox; validate versioned envelopes; export canonical batches/manifests; send only to a loopback mock receiver; record acknowledgements/rejections/retries; independently compare source transactions against exported/received records. No outbound request to ELS or another regulator until an authorized specification exists.

**Minimum evidence:** detect missing, altered, duplicated, reordered and wrong-environment records; recover through receiver outage and backend restart; show source cutoff and reporting timezone; distinguish “mock acknowledged” from “regulator accepted”; preserve amendments/corrections rather than silently replacing periods. Keep reports pseudonymous by default and restrict re-identification.

**Done when:** source/export totals and IDs reconcile; tamper tests fail closed; mock receiver permissions cannot mutate ledger; outbox survives crash; backup restore and signing-key rotation are exercised. ELS-specific fields, cadence, certification, retention and transport remain unknown until ELS provides requirements.

### 7. Operational/security rehearsal and only then vendor validation

**Internal rehearsal:** account recovery and access revocation; duplicate/replay and race tests; rate limits; privacy/log review; DB backup/restore; worker heartbeat and stuck-item alerts; incident and customer-support runbooks; load test with a stated workload; daily financial close; two-user isolation; no secrets in logs or evidence. Record failures and retest after fixes.

**Chapa after internal pass:** keep Test Mode. Capture exact failing checkout URL/reference, request fields with secrets removed, merchant country/currency/method configuration, provider response, and timestamp; ask Chapa to confirm whether ETB, merchant location, hosted checkout and the selected test method are enabled for this merchant. Compare hosted checkout against the documented direct-charge/mobile test flow only after confirming the merchant is allowed to use it. Never bypass hosted checkout or expose private keys in the frontend as a workaround. This sandbox gate validates the adapter; it does not establish permission for a sportsbook or live funds.

**BetConstruct last:** only after written commercial scope, actual API docs, sandbox credentials, wallet model, trading/risk scope, event/market coverage, callback/security requirements, settlement/correction rules, operational SLA, liability, data rights, and exit/export terms are resolved. Integrate via provider adapter, then run their certification against the already-proven Rovva contracts.

## 72-hour / 7-day / 14-day execution target

| Window | Output | Evidence—not activity |
|---|---|---|
| First 72 hours | Baseline map; PostgreSQL/test environment readiness; contract/state examples; owners agreed for shared backend paths | Reproducible commands, exact test/skip counts, backup/restore result, list of unresolved contracts and owners |
| By day 7 | Deterministic deposit/withdrawal and sportsbook adapters wired to PostgreSQL; customer activity states aligned to APIs | Scenario matrix with wallet numbers and ledger verifier result; UI can show success/failure/pending accurately |
| By day 14 | Operator reconciliation workflow, reporting mock, crash/restart and security rehearsal | Source-to-ledger-to-report match; restore and outage evidence; open defects ranked by financial/security severity |

These are targets, not claims of current completion. PostgreSQL availability, code-owner coordination and any discovered migration work can extend them.

## Definition of internally ready

Internal-ready means all of the following have evidence:

1. PostgreSQL is the sole financial source of truth; JSON/demo paths cannot be mistaken for financial acceptance.
2. Every deposit, withdrawal, bet, settlement, void and correction is idempotent and traceable; ledger invariants pass.
3. Pending/unknown outcomes survive restart and are recovered without duplicate money movement.
4. User screens, staff tools, ledger and reporting projections agree for the same operation IDs.
5. Staff privileges, PII handling, audit trail, reconciliation and restore procedures are exercised.
6. Fake provider controls and synthetic data cannot be enabled in production.
7. Chapa and BetConstruct integrations remain separately gated, with no live mode enabled.

“Internally ready” is not “licensed,” “compliant,” “provider-certified,” or “ready to accept real money.” Those are separate external gates.

## First concrete work item

The runtime/test baseline is recorded below; it does not establish that every original baseline requirement (such as backup restore) has been completed. Task 1.1's route/coverage/gap audit is complete in the linked acceptance report. The next concrete work is task 1.2: define operation/ticket/actor/amount contracts, then reproduce and close the evidenced gaps in the remaining Phase 1 tasks. Unified activity and operations/reporting follow.

### Baseline check — 18 October 2026

- Initial sandbox checks could not access the OrbStack socket, but a narrowly scoped read-only health check outside the restricted shell confirmed Docker 29.8.2 and PostgreSQL accepting connections on port 5433.
- Backend `.env` points to local `rovva_dev`; it was not queried or changed. `rovva_test` already existed with 15 users (10 synthetic), so it was left untouched. A new empty `rovva_internal_20261018_test` database was created and used for all subsequent tests.
- Read-only code trace: the wallet deposit/withdraw routes call the Chapa adapter directly; no deterministic fake payment adapter is wired. The sportsbook route calls `acceptBetTransaction` and `settleBetTransaction` on the configured store, and PostgreSQL implementations call the ledger service. This is code-path evidence only, not a runtime/ledger acceptance result.
- Verification completed against `rovva_internal_20261018_test`: `npm run test:postgres` passed 24/24, zero failed/skipped; full `node --test --test-concurrency=1` passed 194/194, zero failed/skipped. Migration 013 was applied to the isolated test DB. The migration test created and removed its own randomly named throwaway database. No tests were run against `rovva_dev`.
- Both repositories have pre-existing uncommitted edits. Preserve them; do not reset, stash, or overwrite those files.
- Baseline's original next step was the payment adapter; its later implementation evidence is recorded below. Current next work is numbered task 1.1, existing bet lifecycle verification. Injected Chapa mocks do not prove actual sandbox behavior. Continue to avoid `rovva_dev` until its backup is confirmed.

### Payment simulator implementation — 18 October 2026

- Added `server/paymentSimulator.js`, a controllable internal fake-money flow using existing ledger primitives. It creates persistent pending deposits and held withdrawals; supports success, failure, cancellation, pending/timeout, mismatch review and reversal review. Simulator entries use the `internal_simulator` provider and fake-funding ledger account; it creates no Chapa request or provider-clearing entry.
- Added authenticated account endpoints `POST/GET /api/wallet/simulation/payments`, `POST /api/wallet/simulation/payments/:id/resolve`, and `GET /api/wallet/simulation/payments/:id`. Endpoints require the synthetic development principal, explicit `ROVVA_PAYMENT_SIMULATOR=1`, PostgreSQL as the default store, and a database name ending `_test`; production, historical replay and JSON store are rejected. Ownership is enforced by ledger lookup. The transaction ID is deterministic per user/idempotency key, and concurrent creates are serialized.
- Added the guarded launcher `npm run sim:payments`. It derives connection credentials from backend `.env`, switches only to the pre-existing `rovva_internal_20261018_test`, checks that migration 013 exists, enables dev auth and simulator flags, and listens on localhost. It does not migrate/create/drop a database or print credentials.
- Frontend has an opt-in internal simulator view when started with `VITE_PAYMENT_SIMULATOR=1` in Vite development mode. It adds simulated deposit/withdrawal creation and outcome controls to the existing payment modal. Posted movements remain in wallet activity; pending/failed simulated deposits appear there as requested amounts with an explicit “No balance change” label. Disable simulator mode when testing Chapa.
- New PostgreSQL test passed **2/2** on `rovva_internal_20261018_test`, covering guards, duplicate concurrent create/settle, idempotency conflict, ownership, pending recovery through a new service instance, release/finalization, insufficient funds, reconciliation and ledger verification. Existing Chapa route tests passed **14/14** with injected mocks. Frontend tests passed **40/40** and Vite production build succeeded.
- Full backend suite rerun was attempted, but the environment's automatic approval service refused the elevated local PostgreSQL test launch after its usage limit was reached. No execution occurred from that refused command. The previous full-suite result, **194/194**, predates these changes. No `rovva_dev` access occurred.
- Mobile bet-slip glitch found and fixed: `mobileBetSlipTemplate()` existed, and event selection handlers maintained its open/closed state, but `render()` never inserted the template into the page. The compact sidebar is hidden below 900px, leaving mobile users without a ticket. The template now renders on phone widths when a selection exists, and selecting from the home event card carries the open slip into the match page. Frontend tests remain 40/40 and the production build succeeds.
- Local end-to-end acceptance on 18 October: started `npm run sim:payments` and Vite with `VITE_PAYMENT_SIMULATOR=1`; Vite returned HTTP 200. Using the API with a fresh synthetic development identity: same-key deposit retries returned the same operation; success plus repeated success credited exactly once (available 110000 minor units); a 5000-minor withdrawal was held, timed out, then failed and released (available 110000, held 0); a pending deposit timeout did not change available funds; `verifyLedger()` returned `ok: true` on `rovva_internal_20261018_test`. The first acceptance attempt exposed a missing duplicate flag in the repeated-resolution response; fixed and reran successfully. The launcher now also disables the unrelated synthetic match/chat generator.
- Remaining payment work: complete the history projection for all payment states (pending/failed simulated deposit rows have already been added); extend independent-user, expiry and process-restart evidence; obtain review from the backend ledger owner before generalizing provider accounting or schema. The Chapa-specific intent store was not edited due to current ownership restrictions. See numbered tasks 2.4 and 3.4–3.5.

## Risks and explicit unknowns

Latest LAUNCH-1 progress, 18 October: **1.1.1–1.1.4 completed** in the [route map, coverage and gap report](acceptance/LAUNCH1_BET_LIFECYCLE_REPORT.md). Existing targeted quote/retry/replay/provider/privacy/cash-out checks passed **41/41, zero failed/skipped**. These used JSON/stub/provider fixtures and did not connect to PostgreSQL. Actual route-level PostgreSQL correction, crash-recovery and the full 39-case financial matrix remain unrun. No application/protected-owner code or database was changed in task 1.1. Next task: 1.2 contracts and exact owner handoffs.

- All test counts above are dated recorded results; this documentation research did not rerun tests or establish a new full-suite acceptance result.
- The user’s earlier Chapa test keys were exposed in chat; rotate/revoke them before any continued sandbox use and keep replacement keys out of chat, frontend code, screenshots and logs.
- Chapa's displayed country/currency error does not prove the US location is the cause; merchant configuration/provider support must confirm it.
- ELS's future API, reporting fields, cadence, retention, security protocol and legal requirements are not known. The local lab is intentionally adaptable and is not an ELS integration.
- BetConstruct marketing/sales material does not settle wallet ownership, API behavior, liability, managed-risk scope, or regulatory responsibility. Get signed technical/commercial terms.
- This plan does not decide Ethiopian licensing, age limits, AML/KYC, responsible gambling, tax, data localization, or whether a particular gambling product is lawful. Obtain qualified local legal advice before enabling real-money functionality.
