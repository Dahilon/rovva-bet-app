# Rovva launch master plan: BetConstruct, customer platform and regulatory readiness

**Scope update, 19 October 2026:** [Product scope and supplier boundaries](PRODUCT_SCOPE_AND_SUPPLIER_BOUNDARIES.md) supersedes the supplier selection, production wallet ownership and fixed build-order assumptions below. BetConstruct is a candidate. This document retains historical planning and evidence; task 1.7 is not the automatic next build.

Date: 18 October 2026. Owner: Dahilon. Status: implementation roadmap, not certification or permission to launch.

Latest delivery update: task 1.1 audit complete; task 1.2 [contract specification and protected-owner handoff](LAUNCH1_BET_CONTRACTS_V1.md) complete as design, not implementation. **Current next task is 1.3: quote freshness and explicit customer consent.** This update supersedes earlier next-task references below. No application or database changes were made in task 1.2.

**Decision:** Use BetConstruct's sportsbook API and purchase managed trading/risk services. BetConstruct is the final external product integration, after Rovva's own customer, finance, operations, security and reporting systems are built and internally exercised. Rovva owns its customer experience and operator platform. Keep all current development fake-money and Chapa Test Mode only.

**Purpose:** Finish the parts Rovva must operate while waiting for Ethiopian licensing clarity and supplier onboarding. Do not rebuild the sportsbook engine. “Launch-ready” means passing measurable financial, security, operational and external approval gates, not simply finishing screens.

## 1. How this relates to the existing plans

This document is the coordinating roadmap for the selected BetConstruct strategy. It updates supplier selection assumptions in [Build/own/buy](BUILD_OWN_BUY_LAUNCH_PLAN.md) and sequences work from [Wallet/Chapa readiness](REAL_MONEY_WALLET_CHAPA_READINESS_PLAN.md). It does not erase their history or declare unfinished work complete.

For a task-by-task internal build sequence, PostgreSQL acceptance criteria and explicit vendor gates, see the [internal build execution plan](INTERNAL_BUILD_EXECUTION_PLAN.md).

The detailed work specification is [Rovva numbered delivery specification](ROVVA_NUMBERED_DELIVERY_SPECIFICATION.md), researched and updated 18 October 2026. Its stable task IDs (`1.1`, `1.2`, etc.) expand the launch phases below; the execution plan retains dated implementation/test evidence. Follow these task IDs when assigning new work. Task **1.1 is complete** as a route/coverage/gap audit; current next task is **1.2: freeze operation, ticket, actor and amount contracts**. See the [acceptance report](acceptance/LAUNCH1_BET_LIFECYCLE_REPORT.md) for the limited 41/41 baseline and still-unrun full PostgreSQL cases. Reuse the existing test providers; creating another standalone sportsbook simulator is not a milestone.

For the first execution batch, use the [Phase 1 bet lifecycle execution plan](LAUNCH1_BET_LIFECYCLE_EXECUTION_PLAN.md): fresh primary-source research, current code observations, tasks 1.1–1.10 with substeps, financial examples, proposed contract handoffs and a scenario matrix. It is a planning artifact; it does not claim new runtime passes or BetConstruct behavior.

- Preserve the completed Phase 1 identity-isolation work.
- Reuse Phase 2's PostgreSQL ledger and state machine; see [the implementation brief](PHASE2_LEDGER_WALLET_STATE_MACHINE.md). Do not rebuild them.
- Retain replay and synthetic sports execution as isolated test doubles. Build provider-neutral flows against deterministic PostgreSQL test adapters before connecting external providers.
- Use [backend Chapa Test Mode instructions](../../rovva-bet-backend/docs/CHAPA_TEST_MODE.md), checking current implementation when instructions and UI differ.
- Label new tasks `LAUNCH-0` through `LAUNCH-8` so they cannot be confused with the older Phase 1/2 work.
- Parallel-agent rule: assign a file owner before changing ledger, migrations or shared stores. Existing restrictions on another agent's files continue until explicitly reassigned.

Evidence labels throughout: **observed** = source/code inspected; **reported** = dated document/news/sales statement; **planned** = our design; **unconfirmed** = needs vendor, regulator or test evidence.

### Current evidence, not completion claims

| Capability | Evidence and limitation |
|---|---|
| Identity boundary | Existing `server/security/requestPrincipal.js` and `routePolicy.js`; development identities remain test-only. Production identity/eligibility needs its own review. |
| Ledger | `server/ledger/`, `server/postgresStore.js`, migration 013 already exist; bet acceptance and settlement already use that service. Verify the complete supported lifecycle rather than rebuilding it. |
| Dated backend evidence | Execution log records 194/194 full-suite and 24/24 PostgreSQL baseline passes on the isolated scratch DB on 18 October, before later simulator changes. A subsequent full rerun was blocked by environment approval limits; do not label that older baseline as a current all-code pass. No tests rerun for this documentation task. |
| Internal payment acceptance | Targeted simulator PostgreSQL checks and a local HTTP exercise recorded duplicate-safe credit, timeout/failed withdrawal release and successful ledger verification on `rovva_internal_20261018_test`. This is limited internal evidence, not the full payment matrix or Chapa sandbox certification. |
| Chapa | Test adapter and API routes exist. Hosted checkout/customer creation was reached. The displayed country/currency error and complete deposit/payout flow remain unresolved by end-to-end evidence. |
| Replay | JSON replay is useful for UI/scenarios, not evidence of a double-entry PostgreSQL wallet. |
| Production | `REAL_MONEY_ENABLED = false` in the backend. No production BetConstruct integration or live Chapa acceptance demonstrated. |
| Frontend | Existing mobile-oriented screens and wallet/bets work should be preserved. There are concurrent uncommitted UI changes; this task changes documentation only. |

## 2. What we are buying: scope and evidence

The supplied Full API and Africa Turnkey PDFs are commercial offers, largely pricing tables, not a complete technical specification. The intended purchase is sportsbook-only API plus paid managed trading/risk, not every turnkey service or casino product.

