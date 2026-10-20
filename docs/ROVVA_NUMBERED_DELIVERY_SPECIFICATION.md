# Rovva: numbered internal build and supplier integration specification

**Scope update, 19 October 2026:** Follow [Product scope and supplier boundaries](PRODUCT_SCOPE_AND_SUPPLIER_BOUNDARIES.md) for current supplier and wallet decisions. The fixed sequence and responsibility assignments below are historical proposals; retain task IDs and acceptance evidence without treating unbuilt work as complete.

Planning update: 18 October 2026. Owner: Dahilon. Parent: [Rovva launch master plan](BETCONSTRUCT_ROVVA_LAUNCH_MASTER_PLAN.md). Operational evidence: [internal execution log](INTERNAL_BUILD_EXECUTION_PLAN.md).

This document specifies future work. Writing a requirement here does not establish that it has been implemented, tested, approved or certified. This update changes documentation only.

## 0. Decisions, ownership and research evidence

### 0.1 Product and delivery decision

Rovva is a custom customer and operator platform using a purchased managed sportsbook. Keep the current Node/PostgreSQL architecture and existing mobile-oriented UI. Reuse the implemented identity boundary, ledger, payment state machine and bet persistence. The immediate task is to verify existing betting flows and identify gaps. Extend existing fixtures/test adapters only when a specific acceptance case cannot be exercised. A new standalone simulator is not a delivery milestone.

Work sequence: **1 existing bet lifecycle → 2 customer/account experience → 3 operator/finance → 4 reporting lab → 5 reliability/security → 6 Chapa sandbox → 7 BetConstruct sandbox/integration → 8 controlled launch**. Steps 2–4 can overlap after their state/data contracts are agreed. External commercial/legal questions are pursued in parallel; they do not require waiting for Step 5. Chapa and BetConstruct are the final vendor integrations; BetConstruct is last. Live activation follows all release gates, rather than occurring just because a sandbox adapter works.

### 0.2 Responsibility boundary

| Area | Rovva owns/builds | Supplier provides or decides | Unresolved dependency |
|---|---|---|---|
| Customers and product | Responsive web, future mobile clients, account access, customer history, support, eligibility/restriction enforcement | Identity/KYC services only if separately contracted | Applicable eligibility and account rules; production identity/recovery design |
| Customer money | Accurate ledger records, available/held/pending display, receipts, reconciliation and treasury controls | Payment processor moves money through its supported rails | BetConstruct single-wallet versus transfer-wallet contract; authoritative balance arrangements |
| Sportsbook | Presentation, integration orchestration, stable mappings, status recovery, financial posting and reconciliation under the agreed wallet contract | BetConstruct catalogue, prices, acceptance decisions, ticket/outcome/correction data under purchased scope | Actual API, wallet protocol, market/rule coverage, entitlement and settlement authority |
| Trading/risk | Consume and enforce supplier decisions; Rovva financial, account and payment controls | Paid managed trading and betting risk to the extent specified in the contract | Hours, exposure policy, escalation, override rights, liability and pricing |
| Deposits/payouts | Durable intents, authentication, validation, holds, callbacks, workers and user support | Chapa approved methods, checkout/charge flow, payout processing and verification | Correct API version, merchant country/currency, business approval, methods and funding |
| Operations/security | Staff roles, audit, deployment, access, monitoring, recovery and incident response | Supplier service operations and incident support for its own systems | SLAs, maintenance windows, support contacts and responsibility during an outage |
| Regulation/tax | Records, configurable policy, reviewed metrics, reporting pipeline and lawful submissions | ELS/other authorities define official requirements; vendors supply their evidence | Current authorization, schema, tax bases/rates, cadence, certification, retention and hosting rules |

The preferred wallet design is Rovva-authoritative single-wallet accounting. It remains a proposal until BetConstruct confirms its supported integration. Define one stake-debit owner: Rovva request orchestration or the provider wallet callback. Both cannot independently debit the same bet. A transfer-wallet model needs explicit transfer records and separate reconciled balances. Build neutral records now; defer vendor-specific accounting assumptions.

### 0.3 What the existing evidence establishes

- Identity isolation and the PostgreSQL double-entry ledger/state machine exist. Existing `acceptBetTransaction` and `settleBetTransaction` already post through that ledger. These are starting points for verification, not reasons to rebuild them.
- The isolated scratch database previously passed 194/194 backend tests and 24/24 PostgreSQL tests on 18 October, before subsequent simulator changes. The later full-suite rerun was blocked by environment approval limits. Those numbers are dated evidence, not a claim about every current file.
- The payment simulator's targeted PostgreSQL checks passed 2/2; the local HTTP exercise verified duplicate creation, one-time credit, withdrawal timeout/failed release and ledger invariants. Frontend checks recorded 40/40 and a successful build. This does not prove the entire payment scenario matrix, actual process-crash recovery, production security or Chapa sandbox behavior.
- The payment simulator is an opt-in development tool using an isolated `_test` database and fake funds. Keep it outside ordinary customer operation. Existing JSON replay remains UI/test material, not proof of financial correctness.
- Known follow-ups include audited financial posting for payments parked for review, fees/rounding policy, complete transaction-history semantics, background status recovery and definitive vendor contracts. Verify current code before assigning any older brief's gap as still open.

