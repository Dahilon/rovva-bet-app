# Rovva: turnkey/API supplier boundary and what to build now

Decision draft, 19 October 2026. This is a product/engineering decision aid, **not** a supplier contract, Ethiopian legal advice, ELS specification, or proof of Chapa approval. [Current product scope](PRODUCT_SCOPE_AND_SUPPLIER_BOUNDARIES.md) governs unresolved production decisions. Keep all development fake-money; do not enable live payments or betting.

## 1. Bottom line

Buy the sportsbook engine rather than re-create it. Rovva should own the distinctive customer experience (including squads), the interface that keeps supplier and payment states honest, customer support/operations for its side of the contract, and a portable evidence layer. **Do not infer from “turnkey” that every module is included, that the operator is relieved of legal duties, or that a payment gateway is the player wallet.**

There are two materially different procurement paths:

1. **Sportsbook/API module + custom Rovva product.** Supplier provides contracted sportsbook content and decisions; account, wallet, payments, compliance operations and reporting may be Rovva's or separately bought. Highest integration freedom and most unresolved operational ownership.
2. **Full turnkey platform with custom frontend/API rights.** Supplier may provide PAM/player account, wallet, cashier, back office, sportsbook and compliance tooling. Rovva still owns brand/customer journey, supplier oversight, its social layer, permitted reports/evidence, support, security of its own code, and licensed-operator obligations. This works only if the supplier explicitly permits our custom frontend, API/data export and local market configuration.

