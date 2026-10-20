# Rovva: build, own, test, buy, and launch plan

**Scope update, 19 October 2026:** [Product scope and supplier boundaries](PRODUCT_SCOPE_AND_SUPPLIER_BOUNDARIES.md) governs new ownership decisions. Preserve this dated strategy as historical context; its production build assumptions require supplier technical evidence.

**Decision date:** 3 October 2026  
**Scope:** Both sibling repositories: `RovvaBetApp` (web) and `rovva-bet-backend` (API, domain, data, replay).  
**Status:** Strategy and ordered implementation plan, not a declaration that the listed controls are complete.  
**Operating boundary:** Fake money only. No deposits, withdrawals, custody, or real-money betting until a lawful Ethiopian route and every launch gate below are independently confirmed.

## 1. Decision in one page

Rovva is building an Ethiopia-first consumer product covering worldwide sports, **not** an Ethiopia-only sports catalogue. Before any licensed launch, the job is to make a realistic, measurable sportsbook simulator: ingest real recorded events and odds, replay them through customer actions, and prove that quotes, bets, balances, results, exposure, and corrections stay consistent. Real historical sports data does not create Rovva's customer behavior or operational failures; those require labeled synthetic scenarios.

**Own the product and the control record:** customer experience; canonical identities and market rules; customer account state; accepted-bet receipts; wallet/ledger and reconciliation; audit; replay and test harness; social graph and moderation; supplier-neutral interfaces. “Own” means Rovva specifies, controls, can audit, and can export the records. It does **not** require writing every commodity component from scratch.

**Use low-cost inputs during development:** the existing OddsPapi recorded archive and The Odds API reference feed, deterministic local fixtures, and selected free replay/fixture data. These are development inputs, not evidence of production rights, guaranteed latency, or a profitable betting book.

**Contract specialist capabilities for a licensed launch:** rights-cleared fixtures/live states/verified results; production odds and managed trading/risk; approved identity and fraud tooling; legally acceptable ETB payment/banking arrangements; independent legal, security, accounting, and certification work. A managed-trading supplier can make prices and ticket decisions, but its marketing does not establish that it absorbs Rovva's financial losses.

**Do not default to a full white label or prohibit one on principle.** Compare modular and turnkey offers on actual total cost, eligibility, integration effort, control, liability, data export, and exit terms. The least expensive credible path cannot be determined without written supplier quotes and the eventual licensing conditions.

**Do not build a prediction-market exchange now.** Kalshi and Polymarket market data are useful research references, not sportsbook execution, sportsbook odds, or a shortcut around Ethiopian authorization. A sportsbook quotes fixed odds and is counterparty to the customer; an exchange matches participants. They have different economics and obligations.

## 2. What is real today, and what is not

The current project has a Vite/vanilla-JavaScript frontend and a separate Node/PostgreSQL backend. It has backend event, quote, fake-money bet, wallet/ledger, settlement, and squad routes; a normal optional The Odds API feed; a separate recorded OddsPapi replay; and local logo assets. The [implementation timeline](IMPLEMENTATION_TIMELINE.md) records the 2 October replay milestone: 13 archived fixtures, 12 supported replay markets, tested fake-money settlement, and a separate replay run that does not touch the ordinary wallet. The [backend README](../../rovva-bet-backend/README.md) is the current operational entry point. Earlier completion percentages and hardcoded-auth claims in [the 26 September product skeleton](ROVVA_PRODUCT_SKELETON_STATUS.md) and the 28 September [system roadmap](ROVVA_SYSTEM_ROADMAP.md) are historical snapshots, **not** current evidence.

Important unproven boundaries:

