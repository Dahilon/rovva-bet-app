# Rovva: football API now, managed sportsbook later

**Decision record:** 6 October 2026. **Owners:** Rovva product and engineering. **Scope:** `RovvaBetApp` and sibling `rovva-bet-backend`. **Status:** Action plan, not a claim of regulatory approval, production data rights, or a selected vendor.

**Implementation update, 6 October:** One complete bookmaker supplies home/draw/away across event, markets, quote and saved chart observations, including after a restart. The freshness guard below is implemented in the simulated feed path. Backend unit tests, frontend unit tests and frontend build pass. A real developer-key request, live coverage/quota measurement and browser interaction remain open. The separate historical archive verifier currently fails on a replay fixture that has no exposed playable market; this is not a live-odds API result. See [implementation timeline](IMPLEMENTATION_TIMELINE.md).

## The decision

Keep Rovva's own web/mobile interface and a supplier-neutral backend. Right now, use developer-accessible football data and odds to make a realistic **fake-money** product and test its failure cases. In parallel, ask turnkey/managed-trading suppliers for sandbox access, commercial terms, Ethiopian eligibility, and a written responsibility matrix. Do not buy a full white label or switch the frontend on the strength of a sales page. Do not enable real-money betting, deposits, withdrawals, or customer-fund custody until the applicable Ethiopian authorization, banking/payment route, contracts, controls, and approvals exist.

The preferred commercial hypothesis is **one managed sportsbook supplier** for prices, trading, bet decisions, risk, and settlement, while Rovva owns its interface and customer records. That is a hypothesis to test, not a confirmed available package. A single supplier may still require separate local banking, payment, KYC, hosting, reporting, and legal integrations. Preserve the provider adapter even if one supplier wins: the negotiating and exit option matters.

This document is narrower than [the build/own/buy plan](BUILD_OWN_BUY_LAUNCH_PLAN.md). [The 4 October audit](CURRENT_STATE_AND_RECOVERY_PLAN.md) supplies the current engineering baseline and its P1–P4 repairs. Those repairs come before expanding the public catalogue. Its old test counts are a dated snapshot, not a substitute for a fresh test run.

## 1. Regulatory and commercial facts to keep separate