The supplied **Full API 2026** and **Turnkey-Africa 2026** PDFs are commercial offers, not interface or responsibility specifications. The turnkey offer separately prices single- and multi-wallet setups. The sales exchange reports that API trading/risk is optional/separately discussed. Do **not** mix prices, modules or terms from the two offers; obtain an itemized, signed technical/commercial schedule. Sources: [supplier discovery checklist](SUPPLIER_TECHNICAL_DISCOVERY_CHECKLIST.md), the two supplied local PDFs listed there. An [older public BetConstruct Swarm API document](https://clientzone.betconstruct.com/media/download/k9fwj4/SWARM-API-1.2.19.pdf) is evidence that a custom-client API has existed, **not** the negotiated 2026 interface. Other vendors' published turnkey offerings demonstrate that PAM, wallet, payments and managed services *can* be bundled, not that BetConstruct has agreed to do so for Rovva ([EveryMatrix turnkey](https://everymatrix.com/turnkey/), [PAM](https://everymatrix.com/gammatrix/pam/)).

## 2. Responsibility matrix: decide contractually, never by marketing label

“Supplier candidate” below means only **if the purchased package and signed SLA say so**. Rovva cannot delegate operator oversight merely by buying software. The [UK Gambling Commission's third-party guidance](https://www.gamblingcommission.gov.uk/licensees-and-businesses/page/licensees-responsibilities-for-third-parties) illustrates the operator-oversight principle in the UK; it is **not Ethiopian law**.

| Capability | Preferred build/owner now | Supplier candidate | Contract and test question |
|---|---|---|---|
| Event catalogue, identifiers, scores, live updates | Rovva presentation and stable mapping/test fixtures | Sportsbook/feed | Exact API, coverage and display rights; push/pull, gap recovery, timestamp/freshness, translations, archive rights. |
| Odds, bettable markets, suspension | Display source/state/age, disable stale actions | Sportsbook/trading | Does feed distinguish visible vs bettable? Who controls limits and suspension? |
| Trading, pricing, liability/risk management | Do not build own pricing or trading desk | Paid managed service, if purchased | Included hours, limits, escalation, incident handling, override authority, liability, cost. The sales conversation says this is optional, not included by default. |
| Ticket acceptance/rejection | Consent UI; durable request ID; never show accepted before authoritative response; reconcile unknown result | Sportsbook | Exact acceptance authority, accepted price, ticket IDs, retry/status contract, partial acceptance/reoffer rules. |
| Results, grading, voids, corrections, cash-out offer | Show authoritative versioned result and honest receipt; test mapping/duplicate/out-of-order behavior | Sportsbook | Rules, finality, correction history, cash-out authority, replay/backfill; do not grade by browser scoreboard. |
| Player account, login, KYC, eligibility, limits and self-exclusion | Customer journey, policy enforcement at our boundary, evidence of restrictions; buy verification services | Turnkey PAM *may* supply underlying records/workflows | Single player ID/session authority; which action is blocked where; API access, data export, support access, Ethiopia-specific approval. |
| Betting wallet and stake/win posting | **One owner only**; current Rovva ledger is a fake-money proving harness | Turnkey wallet **or** Rovva wallet under supported callbacks | Who is authoritative for available/held balances? Who debits stake and credits win? No dual posting. |
| Deposit and withdrawal rails | Honest UI, intent/status, customer support and reconciliation for agreed wallet model | Chapa/approved PSP or turnkey payment module | Merchant category/ETB/rail approval, custody/funding, fees, payout destination and failure ownership. |
| Custody, safeguarding, treasury and customer liability | Operator/contractually designated entity with independent oversight; cannot be inferred from API | Platform/regulated finance partner may administer | Legal owner of customer funds; bank accounts, prefunding, insolvency exposure, payment processor vs ledger balance, daily reconciliation. |
| Customer history, receipts, disputes and support | Rovva-facing coherent timeline, case handling and provider reference lookup | Supplier exports/ticket evidence | Retention, export, corrections, dispute SLA; can support staff trace one transaction end to end? |
| Squads, chat, social sharing | Rovva product differentiation and moderation | Not assumed | Private permissions, abuse tools, consent, shared picks never treated as executable quotes, restrictions/minors. |
| Regulator/tax evidence, ELS submission | Preserve source references, reconciliations and audited exports now; adapter later | Supplier must provide authoritative betting records and reports | Who submits what, cadence, schema, historical export, backfill, legal retention and outage policy. No ELS API confirmed. |
| Security, reliability and operations | Own security/monitoring/incident response for Rovva components and vendor oversight | Supplier owns its contracted service/SLA | Data residency, access, change notice, breach escalation, degraded-mode policy, backups/export/exit. |

The first four supplier rows are **not** permission to replicate an entire trading/settlement engine. Rovva's invariant is that an accepted bet and later outcome shown to a customer can be traced to authenticated supplier evidence and the designated wallet posting.

## 3. Wallet and payment: the decision we cannot skip

**Three distinct things:** a sportsbook ticket says what bet was accepted and how it was graded; a player wallet says what the player can spend and is owed; a payment processor moves money between external accounts. A supplier settlement message is not itself an external payout. Chapa's public transfer API sends money to an external bank account from the merchant's Chapa balance, with a separate verification step; payment webhooks and verification must not be treated as a betting-wallet ledger ([Chapa transfers](https://developer.chapa.co/transfer/transfers), [verify transfers](https://developer.chapa.co/transfer/verify-transfers), [webhooks](https://developer.chapa.co/integrations/webhooks)). Ethiopia's NBE lists Chapa as a **payment system operator/gateway**, while Telebirr and M-PESA are listed as **payment instrument issuers**; that listing does not authorize sportsbook processing for this merchant ([NBE directory](https://nbe.gov.et/payment-instrument-issuers-system-operators/)).

| Model | Stake and win posting | Deposit/withdrawal bridge | Rovva production work |
|---|---|---|---|
| Supplier single wallet/PAM | Supplier wallet is authoritative | Approved PSP/Chapa connects to supplier cashier/wallet under documented workflow | Custom UX, authenticated session, supplier read/status layer, payment handoff and independent reconciliation/reporting. Do not run an independent spendable Rovva balance. |
| Rovva single wallet + supplier seamless-wallet callbacks | Rovva ledger debits/holds and credits on authenticated supplier instructions | Chapa/other PSP connects to Rovva wallet | Full financial control: atomic callback posting, idempotency, reconciliations, treasury, recovery, disputes, correction policy and operations. Current fake ledger is only a starting point. |
| Transfer wallet/prefund | Supplier betting wallet plus separate Rovva/customer cash account | Transfers between wallets and PSP, with explicit liability and timing | Two balances, transfer lifecycle, prefunding/shortfall controls, reconciliation on both sides. More complex; do not select by default. |

The user’s proposed “supplier sends settlements; we do payouts through Chapa” describes **only one slice** of the Rovva-wallet model. For example, a player may win and keep winnings in their betting balance; Chapa should not pay them externally until they request an eligible withdrawal. A lost settlement response, correction after spending, or Chapa payout failure cannot silently change that liability. Obtain written ownership before implementing a production path.

## 4. What the existing code proves—and does not

Read-only code/reports review, 19 October:

- The custom Vite client, My Bets/wallet history, quote consent and bet-attempt recovery exist in `src/main.js`, `src/api/client.js` and `src/domain/`. They connect to Rovva's local API. They have not been signed off as a complete browser/mobile production journey ([current scope](PRODUCT_SCOPE_AND_SUPPLIER_BOUNDARIES.md)).
- The backend has owner-scoped bet operation lookup/cancel, local quote/placement/settlement routes, a PostgreSQL double-entry ledger, Chapa Test Mode deposit/withdraw interfaces and an isolated payment simulator. Original win/loss/void settlement and duplicate-result evidence have PostgreSQL test coverage ([1.6 report](acceptance/LAUNCH1_SETTLEMENT_REPORT.md)); this is **not** supplier-certified execution or a production wallet decision.
- Squads, invites, membership roles, squad chat and shared positions have backend routes (`server/index.js`); the client also has local social state. This is a foundation, **not evidence of complete moderation, privacy, cross-device consistency or responsible-play safety**.
- The ELS reporting lab is specified in [launch master plan §9.5–9.6](BETCONSTRUCT_ROVVA_LAUNCH_MASTER_PLAN.md), not implemented/certified. No official ELS transport/schema or reopening date was found in the reviewed public materials. The official [ELS site](https://els.gov.et/) describes its licensing/regulatory role; the [Ministry of Justice directive listing](https://justice.gov.et/en/directives/sports-betting-lottery-licensing-directive-no-856-2014/) is historical law, not current authorization.
- Chapa Test Mode initiation reached checkout, but the merchant-country/currency error and complete sandbox payment/payout matrix remain unproven. Do not equate the internal simulator with Chapa success, or Chapa's licensed gateway status with merchant approval ([current scope](PRODUCT_SCOPE_AND_SUPPLIER_BOUNDARIES.md), [Chapa test runbook](../../rovva-bet-backend/docs/CHAPA_TEST_MODE.md)). Rotate the previously exposed test credentials before further provider testing.

The prior [numbered specification](ROVVA_NUMBERED_DELIVERY_SPECIFICATION.md) is useful as a **test inventory**, but its preferred Rovva-authoritative wallet and fixed phase order are proposals. The existing 1.1–1.6 work is valuable failure-mode evidence; further local corrections work should prove boundary semantics, not commit Rovva to production grading or settlement authority.

## 5. Build now: ordered, supplier-neutral deliverables

### 5.1 Freeze the product journey and contract vocabulary (now)

Define versioned internal objects: `event`, `market`, `selection`, `quote`, `bet_attempt`, `ticket`, `ticket_status`, `result_revision`, `wallet_view`, `payment_intent`, `customer_restriction`, `evidence_event`. Each records source, external ID when known, captured-at/source-at, environment, currency and authorization scope. Use stable IDs, never team names, for binding. **This is a Rovva UI/test contract, not an invented BetConstruct payload.**

Acceptance: one diagram shows what source renders every screen and who can change each state; a “supplier accepted” ticket cannot be fabricated from the browser or a local score. Write a mapping sheet with `unknown` for every missing supplier field. Refresh the [supplier checklist](SUPPLIER_TECHNICAL_DISCOVERY_CHECKLIST.md) through a technical call now.

### 5.2 Finish one trustworthy mobile customer path

Choose one pre-match 1X2 market in a controlled fixture. Browse → select → price change/reoffer → confirm → pending/accepted/rejected ticket → My Bets/history → supplier-result fixture → settled/corrected receipt. Add empty/error/offline states, 320–430 px and desktop review, keyboard/zoom/screen reader, Amharic/English copy, ETB minor-unit formatting, timestamps and source labels. Keep historical replay and real-provider availability visually distinct. Do not display unsupported market depth or a fake “live” price.

Acceptance: a test user can always tell **whether a bet exists, at what accepted price, and whether a balance is authoritative or simulated**. Browser tests cover double tap, stale quote, timeout/reload and two accounts. This is more urgent than building another grading engine.

### 5.3 Account boundary, without prematurely choosing PAM

Keep account/session and authorization interfaces swappable. Build verified user identity/session recovery only when the provider/PAM choice is known; now prove private-resource isolation, logout/session-change clearing, account status/restriction response handling, and accessible support/appeal routes with fake users. Design limits/self-exclusion as backend-enforced policy slots, but **do not invent Ethiopia's required thresholds or claim KYC completion**. The need for object-level authorization is established by [OWASP API1](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/).

Acceptance: anonymous and wrong-owner access fail; restricted fake user cannot bypass UI via direct API; no squad invite leaks private account or betting details.

### 5.4 Squads as Rovva's differentiator, with safety before growth

Build private/invite-only squad journeys, clear sharing consent, edit/revoke/leave, member permissions, report/block/mute, moderation queue, rate limits and audit. Shared bet cards must carry their original accepted price/time and must route to a fresh bettable quote—not copy a stake or promise the same odds. Avoid leaderboards, public profit claims, pressure notifications and financial incentives until responsible-play/legal review.

Acceptance: two-user/cross-session privacy tests; revoked member loses access; reported content can be actioned by authorized staff; vulnerable/restricted accounts are not targeted with betting prompts. Evidence of real user value would be repeated squad use and referrals in a lawful fake-money pilot, not just sign-ups.

### 5.5 Lightweight operator/support and independent evidence

Build a minimal read-only case timeline keyed by Rovva user, provider player, ticket, wallet/payment reference and correlation ID. Add scoped staff roles, masked customer data, reasoned actions and audit trail. No staff button that fabricates a supplier settlement or silently edits a balance. Build an exception inbox for unknown bet, stale supplier data, mismatched wallet/payment, missing result/export and customer dispute. The production finance/treasury console must wait for the wallet/custody model.

Acceptance: staff can explain one fake deposit → bet → result → withdrawal across independent references; no cross-user exposure; cases survive restart and retain provenance.

### 5.6 ELS/regulatory evidence lab—portable, not pretend integration

Build normalized, append-only **test-environment** evidence for accepted/rejected bets, stakes, revisions, wallet movements (if Rovva owns them), deposits, withdrawals, fees, corrections and operator actions. Link every displayed item to supplier/payment source references and versions. Use a transactional outbox where Rovva commits the source transaction; where supplier owns the record, ingest signed/exported authoritative evidence and reconcile it to our projection. Add completeness and amount checks, daily close, an export manifest, and a loopback mock receiver that tests replay, acknowledgement, duplicate, outage, and tamper detection. The [AWS outbox pattern](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html) supports atomic local change/event publication; [Kenya Revenue Authority's interconnection](https://www.kra.go.ke/news-center/press-release/1958-betting-sector-records-30-revenue-growth-as-kra-interlinks-firms-to-tax-system) is a comparative precedent for machine-readable oversight, **not an Ethiopian schema, tax rate or mandate**.

Acceptance: intentionally missing/altered supplier fixture or wallet event produces an exception; repeat delivery does not duplicate a record; an export can be regenerated and tied back to sources. Label output “local reporting lab”; no ELS endpoint, mandatory field, tax calculation, or certification is claimed. Ask ELS/local counsel in writing about legal operator status, reportable events, source-of-truth, cadence, tax bases, retention, hosting, submission party, and whether the regulator will require direct integration.

### 5.7 Security/reliability and vendor-exit tests

Measure API availability, feed age, ticket-status lag, wallet/payment reconciliation lag, outbox backlog and operator case age. Add role review, secrets rotation, backup/restore, incident runbooks and supplier export/replay tests. Test supplier outage: no new bets on stale markets, but history/support/recovery remain available. Test migration/export rights before signing.

Acceptance: repeatable restore on an isolated database, no lost committed fake tickets/evidence, and documented incident owner for every upstream failure. No performance or regulatory claim without measured evidence.

## 6. What to stop/defer

- Do not expand Rovva's own odds generation, trading, liability model, market-grading, cash-out pricing or result adjudication if the purchased managed sportsbook will own those decisions.
- Do not harden the local fake-money ledger into a production wallet until the chosen package establishes wallet authority and custody. Keep its tests as an integration oracle; do not delete it.
- Do not integrate a guessed BetConstruct/ELS API based on old public Swarm material, another vendor's docs or a sales PDF. Require actual package docs and sandbox.
- Do not assume Chapa, BetConstruct or the existence of ELS legislation grants betting permission or high-risk payment processing. No live funding or real wagers before written approvals.
- Do not build casino, accumulators, bet builder or every sport just because they appear in a catalogue. Launch scope follows contracted coverage, data rights, usability and local authorization.

## 7. Questions to answer before paying or architecture lock-in

Request **written answers, sample payloads, sandbox and named owner** for each:

1. Exact SKU: sportsbook-only API, full turnkey, PAM/wallet/cashier, managed trading/risk, back office, hosting and DDoS—what is included versus optional and at what recurring cost?
2. Is a wholly custom Rovva web/mobile frontend permitted? Which APIs deliver catalogue, live updates, ticket create/status/history, balance, restrictions and settlements? Are there rate limits, caching and data-display rights?
3. Which entity legally operates/holds customer funds? Which system is the authoritative player wallet? Who posts one stake debit and win/void/correction credit, and who approves withdrawal?
4. How are deposits, PSP verification, payout holds, failed transfers, refunds/chargebacks, prefunding and cash reconciliation handled? Is Chapa approved for this merchant category, currency and wallet topology?
5. Who owns KYC/age/AML/responsible play, customer support and complaints, social-content moderation, hosting/security and incident notification? What data can Rovva export if the contract ends?
6. Who owns ticket acceptance, managed risk, settlement rules and revisions? Provide duplicate/timeout/out-of-order examples and a complete trial covering one match from quote through correction.
7. What exact record/export can Rovva supply to ELS? Who submits, on whose license, under what specification, timing, tax definition and approval? What is the formal Ethiopian legal path to restart?

## 8. Decision gates and shortest useful schedule

| When | Work | Evidence that changes the decision |
|---|---|---|
| Today–72 hours | Send the 7-question matrix to supplier and ELS/local counsel; select one customer journey; inventory which displayed amounts are local versus authoritative. | Written technical meeting/samples scheduled; no undocumented wallet assumption remains in the prototype contract. |
| 7 days | Browser-test one fake-money journey, status/recovery and two-user squad privacy; design normalized evidence/reference map. | Reproducible desktop/mobile results and real supplier field mapping or explicit gaps. |
| 14 days | Minimal staff case trace + mock ELS reporting lab slice; exercise missing/duplicate/out-of-order supplier fixtures. | One case and export reconcile to the fixture and local payment ledger; tampering is detected. |
| 30 days (subject to access) | Evaluate API-only vs turnkey against written wallet/PAM, trading, support, pricing, legal and data-export terms; arrange sandbox pilot if offered. | Choose architecture only after complete end-to-end sample and commercial/operational responsibility matrix. |

**Falsification:** If no supplier will expose accepted tickets, status, wallet events and export rights to a custom frontend at viable cost, the current custom-frontend architecture may not be commercially feasible. If ELS requires a tightly specified platform or licensed turnkey operator, adapt the product and partnership model. If Chapa or other PSP will not approve betting transactions, do not design launch cashflows around it. A beautiful fake-money UI does not resolve any of these risks.