- Ordinary The Odds API mode records changed probability observations in backend memory since process start. It does not supply durable, complete odds history. Browser refresh is 10 seconds, but upstream caching defaults to 60 seconds; neither number is a live-betting latency guarantee.
- The ordinary simulated provider selects the best home/draw/away price independently across bookmakers. That is a comparison basket, not one coherent bookmaker offer. The quote checks the latest **cached** event rather than obtaining a production trading decision. Fix the price/source contract before treating the simulator as economically representative.
- Replay has a separate fake-money store and explicit supported rules. It is not the production multi-process account/ledger store, and it cannot establish commercial feed entitlement.
- Supabase-backed identity exists when configured, but auth, role restrictions, account isolation, concurrency, rate limits, secrets, and deployment security still require a fresh adversarial audit; do not infer production readiness from a working demo login.
- The ordinary result path does not constitute an independent verified-result/automatic-settlement service. No real-money payment rail, KYC approval, regulatory permission, or production trading/risk contract exists.
- Logos are cached assets with fallbacks. Rights, identity mapping, completeness, and long-term permitted display need review; a logo URL is not a license.

The purpose of the next phases is to turn these limitations into explicit, testable interfaces and decisions, not to hide them with more UI.

## 3. Permanent architecture and ownership boundaries

Keep a **modular monolith** for now: one API/domain service with well-separated modules and workers. Two Git repositories are already sufficient; do not move folders or rewrite the frontend framework solely for architecture aesthetics. Split deployable services only when operations or scale create evidence for it.

| Boundary | Rovva owns | Development implementation/input | Licensed-launch dependency |
|---|---|---|---|
| Discovery and match UX | Navigation, rendering, accessibility, localization, clear source/state labels | Existing web app plus deterministic UI fixtures and recorded events | Rights to display data/images; support and responsible-play review |
| Canonical catalogue | Event, participant, competition, market, selection IDs; provider mapping; ruleset versions | Existing normalization, recorded archive, comparison fixtures | Contracted schedule/live-state coverage for offered competitions |
| Data ingestion | Adapters, validation, raw message retention, timestamps, deduplication, stale-data policy | OddsPapi archive, The Odds API, optional replay/fixture feeds | Licensed feed rights and operational SLA |
| Displayed price and chart | Provenance, series definition, freshness, suspensions, exact mapping to offer | Recorded single-bookmaker replay; honest empty chart states | Production prices and allowed display/history rights |
| Trading/execution seam | Customer request, quote/offer record, acceptance outcome, reconciliation to provider ticket | Simulated execution and fault injection | Managed trading/risk or other approved execution arrangement |
| Customer account and bet record | Identity link, bet state, accepted odds, terms, receipt, idempotency, export | Supabase/local development auth; fake-money bets | Production identity review, age/eligibility policy, supplier ticket integration |
| Wallet and finance | Ledger semantics, customer balance, reconciliation, audit, statements | Fake ETB, PostgreSQL transactions, replay store | Approved safeguarding/banking/payment arrangements and financial-control review |
| Results and settlement | Rules, grading record, correction/void workflow, independent reconciliation | Recorded final results plus synthetic disputes/corrections | Verified results and contractual settlement authority |
| Risk oversight | Exposure calculation, limits, operator view, exception log | Simulated bettor populations and scenario P&L | Managed trading policy/limits, liability allocation, operational coverage |
| Social product | Squads, sharing, chat, creator features, moderation, privacy | Backend-backed squads and seeded test accounts | Moderation staffing and responsible-gaming constraints |
| Compliance controls | Policy configuration, evidence, access logs, reports, customer appeals | Stubs and synthetic cases; no fake “verified” status | Local counsel, licensing, KYC/AML vendors, reporting requirements |

### Rules across all boundaries

1. Every price carries supplier, bookmaker/offer source, market/selection ID, supplier timestamp, Rovva receive timestamp, state, and version. Do not normalize three independently selected “best” outcomes as if they came from one bookmaker.
2. Every accepted bet preserves the exact offered odds, stake, ruleset version, quote version, provider decision and ticket ID, and customer-visible receipt. Later price changes never rewrite accepted odds.
3. Use integer minor units for money and a specified fixed-point/decimal policy for odds and payouts. Reconciliation and corrections are append-only events/entries, not destructive edits.
4. Price, result, payment, and bet-submission messages must be idempotent and safe under retries and out-of-order delivery. Duplicate delivery may change telemetry but must not change money twice.
5. One source may inform another, but source types remain separate: sports schedule/result, sportsbook offer/trading, payment confirmation, and customer action are not interchangeable.
6. Keep the simulator and future real-money environments separate by deployment, credentials, data, permissions, and operational approval—not one environment variable alone.

