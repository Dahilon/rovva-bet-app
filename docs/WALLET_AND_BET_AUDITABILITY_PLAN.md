# Rovva Wallet and Bet Auditability Plan

**Decision record:** 6 October 2026  
**Scope:** `RovvaBetApp` and `rovva-bet-backend`  
**Status:** Phase 0 source audit complete; persistent-database verification remains unrun.
**Operating boundary:** Synthetic demo users and fake ETB only. This plan does not authorize real-money wagering, deposits, withdrawals, custody, or collection of real KYC documents.

## 1. Objective

Make every demo bet and every wallet movement explainable from placement through final settlement. A user should be able to see what price they accepted, what happened to their stake, and why the final wallet balance changed. An operator should be able to reconstruct the same sequence from durable records, including after an application restart.

This is the next financial-control task because the product already has a sportsbook interface, accepted bets, positions, history, wallet views, odds updates, and simulated settlement. Those screens are trustworthy only when they tell the same story as the backend records.

The implementation should preserve Rovva's current UI style and supplier-neutral architecture. Begin with one football 1X2 demo bet lifecycle and its wallet entries. Do not expand markets as part of this task.

## 2. What the Kenya research contributes

Kenya is a useful systems reference because its market has operated for years and the Gambling Control Act 2025 and 2026 operating regulations describe the records and controls expected in a regulated online operation. It is a design benchmark, not a proxy for Ethiopian law.