### 0.4 Research: published practices we can actually substantiate

Public engineering posts and official API documentation reveal particular behaviors. They do not reveal the complete private architecture of leading sportsbooks. The design below adapts documented controls to Rovva; it does not claim that every large app implements the same architecture.

| Evidence | Documented practice | Rovva decision/inference |
|---|---|---|
| [Monzo: safe payment processing](https://monzo.com/blog/2022/02/08/processing-payments-safely-at-scale) | Uses internal checks alongside reconciliation with settlement-account records; exceptions need acknowledgement and resolution evidence. | Add independent financial checks and a daily close, beyond checking that ledger debits equal credits. |
| [Monzo: balance calculation](https://monzo.com/blog/2022/02/18/how-we-calculate-balances) | Describes inconsistent balance definitions across systems and the need to standardize calculations. | Define every balance/metric once and share the definitions across UI, finance and reporting. |
| [Stripe: idempotent requests](https://docs.stripe.com/api/idempotent_requests) | Identifies repeated operations using keys and validates repeated parameters. | Store operation identity and fingerprint; distinguish create-result replay from current status lookup. Stripe's retention details are not Rovva's retention policy. |
| [Stripe: webhooks](https://docs.stripe.com/webhooks) | Documents repeated/out-of-order events, signature checking and asynchronous processing. | Use durable event ingestion and status recovery. Chapa's signature algorithm must follow Chapa's contract, not Stripe's. |
| [GR8 Tech: wallet transactions](https://sport-docs.gr8.tech/wallet/seamless-wallet/perform-transaction/overview) | Specifies replayable wallet responses, including declines, and transaction-level duplicate handling. | Test duplicated declines as well as duplicated successful debits. This is comparative evidence, not BetConstruct's protocol. |
| [GR8 Tech: retry/rollback](https://sport-docs.gr8.tech/wallet/seamless-wallet/perform-transaction/rollback-and-retry-logic) | Describes operation-specific retries, rollback and escalation. | Establish our retry ownership and unknown-outcome handling; obtain BetConstruct's exact retry budget separately. |
| [GR8 Tech: corrections](https://sport-docs.gr8.tech/wallet/seamless-wallet/requests-flow/settlement-corrections) | Explicitly considers corrections when funds have already been spent and divergent provider/wallet states. | Require an approved deficit/restriction/reconciliation policy before enabling corrections in production. |
| [Sportradar: feed recovery](https://docs.sportradar.com/uof/error-handling/recovery-using-api) | Recovery can replay messages and restore latest market state without supplying every historical quote. | Separate current-state recovery from chart-history completeness. Its protocol is not a proposed Rovva dependency. |
| [Sportradar: bet stop](https://docs.sportradar.com/uof/data-and-features/messages/event/bet-stop) | Suspended prices can remain visible while ticket acceptance is disabled. | Model visibility and bet availability separately; derive future thresholds from BetConstruct's contract. |
| [AWS: transactional outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html) | Connects database commits with durable downstream event publication and addresses duplicate delivery. | Commit reporting events with financial changes, then deliver asynchronously with deduplication. |
| [PostgreSQL 14: locks](https://www.postgresql.org/docs/14/explicit-locking.html) | Describes locking and deadlocks. | Preserve the existing reviewed wallet/transaction lock order; prove contention behavior with realistic races. |
| [OWASP: object authorization](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/) | Record identifiers are not authorization; requests need object-level permission checks. | Recheck ownership on customer receipts, tickets, intents, statements and staff actions. |
| [Google SRE: monitoring](https://sre.google/sre-book/monitoring-distributed-systems/) | Explains latency, traffic, errors and saturation as core service signals. | Add financial correctness and queue-age alarms alongside service health. |
| [PostgreSQL 14: recovery](https://www.postgresql.org/docs/14/continuous-archiving.html) | Describes base backup plus archived WAL for point-in-time recovery. | Use managed production backup/PITR where appropriate and prove restoration with financial reconciliation. |
| [Web Vitals](https://web.dev/articles/vitals), [WCAG 2.2](https://www.w3.org/WAI/WCAG22/quickref/) | Provide measurable performance and accessibility guidance. | Use measured mobile performance and accessibility acceptance criteria; do not call an attractive screenshot proof of quality. |
| [Chapa: verification](https://developer.chapa.co/integrations/verify-payments), [webhooks](https://developer.chapa.co/integrations/webhooks) | Require transaction verification and describe callback authentication/deduplication. | Validate merchant/reference/amount/currency/mode on the server before value is credited. |
| [Chapa: test/live](https://developer.chapa.co/integrations/test-mode-vs-live-mode), [mobile tests](https://developer.chapa.co/test/testing-mobile), [transfers](https://developer.chapa.co/transfer/transfers) | Describe sandbox/live separation and testing/transfer interfaces. | Match the correct merchant/API version before reusing test numbers or payout examples. |
| [KRA: betting-system interconnection, 18 July 2023](https://www.kra.go.ke/news-center/press-release/1958-betting-sector-records-30-revenue-growth-as-kra-interlinks-firms-to-tax-system) | Describes automated connections between operators and tax systems. | Prepare trustworthy source records and an adaptable reporting transport. Kenya's historical system does not establish Ethiopian requirements. |

### 0.5 Research limitations and decisions requiring outside evidence

The retrieved Chapa developer pages describe V1 endpoints and `charge.*` events; the existing adapter uses `api.chapa.global/v2`, and the user's earlier pasted V2 documentation describes different fields/events. This review did not obtain a confirmed, merchant-specific V2 specification. Do not mix examples, change base URLs, or infer supported test phone numbers from one version into another. Record the docs version, account, environment and provider confirmation at Step 6.

BetConstruct's public service pages are not sufficient technical specifications; some content was not accessible beyond a JavaScript shell. An older public Swarm PDF exists, but is not authority for this negotiated 2026 integration. Request the exact API and wallet docs through onboarding. A data-feed vendor's documentation may assign grading to its client; that must not cause Rovva to build a grading engine when the selected BetConstruct package supplies managed ticket settlement.

This research did not establish a new ELS API, reopening date or legal approval. The Ethiopian status discussion in the parent plan remains a dated research record to recheck with ELS/counsel, not an automatically current launch instruction.

### 0.6 Engineering constraints and definition of done

Every task produces a specific artifact, responsible person and acceptance record. Record expected/actual states, references, environment, database, available/held/pending amounts and ledger verification where relevant. A mocked pass, a skipped test and a supplier sandbox pass must remain distinct. Any reproducible money mismatch or cross-user access blocks the affected milestone. Keep a gap register with severity and reproduction.

Existing parallel ownership remains: do not edit `server/ledger/**`, shared stores, migrations or owner-restricted tests without reassignment. Report necessary changes with the exact affected API/field and reproduction. Keep named owners for customer UI, backend integration, ledger/finance, operations/security and legal/vendor decisions. One person may own several workstreams; financial approval still needs a genuinely separate reviewer.

## 1. Verify and complete the existing bet lifecycle — LAUNCH-1

Expanded execution plan: [Phase 1 bet lifecycle, research and step-by-step acceptance](LAUNCH1_BET_LIFECYCLE_EXECUTION_PLAN.md). It maps the current code, records untested gap hypotheses, expands each task into substeps (`1.1.1`, etc.), and defines the scenario matrix. Status: **1.1 audit complete; 1.2 specification complete; 1.3 next**, supported by the [route/coverage/gap report](acceptance/LAUNCH1_BET_LIFECYCLE_REPORT.md) and [contract specification and owner handoff](LAUNCH1_BET_CONTRACTS_V1.md). Contract implementation remains pending. The 41/41 targeted non-PostgreSQL checks do not sign off the full financial scenarios. This is distinct from the old identity-isolation Phase 1.

Primary owner: backend/integration engineering with ledger-owner review. Starting points: `server/index.js`, `src/application/`, existing sportsbook providers, `server/postgresStore.js`, `server/ledger/`, existing PostgreSQL/concurrency tests. Proposed evidence: `docs/acceptance/LAUNCH1_BET_LIFECYCLE_REPORT.md`. That report is a future artifact, not an existing result.

### 1.1 Trace the current source of financial truth

Map quote → placement → provider/test acceptance → committed ticket/stake posting → result → settlement → history. Record each route, store and callback, including JSON/replay exceptions. Identify browser-driven settlement and fixture-end behavior. Acceptance: one trace links a ticket to its financial transaction and every movement, with no balance maintained independently by the browser.

### 1.2 Define the internal ticket and market identity

Keep stable user, event, market, selection, period and line identifiers. Store a ticket snapshot containing requested/accepted stake and odds, currency, rule version, operation key, provider mapping and timestamps. Avoid mapping by team names. Acceptance: changing names, translations or displayed live prices cannot change the accepted contract.

### 1.3 Define quote freshness and customer consent

Distinguish selection discovery, requested quote and accepted ticket. Handle expiry, suspension, removal and reoffer explicitly. Preserve the stake while asking the user to accept changed terms; do not enter an endless silent refresh loop. Acceptance: the shown confirmation and committed ticket agree, with a stable decline/reoffer reason when they do not.

### 1.4 Prove once-only placement and safe unknown outcomes

Persist the operation before a future supplier call. Replay the creation result for the same key and parameters; reject changed parameters. Use a separate status lookup for current state. A network timeout becomes pending/unknown until reference recovery. Acceptance: double taps, lost responses and concurrent requests yield one accepted ticket or a definite rejection, never two stakes.

### 1.5 Prove reservation, rejection and concurrent spending

For internal tests, an accepted stake moves from available to held. Rejection releases a provisional reservation exactly once, under a defined reservation policy. Race two bets and a withdrawal against one wallet. Acceptance: only affordable operations commit, no funds are stranded, and the ledger rebuild matches cached balances. Actual supplier-debit timing remains subject to the wallet contract.

### 1.6 Prove win, loss, void and payout calculation

Use versioned controlled outcomes through existing test providers. Under the simple full-win rule, a 100 ETB stake at decimal 2.50 returns 250 ETB including stake; a full loss returns zero; a full void returns 100 ETB. Persist the rounding policy and supported rule. Acceptance: each result posts balanced entries once and the user receipt distinguishes gross return from profit.

### 1.7 Prove corrections and out-of-order results

Preserve the original outcome and link a new correction and compensating posting. Duplicate or delayed old events cannot undo a newer accepted version. Test correction before/after a withdrawal. If funds were spent, park the discrepancy under a reviewed policy instead of silently truncating the amount. Acceptance: both outcome versions and the resulting obligation are traceable; no invented production grading decision.

### 1.8 Prove outage, suspension and recovery

Reuse controllable market states to test provider/feed loss, missing updates, kickoff, suspended markets and reconnect snapshots. The server must enforce availability even if the UI is stale. A stopped clock or last historical record is not an official final result. Acceptance: affected bets stop correctly, open tickets remain recoverable, and chart gaps are labelled rather than filled with fabricated quotes.

### 1.9 Prove restart and isolation through the full route path

On an isolated PostgreSQL database, stop the process at persist/send/response/commit boundaries where the architecture permits; recover through stored IDs. Test distinct users and same-user sessions. Recreating a service object alone is insufficient process-crash evidence. Acceptance: committed tickets/history survive and user A cannot see or mutate user B's records.

### 1.10 Sign off the gap register

Use existing scenarios first; add only missing controllability/assertions. For every case record the ticket, expected state, actual state, available/held values, reconciliation item and verifier output. Fix permitted files or hand protected-owner bugs to their owner. Exit: every supported basic lifecycle passes on PostgreSQL; unsupported rules are explicitly hidden/deferred.

## 2. Finish the customer and account product — LAUNCH-2

Primary owner: frontend/account engineering with backend/finance contracts. Existing locations: `src/main.js`, `src/style.css`, `src/api/client.js`, `src/domain/`, `server/security/`, `server/auth.js`. Keep the existing UI; changes should serve a measurable journey.

### 2.1 Production identity, recovery and session behavior

Finish verified contact/session handling, logout/revocation and account recovery with the chosen auth provider. Enforce the principal and record ownership on every private operation. Clear user-specific cached data on account changes. Acceptance: anonymous, expired and wrong-owner requests fail correctly; refreshing a legitimate session restores the correct history.

### 2.2 Eligibility and responsible-play enforcement

Define account states, restrictions, reasons and support paths, with configurable limits/exclusion and versioned consent records. Apply policy in backend bet/deposit/withdraw paths, with separate legal rules for each action. Build the policy framework now; obtain actual thresholds, evidence and provider details before activation. Acceptance: an old session or direct API call cannot bypass a restriction.

### 2.3 Unified balances with precise definitions

Render available, held and pending from the authoritative wallet response. Explain holds for bets versus payouts when the API can distinguish them. Pending-out may already be part of held and must not be added again. Acceptance: UI, receipt, staff view and finance report use the same amount definitions; estimates are labelled.

### 2.4 One history model for operations and posted money

Show attempted/pending/failed payments even when they create no available-balance ledger entry. Distinguish requested amount, posted effect and balance after posting. Keep bet refunds separate from payment reversals and opening fake funding. Define a versioned history projection/API with cursor pagination and stable IDs; it does not become another financial ledger. Acceptance: no double-counting between intent and ledger rows.

### 2.5 Deposit flow within existing UI

Preserve standalone deposit entry, two-decimal ETB display, amount bounds, normalized phone input and a stable submit operation across uncertain retries. Show checkout handoff and return states without technical clutter. Acceptance: display/submitted amount agree, focus does not jump, closing the browser cannot lose the intent, and a return URL alone never grants funds.

### 2.6 Withdrawal flow within existing UI

Keep a separate withdrawal entry with available amount, supported destination, recipient confirmation and fee/net disclosure from authoritative configuration. Show held, submitted, paid, failed and review states accurately. A timeout retains the original request and hold. Acceptance: repeated taps cannot create another payout and final provider failure releases funds once.

### 2.7 Receipts, statements and support references

Every transaction detail includes its status, amount, currency, timestamps, links to the source operation and relevant non-sensitive references. Statements use the same definitions as activity. Pending operations are distinguishable from posted totals. Acceptance: the user can reference a specific issue and finance can reproduce the document's totals at its cutoff/version.

### 2.8 Sports discovery and data availability

Support the contracted sports/markets through clear search, filters, favorites and live/upcoming/finished states. Make timezone and data freshness visible when relevant. Partial errors must not blank unrelated matches. Acceptance: missing odds remain unavailable; suspended/removed selections cannot be placed through a stale page.

### 2.9 Bet-slip state and honest price charts

Maintain selected market, stake and reoffer consent across navigation. Snapshot accepted terms after placement. Charts show actual observed prices at actual timestamps; graph coverage and stale state remain clear. Implied probability from bookmaker odds is not a measured win probability. Keep the fixed-odds product understandable even with a Polymarket-inspired visual style.

### 2.10 Mobile accessibility and performance

Verify 320–430px widths, large numbers, 200% text zoom, keyboard/focus order, labels and English/Amharic layout. Exercise low-end Android, slow network, background/resume and reduced data. Proposed production targets: p75 LCP ≤2.5s, INP ≤200ms, CLS ≤0.1, measured separately for mobile/desktop; laboratory checks are provisional until field data exists. Use WCAG 2.2 AA as an engineering target, not an unsupported legal claim.

### 2.11 Customer notifications and content

Generate payment/ticket notifications from committed backend state. Deduplicate by event and respect preferences; do not treat notification delivery as settlement. Provide support, rules, incident notices and disputes. Retain chat/squads only with moderation/reporting and no synthetic engagement represented as real. Defer extra social or bonus features that delay reliable core journeys.

### 2.12 Customer milestone exit

Run the same deposit → bet → settlement → withdrawal journey across phone/desktop, refresh, logout/login and restart. Record state and amount parity, receipt completeness and accessibility defects. Exit: no unexplained money/history mismatch, cross-account cache leak, trapped pending action or critical mobile control failure.

## 3. Build operator and financial control — LAUNCH-3

Primary owners: operations/finance and backend/security. Existing reconciliation endpoints are a starting point; a full financial resolution workflow is not established by an endpoint that merely closes a case. Proposed locations: `server/operator/`, `server/jobs/`, restricted staff client and finance projections.

### 3.1 Staff identity and roles

Define named support, investigator, finance approver, compliance, platform operations and auditor roles. Require privileged MFA/session controls and server-side permissions. Mask sensitive data by default; audit staff access and exports. Acceptance: support cannot post money and role restrictions hold for direct API calls.

### 3.2 One trace for customer support

Search by customer, payment, ticket and correlation reference. Link the request, provider status, state history, ledger movements, webhook evidence and case. Limit personal data by role. Acceptance: an investigator can explain a disputed amount and its present owner/state without changing it or accessing secrets.

### 3.3 Pending and exception queues

Show age, next retry, attempt count, last definitive evidence, owner and escalation status. Separate network uncertainty, merchant configuration, insufficient funds, provider mismatch and internal invariant failures. Use explicit severity and service targets. Acceptance: no old unknown operation disappears from view because the user closed the app.

### 3.4 Durable recovery workers

Persist jobs, retries and leases; use bounded backoff/jitter, provider rate limits and recoverable claims. Reconcile by stored reference before resubmitting. Retry ownership is operation-specific; never replay payment sends inside a database transaction retry. Acceptance: two workers or a worker crash cannot cause a second payout/ticket.

### 3.5 Audited financial resolution

Separate case investigation, proposed action, second approval and posted correction. A resolution references evidence, old/new state, exact legs and reason. Closing a case does not claim that funds moved. Acceptance: an approved action consumes/releases/credits the correct amount once through the ledger and produces an immutable approval/posting link. Restricted ledger files require the current owner's participation.

### 3.6 Three-way reconciliation and liquidity

Match Rovva ledger/liabilities with processor/provider transactions and bank/settlement cash. Track fees, unsettled receivables, holds, processor reserves and BetConstruct prefunding if applicable. Document timing differences. Acceptance: unexplained differences open cases; a balanced internal ledger is never presented as proof of available payout cash.

### 3.7 Daily close and financial definitions

Define business cutoff in Africa/Addis_Ababa, opening/closing obligations, accepted stakes, returns, voids, pending payouts, fees and adjustments. Separate customer cash flow from betting revenue and contract-defined GGR. Version definitions and closed reports; append amendments. Acceptance: an accountant can recreate one day's totals and explain every difference.

### 3.8 Emergency controls and supplier escalation

Provide authorized pauses scoped to bet acceptance, deposits, withdrawals, sports/markets and accounts, with reason, expiry and audit. Define which actions remain available during a pause, especially status recovery and support. Acceptance: pauses are enforced on the backend and do not silently change tickets or balances.

### 3.9 Operations milestone exit

Rehearse unknown payout, disputed ticket, fee mismatch, spent-funds correction and staff misuse. Produce an owned daily-close runbook and actual review evidence. Exit: no unrestricted balance edits, unowned exceptions or blind resend buttons; financial resolution and escalation are demonstrable.

## 4. Build reporting and the local ELS preparation lab — LAUNCH-3

Primary owners: reporting/backend and finance/security. Proposed locations: `server/reporting/`, durable outbox/jobs and a loopback mock receiver. Extend the parent plan's international precedents. Until official ELS requirements arrive, all schema and transport choices below are Rovva design proposals.

### 4.1 Define the versioned event contract

Use event ID, schema/environment, aggregate ID/sequence, business operation, occurred/recorded time, currency/minor amount, ledger transaction, correlation/provider references and correction parent. Define which events are attempted versus committed. Minimize PII and specify metric meaning. Acceptance: no rejected bet becomes accepted turnover merely because a request was logged.

### 4.2 Commit outbox records with domain changes

Write the reportable event in the same database transaction as the relevant authoritative change. No browser-triggered reports or independent best-effort publish after a financial commit. Migration/ledger changes require owner coordination. Acceptance: crash before commit creates neither record; crash after commit leaves a deliverable event.

### 4.3 Deliver and recover durably

Maintain destination, batch/event IDs, attempts, retry schedule, acknowledgement and rejection reason. Expect at-least-once delivery and deduplicate by stable identity. Lost acknowledgement does not produce another financial event. Acceptance: an offline mock receiver and backend restart recover all eligible events without missing or double-counted totals.

### 4.4 Verify independently against source records

Compare source operation IDs/counts/amounts with outbox, export and acknowledged receiver records at an explicit cutoff. Check per-stream sequence gaps and corrections. Hashes detect changes only relative to a trusted record; matching totals alone cannot detect every substitution. Acceptance: missing, duplicated, altered and substituted records trigger specific exceptions.

### 4.5 Preserve historical evidence and amendments

Keep original payload/evidence hashes, schema version, source cutoff and a versioned manifest. Corrections point to prior events/periods instead of replacing them silently. Define restricted storage, retention and encryption before real data. Acceptance: a corrected prior day can be reconstructed as originally reported and as amended.

### 4.6 Exercise a local receiver contract

Use synthetic data and loopback-only endpoints to test invalid schema, authentication, duplicate batch, out-of-order delivery, partial rejection, missing acknowledgement and complete replay. Report “mock acknowledged” distinctly from regulator acceptance. Acceptance: the receiver cannot mutate wallet balances or grant customer eligibility.

### 4.7 Prepare the ELS handoff packet

Request authoritative schemas, identities, tax/rate bases, cadence, auth/signing, clock/calendar, retention, incident/backfill rules, acceptance tests and operating permissions. Ask who submits—Rovva, BetConstruct or both—and whether reporting unavailability must stop betting. Acceptance: unknown fields remain tracked questions, never fabricated mandatory behavior.

### 4.8 Reporting milestone exit

Demonstrate source-to-receiver reconciliation, tamper detection, outage/restart recovery and closed-period correction with a dated evidence manifest. Exit internally: complete mock pipeline. External ELS integration/certification remains pending until written requirements and an authorized interface exist.

## 5. Security, reliability and operations rehearsal — LAUNCH-4

Primary owners: platform/security with independent reviewer and finance. Prefer managed infrastructure suited to the measured workload; no premature microservice or orchestration rewrite.

### 5.1 Environment and secret isolation

Separate development, test, staging and production databases, credentials, webhook destinations and provider tenants. Prevent production use of dev identities, fake funding, simulator controls or synthetic activity. Rotate exposed credentials and audit access. Acceptance: startup and route tests reject mixed environments; production is provisioned without demo seeds.

### 5.2 Application and API security

Review record/function authorization, token validation, cookies/CSRF where applicable, CORS, rate limits, schema validation and injection paths. Protect high-value flows from account takeover and abuse. Bound provider payload size and processing. Acceptance: independent permission and hostile-input checks cover money, tickets, staff tools and exports.

### 5.3 Monitoring tied to customer obligations

Measure latency/traffic/errors/saturation, plus duplicate postings, ledger failures, pending age, queue lag, feed freshness and reconciliation differences. Trace one operation using a correlation ID without exposing personal data. Acceptance: a failed worker or stale feed triggers an owned, actionable alert; healthy HTTP alone cannot hide a financial failure.

### 5.4 Backup, restore and financial recovery

Set recovery-point and recovery-time objectives from business risk, hosting capability and cost; approve numeric targets before launch. Restore a backup/PITR into a separate environment and reconcile ledger, operations, jobs and outbox. Check provider records after restoration to avoid repeating already executed external sends. Acceptance: timed, recorded recovery meets the agreed objectives.

### 5.5 Deployment, migrations and rollback

Use reviewed changes, reproducible builds, isolated CI databases, staged deployments and backward-compatible migrations. Record migration/schema versions and protect ledger data. Code rollback must not erase financial entries or assume a destructive schema rollback is safe. Acceptance: a failed release can be contained while committed operations remain recoverable.

### 5.6 Capacity and fault rehearsal

Choose an explicit workload: active users, quote refreshes, placements, concurrent wallet operations, callbacks and settlement bursts. State the assumptions; do not invent a market forecast. Exercise provider 429s, latency, DB contention, worker crash and long outage. Acceptance: declared throughput/latency budgets hold and correctness is unchanged under failures.

### 5.7 Privacy and incident procedures

Define data purpose, access, encryption, retention/deletion/legal hold and authorized exports with counsel. Prepare playbooks for payment outage, compromised account/staff credential, data incident, ledger mismatch and incorrect settlement. Acceptance: named responders and supplier contacts complete a tabletop exercise and produce customer communication without leaking sensitive records.

### 5.8 Internal release gate

Maintain a ranked defect register, ownership, remaining risks, acceptance artifacts and rollout/rollback plan. Exit: no unresolved critical financial/security defect, successful restore/reconciliation drill, and accountable support/finance coverage. Test completion alone cannot satisfy external permission or supplier certification.

## 6. Validate the real Chapa sandbox adapter — LAUNCH-6

Primary owners: payment integration/finance with Chapa support. This step follows internal acceptance. The framework for deposits/payouts already exists; review it against confirmed merchant documentation before extending it. Direct Telebirr integration remains separate/deferred.

### 6.1 Resolve API and merchant configuration first

Obtain the correct V1/V2 docs, base URL, credential format, merchant test environment and contract. Confirm merchant country, ETB support, high-risk category, permitted methods and sandbox payout funding. Capture the country/currency error with a redacted reference and timestamp. Acceptance: Chapa identifies the applicable setup and reproducible test cases; geography is not guessed as the cause.

### 6.2 Configure the dashboard and callback path

Confirm Test selection, replacement test keys, permitted API scopes, any IP restrictions and the correct webhook type/secret. Register a controlled HTTPS staging/test callback; localhost is not externally reachable without an explicitly configured route. Avoid broad exposure of operator tools. Acceptance: a signed sandbox callback reaches the right environment and a forged one is rejected.

### 6.3 Confirm the customer payment experience

Use hosted checkout when that is the approved integration; available rails are determined by Chapa and merchant configuration. Show the amount and concise handoff in Rovva. Choose direct charge only after confirming merchant support, authentication flow and data-handling obligations. Acceptance: no unsupported bank choices, duplicate forms or exposed private keys; a successful browser return is still verified server-side.

### 6.4 Validate deposits with provider evidence

Run merchant-supported success/failure/cancel/pending/late-result cases and browser closure/duplicate return. Match provider and Rovva references, owner, amount, currency, mode and final state. Preserve operation identity during unknown outcomes. Acceptance: one verified credit; mismatches open review and no unverified value is granted.

### 6.5 Validate payouts and destination behavior

Use the confirmed test bank/wallet list and recipient formats; confirm fees, min/max limits, available merchant funding, required approval/OTP and verification endpoint. Reserve funds before sending. Acceptance: definitive success consumes a hold once, definitive failure releases once, and timeout retains the hold while status recovery continues.

### 6.6 Validate callbacks, disputes and status workers

Follow the documented version's signature/body/header rules and final verification mapping. Exercise duplicate/missing/reordered events, provider outages, refund/reversal and mismatches. Preserve delivery identity separately from the monetary operation. Acceptance: idempotent effect, reconciled review cases and recovery with no open browser; unavailable sandbox faults are labelled injected rather than provider-tested.

### 6.7 Complete processor reconciliation and support

Compare processor dashboard/export, Rovva operations/ledger and test settlement evidence where available. Document pending items, fees, balance/funding semantics and support escalation. Obtain written confirmation of live sportsbook eligibility, supported rails and commercial limits separately. Acceptance: a dated sandbox report and exact unresolved-provider issue list exist.

### 6.8 Chapa milestone exit

Mark cases pass/fail/unsupported/blocked with provider references and evidence. Only provider-backed cases count as sandbox validation. Production credentials and live enablement remain a release decision at Step 8; test success does not activate real funds.

## 7. BetConstruct as the final supplier integration — LAUNCH-7

Primary owners: integration/backend, BetConstruct technical onboarding and finance. All vendor-specific endpoints, events and limits below await the supplied contract; comparative sources do not specify them.

### 7.1 Obtain the technical and commercial packet

Get sportsbook-only scope, API version, credentials/sandbox, custom frontend rights, wallet model, supported markets/rules, rate limits, security, reports and certification checklist. Confirm managed trading/risk price, hours, liability, prefunding and incident escalation. Acceptance: signed scope resolves the negotiated offer differences and assigns each operation's authority.

### 7.2 Map identity and wallet responsibilities

Map Rovva user to provider player/session without using names or phone as primary identity. Finalize single-wallet or transfer-wallet accounting, currency/rounding and callback authentication. Acceptance: one authoritative debit path, known balance ownership and tested response/rollback semantics; no assumption that a hosted widget satisfies the custom frontend contract.

### 7.3 Integrate catalogue, pricing and recovery

Normalize supplier sports/events/markets/selections and real availability state. Persist actual accepted terms and required observed chart history with licensed retention. Implement snapshots/deltas/reconnect/freshness according to the actual protocol. Acceptance: no stale betting after disconnection and no expectation that a recovered latest quote reconstructs missing historical movement.

### 7.4 Integrate authoritative ticket placement

Translate internal operations to supplier calls with the agreed duplicate/status semantics. Persist supplier ticket/transaction IDs and accepted odds/stake. Handle pending decisions, price changes, limits, rejection and transport uncertainty. Acceptance: supplier ticket/report and Rovva ledger agree; no locally fabricated accepted state when the supplier decision is unknown.

### 7.5 Integrate settlement and correction authority

Consume authenticated provider outcomes, settle once, link correction versions and reconcile missing reports. Apply the agreed rule set, including which markets/features are supported. Resolve spent-funds corrections using the approved policy. Acceptance: win/loss/void/correction evidence survives retries/outages and all supported obligations reconcile.

### 7.6 Connect managed trading/risk operations

Display and enforce agreed restrictions/availability while routing escalations to the supplier. Distinguish betting risk from Rovva's treasury, payment fraud, customer compliance and security responsibilities. Acceptance: market suspension, player limits, emergency pause and supplier support escalation work under the signed operating model.

### 7.7 Reconcile and complete supplier certification

Compare provider ticket/settlement/transaction reports with Rovva records using stable IDs and explicit cutoff. Exercise rejection, duplicate, outage, recovery, correction and any enabled special rules in the supplied sandbox. Acceptance: provider review is complete, exceptions owned, and evidence retained; local mocks do not substitute for this gate.

### 7.8 BetConstruct milestone exit

Enable only the certified sport/market/features and contracted data rights. Keep casino, independent pricing/grading, accumulators, bet builder and cash-out deferred unless explicitly required, purchased and validated. Final exit: supplier-approved integration, financial reconciliation and documented operational support. BetConstruct is the last external supplier integration in this roadmap.

## 8. Controlled launch and ongoing operation — LAUNCH-5 / LAUNCH-8

Primary owner: Dahilon as accountable operator, with Ethiopian counsel, accountant, finance/security reviewers and supplier contacts. External discovery runs now in parallel; activation follows the gates below.

### 8.1 Confirm actual authorization and obligations

Obtain written ELS/licensing, eligibility, AML/customer verification, responsible-play, advertising, tax, privacy/hosting and reporting requirements that apply to the product. Record source, effective date, reviewer and implementation mapping. Acceptance: current authorization is supported by official evidence; an old licence, press report or supplier sales assurance is insufficient.

### 8.2 Complete the actual ELS connection if required

Map the neutral reporting contract to the authorized schema/transport, implement required outages/acknowledgements/signing, and complete supplied test/certification steps. Reconcile responsibilities with BetConstruct. Acceptance: required regulator evidence exists; mock receiver success is clearly distinct.

### 8.3 Fund and operate the business

Approve the liquidity/reserve policy, merchant/supplier funding, fees, customer liabilities and daily-close responsibilities using rollout assumptions and written terms. Model low/high payout demand and revenue shortfall. Acceptance: customer obligations have a funding plan; forecast revenue and internal ledger equality are not treated as cash.

### 8.4 Staff support, fraud and financial review

Name support coverage, financial approvers, compliance/security escalation and supplier contacts. Run disputed payment/ticket and suspected-account-takeover cases. Acceptance: urgent cases have an owner and a second qualified reviewer exists for sensitive financial correction, with no shared staff credentials.

### 8.5 Release the production environment

Provision approved hosting and isolated production identity, database, keys, callbacks and least-privilege services; verify clean seed-free configuration and backup/monitoring. If native apps are part of launch, confirm distribution requirements separately. Acceptance: deployment evidence and go-live signoffs cover all mandatory internal/external gates.

### 8.6 Start a limited authorized cohort

Set approved users, supported sports/markets, payment limits, exposure and monitoring thresholds. Assign stop/rollback authority and customer communication. Expand using observed correctness, completed reconciliation and support capacity. Acceptance: first real records reconcile daily before broader distribution.

### 8.7 Review product health using meaningful outcomes

Measure completed/failed/unknown deposits and payouts, ticket decision latency, history correctness, support contacts per completed journey, settlement delays, recovery time and reconciliation breaks. Separate user abandonment from provider rejection and stale client state. Acceptance: each metric has a definition, baseline, target and owner; no decorative reliability or growth claim replaces evidence.

### 8.8 Maintain the release discipline

Review access, incidents, provider changes, reporting amendments, restore drills and contract costs. Gate new sports/markets/features by explicit support and repeatable acceptance. Keep internal test tools isolated and the evidence log current. Acceptance: customer money, source tickets and reports remain traceable as the platform evolves.

## 9. The first executable batch after this planning task

### 9.1 Immediate work order

Begin at **1.1** with the existing route/store trace and tests. Audit current lifecycle coverage, then run missing scenarios against an isolated PostgreSQL database. Produce the gap/evidence report. Implementation follows only for specific discovered gaps and respects file ownership. This document does not authorize restarting that work during this planning-only turn.

### 9.2 Timeboxed priorities, not completion promises

| Window | Output | Progress evidence |
|---|---|---|
| First working session | Existing bet lifecycle map, source-of-truth inventory and scenario/gap register | Each supported route has an owner, store and known acceptance coverage |
| Within 72 hours of starting engineering | Basic win/loss/void/duplicate/restart checks and ranked defects | Dated PostgreSQL evidence with exact amounts and verifier results, or reproducible blockers |
| First seven days | Resolve permitted critical lifecycle gaps; finish highest-impact account/history states; define finance/recovery contracts | One repeatable customer journey and no unexplained balance/history mismatch |
| Following work batches | Restricted finance operations, reporting lab, recovery/security rehearsals | Case resolution, source-to-report parity and restore evidence at the milestone exits |
| After internal acceptance | Chapa sandbox, then BetConstruct integration and certifications | Actual provider references and written acceptance, followed by launch authorization gates |

Estimates depend on the gap audit, code-owner availability and supplier/regulator access. Do not interpret this as an eight-phase build completed in fourteen days. Do not set a live date from a research document.

### 9.3 What would change this plan

If BetConstruct supplies an integrated customer/finance/reporting product under the actual purchased scope, reassess duplicated work before building it. If its wallet model differs, adapt the boundary before writing its debit handler. If ELS requires synchronous approval or a different hosting/record model, that becomes an explicit integration/release dependency. If an existing implementation already passes a milestone, record its evidence and skip rebuilding it.