## 4. What to build and how to test each owned capability

### 4.1 Customer interface and accessibility

Build one coherent state model for upcoming/live/closed/suspended/final/postponed/voided events, and for unsubmitted/changed/expired/rejected/accepted/settled bets. Graphs must show observed history, its source and timeframe; when there is only one observation, show a current-price point or honest empty history shell, never invented motion. Use consistent participant badges and a neutral `=` draw marker across home, match, slip, and history. Test desktop and mobile, low bandwidth, keyboard/screen-reader access, English/Amharic truncation, and reconnects. Measure incorrect or abandoned submissions caused by unclear state.

### 4.2 Catalogue, identity, and provider adapters

Persist a canonical event and market ID, plus provider-specific IDs and source payloads. Build explicit mapping confidence and a manual exception queue; never match events solely by similar team names. Validate time zones, postponements, neutral venues, changed names, missing draws, multiple periods, and multi-outcome sports. Test two providers disagreeing about kickoff or final score. Measure unlinked/ambiguous mappings, duplicate events, and late corrections.

### 4.3 Market tape, graph, and quote consistency

Record immutable price observations with timestamps and suspension intervals. Define whether a displayed series is a **single bookmaker's implied probability**, a **reference consensus**, or **Rovva's offered price**; those are different products and must not be silently combined. Use provider timestamps on the horizontal axis. A chart cannot imply a continuous live stream if there were only a few recorded updates. Reprice the unsubmitted slip on a new offer; require review before accepting changed odds. At placement, obtain a current execution decision or reject safely; checking only a stale cache is insufficient for real-money operation. Test update, expiry, suspend, resume, gap, out-of-order snapshot, and disconnected browser cases.

### 4.4 Bets, ledger, settlement, and reconciliation

Advance one pre-match football 1X2 single bet all the way through quote, accept/reject, debit, final result, payout/loss/void, statement, and audit. Then add corrections, postponed/abandoned events, customer disputes, duplicate provider callbacks, and simultaneous bets. Preserve accepted odds and rule version. Require transactionally safe bet/ledger posting and a documented chart of accounts before any real payment integration. Reconcile customer balances, open stakes, settled returns, provider tickets, and operator exposure for every run. Expose unresolved differences rather than silently adjusting them.

### 4.5 Risk and economics laboratory

Build a **simulation**, not a pretend proprietary professional trading desk: per-market and per-event worst-case payout, concentration by correlated selections, stake/return limits, and policy-driven accept/reject decisions. Seed customer populations and make their assumptions explicit. Run historical weekends with alternative policies and compare simulated gross gaming revenue, worst-case loss, rejected stake, stale-price losses, and capital required. Do not present synthetic bettor behavior as evidence about actual Ethiopian users or future profitability. This lab helps evaluate vendor proposals and our own operational rules; it does not replace managed trading.

### 4.6 Social, moderation, and responsible-play behavior

Keep squads, picks, position sharing, chat, and creator features linked to authoritative bets where appropriate. Never allow a shared pick to display a price as currently available if it is stale. Define who may see a position and for how long. Test two users across devices; revoked membership; edited/deleted content audit; spam; harassment; minors/blocked accounts; and responsible-play interventions. Measure real repeat behavior only when ethically and legally appropriate; fake-money engagement is not proof of real-money demand or healthy use.

### 4.7 Operator console, security, and observability

Own a minimal admin view for feed health, stale markets, open exposure, pending results, reconciliation breaks, settlement corrections, customer disputes, and audit lookup. Restrict manual settlement/correction to authorized roles and record actor/reason. Add structured logs, correlation IDs, secrets management, rate limiting, access reviews, backups, restore tests, CI, dependency scanning, and incident runbooks. Test failure of each upstream feed and a restart during bet placement or settlement. A request handler should not be the sole trigger for scheduled settlement work.

## 5. Development data: cheapest credible uses, not launch suppliers