The Kenyan Act addresses player accounts, funds credited to those accounts, authorization of wagers against available funds, permitted debits, withdrawals, payout registers, and coverage of aggregate player balances. The operations regulations call for accurate records of accepted and settled tickets, financial transactions, player accounts, complaints, and dispute resolutions. They also describe tamper-evident system/user audit logs, real-time regulator monitoring interfaces, fund separation, odds/terms transparency, and prompt settlement under published rules. ([Gambling Control Act, 2025](https://new.kenyalaw.org/akn/ke/act/2025/14/eng%402025-08-20/source); [Gambling Control (Conduct of Gambling Operations) Regulations, 2026](https://gra.go.ke/wp-content/uploads/2026/03/18.03.26-GRA-THE-GAMBLING-CONTROL-CONDUCT-OF-GAMBLING-OPERATIONS-REGULATIONS-2026.pdf))

**Current-status caution:** Kenya's Act and regulations are relatively new. Reporting describes litigation over licensing provisions, and an October 2026 judgment date; this plan has not verified the judgment or a current official license register. We use the Act and published operations regulations for system-design lessons, not as a claim that every new Kenyan licensing requirement is settled or universally applied.

The transferable lesson is operational: make tickets, money movements, account totals, rules, and support cases traceable to each other. Do not copy Kenya's tax, licensing, ownership, capital, or regulator-integration requirements into Rovva as assumptions.

## 3. Ethiopia boundary and assumptions

- The Ministry of Justice lists Ethiopia's Sports Betting Lottery Licensing Directive No. 856/2014. The accurate framing is that Ethiopia has had a licensing framework, while the current authorization route and operating status are separate questions. ([Directive listing](https://justice.gov.et/en/directives/sports-betting-lottery-licensing-directive-no-856-2014/))
- Ethiopian state media reported the revocation of sports-betting licenses effective in December 2025. Later reporting attributed to ELS a statement that no sports-betting organization was then legally licensed. We do not have verified direct written confirmation of a reopened application path, launch date, technical specification, or reporting schema. ([EBC report](https://www.ebc.et/Home/NewsDetails?NewsId=3539); [July 2026 report](https://igamingbusiness.com/legal-compliance/ethiopia-betting-ban-regulatory-uncertainty/))
- Ethiopia's Personal Data Protection Proclamation No. 1321/2024 is listed as in force. Privacy engineering therefore belongs in current design even while real-money gambling is gated. ([Ministry of Justice](https://justice.gov.et/en/law/personal-data-protection-proclamation/))
- AML, KYC, customer-fund safeguarding, payments, retention periods, regulator exports, and technical certification must be checked against authoritative Ethiopian requirements and counsel before production. This document deliberately does not invent those requirements.
- The existing Rovva balances and activity remain fake ETB. Demo behavior must be visibly identified as simulation and isolated from any future real-money configuration.

## 4. Desired record model

First inspect the existing schema and code. Reuse correct structures and add only the gaps found. Do not create a second source of truth just to match terminology in this document.

### Bet receipt

Each accepted bet should be reconstructable with:

- stable bet ID and user/account ID;
- event, market, selection, period, and rules/version identifiers;
- participant names and event snapshot sufficient to render historical details;
- accepted decimal odds, stake in integer minor units, currency, and accepted gross return;
- quote ID/version, bookmaker/provider identity, source timestamp, and Rovva receipt/acceptance timestamps;
- explicit lifecycle status and settlement/result version when settled;
- provider decision/reference where relevant, or an explicit `simulation` source for fake-money execution.

Accepted price and terms are historical facts. Current market prices may update a position valuation, but must never overwrite the accepted receipt.

### Wallet journal

Every balance-changing operation should have a durable, uniquely identified record with:

- user/account ID, transaction ID, transaction type, integer minor-unit amount, currency, created time, and effective time;
- status and an idempotency key for retried commands;
- linked bet/payment/settlement reference and correlation ID where applicable;
- actor/source and reason for administrative or corrective actions;
- a reversal or adjustment relationship instead of editing a posted record in place.

For the first slice, verify whether the existing store already provides double-entry postings and account-level balance derivation. If it does, preserve it. If it does not, propose the smallest migration that enforces balanced postings transactionally. A displayed balance must reconcile to the durable journal; it must not be an independent mutable number.

### Operational audit trail

Record important state transitions—quote created/expired, bet submitted/accepted/rejected, stake reserved/released/consumed, result applied/corrected, settlement posted/reversed, withdrawal/deposit state changed, support adjustment made—with timestamp, actor, entity, reason, correlation ID, and schema version. Avoid putting credentials, payment secrets, or unnecessary sensitive identity data in logs.

## 5. Invariants to preserve

1. A request retry cannot create a second bet, debit, payout, or refund.
2. A user cannot spend more than their available demo balance, including under concurrent requests.
3. An accepted bet has a complete immutable record of price, selection, stake, market terms/version, and acceptance time.
4. Each bet lifecycle transition is valid; contradictory states are rejected.
5. A rejected bet creates no permanent stake debit. Any temporary reservation is released exactly once after rejection is confirmed.
6. A pending or ambiguous operation is not shown as accepted or rejected without evidence; it can be recovered by stable ID after restart.
7. Settlement is idempotent. A duplicate result or callback cannot pay twice.
8. A correction appends a traceable reversal/delta; it does not erase the original decision.
9. Per-user balance equals its journal-derived balance. Across the demo system, debits and credits reconcile under the chosen accounting model.
10. Current odds and accepted odds are separate fields and labels in both API and UI.
11. A user's positions, history, wallet journal, and exports never leak another user's records.
12. Demo ETB and synthetic users cannot be mistaken for real funds or verified customers.

## 6. Chronological work plan

### Phase 0 — As-is audit and lifecycle map

Trace the real code paths before changing schema:

1. Map bet placement from frontend action through API validation, quote checks, database transaction, response, and UI state.
2. Map wallet balance reads and every debit/credit path: placement, rejection, settlement, void/refund, correction, cash-out, and any demo deposit/withdrawal controls.
3. Identify tables/migrations, transaction boundaries, idempotency controls, account ownership checks, event snapshots, odds fields, timestamps, and audit logs.
4. Compare My Bets Positions, Orders, History, wallet activity, bet detail, and backend records to identify duplicated or missing truths.
5. Record which paths are persistent, local-only, synthetic, or provider-backed. Flag any frontend balance/position state that can appear without authenticated ownership.

**Deliverable:** a one-page lifecycle/data map and gap list. No migration until it identifies an actual invariant gap.

### Phase 0 findings — static source review (6 Oct 2026)

This is a source-code audit only. No local database was queried, no transaction was exercised, and no tests were run. Therefore these findings describe the current implementation, not the state of every running environment.

**Current lifecycle map**

`event/selection → POST /api/quotes → provider quote + persisted quote/event → POST /api/bets with quote and idempotency key → provider.placeBet → application bet/debit calculation → PostgreSQL accept transaction (bet + negative ledger row + wallet balance update + audit event) → response → frontend reloads wallet/bets/ledger → Positions/History/Wallet views.`

Settlement follows `authorized settlement request → application result/credit calculation → PostgreSQL transaction (locks bet and wallet; writes settlement, optional ledger credit, wallet projection, audit event) → frontend account reload`. Cash-out offers, by contrast, are held in a process-memory `Map` and disappear on restart.

**What is already sound in the PostgreSQL path**

- Stakes and returns use integer minor units in the domain/store layer; PostgreSQL stores the wallet amount as `BIGINT`.
- Bet acceptance writes the accepted bet, stake ledger entry, wallet balance projection, and audit row in one SQL transaction. It locks the wallet row with `FOR UPDATE` and rejects an insufficient balance.
- Settlement locks the bet and wallet, writes the settlement and any credit ledger row, and updates the wallet in one transaction. A partial unique index prevents more than one non-correction final settlement per bet.
- User bet and ledger queries filter through the authenticated user/wallet ID. Frontend account state is cleared on sign-out and loaded from the backend when a user is present.
- Bet records retain accepted odds, quote ID, stake, gross return, market/selection identifiers and acceptance time; quote rows retain the odds and quote/expiry timestamps. Current market refreshes do not overwrite those stored bet odds.
- Real-money execution is explicitly disabled (`REAL_MONEY_ENABLED = false`).

**Material gaps to address before expanding the feature**

1. **Provider call precedes durable acceptance.** `/api/bets` invokes `provider.placeBet()` before the balance is finally checked and before the database transaction. A retry or concurrent request can call that side effect again before the SQL idempotency check. Current providers are simulators, so this is a demo correctness issue today; with an external execution provider it could create an externally accepted wager without a matching Rovva debit/receipt. Real-provider integration must use a durable idempotent attempt/status-recovery design and provider-supported idempotency or reconciliation; do not simply move the call and assume atomicity across services.
2. **Idempotency does not bind the key to request contents.** The route returns an existing bet for a repeated key without checking that event, selection, quote, and stake match the first request. The SQL uniqueness constraint is global on `idempotency_key`, while the lookup is user-scoped. The client-generated key may make collisions rare, but the API should persist a canonical request fingerprint and reject same-key/different-payload reuse; uniqueness should be deliberately scoped to the account/operation.
3. **Audit context is constructed but discarded.** The route prepares request ID, user, event, quote, displayed odds, canonical selection, and source context, and passes it in `auditEvent`; PostgreSQL insert writes only `id`, `action`, `entity_id`, and `created_at`, omitting the migration's `metadata` column. Normal quote issuance/rejection is not durably logged in the same way as replay. Thus the current audit row cannot reconstruct the decision chain claimed by the plan.
4. **Balance is a mutable projection, not journal-derived.** Each movement has one signed wallet ledger row plus `balance_after_minor`; the transaction mutates `wallets.balance_minor`. No double-entry posting/account model exists in the inspected schema. This can be acceptable for a bounded fake-money demo if reconciliation is enforced, but it is not yet a complete accounting ledger. First add a reconciliation invariant/test; only then decide whether to introduce balanced postings.
5. **Correction is not wired end-to-end.** A domain helper can calculate a correction, but no correction API/store flow was found. The database supports a `corrected` settlement marker, yet current settlement code prevents ordinary repeats and only has a simple uniqueness exception for correction records. Do not present corrections as supported until the compensating wallet movement and full audit chain are persisted atomically.
6. **Cash-out quote lifecycle is volatile.** Quotes and their `consumed` flag live in memory; the accept route marks the offer consumed before the database transaction succeeds. This is demo-only and restart-sensitive. Either label it as ephemeral simulation or persist an idempotent cash-out attempt before treating it as a reliable lifecycle feature.
7. **Historical identity/provenance is incomplete.** The bet persists the event ID and selection label, while the public API attaches an event snapshot from the in-memory team-asset registry. The quote row stores price and times but not bookmaker/source identity. Historical views can therefore depend on currently available event metadata and do not fully identify the exact source offer.
8. **Persistence modes differ materially.** The PostgreSQL implementation uses row locks and SQL transactions. The JSON development store performs in-process mutations and a file save without cross-process transactional locking. Results from the JSON mode must not be treated as evidence of PostgreSQL concurrency or restart guarantees.

**Recommended first implementation slice:** close gaps 1–3 only for the existing fake-money 1X2 flow: bind idempotency keys to request payloads; make provider execution explicitly simulated and ordered so rejected/duplicate requests cannot create duplicate simulated executions; persist the relevant audit metadata and quote issuance/rejection with correlation IDs. Then test acceptance, same-key replay, changed-payload replay, two competing stakes, restart, and user isolation against the actual PostgreSQL-backed local app. Keep external bookmaker execution out of scope.

**Industry pattern checked against primary references:** PostgreSQL documents row locks as protecting selected rows through transaction completion; Stripe's idempotency API replays the original result and compares parameters for key reuse; OWASP distinguishes business transaction/audit trails from general security logs and recommends enough attributable chronological information to reconstruct operations without logging secrets. These are design references, not requirements to clone a vendor implementation. ([PostgreSQL row locking](https://www.postgresql.org/docs/17/explicit-locking.html); [Stripe idempotent requests](https://docs.stripe.com/api/idempotent_requests); [OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html))

### Phase 1 — Close the single-bet record loop

For the existing football 1X2 fake-money flow, make the accepted bet receipt and wallet journal link by stable IDs. Ensure accepted odds/terms are snapshotted, user ownership is enforced server-side, amounts use integer minor units, and retries cannot duplicate effects. Add only necessary migrations with a safe path for existing demo records.

**Deliverable:** one persistent accepted demo bet that can be reconstructed from database records after backend restart.

### Phase 2 — Make every lifecycle outcome consistent

Connect accepted, rejected, settled-win, settled-loss, draw/void, and correction paths to the same explicit state machine and journal. Reconcile bet stake/return amounts with wallet postings. Make repeated or out-of-order operations safe and visible for review.

**Deliverable:** deterministic lifecycle behavior and no unexplained balance differences across supported outcomes.

### Phase 3 — Account UX and support evidence

Keep the current visual language, but make the account surfaces consistent:

- **Positions:** open bets, accepted odds, current quote/freshness, and potential return clearly distinguished.
- **History:** final status, accepted odds, stake, return/refund, settlement time, and event/team identities from saved snapshots.
- **Wallet activity:** deposits/withdrawals in demo mode, stake debits, payouts, refunds, reversals, and adjustments with status and related bet ID.
- **Bet detail:** readable receipt and timeline; explain correction/void reasons without exposing internal secrets.
- **Orders:** retain as zero/empty while there are no pending sportsbook requests. Do not place accepted fixed-odds bets there or fabricate exchange limit-order data.

Add a user statement export only after verifying ownership, stable record ordering, currency formatting, and that export values agree with on-screen totals.

### Phase 4 — Reconciliation and operator diagnostics

Provide a restricted demo-only reconciliation report that compares:

- journal-derived user balances with displayed balances;
- each accepted bet with its stake debit/reservation and eventual settlement entries;
- aggregate ledger postings and transaction totals;
- unresolved, duplicate, failed, or ambiguous operations;
- synthetic/provider data provenance and generation time.

Exports should be versioned and auditable, but must not be described as regulator-compliant until Ethiopian requirements are confirmed.

## 7. Verification plan for implementation

When implementation begins, add or update tests for:

- normal accepted bet and exact wallet journal entries;
- duplicate idempotency key and duplicate settlement;
- insufficient balance and two concurrent requests competing for the same funds;
- rejection, quote change, expiry, and temporary reservation release;
- win, loss, void/refund, and correction/reversal;
- restart between request and response, including ambiguous pending state;
- user A cannot read, mutate, or export user B's bet or ledger;
- accepted odds remain fixed while current odds change;
- frontend summary, History, wallet activity, and exported statement reconcile to backend values.

The main exit check is a repeatable one-match run with a known starting balance: place a fake bet, restart the backend, apply a result, restart again, and prove that the same bet receipt and final balance can be reconstructed with no duplicate or unexplained postings.

Testing is for fake-money correctness only. It does not prove production security, legal compliance, payment settlement, or bookmaker execution.

## 8. Completion criteria

This task is complete when:

- the code audit's material record/ownership gaps are fixed or explicitly documented as blocked by missing authority;
- each supported lifecycle operation is idempotent and transactional;
- the wallet balance is explainable from durable records;
- accepted terms survive odds updates and restarts;
- bet, wallet, and history views agree for every supported outcome;
- account data is scoped to the correct user;
- reconciliation detects injected inconsistencies;
- frontend and backend test suites plus production build pass;
- documentation records the implemented behavior, migration notes, tests run, and remaining Ethiopia-specific unknowns.

## 9. Out of scope and later gates

Do not include in this task:

- real-money wallet, deposits, withdrawals, payment gateway, custody, or customer funds;
- collecting or storing real identity documents;
- hardcoded Ethiopian licensing, tax, AML, retention, or reporting assumptions;
- an exchange order book, limit orders, multi-bet batch execution, or cash-out trading model;
- new sports/markets, odds providers, or supplier selection;
- claims of real bookmaker acceptance, real customer activity, or regulator approval.

Before any real-money path is considered, independently establish the current Ethiopian authorization route, eligible operator structure, approved payments/banking, KYC/age and AML duties, data localization/retention, responsible-play controls, technical certification, regulator reporting, and supplier rights with authoritative sources and qualified local counsel. A code-ready interface does not satisfy those gates.

## 10. Progress log

Update this section after each implementation session. Keep evidence and failures; do not replace unresolved work with completion language.

| Date | Phase | Change/evidence | Tests/build | Remaining gap |
|---|---|---|---|---|
| 6 Oct 2026 | Plan created | Kenya/Ethiopia research translated into fake-money wallet/bet auditability plan | Not run; planning document only | Static source audit was subsequently completed; DB state remains unverified |
| 6 Oct 2026 | Phase 0 static audit | Traced quote, bet, wallet, ledger, settlement, auth scoping, and account reload in source; recorded eight material gaps above | No database inspection or tests run; read-only source review | Verify actual migrations/database state, then implement the first fake-money slice |
| 6–7 Oct 2026 | Phase 1 reliability slice | Added per-user idempotency fingerprints, same-key/different-payload conflicts, durable PostgreSQL audit metadata, issued/rejected quote and bet audit events, and read-only quote validation for local fake-money bets. PostgreSQL tests now inject the deterministic mock provider so they do not depend on the developer's external odds API key. | `npm test`: 123 passed, 7 PostgreSQL-only tests skipped without a DB URL. `npm run test:postgres` on isolated PostgreSQL 16 scratch DB: all 7 passed, covering concurrent first quotes, idempotent double-submit, balance-spend race, chat/account isolation, synthetic-user cleanup, end-to-end simulated bet/ledger reconciliation, and translations. Scratch DB `rovva_codex_test_20261007` was removed after testing. On 7 Oct, applied migration 011 to `rovva_dev`; verified it remains current. Frontend opened Arsenal–Leeds. Read-only SQL confirmed the existing ETB 10 Arsenal home bet is accepted and has one linked ledger entry and one matching bet audit event. | No new user bet was submitted because the development account already had positions. A controlled UI one-bet/retry test remains; real-money execution readiness is not implied |

## 11. Related project references

- [Current API-to-license execution plan](ETHIOPIA_API_TO_LICENSE_EXECUTION_PLAN.md)
- [Current-state and recovery audit](CURRENT_STATE_AND_RECOVERY_PLAN.md)
- [Sportsbook simulation build roadmap](SPORTSBOOK_SIMULATION_BUILD_ROADMAP.md)
- [Build/own/buy and real-money gates](BUILD_OWN_BUY_LAUNCH_PLAN.md)
- [Product and engineering docs index](README.md)