| Capability | Expected supplier responsibility | What must be confirmed in writing |
|---|---|---|
| Event catalogue | Sports, competitions, events, participants and market identifiers | Actual coverage; stable IDs; cancellations; rights to display/cache/archive data and logos |
| Odds and market state | Pre-match/live prices, suspensions and availability | Delivery protocol, sequencing, freshness, reconnect snapshots and outage behavior |
| Bet execution | Authoritative accept/reject decision and accepted ticket/odds | Custom frontend submission rights, quote semantics, duplicate keys, status lookup, partial acceptance |
| Settlement | Official ticket outcome, voids, corrections and resettlement | Rule versions, finality, correction history, callbacks and reconciliation reports |
| Managed trading | Trading operations under the purchased service | Hours, event coverage, emergency suspension, escalation and who can override decisions |
| Managed betting risk | Betting exposure and player/market restrictions under agreed policy | Stake/return limits, liability reports, alerts, suspicious-betting scope and decision authority |
| Cash-out / accumulators / bet builder | Only where explicitly enabled | API support, markets, rules, fees, reoffers, rejection and correction behavior; hide unsupported features |
| Supplier operations | Their hosting, service maintenance and technical support | Availability/latency commitments, maintenance notification, incident SLA and data export/exit terms |
| Reporting | Provider-side tickets, settlements and financial summaries | Fields, pagination, historical retention, backfill and regulator-reporting assistance |

**Do not assume included:** Rovva frontend, native apps, customer identity/KYC, Chapa integration, payment fraud management, our financial ledger, local licensing, taxes, customer support staffing, our hosting/DDoS protection, CRM, affiliate tools or regulatory reporting submission. BetConstruct may offer additional services; they need separate scope and pricing.