| Input | Best development use | Constraint / validation before use |
|---|---|---|
| Existing OddsPapi archive | Deterministic recorded football/basketball/tennis odds replay; source/market/graph/quote tests | Current importer supports only a subset of archived markets. Verify score/settlement completeness, corrections, permissions, and archive provenance. `/v4/historical-odds` is unmetered but can still return 429 after billable quota exhaustion. [Vendor quota docs](https://oddspapi.io/us/docs/requests-and-quota). |
| Existing The Odds API adapter | Current read-only reference odds and normalization smoke tests | Free quota is small; upstream caching is not fast trading. Ordinary chart history is observed in memory. [Historical odds are a separate paid product](https://the-odds-api.com/historical-odds-data/). |
| [SportsDataIO Replay](https://sportsdata.io/developers/replay) | Additional archived in-play/schedule/result behavior, especially packages documenting odds changes | Vendor advertises free, unlimited replay access, but packages/endpoints vary and login is required. Verify the chosen sport and odds/result endpoints in the portal; no production entitlement follows. |
| [football-data.co.uk CSV](https://www.football-data.co.uk/downloadm.php) | Cheap bulk pre-match odds and final-result regression datasets | Historical snapshots/closing lines are not an in-play tick stream, authoritative result service, or automatically reusable commercial feed. |
| [API-Football](https://www.api-football.com/pricing/) | Low-volume football fixture/result/odds adapter coverage test; current page lists $0/100 requests per day, $19/month Pro | Test exact competition, season, freshness, history, limits, terms, and Ethiopian coverage. Low price does not certify sportsbook-grade performance or wagering/display rights. |
| [OpenLigaDB](https://api.openligadb.de/index.html) | Public fixture/result plumbing on supported football competitions | Community/open-data obligations and coverage limits; not an odds or official rightsholder feed. |
| Synthetic scenarios | Customer actions, bad data, outages, dispute/correction, fraud, concentrated bets, provider retry storms | Seed and version scenarios. Label all synthetic observations. Do not claim they forecast real users or operator profit. |

Choose a small **coverage matrix** before adding sources: named top global leagues/sports, African competitions of interest, and Ethiopian competitions if genuinely covered. For each supplier, record fixture availability, result completeness, odds markets, update cadence, correction behavior, latency, rights, and cost. “Worldwide” is a product aspiration; offer wagering only on competitions that meet the launch quality bar.

Research clarification: [SportsDataIO's July 2026 case study says it supplies Polymarket with global schedules, live tracking, and verified results](https://sportsdata.io/case-study-polymarket). Polymarket's public market prices are not a free substitute for those underlying sports data or a sportsbook's managed trading operation.

## 6. Dependency-ordered build plan

These are **exit gates**, not calendar promises. Work on UX or supplier research can run in parallel, but do not declare a later economic phase sound while an earlier invariant fails. Record every phase in [the implementation timeline](IMPLEMENTATION_TIMELINE.md) only after verification.

### Gate 0 — Freeze the boundaries and create a baseline

**Build:** Inventory every active route, data source, store, mode, and customer-visible screen. Mark prototype-local, backend-authoritative, and replay-only behavior. Record the existing test suite, failing tests, and a reproducible local run. Freeze simulator-only configuration and create a data dictionary for event/market/selection/quote/bet/ledger/result/source. Add explicit ownership for each provider adapter.

**Why first:** Older docs have dated snapshots and multiple implementation modes. Without a baseline, work gets duplicated or a demo path is mistaken for the real path.

**Exit:** One diagram and test manifest accurately explain where home, match, slip, bet, settlement, wallet, and graph obtain data in ordinary and replay mode. No unresolved contradictory status claim remains in the active plan.

### Gate 1 — Price provenance and synchronized customer offer

**Build:** Separate read-only odds feed from simulated/real execution contracts. Specify one coherent bookmaker/offer source per displayed market, or explicitly label a comparison basket. Persist raw and normalized snapshots; source timestamps; suspension gaps; price versions. Ensure home, match, graph, slip, quote, and accepted receipt agree. Remove cache-only validation as the assumed production acceptance mechanism; define supplier reprice/reject/timeout behavior.

**Why now:** An inconsistent displayed offer contaminates every downstream bet, graph, and P&L test.

**Exit:** Replay at least an odds increase, odds decrease, suspension, stale observation, and out-of-order update. All views converge on the same market version; an accepted receipt preserves the confirmed price; a stale quote cannot be accepted without a deliberate review path.

### Gate 2 — Deterministic end-to-end football replay

**Build:** One 1X2 pre-match football match from source fixture through price changes, bet, result, settlement, wallet, and operator P&L. Use the isolated replay clock and store. Add seeded accounts and explicit fault injection. Keep raw recorded data and synthetic actions separate.

**Why second:** This is the smallest complete economic loop and exposes missing domain rules earlier than broad sport support.

**Exit:** Identical inputs and seed produce identical receipts, ledgers, settlement decisions, and P&L; duplicate messages and retried bet requests have no duplicate financial effect; zero unexplained reconciliation differences.

### Gate 3 — Results, corrections, financial controls, and access control

**Build:** Result-provider interface, authoritative-result versioning, scheduled settlement worker, void/postpone/abandon/correction policy, dispute/review queue, and separate operator permissions. Harden account isolation and multi-user concurrency. Document double-entry or equivalent audited account postings and test restore/reconciliation. Disable customer access to manual settlement routes.

**Why third:** Without reliable grading and access control, the simulator cannot validate the most expensive mistakes: wrong payouts, double settlement, or unauthorized corrections.

**Exit:** Full weekend replay including at least one correction and one provider outage settles correctly after recovery; two accounts cannot access each other's balances/bets; only authorized operators can correct a result; ledger remains reconstructible after restart.

### Gate 4 — Risk, load, and failure laboratory

**Build:** Exposure/worst-case payout dashboard, configurable limits, synthetic bettor cohorts, provider delay/failure modes, worker restart tests, performance/latency metrics, and reporting on outcomes. Use real archived odds for market movement and synthetic behavior for stake flow. Measure accepted stake, gross gaming revenue, worst-case liability, stale-price exposure, settlements outstanding, and reconciliation breaks. Keep risk model assumptions visible.

**Why fourth:** Rovva needs evidence to decide which risk services to contract and what commercial limits to seek. A pretty replay without liability accounting does not answer that question.

**Exit:** A reproducible report for several scenarios shows every rejected/accepted bet and exposure change, with zero unexplained balances. Simulated profitability is labelled as scenario output, not a business forecast.

### Gate 5 — Product breadth and social reliability

**Build:** Expand only to sports/markets whose settlement rules and data pass the same tests; add safe low-data mobile UX, localization, better search, logos with rights metadata, squad/creator workflows, moderation, and clear responsible-play messaging. Preserve provenance on shared picks and bet history. Prioritize named target competitions from the coverage matrix, not a long unverified menu.

**Why fifth:** Breadth multiplies the number of market rules, bad-data cases, and support obligations. Make football reliable first.

**Exit:** Each added market type has recorded-data and synthetic edge-case tests; no offered market lacks a source, accepted-bet rules, settlement method, and support path. Cross-device squad access and privacy controls pass.

### Gate 6 — Supplier procurement and integration sandboxes

**Build:** Give shortlisted data/results, managed-trading, compliance, and payment suppliers the same sample events and failure cases. Obtain written eligibility and commercial terms. Prototype adapters behind Rovva-owned interfaces. Compare modular vs turnkey total cost and control. Do **not** connect customer real money.

**Why sixth:** The product and risk assumptions are now precise enough to ask suppliers meaningful questions; before that, quotes will be incomparable.

**Exit:** At least two viable proposals or a documented market constraint; a working sandbox test of price, reprice, suspend, accept/reject, result/correction, and provider downtime; written data rights, liability allocation, minimums, SLA, and exit/export terms.

### Gate 7 — Authorization, production controls, and limited licensed launch

**Build only after the legal path exists:** Operator licensing/approval; agreed payment and safeguarding arrangements; production identity, eligibility/age, AML, responsible-gaming, tax, and regulator-reporting controls as required; independent security and finance review; incident support and supplier failover; limited-stakes/limited-market operational rollout if allowed.

**Why last as an activation gate, not last as research:** Regulatory and partner discovery begins early, but no real-money transaction is enabled until requirements are known and verified. The applicable Ethiopian framework may change; historical directives alone do not authorize launch.

**Exit:** Written authorization and partner approvals; independently reviewed money/settlement controls; successful dry run and incident rehearsal; signed operational responsibility matrix. No single `REAL_MONEY_ENABLED=true` switch is an adequate launch gate.

## 7. What to buy, when, and how to compare it

### Development: buy little

The cheapest credible development setup is local PostgreSQL plus recorded archives and deterministic synthetic scenarios. Spend on a paid API tier only to resolve a specific data-coverage or rate-limit question. [API-Football's advertised Pro tier is $19/month](https://www.api-football.com/pricing/), but that price tells us nothing about the all-in cost of a licensed sportsbook. Free access and local storage still consume engineering time, and rights may restrict use beyond development.

### Pre-launch: seek modular proposals, not brand prestige

- **Results and fixture data:** Ask [SportsDataIO](https://sportsdata.io/case-study-polymarket) and other rights-cleared suppliers for exact league-level schedule, live-state, official/verified-result, correction, logo/image, and redistribution coverage. Its published Polymarket case is evidence of a supplier relationship, not evidence of Rovva eligibility or pricing.
- **Trading and risk:** Compare [Sportradar Managed Trading Services](https://sportradar.com/betting-gaming/sportsbook/trading-risk/managed-trading-services/), [Kambi's modular Managed Trading/Odds Feed+ portfolio](https://www.kambi.com/news-insights/resources/news/kambi-reveals-expanded-product-suite-becoming-the-home-of-premium-sports-betting-solutions-kambi/), and [Genius Trading Services](https://www.geniussports.com/bet/genius-trading-services/). These are shortlist candidates, not endorsements. An odds feed alone does not make acceptance, limits, in-play suspension, or loss management safe. Ask if the supplier will serve a newly licensed Ethiopian operator, and on what terms.
- **Payments:** The [National Bank of Ethiopia lists Telebirr and M-PESA as licensed payment instrument issuers](https://nbe.gov.et/payment-instrument-issuers-system-operators/). This does **not** mean either accepts sportsbook merchants. Ask about gambling-merchant permission, deposit/withdrawal flow, settlement time, reversals, safeguarding, dispute handling, data export, and ETB fees. Do not code a real-money checkout before commercial and legal confirmation.
- **Identity/compliance and assurance:** Buy technically suitable identity verification, anti-fraud/AML screening, external security tests, financial-control review, and legal advice. Keep policy and evidence under Rovva control. Vendor jurisdictional availability and regulatory acceptability must be checked, not inferred.

### Supplier RFP and scorecard

Request the same answers from every candidate: (1) Ethiopia eligibility and required license; (2) supported sports/competitions, especially named global and African leagues; (3) pre-match/in-play market depth, latency, suspension and correction handling; (4) exactly who sets prices/limits and accepts/rejects tickets; (5) who carries losses and whether any margin guarantee exists in the contract; (6) data/display/archive/logo rights; (7) setup fee, monthly minimum, revenue share, per-bet/API charges, currency/FX and exit fees; (8) uptime, support hours, incident responsibility, failover and disaster recovery; (9) customer/ledger data ownership and export; (10) sandbox access and integration effort.

**Compare fully loaded 12- and 24-month cost**, not headline API price: setup + recurring minimums + data/trading fees + payment and KYC fees + hosting + legal/certification + support + capital/reserve requirements + expected integration/exit labor. No public source reviewed establishes a reliable comparable price for these enterprise contracts; obtain written quotes instead of inventing a budget. A supplier's claimed uplift is not Rovva's expected profit.

If modular suppliers refuse the jurisdiction, cannot integrate with a separately owned account/ledger, or price the project beyond available capital, evaluate a turnkey/partner-led route rather than forcing the original architecture. Preserve the ability to export customer, bet, ledger, and audit records under either model where legally permitted.

## 8. Ethiopia real-money decision gate

Ethiopia's [Ministry of Justice publishes Sports Betting Lottery Licensing Directive No. 856/2014](https://justice.gov.et/en/directives/sports-betting-lottery-licensing-directive-no-856-2014/). Its existence is **not** proof that new licensing is currently open, that Rovva qualifies, or that any particular payment/provider arrangement is permitted. Obtain current written direction from the competent Ethiopian authorities and qualified local counsel. Research this in parallel with simulation development; do not treat a hoped-for reopening date as a schedule dependency with a known date.

Before enabling real money, require a signed-off checklist covering at least: lawful operator entity and license; approved sports/markets/advertising; age/identity and exclusion controls; responsible-play limits and monitoring; AML/fraud procedures; data protection; contracted odds/results/trading; payment-provider acceptance and safeguarded funds; tax/financial reporting; capital/reserve requirements; supplier failure and disputes; independent security/accounting review; and regulator reporting. Specific obligations must follow current law and agreements, not this document's guesses. No real-money “beta” or workaround is authorized by a fake-money simulator.

## 9. Evidence, falsification, and work to avoid

**Progress evidence:** reproducible zero-difference reconciliation; correct quote-to-receipt behavior under price changes; complete result/correction audit; measured provider freshness/coverage; written supplier terms; written regulatory guidance. Compliments, a polished graph, and fake-money profit alone are weak evidence.

**This plan is wrong or must change if:** modular suppliers cannot serve Ethiopia or require uneconomic minimums; results for desired competitions cannot be legally and reliably sourced; the controlled account/ledger layer costs more to certify/operate than a portable turnkey alternative; realistic risk scenarios reveal unacceptable capital needs; or regulation prevents the desired product/social mechanics. Document the evidence and revise the architecture promptly.

**Do not spend the next cycle on:** an exchange/CLOB, proprietary live pricing ML, every sport/market, cash-out, speculative in-play speed, a microservice rewrite, a full rebrand, or connecting several “backup APIs” without clear licensing and deterministic source precedence. These amplify unverified complexity rather than eliminating the next uncertainty.

## 10. Immediate work package

1. Complete Gate 0's current-state and test manifest, preserving the dated docs rather than treating them as current status.
2. Implement Gate 1's single-offer/source/version contract and durable odds observations for ordinary mode; make graph, slip, quote, and accepted receipt agree.
3. Expand the existing replay into Gate 2/3 automated tests: one football weekend, multiple customers, changed/suspended odds, duplicate bets, final/void/corrected results, restarts, and zero unexplained ledger differences.
4. Produce the first Gate 4 exposure/P&L report with assumptions and known blind spots attached.
5. Only then expand market breadth or ask enterprise suppliers for comparable proposals. Conduct regulatory/partner discovery throughout, while real-money code stays disabled.

The next engineering ticket should be **Gate 1: price provenance and quote consistency**. It is smaller and more urgent than buying another feed: without it, better data would enter the same ambiguous price path.

## References and relationship to other docs

- [Implementation timeline](IMPLEMENTATION_TIMELINE.md): verified milestones; add future dates only after tests pass.
- [Product intent and free development data](ETHIOPIA_PRODUCT_INTENT_AND_FREE_DATA.md): Ethiopia/worldwide scope and prior source review.
- [Historical replay implementation](../../rovva-bet-backend/docs/HISTORICAL_REPLAY_IMPLEMENTATION.md): actual replay modes, storage, commands, supported markets, and exclusions.
- [Backend README](../../rovva-bet-backend/README.md): current run commands and ordinary-vs-replay behavior.
- [Sportsbook simulation build roadmap](SPORTSBOOK_SIMULATION_BUILD_ROADMAP.md): deeper long-range domain roadmap, including optional exchange simulation. This document supersedes it **for immediate build order and buy/launch decisions** where the older plan assumes capabilities not yet verified.
- Supplier/regulatory primary sources are linked at the claims above. Recheck pricing, quotas, eligibility, rights, and law before procurement; the research snapshot is 3 October 2026.