1. Ethiopia has had a [sports-betting licensing directive](https://justice.gov.et/en/directives/sports-betting-lottery-licensing-directive-no-856-2014/). Therefore, “sports betting has never been legal” is inaccurate.
2. The Ethiopian Lottery Service's December 2025 revocation notice [was reproduced here](https://igamingafrika.com/revocation-of-licenses-for-all-sports-betting-organizations/). A [July 2026 report](https://igamingbusiness.com/legal-compliance/ethiopia-betting-ban-regulatory-uncertainty/) says the regulator reiterated that no operator was currently licensed. These are reported regulatory statements, not legal advice. We have **no verified reopening date, application route, or terms**. Obtain direct written confirmation from the regulator and Ethiopian counsel before relying on a launch path.
3. A sports-data license, a sportsbook software contract, an Ethiopian operator license, and permission to handle customer funds are distinct. None automatically grants the others. A supplier may decline an unlicensed or suspended jurisdiction even for its sandbox; ask.
4. An odds API publishes observations from bookmakers. It is **not** Rovva's executable offer. A managed trading service may price and screen a bet, but does not automatically assume Rovva's customer-payment obligation or all betting losses. Responsibility must be explicit in the contract.
5. “Guaranteed execution at the displayed live price” is not a credible requirement. Market suspension, price change, stake limit, and latency can prevent acceptance. Require an unambiguous accepted/rejected/changed/pending decision, stable ticket ID, immutable accepted odds, and recovery after timeout. Never imply acceptance merely because the user tapped Place.

## 1A. Freshness and price-change policy researched from large-provider docs

[Sportradar MTS documentation](https://docs.sportradar.com/mts/features/alternative-odds) describes an explicit odds-change policy. Its default `None` behavior rejects a ticket when the odds in the ticket differ from the active feed at validation. It can also offer a configured auto-accept mode, returning the actual accepted price. Rovva's fake-money path follows the conservative default: if the selected bookmaker or price differs from the quote, reject and ask the user to review; never silently move the user's price.

[Sportradar's feed recovery guidance](https://docs.sportradar.com/uof/error-handling/recovery-using-api) says a live event's markets should be suspended if the odds producer disconnects. It describes an optional grace period for far-away pre-match events and recommends closing them if recovery has not happened after about ten minutes. Its [ticket acceptance docs](https://docs.sportradar.com/transaction30api/api-description/ticket-acceptance-flow) also describe live bet delay and separate response windows, illustrating why a live data feed is not synonymous with instant, guaranteed acceptance. These are vendor operating rules, not universal law or requirements for The Odds API.

Rovva's current **simulator policy**, configured in backend `.env`, is:

- “Near kickoff” means scheduled start is within two hours, or already passed. A failed upstream refresh immediately makes that event's market unavailable. Without a detected failure, the returned offer expires after two configured polling intervals; the default is 120 seconds when polling is every 60 seconds.
- Farther-out pre-match offers become unavailable when the last successful feed receipt is older than ten minutes. A failed fetch does not immediately close these distant events, but they still expire at that limit.
- An incomplete home/draw/away set, stale data, a failed live refresh, or bookmaker/price change blocks quote issuance or bet acceptance. The UI labels the market and disables selection while unavailable.
- Keep provider market-update time and Rovva feed-receipt time separately. An old market-update timestamp alone is not proof of a stale feed if the same price is being freshly observed; feed age is measured from the latest successful response.
- These are development defaults, not measured service guarantees. Revise them after we know the actual supplier cadence, live latency, suspension behavior and contract terms. A low-cost polling API does not promise continuous managed trading.

## 2. What exists in the repos today

| Capability | Present | Important limitation |
|---|---|---|
| Match and bet UI | Vite web app with match pages, slip, chart, positions, social/demo screens | Visual states are not evidence of live backend correctness; mobile app reuse is future work. |
| Read-only bookmaker odds | [The Odds API adapter](../../rovva-bet-backend/src/providers/theOddsApiProvider.js), configured with `THE_ODDS_API_KEY` server-side; normal event and feed routes | Upstream caching defaults to 60 seconds; no production-trading acceptance or guaranteed in-play cadence. |
| Fake-money execution | [Simulated provider](../../rovva-bet-backend/src/providers/simulatedSportsbookProvider.js), fake wallet/bet/settlement paths | Current ordinary odds basket can mix best home/draw/away prices across bookmakers. Current quote check uses cached odds. Neither is an executable single-book offer. |
| Provider seam | [Contract](../../rovva-bet-backend/src/providers/contracts.js): events, event, markets, quote, bet, bet status, results | A real provider needs richer decision states, idempotency, reservation, callbacks/status recovery, cancellation/void and reconciliation semantics. |
| Recorded test data | OddsPapi archive and isolated replay, with [verification instructions](../../rovva-bet-backend/docs/HISTORICAL_REPLAY_IMPLEMENTATION.md) | Selected replay markets only; no production rights or universal result feed established. |
| Accounts and wallet | Supabase-linked development identity and PostgreSQL ledger path | No approved real-money custody, KYC/AML, payments or financial certification. |

The existing `.env.example` labels the The Odds API key as a **server-side read-only sportsbook feed**. Do not put keys in a `VITE_` variable or expose them in the browser. The current `soccer_epl`/`h2h` configuration is the right first experiment, not proof of broad football coverage.

## 3. Work now: chronological engineering plan

Time windows below are **working targets**, assuming local setup and an API key, not launch promises. Each phase has an observable exit test. We can perform procurement research in parallel; it must not silently change product behavior.

### Phase 0 — Today: freeze the fake-money boundary and baseline

1. Run backend `npm test` and `npm run history:verify`; run frontend `npm test` and `npm run build`. Record exact results in [the implementation timeline](IMPLEMENTATION_TIMELINE.md). Do not rewrite failing tests into passing tests by changing historical data.
2. Confirm ordinary mode and replay mode are separate. Check that `REAL_MONEY_ENABLED` is false and no deposit/withdrawal/custody path is exposed. Keep synthetic balances clearly labeled.
3. Inventory the source for each home card, match page, chart, slip, quote, accepted receipt, result, and wallet action. Mark real observed data versus replay versus mock. Record gaps rather than filling them with invented lines or implied “live” labels.
4. Define the initial evaluation set: at least one EPL match with full 1X2, several other EPL fixtures, one live event if available, one suspended/unpriced event, and one completed event. Add additional leagues only after this slice works. “Hundreds of matches” is a later coverage test, not the first correctness test.

**Exit:** The app and tests have a reproducible baseline, and one trace shows where the displayed odds and the fake bet decision came from. No real-money operation is reachable.

### Phase 1 — Next 1–3 focused days: exercise the developer odds API already integrated

1. Register a developer key with [The Odds API](https://the-odds-api.com/); its current public site lists a free **500-credit/month** starter tier. Put `THE_ODDS_API_KEY` only in the backend `.env`. Read the [v4 API documentation](https://the-odds-api.com/liveapi/guides/v4/) for endpoint availability, usage-cost formula, quota headers and format. Do not assume a credit equals one arbitrary multi-market request.
2. Keep the first call narrow: sport `soccer_epl`, regions `uk,eu`, market `h2h` (home/draw/away), decimal odds. Use the existing backend `/api/sportsbook-feed/sports`, `/events?...`, and `/snapshots?eventId=...` routes described in the [backend README](../../rovva-bet-backend/README.md). No new UI is required for this first test.
3. Log fixture count, active bookmaker count, complete 1X2 bookmaker count, missing outcome count, last bookmaker update, response receipt time, update gaps, and quota remaining. Store raw provider payload separately from canonical event/market IDs. Never rely solely on team-name string matching.
4. Pick **one complete bookmaker's** 1X2 market as the development offer. Keep “best available across books” as a separately labeled comparison view, if retained. Do not normalize a basket of three unrelated bookmakers into a purported single offer or graph.
5. Persist the selected bookmaker's price snapshots so restarts preserve history. Use supplier timestamps and Rovva receive timestamps. Render an honest gap on suspension/missing updates; never stretch sparse observations into a continuous trading tape.
6. Synchronize home, match, slip, quote and chart to the same event/market/selection and price version. Define a measurable stale-price policy. For fake-money acceptance, test changed quote → user review, suspended/stale → no acceptance, outage → safe unavailability. Do **not** promise “always-on odds”; if a trustworthy offer is absent, pause safely.
7. Create provider fixtures for 401/403, 429, empty events, missing draw, malformed odds, delayed response, out-of-order update, and changed kickoff. Use recorded responses in tests so developer quota is not spent in CI.

**Exit:** A single football match has consistent selected-source odds across all Rovva surfaces; the history survives a backend restart; stale/suspended prices cannot become accepted demo bets; test fixtures cover feed failure. Record actual quota use and coverage rather than assuming $0 access scales to 24/7 polling. For example, polling one endpoint every 60 seconds would be 1,440 calls/day before its per-call credit cost—far above a 500-credit monthly starter allowance. This is arithmetic, not a provider-specific bill estimate.

### Phase 2 — Same week: add match-state/results data only where the existing feed is insufficient

1. Test whether The Odds API's [scores endpoint](https://the-odds-api.com/liveapi/guides/v4/) supplies the final results and freshness needed for the selected EPL fixtures. Do not infer a live score or exact clock solely from kickoff time.
2. If score/period/goal-event coverage is inadequate, trial [API-Football](https://www.api-football.com/pricing/) as a **supporting** fixture/state/results source. Its public pricing currently lists a free 100-requests/day tier and a $19/month 7,500-requests/day tier, with live-score, fixture, and odds endpoints. Verify the exact league, season, event fields, freshness, correction behavior, and display terms in a real developer account before depending on it.
3. Map a fixture across sources with kickoff time, competition, participant IDs, and manual exception review. Never automatically settle because two names look similar. Maintain provenance: The Odds API observation versus API-Football match state versus Rovva simulated execution.
4. Test postponed, abandoned, interrupted, resumed, final, and corrected results. If no source supplies authoritative detail, show “result pending” and do not auto-settle from a guessed clock.

**Exit:** One result is traceable to a named source and can be reconciled to the correct canonical event; a correction produces a versioned adjustment. A second API is adopted only if it closes a measured gap.

### Phase 3 — Days 3–14: make fake bets economically and operationally correct

1. Replace the current “external provider accepted before local funds commit” assumption. Create a durable idempotent bet attempt and reserve fake funds **before** dispatch; do not keep a database transaction open across the network. This follows the [current audit's finding](CURRENT_STATE_AND_RECOVERY_PLAN.md#e-bet-placement-is-not-ready-for-external-acceptance).
2. Implement decision states: requested, awaiting supplier, accepted, rejected, price changed, suspended, unknown/timeout, and settled/voided. An unknown response stays pending until status lookup/reconciliation; do not charge twice on retry or show a fake receipt.
3. Preserve accepted odds, stake, source, supplier reference, market/rules version, acceptance time and ticket ID. Distinguish a customer cancelling an **unsubmitted slip selection** from voiding or cashing out an **accepted bet**; accepted bets cannot simply be cancelled by tapping an X.
4. Simulate event/selection exposure, maximum stake/return, correlated bets and market suspension. It is a test harness, not a claim of professional automated trading. Test repeated bets on the same selection, opposite selections, concurrent requests and wallet exhaustion.
5. Restrict result authority; customers must not be able to submit their own result for production-shaped settlement. Test win/loss/draw/void/postponement/correction, duplicate callbacks, crash recovery and ledger/provider-ticket reconciliation with PostgreSQL, not only JSON stores.
6. Run one browser-level end-to-end fake-money scenario on a desktop and mobile viewport: odds update while the slip is open, confirmation or rejection, receipt, market suspension, final result and account statement.

**Exit:** One complete EPL 1X2 lifecycle is reproducible; all balances, reservations, tickets and settlements reconcile after restart; no duplicate bet/debit/payout under retry. Only then scale the coverage run to tens or hundreds of matches and more market families.

### Phase 4 — Days 7–30: coverage and operational rehearsal

1. Build a fixture/league coverage matrix, not a vanity match count: country, competition, season, events available, pre-match/live 1X2 completeness, additional market families, update latency, suspension frequency, result completeness, and rights status. Include Ethiopian competitions only if the API actually returns usable events and prices.
2. Exercise hundreds of **read-only** football fixtures through catalog/search/match layouts, then a smaller representative subset through realistic fake-money quote and settlement tests. Do not manufacture odds for fixtures that lack them.
3. Run synthetic customer populations against historical/replay weekends. Measure accepted/rejected stake, worst-case payout by result, stale-price exposure, reconciliation breaks and provider outages. Label these numbers simulated; they are not forecasts of Ethiopian customer behavior or sportsbook profitability.
4. Build an operator-only screen for feed age, suspended markets, exposure, pending/unknown tickets, unsettled results, correction queue and ledger breaks. Add alert thresholds and recovery runbooks.
5. Measure whether the free/developer plan's coverage, quota and rights justify a paid **development** tier. Upgrade only after recorded evidence of the limiting factor; developer pricing does not imply production wagering entitlement.

**Exit:** An auditable coverage report and replay report exist. The team can demonstrate failure handling, not merely a populated homepage.

## 4. Parallel supplier discovery: request a sandbox before selecting a white label

Contact [Sportradar Turnkey](https://sportradar.com/betting-gaming/platforms/turnkey-sportsbook-solution/) first and [Kambi Turnkey](https://www.kambi.com/kambi-what-we-do-b2b-sports-betting-platform/turnkey-sportsbook/) as a comparison. Sportradar markets one connected API for data/odds, trading/risk and platform functions; its [Managed Trading Services](https://sportradar.com/betting-gaming/sportsbook/trading-risk/) describes pricing, screening, settlement and liability management. Kambi describes managed trading/risk, full front-end ownership and optional player-account management. These are **published product descriptions**, not evidence of Ethiopian eligibility, sandbox access, specific API coverage, price, or risk transfer. An odds-only product such as Kambi Odds Feed+ must not be mistaken for bet execution.

Send the same request to each supplier. Ask for written answers and a test environment, not a presentation alone:

1. **Eligibility:** Will you discuss or sandbox an Ethiopia-targeted, presently unlicensed, fake-money-only project? What proof of license is required for contract, sandbox, production, and go-live? Does the supplier already support Ethiopia or require new jurisdiction work?
2. **Custom Rovva UI:** Can our existing web and later native mobile apps own discovery, match page, slip, positions and social features? Which API operations are exposed? Are widgets/hosted pages mandatory anywhere? Who owns customer and event IDs?
3. **Football offer:** Exact competitions, including EPL and any African/Ethiopian leagues; pre-match/in-play coverage; 1X2, totals, handicaps and later props; fixture and result feeds; odds update and suspension behavior; data/display rights and retention.
4. **Execution contract:** Quote validity, reprice/accept/reject states, maximum stake/return, minimum delay, idempotency key, ticket ID, status lookup, callbacks, timeout recovery, bet cancellation/void, cash-out if offered, and settlement/correction API. Request sample payloads for each failure state.
5. **Trading/risk:** Who sets prices and limits? Who monitors 24/7? How do customer profiling and operator exposure work? What can Rovva override? What happens during feed outages, suspected fraud or integrity events? What happens to open bets if the supplier goes down?
6. **Money/legal responsibility:** Who is the licensed customer-facing counterparty? Who owes winnings and holds player funds? Who bears pricing mistakes, supplier errors, unhedged exposure, fraud, chargebacks, and result disputes? Does any guarantee have a cap/exclusion? Require contract language; “managed risk” is not an insurance policy.
7. **PAM and local rails:** Can we bring a local approved PSP/bank, KYC service, AML monitoring and ETB wallet/ledger? Does the supplier require its PAM? Who handles responsible-play controls and regulatory reports?
8. **Economics/exit:** Setup and minimum monthly fees, revenue share, minimum turnover, data fees, implementation/support costs, SLA/service credits, security audits, hosting/data residency, data export, source migration and termination rights. Public enterprise pricing is not available; do not invent a budget.

**Decision gate:** Select a vendor only after sandbox proof of the full quote → bet decision → status recovery → result → settlement path using Rovva's own UI, plus written jurisdiction eligibility, commercial terms and liability allocation. If the turnkey supplier cannot expose those seams or forces a replacement frontend/PAM unsuited to Ethiopia, compare modular managed trading plus local integrations instead. Neither path is assumed cheaper until quoted.

## 5. What can be prepared now but cannot be activated now

- **Identity/KYC/AML:** Design age/identity verification states, blocked/sanctioned-account handling, consent, record retention, case review, privacy, and escalation. Test with dummy identities or a permitted sandbox. Do not store real identity documents merely to “get ahead,” and do not mark a user legally verified from a mock response. Local counsel and the eventual operator/PSP must confirm actual requirements.
- **Payments/wallet:** Design a segregated ledger, reconciliation, withdrawal review, chargeback/error states and provider-neutral payment adapter. Use fake ETB only. Real funds require a lawful operating route, approved banking/PSP arrangements and safeguarding controls; code alone does not authorize custody.
- **Tax/reporting/responsible play:** Define configurable rules and export/audit interfaces, self-exclusion, age gates, limits, suspicious-activity workflows and incident evidence. Do not hardcode assumed Ethiopian tax rates or reporting forms before authoritative requirements are available.
- **Security/operations:** Build access controls, secrets management, backups/restores, logs, alerting, incident procedures and independent testing now. Production certifications, regulator review and any data-localization obligations depend on the final jurisdiction rules and supplier architecture.
- **Mobile:** Reuse the same Rovva API contracts for a future app; do not embed supplier secrets in mobile clients. Native app review/distribution requirements become another pre-launch dependency.

## 6. Real-money activation gates: chronological, not calendar-based

1. **Regulatory path established:** Obtain direct, current written confirmation of whether/when applications are accepted, the eligible license holder, product and geography permitted, ownership requirements, capital/security deposits, tech certification, reporting, tax, advertising and responsible-play conditions. Retain qualified Ethiopian counsel. If a licensed partner route is proposed, validate it directly; do not assume a foreign supplier's license covers Rovva.
2. **Contracted supplier and rights:** Execute sportsbook/data/managed-trading agreements that expressly permit Ethiopia, defined leagues and markets, Rovva UI/mobile distribution, result/odds use and retention. Contractually assign trading actions, losses, disputes, outages, errors and settlement responsibility.
3. **Approved customer-money chain:** Establish eligible bank/PSP and legally approved deposit/withdrawal/custody or safeguarding model; verify ETB accounting, reconciliation and payout controls. A supplier's international payment option is not proof of Ethiopian acceptance.
4. **Approved identity/compliance chain:** Implement the actual regulator/operator KYC, age, AML, sanctions, privacy, responsible-play and reporting rules using approved vendors/processes and human oversight where needed.
5. **Production proof:** Independent security and financial-control review; documented acceptance/timeout/settlement and recovery tests; reconciliation against supplier tickets and PSP statements; live operations staffing and incident handling; required audits/certification and regulator approval.
6. **Controlled enablement:** Only after every previous gate has evidence and explicit sign-off, deploy isolated production credentials and real-money configuration. Start with narrow approved competitions/markets, stake limits, monitoring and rollback. No gate may be replaced with “the UI looked good in demo.”

There is no credible date for step 1, so there is no credible launch date. Supplier research and sandbox integration can proceed while that gate remains closed.

## 7. Decisions and falsification criteria

| Assumption | Fast evidence | Change the plan if... |
|---|---|---|
| Existing odds API is enough for the next engineering slice | Complete 1X2 from one bookmaker, timestamps, quota and repeatable snapshots | No usable coverage/freshness for the chosen fixtures; then test a second developer feed. |
| One managed supplier can sit behind Rovva UI | Sandbox demonstrating quote, acceptance, bet status and settlement with custom frontend | Only hosted UI is supported, jurisdiction unavailable, or required APIs are withheld. |
| A turnkey package reduces integration work | Written architecture, implementation estimate and all-in price versus modular bid | Local payments/KYC/PAM force the same integrations while reducing control or increasing lock-in. |
| Rovva is ready to expand to hundreds of matches | One complete lifecycle plus coverage/latency report and reconciled replay | Existing event/price/result identities or ledger invariants fail on the first match. |
| Ethiopia will reopen on workable terms | Direct regulator notice and counsel analysis | No route, timing, or requirements emerge; continue fake-money R&D without promising launch. |

**Next coding task after this slice:** run a real The Odds API developer-key test and measure coverage, timestamps, missing markets, refresh failures and credit use. Add PostgreSQL concurrency/restart coverage for the snapshot path. Resolve the separate replay-verifier discrepancy before citing archive-wide verification as passing. Do **not** start by adding fifty market cards, a payment SDK, or a new white-label frontend.

## Source notes, checked 6 October 2026

- Ethiopian Ministry of Justice, [Sports Betting Lottery Licensing Directive No. 856/2014](https://justice.gov.et/en/directives/sports-betting-lottery-licensing-directive-no-856-2014/); [Ethiopian Lottery Service](https://els.gov.et/). December 2025 notice reproduced by [iGaming Afrika](https://igamingafrika.com/revocation-of-licenses-for-all-sports-betting-organizations/); July 2026 position reported by [iGB](https://igamingbusiness.com/legal-compliance/ethiopia-betting-ban-regulatory-uncertainty/). Current application status remains unverified directly with the regulator.
- [The Odds API home/pricing](https://the-odds-api.com/) and [v4 docs](https://the-odds-api.com/liveapi/guides/v4/); [API-Football plans](https://www.api-football.com/pricing/) and [coverage](https://www.api-football.com/coverage). Public price/endpoint claims can change; verify before purchase.
- [Sportradar Turnkey](https://sportradar.com/betting-gaming/platforms/turnkey-sportsbook-solution/), [Sportradar Trading & Risk](https://sportradar.com/betting-gaming/sportsbook/trading-risk/), [MTS integration documentation](https://docs.sportradar.com/mts), and [Kambi Turnkey](https://www.kambi.com/kambi-what-we-do-b2b-sports-betting-platform/turnkey-sportsbook/). These are vendor claims, not signed Rovva terms.
- [MTS odds-change acceptance modes](https://docs.sportradar.com/mts/features/alternative-odds), [MTS ticket acceptance and recovery](https://docs.sportradar.com/transaction30api/api-description/ticket-acceptance-flow), and [Unified Odds Feed outage recovery](https://docs.sportradar.com/uof/error-handling/recovery-using-api). These describe Sportradar products; Rovva uses them only as design references.