Official service pages distinguish [dedicated trading](https://www.betconstruct.com/services/dedicated-trading), [sportsbook risk](https://www.betconstruct.com/services/risk-management) and [payment risk](https://www.betconstruct.com/services/payments-risk-management). Buying one does not establish coverage of the others.

### Commercial points to resolve before paying

The generic Full API PDF lists EUR 19,900 setup and EUR 2,000 monthly minimum from month seven. Maria's later messages instead quote EUR 5,250 sportsbook-only API setup, no month-seven minimum, and no GGR share for the first three months. These are materially different: request a signed order form incorporating the negotiated version. Do not calculate the final price from the percentage discount alone.

Obtain managed trading/risk pricing; GGR definition, tiers and negative carryover; fee/tax treatment; promotion start; minimum term; deposits/prefunding; termination/export; liability for bad prices/outages; and who funds customer winnings. Managed risk is not evidence that BetConstruct takes Rovva's financial losses. The message mentioning 4–5 weeks is a sales estimate, not a guaranteed delivery date.

## 3. What Rovva owns

### 3.1 Customer website and mobile experience

Keep one backend-authoritative product across responsive web and any later native client. Do not rewrite the framework just to look more sophisticated.

| Surface | Build/finish | Required evidence |
|---|---|---|
| Registration/login | Real account sessions, verified contact, recovery, logout/revocation, device/session controls; separate explicit development account | Another account cannot read/write private resources; logout removes private cached data; recovery resists account takeover |
| Eligibility/account | Verification status, reasons/actions, policy consent versions, configurable restrictions | Blocked users cannot bypass policy via direct APIs, another browser or an old session |
| Sports discovery | Search/filter/favorites, upcoming/live states, timezone clarity, empty/error/offline states | Only contracted/available markets offer bets; stale/disconnected feeds cannot look current |
| Event and slip | Stable selections, odds-change confirmation, clear stake/total return, provider rejection and pending states | Accepted ticket shows exact accepted odds/stake; timeout never appears as certain rejection or success |
| My Bets + Wallet | Unified navigation, positions/orders/history/activity; no duplicated balance source | Refresh and login recover server state; held and pending explain where money is; full transaction receipt available |
| Deposit | Standalone flow, two-decimal ETB display, input limits, Ethiopian phone normalization, accessible errors and hosted-checkout return | No clipped digits/spinners; button and submitted amount agree; return URL alone cannot credit funds |
| Withdrawal | Separate flow, available balance, supported destination, recipient details, fee/net disclosure, review/held status | Cannot spend reserved funds; duplicate taps do not produce duplicate payouts; “pending” is not “paid” |
| History/receipts | Search/filter, timestamps, references, failed/pending/reversed/review states and statements | History survives backend restart; no invented successful status; totals reconcile to ledger |
| Support/settings | Contact/help, disputes, security settings, limits/exclusion, privacy/legal notices | User can report a specific transaction without exposing secrets; accessible support path |
| Content/social | Existing chat/squads only if moderation and reporting are ready | No simulated users/activity represented as real; no hidden balances or unsafe personal data exposure |

Proposed UI quality gates: 320–430px mobile widths and desktop, 200% text zoom, keyboard focus, screen-reader labels, English/Amharic layout, slow network and reconnect. Keep ETB in integer minor units server-side; display two decimals without rounding a user's value silently or moving the caret unpredictably. Normalize phone numbers once, not independently in multiple screens.

Use measured low-end Android performance and real device tests. Set provisional page targets such as LCP <=2.5s, INP <=200ms and CLS <=0.1, then report device/network and results. These are product targets, not claims about present performance or legal standards.

### 3.2 Backend and financial control

- Identity: authenticated principal, provider-user mapping, ownership checks and least-privilege roles. Never use `dev:` or `sim:` identities in production.
- Ledger: one authorized posting service; integer minor units; balanced entries; immutable financial history; locked reservations; unique transaction/provider IDs; reconstruction verifier.
- Money categories: available, held for bets, held for withdrawals, pending incoming and pending outgoing. Pending-out can overlap held; never add both to calculate total customer funds.
- Payments: durable intent before external request, strict result validation, signed raw-body webhook verification, persistent inbox, retry/status worker and reconciliation queue.
- Provider integration: normalized ticket lifecycle, accepted-odds snapshot, provider references, callbacks, corrections, status recovery and report comparison.
- Jobs: scheduled payment/ticket reconciliation and retries run without an open browser or incoming user request. Monitor worker heartbeats and oldest pending age.
- Financial exceptions: separate review decision from approved corrective posting. Closing a case must not pretend funds were credited/released. Require reason, evidence and approval.
- Treasury: reconcile customer liabilities with provider clearing, processor settlements, fees and bank cash. A balanced ledger alone does not prove sufficient cash to pay customers.
- Privacy: minimize stored PII; encrypt sensitive data; redact logs; define retention/legal hold; record authorized exports. Do not collect wallet PINs or OTPs unless a specifically approved integration requires secure handling.

### 3.3 Operator app / administration

Build a restricted staff console, not money-edit buttons added to the public site. Share design components where useful; enforce every privilege in the backend.

| Module | Functions | Safeguard |
|---|---|---|
| Overview | Processor/feed health, pending queues, ledger/reconciliation failures, funding headroom | No success badge solely from HTTP 200; alert on missing data |
| Customer case | Search by internal ID/reference, eligibility, account restrictions and support history | Mask PII by default; log access; prohibit shared staff accounts |
| Payments | Deposit/payout status and provider trace; duplicate/timeout/mismatch investigation | No arbitrary balance overwrite or blind resend |
| Reconciliation | Assign, investigate, resolve and link approved compensating entries | Two-person approval for sensitive postings; immutable evidence and reason |
| Betting operations | Ticket search, pending/settled/corrected status, supplier escalation, emergency pause | No local override of supplier grading without agreed dispute/correction process |
| Finance | Daily close, liabilities, bank/provider matching, fees, statement/report exports | Separate finance approver from initiator; version every financial report |
| Compliance | Verification/restrictions, responsible-play actions, required reporting queue | Least privilege; restricted evidence; jurisdiction rules reviewed before activation |
| Content/support | Help pages, notices, moderation, incident communication | Version changes; approval for legal/payment claims |
| Staff/security | Roles, MFA, access review, service credentials and audit search | MFA for privileged users; session revocation; secrets never displayed in general logs |

Initial roles: support (read/masked), finance investigator, finance approver, compliance reviewer, platform operator, security administrator and read-only auditor. One founder performing every approval is not effective separation of duties; arrange a second authorized reviewer before live financial adjustments.

## 4. Architecture and integration boundaries

Keep the modular Node/PostgreSQL backend. No microservice rewrite is required. Add clearly separated adapters and background workers where evidence shows a gap.

```text
Responsive web / future mobile client
                  |
       Rovva authenticated API
        /         |            \
 Identity    Wallet/ledger    Betting orchestration
                  |                 |
             Chapa adapter    BetConstruct adapter
                  \                 /
                  Inbox / jobs / reconciliation
                            |
                    Committed domain events
                            |
                 Reporting outbox + projections
                            |
             ELS adapter (specification pending)
```

### 4.1 Wallet ownership is a blocking design decision

Preferred proposal: Rovva owns the authoritative wallet; BetConstruct supplies authenticated bet debit/settlement/correction requests under a supported single-wallet contract. This is not confirmed by the pricing PDFs. Obtain the actual wallet/API specification before implementing this choice.

If the supported arrangement is a transfer wallet, implement separately reconciled transfers between wallets; do not pretend two independent balances are one. Define every failure/recovery path with the supplier. Do not debit twice because both our placement handler and a provider callback attempt to reserve the stake.

### 4.2 Transaction rules that must survive any supplier choice

1. Persist an operation ID before calling an external service. Scope idempotency to user, operation and provider; reject same key/different payload.
2. Explicit states distinguish requested, processing, accepted/succeeded, rejected/failed, unknown, under review and corrected/reversed as appropriate. Transport success is not financial success.
3. A provider timeout is an unknown outcome. Recover by reference; never blindly retry a non-idempotent transfer or create a second bet.
4. Each accepted bet has a stable provider ID, customer ID, stake/currency, accepted odds, market/selection IDs, rule version and timestamps.
5. Duplicate/out-of-order callbacks are normal. Authenticate, persist, apply once and reconcile gaps. Preserve original payload securely and its hash; avoid PII in logs.
6. Settlement/correction uses authoritative provider evidence and append-only financial entries, not browser scores or editing historical bets.
7. Corrections after money was spent require a reviewed accounting/debt/restriction policy. Do not silently discard provider losses or erase history to keep a nonnegative balance.
8. Dashboard/report projections are rebuildable. They cannot write financial truth back into the ledger.

### 4.3 Where engineers should find the work

Existing paths are starting points, not instructions to rewrite them:

- UI: `RovvaBetApp/src/main.js`, `src/style.css`, `src/api/client.js`, `src/domain/money.js`, `src/domain/walletTransaction.js`.
- Account boundary: `rovva-bet-backend/server/security/`, `server/auth.js`.
- Financial source: `server/ledger/`, `server/postgresStore.js`; existing migrations remain versioned.
- Payments: `server/chapa.js`, Chapa routes in `server/index.js`.
- Replay/test doubles: `server/historicalReplay.js`, `server/sim/`, JSON store.

Proposed modules (not yet claimed to exist): `server/integrations/betconstruct/`, `server/payments/`, `server/jobs/`, `server/operator/`, `server/reporting/`, `server/integrations/els/`. Move code incrementally only when touched and regression-tested; keep domain logic independent of vendor payloads. Do not invent vendor endpoints from these module names.

Names: `user_id` for ownership; `auth_provider`/`auth_subject` for login identity; separate `provider_player_id`, `provider_bet_id`, `provider_transaction_id`, `payment_intent_id`, `ledger_transaction_id`, `correlation_id`, `environment`. Preserve existing schema compatibility through reviewed migrations.

## 5. Ordered delivery plan

Durations are focused engineering estimates, not promises; provider/regulator access is on a separate critical path. Owners are roles Dahilon must assign. Start with a narrow supported set of sports/markets; do not launch every feature the supplier catalogue advertises.

| Phase | Work and owner | Dependency | Exit evidence |
|---|---|---|---|
| LAUNCH-0: baseline (1–2 days) | Engineering: inventory routes/modes, current failures, DB backup/restore and test manifest; founder: gather BetConstruct/Chapa/ELS specifications without implementing them | None for read-only audit | Reproducible PostgreSQL baseline; exact skipped/failed counts; no secrets in evidence; authoritative wallet decision and provider boundaries recorded |
| LAUNCH-1: internal money flows (3–7 days) | Backend/finance: verify existing PostgreSQL flows and neutral deposit/payout/ticket contracts; reuse existing fixtures/adapters and add only missing controllability; close demonstrated ledger/audit gaps | Existing identity and ledger; scratch `_test` database | Simulated deposit → available balance → held stake → settlement → payout; success/failure/timeout/retry/restart/duplicate cases reconcile exactly; no external provider calls required |
| LAUNCH-2: customer product (3–7 days, parallel) | Frontend/account engineering: finish account, sports/bet, My Bets + Wallet, deposit/withdrawal, receipts/history, accessibility and low-data states against stable API contracts | LAUNCH-1 state contract; fake adapters | Browser/device flows survive refresh/restart; correct available/held/pending display; no cross-user access or simulator leakage |
| LAUNCH-3: operator and ELS reporting lab (5–10 days) | Engineering/security/finance: staff roles, support cases, review/approval, workers, immutable outbox, tamper-evident evidence, exports, read-only reporting view and daily close | Committed ledger/domain events; local mock regulator | Role tests, outbox/source comparison, altered/missing record detection, outage recovery, export totals and restore evidence all pass |
| LAUNCH-4: internal operations hardening (3–7 days) | QA/security/operations: load, privacy, failure injection, account recovery, treasury reconciliation, support procedures, restore and incident rehearsal | LAUNCH-1–3 | Critical customer and staff journeys work against PostgreSQL; no unresolved critical security/financial defects; runbooks exercised and owners named |
| LAUNCH-5: external readiness gates (calendar unknown) | Founder + Ethiopian counsel/accountant: written ELS licensing/reporting requirements, Chapa written business approval and exact merchant config, BetConstruct signed scope/API/wallet/trading/risk terms | External authorities and suppliers | Written, dated approvals/specs; no ambiguous liability, metric, data, wallet or payment terms; documented launch blockers |
| LAUNCH-6: Chapa sandbox adapter validation (estimate after merchant configuration is corrected) | Backend + finance: connect the existing adapter to Chapa Test Mode, verify the already-tested internal contract against actual provider responses and reconcile every case | LAUNCH-1 complete; valid Chapa test configuration and reachable callback | Provider dashboard references match Rovva intent/ledger; real sandbox success/failure/pending/reversal cases verified; blocked cases carry exact support evidence |
| LAUNCH-7: BetConstruct, final vendor integration (estimate after API/sandbox supplied) | Integration engineering + BetConstruct: connect catalogue/odds/session/bet/ticket/settlement/correction and managed-service controls through provider-neutral adapter | LAUNCH-0–6; written API, wallet contract, sandbox and managed trading/risk scope | BetConstruct-confirmed tickets and settlements reconcile to Rovva ledger/reporting under retries, outages, corrections and certification; only supported features enabled |
| LAUNCH-8: controlled launch | Accountable operator: staged cohort/limits, rollback, daily finance close and incident watch | All legal, technical, provider and financial gates signed | Limited authorized rollout with reconciled customer obligations; expand only after observed evidence |

**Current sequencing decision:** Chapa's merchant-country/currency checkout issue is an external dependency, not a reason to stop internal work. Do not repeatedly retry the same hosted flow or switch to live. First make our simulated payment lifecycle, ledger, user screens, staff tools and reporting work end to end on PostgreSQL. Return to Chapa's sandbox only after we have a clean internal contract and exact support evidence to diagnose their configuration/API issue. BetConstruct remains last among vendor integrations.

### 5.1 Numbered work packages and ownership

Detailed deliverables, edge cases, owners, code starting points and acceptance evidence are in the [numbered specification](ROVVA_NUMBERED_DELIVERY_SPECIFICATION.md). These are expanded work packages, not a renumbering of the earlier Phase 1/2 ledger work.

| Task IDs | Work package | Dependency/authority |
|---|---|---|
| 1.1–1.10 | Trace and prove the existing bet lifecycle; fix demonstrated gaps | Rovva engineering with ledger-owner review; existing fixtures/test providers |
| 2.1–2.12 | Identity, restrictions, balances, history, payment screens, sports/slip, receipts and mobile quality | Rovva product/account platform, using authoritative backend state |
| 3.1–3.9 | Staff permissions, case search, recovery jobs, audited resolution, treasury and daily close | Rovva operations/finance; sensitive corrections need independent approval |
| 4.1–4.8 | Committed-event outbox, local receiver, integrity checks and ELS handoff packet | Rovva reporting; official ELS schema/obligations still require confirmation |
| 5.1–5.8 | Environment/security isolation, monitoring, restore, release discipline and fault rehearsal | Rovva platform/security; measured acceptance and named responders |
| 6.1–6.8 | Confirm Chapa version/merchant configuration and validate actual sandbox | Chapa supplies payment rails; Rovva owns its integration/accounting controls |
| 7.1–7.8 | Integrate BetConstruct as the final supplier, including its signed wallet and managed-service scope | Actual technical docs, sandbox, contracts and supplier certification |
| 8.1–8.8 | Official requirements, actual ELS connection if required, funding, staffing and controlled live release | External discovery runs in parallel; activation waits for all release gates |

Research basis includes published engineering from Monzo, Stripe, GR8 Tech, Sportradar, AWS, PostgreSQL, OWASP, Google SRE, W3C and Chapa. The specification links primary sources beside each finding and distinguishes our proposed controls from a supplier's actual protocol. No claim is made to know a leading app's complete private architecture.

### First working batch: internal build before vendor troubleshooting

- Today: establish a clean PostgreSQL scratch baseline and trace the current fake-money deposit, bet, settlement and withdrawal paths. Preserve `rovva_dev`; do not reset it. Record exactly which operations are truly ledger-backed and where the code still couples domain rules to Chapa/provider payloads.
- Within 72 hours: specify and implement the internal payment/provider contract with deterministic success, failure, pending, duplicate, timeout and restart behavior. Exercise through PostgreSQL, not the replay JSON store. Rotate exposed Chapa test credentials separately; do not put new keys in chat.
- Within seven days: finish internal customer money screens/states and first staff exception/reconciliation views; define the regulator event/outbox schema and mapping from committed ledger events.
- Within fourteen days: complete the local reporting lab, daily close, source/export comparison, recovery and permission tests; run internal end-to-end fake-money journeys.
- After internal acceptance: return to Chapa Test Mode with the merchant-country/currency error captured as a reproducible support case. Do not treat a mock adapter as a Chapa pass.
- Last vendor integration: BetConstruct after all Rovva internal gates and signed technical/wallet/trading/risk scope. Do not start vendor-specific production betting before then.

## 6. Acceptance matrix: evidence required before launch

For each run store date, commit IDs, environment, DB type, case ID, redacted provider reference, expected/actual status, available/held/pending balances, verifier output and evidence location. A skipped or mocked test is never a provider-sandbox pass. Use `_test` scratch databases, never destructive resets of `rovva_dev`.

| Test group | Cases | Pass condition |
|---|---|---|
| Deposit | Success, failure, cancel, incomplete, abandonment, late success, duplicate return/webhook, browser closes | Verified correct owner/reference/amount/currency/mode; one credit at most; non-success handled explicitly |
| Hostile provider input | Forged signature, missing transaction status, malformed payload, wrong owner/reference/amount/currency/mode | Reject or park with appropriate reconciliation; zero unauthorized financial movement |
| Withdrawal | Hold first, success, verified failure, pending/timeout, retry, insufficient funds, invalid destination, approval/OTP requirement | Success consumes hold once; definitive failure releases once; uncertain result stays reserved until recovered |
| Races | Bet vs withdrawal; two bets; two payouts; reversal vs withdrawal; same user multi-device | No overspend, duplicate execution or inconsistent ledger; deterministic recovery |
| Corrections | Reversal/refund after spend, resettlement, partial refund if supported, duplicate rollback | Append-only evidence and balanced correction; no silent deletion; reviewed deficit policy |
| Recovery | Kill service between persist/send/response/commit; worker crash; DB disconnect; missing callbacks | Reference-based recovery; ledger invariant holds; no double send or lost intent |
| BetConstruct | Price changes, suspension, delayed accept/reject, partial outcomes if supported, late result, correction, pagination gaps | Provider ticket is authoritative; report/callback/local record reconcile |
| Accounts | Two users, expired/stolen session, anonymous API, role abuse, recovery, restriction bypass | Correct 401/403/404 boundaries and no cross-user data/money access |
| UI | Bad input, huge amount, two decimals, pasted phone, reconnect, slow checkout, login after return | No clipped controls, flicker, contradictory amounts, hidden pending status or accidental resubmission |
| Reporting | Duplicate/out-of-order event, correction, missing ACK, restart, full replay | Durable delivery with deduplication and reproducible totals; no regulatory data fabricated |
| Operations | Restore backup, queue backlog, processor/sportsbook outage, emergency pause, staff compromise | Runbook works, audit retained, customer obligations recoverable, restrictions enforced server-side |

Provider sandbox may not expose every fault. Use deterministic fault injection for unavailable cases, clearly labelled, and request supplier evidence/certification where necessary. A country/currency checkout error is not fixed by switching live or bypassing merchant restrictions.

## 7. Launch checklist, staffing and things not to build

Launch requires all of the following, with evidence and named approver:

- [ ] Applicable Ethiopian authorization and legal launch opinion; latest restrictions rechecked.
- [ ] Signed BetConstruct scope, wallet contract, managed trading/risk coverage, support and liability terms.
- [ ] Explicit payment-provider business-category/live approval and supported payout destinations.
- [ ] Verified customer eligibility, policy enforcement, limits/exclusion and approved account-recovery procedures.
- [ ] Provider-backed acceptance/settlement; all supported market rules/corrections tested.
- [ ] PostgreSQL financial suite without unexplained skips, all critical faults resolved and sandbox evidence recorded.
- [ ] Reconciled processor/bank cash, customer liabilities, fees and supplier obligations; funded liquidity plan.
- [ ] Independent security review, staff MFA/access review, restore drill and incident rehearsal.
- [ ] Regulatory/tax reporting reviewed and certified where applicable; retention/privacy policy implemented.
- [ ] No development funding, simulator identity, test key or synthetic engagement in production.
- [ ] Required mobile distribution approvals if launching native apps; no assumption that a website wrapper bypasses review.
- [ ] Support and finance coverage, incident owner, supplier escalation contacts and daily-close owner assigned.

Plan operating costs beyond GGR: trading/risk fees, processor fees/reserves, payout liquidity, KYC checks, counsel/accounting, hosting/monitoring, support staffing, security review, reporting/certification and contingency. Do not invent estimates until vendor quotes and rollout volume are available.

Defer casino, custom odds-making, independent production grading, exchange/order matching, advanced bonus systems, broad affiliate tooling, elaborate social features and multi-service rewrites. A Polymarket-style interface does not make this an exchange; explain fixed-odds stakes and returns accurately.

## 8. Source register

Reviewed 18 October 2026. Sources support only their stated scope; proposals and reported plans are not signed legal/technical requirements.

- **BC-1:** supplied `FULL API 2026  (2) (1) (3).pdf`, Downloads; commercial API offer, especially page 2.
- **BC-2:** supplied `Turnkey-Africa 2026 (1) (1).pdf`, Downloads; comparison only, not our selected service bundle.
- **BC-3:** supplied Maria WhatsApp screenshots; negotiated API sportsbook terms and separately priced trading/risk. Obtain signed confirmation.
- **BC-4:** [BetConstruct sportsbook](https://www.betconstruct.com/products/sportsbook), [dedicated trading](https://www.betconstruct.com/services/dedicated-trading), [risk management](https://www.betconstruct.com/services/risk-management): product/service descriptions, not account entitlements.
- **ET-1:** [Fana Media Corporation, 19 September 2026, Amharic original](https://www.fanamc.com/archives/322844): reports direct comments from ELS leadership and the unified digital monitoring initiative. Not a technical directive.
- **ET-2:** [Capital, 20 September 2026](https://capitalethiopia.com/2026/09/20/ethiopia-prepares-strict-relaunch-for-sports-betting-digital-lotteries/): reported relaunch preparations and earlier shutdown.
- **ET-3:** [iGaming Business, 8 October 2026](https://igamingbusiness.com/legal-compliance/ethiopia-sports-betting-relaunch-audit/): status reporting, monitoring initiative and absence of announced reopening process at publication.
- **ET-4:** [Ethiopian News Agency, digital lottery report](https://www.ena.et/web/amh/w/amh_8138577): evidence of ongoing ELS lottery activity, distinct from private sportsbook licensing.
- **ET-5:** [Ministry of Justice, legal framework of lottery operations](https://justice.gov.et/en/article/the-legal-framework-of-lottery-operations-in-ethiopia/): official background, not evidence of a new sportsbook licence or technical reporting interface.

The legacy `nla.gov.et` site could not be retrieved during this research. No published ELS sportsbook integration specification was located. Do not interpret that search limitation as proof no private draft exists. Request the current official documents directly.

## 9. Ethiopia / ELS: regulatory readiness and future monitoring connection

This section deliberately sits at the bottom as requested. It is an engineering preparation plan with research provenance, not a legal determination. Ethiopian counsel and ELS must validate the applicable requirements before activation.

### 9.1 What the research establishes, and what it does not

| Claim | Evidence status | Decision |
|---|---|---|
| “ELS itself is shut down” | Incorrect framing: ENA reports ongoing state lottery activity (ET-4). | Distinguish the regulator/state lotteries from private sports betting. |
| Private sportsbook licences were revoked on 15 December 2025 | Reported in Capital and iGB; July 2026 warning said no licensed operators (ET-2/3). | No live launch inferred from old licences or a vendor sales statement. |
| Relaunch preparations exist | Reported September/October 2026 (ET-2/3). | Prepare the product, but do not claim an approved reopening date. |
| Unified monitoring system is being developed | Fana's original report quotes ELS leadership describing digital recording/monitoring of operators' financial/legal obligations (ET-1). | Build reliable records and an adaptable export pipeline now. |
| Every bet must be sent in real time through a particular API | No published technical specification located. | Treat cadence, fields, protocol and approval semantics as unknown, not legal facts. |
| Application process, fees, certification and launch timetable | iGB reported these were not yet announced as of October 8; no superseding authoritative specification located in this review (ET-3). | Obtain dated written requirements and recheck before any launch decision. |

The draft audit figures in coverage are not tax rates or a basis for coding deductions. No amount from a news article should become a hardcoded customer withholding or regulatory commission.

### 9.2 Build now: adaptable evidence and reporting, not an imaginary ELS API

The following are **Rovva engineering recommendations**, not asserted ELS requirements:

1. Capture committed deposit, payout, bet-acceptance, settlement, void, correction, fee and approved-adjustment events. Retain rejected/requested operations separately where useful; never count an attempted bet as accepted turnover.
2. Write a durable outbox record transactionally with the domain change. Worker retries use persistent IDs, exponential backoff, acknowledgements, dead-letter review and gap detection. Deliver at least once with deduplication rather than promising network-level exactly-once delivery.
3. Preserve original versions and link corrections to the affected event/transaction. Do not rewrite previously exported periods without an amendment record.
4. Produce rebuildable transaction and daily-summary exports with documented definitions: accepted stakes, settled returns, voids, deposits, withdrawals, fees, open customer liabilities and outstanding holds. Define GGR separately with accountant/supplier approval; it is not deposits minus withdrawals.
5. Keep raw provider evidence under restricted retention/access rules and record hashes in the reporting trail. Store UTC timestamps plus source timestamps; use `Africa/Addis_Ababa` for agreed reporting boundaries. Convert calendars only when specified and tested.
6. Create `MockRegulatorAdapter` and a versioned neutral schema for synthetic testing. Keep `ElsReportingAdapter` disabled/unconfigured until official credentials and specification arrive. No guessed URLs or real customer exports.
7. Separate read-only regulatory reporting from money mutation. If ELS later requires pre-authorization, transaction signing or mandatory stopping on reporting failure, implement that as an explicit launch-blocking requirement after receiving the spec.
8. Do not give unrestricted production DB credentials to a presumed regulator integration. Provide only the lawful interface and minimum required fields, with strong authentication, access audit and reviewed data-transfer arrangements.

Suggested internal event envelope (not an ELS schema): `event_id`, `schema_version`, `environment`, `event_type`, `aggregate_id`, `sequence`, `occurred_at`, `recorded_at`, `business_date`, `currency`, `amount_minor`, `ledger_transaction_id`, `provider_reference`, `correlation_id`, `original_event_id`, `reason_code`, `payload_hash`. Add the legally required operator/customer identifiers only after defining disclosure and privacy rules. Never send passwords, secrets, PINs or unrelated PII.

### 9.3 Questions to obtain from ELS and local counsel

- Which legal instrument and authority govern the new licensing route? Is an application window actually open?
- What entity, ownership, capital, guarantee, premises, hosting/localization and certification conditions apply?
- Is the monitoring system operational, in pilot or only planned? Who supplies onboarding documents and sandbox access?
- Does the operator report directly, does BetConstruct report, or are both required? Which party is legally accountable for completeness?
- Is reporting push API, pull API, batch file, dashboard, signed receipt or direct connection? Obtain schemas, auth/signatures, test cases and version policy.
- Which events, identifiers and PII are required? Are rejected bets, corrections, deposits, payouts and bonuses included?
- What are the required cadence, business day/calendar, sequence, receipt/ACK, outage and backfill rules? Must bets stop when reporting is unavailable?
- What commissions, taxes, player withholding, settlement bases, rounding, filing and remittance rules apply? Obtain effective dates and examples.
- What are record-retention, data residency, cross-border transfer, customer rights and legal-hold rules?
- What verification, age, AML, responsible-play, advertising and customer-dispute requirements apply?
- What approvals do the payment provider and sportsbook supplier need, and what evidence constitutes permission to launch?

### 9.4 Regulator-adapter acceptance and final release gate

Test duplicate delivery, missing/out-of-order messages, wrong schema, rejected batch, lost acknowledgement, long outage, restart, timezone boundary, resettlement of a closed reporting period and complete replay from authoritative records. Reconcile exported totals to the ledger and provider tickets, keeping rounding and metric definitions explicit. A mock regulator test proves our pipeline, not ELS compliance.

Until written requirements arrive, mark the regulator connection **prepared, not integrated or certified**. Keep live betting/payment switches disabled. A sales assurance about not requiring a licence is not Ethiopian authorization; a planned relaunch and working sandbox are not a lawful opening date.

### 9.5 International precedents: what we can borrow now

Research update: 18 October 2026. Dahilon approved planning a local regulatory reporting/security laboratory now rather than waiting for an ELS API. This section extends LAUNCH-3; it does not start a separate ledger rebuild. Status: **specified, not implemented or tested**.

| Jurisdiction / primary source | What the authority actually describes | Transferable Rovva design | What we must not infer |
|---|---|---|---|
| Kenya: [KRA press release, 18 July 2023](https://www.kra.go.ke/news-center/press-release/1958-betting-sector-records-30-revenue-growth-as-kra-interlinks-firms-to-tax-system) | Betting-sector integration into tax systems as part of tax-at-source and automated machine-to-machine information flow, including real-time where appropriate. | Generate reporting data from committed operations; reconcile source events to financial totals; support automated delivery. | This historical release is not a current API specification, proof of all current operators' coverage, or Ethiopian tax policy. KRA is the tax authority; its integration is not the whole gambling licensing regime. |
| Denmark: [Danish Gambling Authority betting technical requirements](https://spillemyndigheden.dk/en-us/businesses-and-associations/games-which-require-a-licence/betting/technical-requirements) | Operators continuously transfer/store gambling data in SAFE, a warehouse accessible to the authority, using TamperToken. The authority publishes technical documents, standard-record schemas and a validator; it also requires ROFUS self-exclusion checks. | Protected evidence storage, validated/versioned records, integrity verification and controlled read access; separate eligibility checking from reporting. | Our lab is not SAFE, TamperToken or ROFUS compliant. Ethiopia may choose different formats, security, retention and exclusion mechanisms. Do not copy Danish endpoints or call a local hash chain TamperToken. |
| Great Britain: [Gambling Commission security requirements](https://www.gamblingcommission.gov.uk/licensees-and-businesses/page/technical-standards-security-requirements) | Security controls cover sensitive customer information, balances, wager state and connected systems/networks. The testing strategy requires an annual independent audit against specified ISO/IEC 27001:2022 sections. | Scope security around the whole financial system and its interfaces; require evidence of access control, recovery and independent review. | This is a security benchmark, not evidence of a British real-time betting-monitoring API. A self-test is not an independent audit or ISO certification; British obligations do not automatically apply in Ethiopia. |

These examples support building a useful internal control system now. They do not establish what ELS will accept. We borrow durable design principles, not foreign legal rules, rates or field definitions.

### 9.6 Local regulatory reporting lab: concrete architecture

Working name: **Rovva Regulatory Reporting Lab**. It has two separate concerns: trustworthy source records and reliable delivery. A receiver acknowledging a record proves neither that the original bet was correct nor that all bets were reported.

```text
PostgreSQL committed wallet/bet state
          | same transaction
     Reporting outbox
          |
   Schema validation + event mapping
          |
   Evidence batches + manifest ----> Independent integrity verifier
          |
   Delivery worker (stable event/batch IDs)
          |
   Local authenticated mock receiver
          |
   Receipt / rejection / retry evidence
          |
   Read-only operator reporting view
```

The mock receiver binds to loopback by default and uses fake customers/test ETB only. No outbound ELS/KRA/Danish/UK calls. Local tests use a scratch PostgreSQL database ending in `_test`; do not migrate or reset `rovva_dev` merely to run the lab. A DB schema/role separate from the business writer is sufficient initially; a new fleet of microservices is not required.

Proposed file layout (not existing-file claims):

- `server/reporting/schema/`: versioned internal envelopes and validators.
- `server/reporting/outbox.js`: durable enqueue/claim/retry/ack lifecycle.
- `server/reporting/projections.js`: defined summaries rebuilt from source events.
- `server/reporting/evidence.js`: canonical batch bytes, checksums and signed manifests.
- `server/reporting/verifier.js`: independent source/export/receipt comparison.
- `server/integrations/regulator/mockReceiver.js`: local fault-controlled receiver.
- `server/integrations/els/`: eventual adapter only after published/private authorized specifications; disabled until then.
- `test/reporting*.test.js`, `test/reporting*.postgres.test.js`: fast and database-backed acceptance suites.
- `docs/REGULATORY_REPORTING_LAB_RUNBOOK.md`: future reproducible commands, environment checks and evidence interpretation.

Coordinate any ledger transaction hooks/migrations with the current backend owner. An after-commit HTTP call or volatile in-memory event emitter is not a transactional outbox: a crash could lose the report. Do not install unreviewed database triggers just to avoid coordinating ownership.

#### Record, receipt and summary contracts

Extend the internal envelope in section 9.2 with `stream_id`, `source_operation_id`, `ruleset_version` where relevant, and `reporting_profile_version`. Make required fields event-specific. Never infer currency or identity when absent.

- Distinguish requested, accepted, rejected, settled, voided and corrected bets. A settlement return and the ledger credit for it must be linked, not counted as two winnings.
- Define canonical serialization before hashing: stable field ordering/encoding, explicit decimal representation, timestamp precision and schema version. Store the exact bytes used for evidence.
- A batch manifest includes batch ID, record count, sequence ranges, source cutoff/high-water marks, payload hashes, creation time, signer key ID and schema/profile versions.
- Receipt fields include receiver ID, event/batch ID, payload hash, receive time and disposition. An exact duplicate returns the same logical receipt; same ID with different payload is quarantined and alerts.
- HTTP acceptance into a queue is not final report acceptance. Track `queued`, `sending`, `acknowledged`, `rejected`, `retry_pending` and `needs_review` distinctly.
- Each summary records its inclusion rules, reporting timezone, cutoff, metric version and linked amendment reports. Correct a prior period with a traceable amendment rather than silently replacing it.
- Configure tax calculations behind an approved jurisdiction/ruleset version. Until reviewed, show tax as “not configured”, not zero due; no Kenyan/Danish rates in the Ethiopian product.

#### Security and integrity controls

1. Least-privilege DB roles: source writer, outbox worker, evidence writer and read-only auditor. Receiver credentials cannot mutate wallet balances. Test permissions at the database and API layers.
2. Authenticated encrypted transport for any non-loopback environment. In the lab, test signed request bodies with timestamp/nonce replay protection and receiver authentication; keep the mechanism replaceable for ELS's eventual protocol. Use maintained cryptographic libraries, not a custom cipher.
3. Integrity manifests signed with separately managed keys; test key rotation and historical verification with retained public keys. Do not store signing secrets next to downloadable evidence. A database-only hash chain cannot resist an administrator rewriting both records and hashes; independently stored signed checkpoints and access controls are needed.
4. Append-only corrections and restricted evidence storage; encrypted backups and verified restores. Local filesystem permissions model controls but are not production immutable/WORM storage. Select production retention locks only after retention/legal-hold requirements are approved.
5. Pseudonymous customer identifiers for the lab and default reports. No passwords, national IDs, phone numbers, tokens or bank details in manifests/logs. Maintain any required identity mapping behind restricted access; pseudonymization is not anonymization.
6. Enforce environment labels in requests, receipts, evidence and UI. Reject mixed live/test batches. No test credential can route to a live receiver.
7. Bound batch sizes, validate payloads, rate-limit ingestion, reject malformed signatures, protect report exports and prevent spreadsheet-formula injection in CSV fields.
8. Detect deletion and omissions by comparing the source ledger/ticket inventory with exported IDs, counts and totals. Sequence gaps alone are insufficient, and database sequence gaps after rollback are not automatically missing business events.
9. Record all report views/downloads, configuration changes, retries and case dispositions. Administrative access requires MFA in deployed environments; financial corrections still require the separate approval flow.

### 9.7 Operator view and provisional service targets

Add a staff-only **Reporting & Integrity** view inside the operator console, not the customer wallet. Show environment, last source cutoff, oldest unsent event, delivery counts, rejected batches, missing receipts, source/export mismatches, signature verification, open cases and last successful restore test.

Staff may investigate a record, download a permission-controlled evidence bundle or retry delivery using its original ID. They may not edit history, mark a missing receipt as genuine, change ledger balances or delete a failed batch. “Mock receiver acknowledged” must never display as “ELS approved”.

Initial lab targets are proposed engineering acceptance criteria, not regulatory rules or measured performance:

- Healthy receiver: p95 event-to-receipt <=5 seconds at an explicitly recorded workload.
- Exercise 100,000 synthetic committed events, with duplicates/out-of-order delivery; zero lost committed events and zero duplicate financial effects.
- Ten-minute receiver outage: durable backlog, alert within 60 seconds of the configured threshold, recovery without ID regeneration; measure drain time and resource use.
- Source/export daily-close totals agree exactly in minor units for the same metric definitions and cutoff. A mismatch blocks report approval.
- Crash/restart at each persistence/send/receipt boundary loses no committed event. Restore testing documents the actual recovery point/time; do not claim zero-loss disaster recovery without infrastructure evidence.

Measure load separately from customer request latency. Reporting failure should not erase an accepted bet or payment. If the source transaction cannot persist its required outbox record, fail that transaction atomically. If a future ELS rule requires new betting to stop during delivery failure, apply that prospective restriction without discarding existing obligations. No automatic pause of customer withdrawals solely for a reporting outage without an approved policy.

### 9.8 Local implementation slices and tests

These tasks live under LAUNCH-3, after LAUNCH-1 has established trustworthy provider-neutral money events. Read-only schema/design work can proceed in parallel. Estimates assume one engineer and existing PostgreSQL foundations; external certification is excluded.

| Task | Deliverable / estimate | Exit test |
|---|---|---|
| REG-1 | Event inventory, mapping and metric definitions; 0.5–1 day | Every supported money/bet operation maps once; pending/requested transactions cannot inflate turnover |
| REG-2 | Transactional outbox, schema validator and source comparison; 1–2 days | Commit/rollback/crash tests; duplicate ID handling; complete source-to-outbox coverage on PostgreSQL |
| REG-3 | Local mock receiver, authenticated transport contract, retry and receipt store; 1–2 days | Timeout after receipt, duplicate delivery, malformed signature, wrong environment and same-ID/different-body tests |
| REG-4 | Evidence manifests, independent verification, corrections and backups; 1–2 days | Change one byte, remove/reorder a record, replace a manifest, rotate a key and restore a backup; detect invalid evidence and preserve valid history |
| REG-5 | Read-only operator view and permission-controlled exports; 1–2 days | Support/finance/auditor role tests, masked PII, no financial write access and accessible error states |
| REG-6 | Recovery/load rehearsal and evidence report; 1–2 days | Targets in 9.7 measured; timezone/period amendments, restart, backlog and source/export totals verified |

Initial total estimate: 5.5–11 engineering days; revise after REG-1. This is a reusable internal control capability, not waiting work that must be discarded when ELS publishes its design. The ELS adapter and certification remain a separate dependency in LAUNCH-5.

For the first demonstrable slice, create one synthetic deposit, accepted bet, settlement and withdrawal through the existing backend; verify ledger state; export the corresponding committed events; receive mock acknowledgements; restart and replay without duplication. Then deliberately omit/tamper with an event and demonstrate that the independent comparison detects it. This is stronger evidence than a green reporting dashboard alone.

**Completion language:** “Rovva local reporting lab tested against documented scenarios.” Never “ELS integrated”, “regulator certified”, “production tamper-proof” or “legally ready” based on this work. No application functionality was implemented by adding this section.
