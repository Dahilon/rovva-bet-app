# SPORTSBOOK + EXCHANGE SIMULATION BUILD ROADMAP
Chronological engineering plan for an Ethiopia-first, digital-only, pre-license sports market laboratory
Version: 24 September 2026
Scope: simulated/fake-money operation until all licensing and payment approvals exist

North star: Do not build a giant sportsbook all at once. Build one real football market end-to-end, make it financially correct, make it replayable, then increase realism and scale in layers.

Legal boundary: This roadmap is for a production-shaped simulator. No real-money deposits, withdrawals, custody or wagering should be enabled before the applicable Ethiopian licensing, payment, KYC, tax and regulatory requirements are known and satisfied.

---

## How to use this document
This is a dependency-ordered build plan. Each phase states what to build, why it exists, what must already be complete, a minimum data model, tests, observable metrics, and the best public systems to study. The recommended rule is simple: do not start a phase until the previous phase has a working demo and its invariants pass.
Track
What it means
Consumer track
Your existing UI/UX, match pages, social/squad experience and fake-money customer flows.
Trading track
Data ingestion, prices, quoting, liability, exposure, risk, settlement, replay and simulation.
Financial-control track
Double-entry ledger, reconciliation, P&L, audit/event journal and eventually regulator-facing adapters.
Research track
Study real systems and compare your implementation against market/exchange behavior rather than guessing.
## 1. The system you are actually building
The product can look like a Polymarket/Sleeper/DraftKings hybrid, but the underlying economic engine should begin as a fixed-odds sportsbook simulator. Later, add an exchange simulator and a hybrid/netting simulator as separate execution modes. Keeping those modes separate lets you compare economics using the same matches and the same synthetic customer flow.
REAL FIXTURE / RESULT DATA
        ↓
REFERENCE ODDS / MARKET DATA
        ↓
CANONICAL NORMALIZATION
        ↓
FAIR-VALUE / PRICING ENGINE
        ↓
MARKET STATE + QUOTE ENGINE
        ↓
BET ENGINE → DOUBLE-ENTRY LEDGER
        ↓
LIABILITY / EXPOSURE / RISK POLICY
        ↓
SETTLEMENT → RECONCILIATION → P&L
        ↓
REPLAY + SYNTHETIC CUSTOMERS
        ↓
EXCHANGE SIMULATOR → HYBRID NETTING → HEDGE SIMULATOR
Do not confuse UI with market structure. A graph can display sportsbook odds history, crowd prediction history, or an exchange order-book price. What makes an exchange an exchange is matching orders between participants; what makes a sportsbook a sportsbook is that the operator quotes a price and becomes the counterparty to an accepted wager.
## 2. Non-negotiable engineering principles
Principle
Rule
One vertical slice first
One EPL 1X2 match, fake ETB, pre-match only, from fixture ingest through settlement. Nothing else matters until that works.
Immutable finance
Ledger entries and accepted bet receipts are append-only. Corrections are new entries/events, never destructive edits.
Deterministic replay
Every domain decision must be reproducible with an injected clock and seeded random number generator.
Provider independence
Raw provider payloads are stored separately from your normalized domain model. Never make provider IDs your canonical IDs.
Idempotency everywhere
A duplicated odds update, result message, bet request or settlement message must not create a second financial effect.
Fixed-point arithmetic
Money uses integer minor units. Exchange prices/odds use fixed-point decimal types; do not use binary floating-point for financial posting.
State machines, not booleans
Markets, bets, quotes and settlements need explicit allowed transitions. Avoid flags such as is_open + is_settled + is_void that can contradict each other.
Observability from day one
Every price has provider timestamp and received timestamp. Every action has correlation ID. Every rejected bet has a reason.
Simulation before sophistication
Do not build proprietary live football models, same-game parlay correlation engines or a national CLOB before the basic book can survive replay tests.
Buy commodities, own control
Prototype with external data/odds; own the ledger, customer state, risk policy, liability, auditability, social graph and local behavioral dataset.
## 3. Recommended prototype architecture
Keep the UI you are already building. For the backend, prefer a modular monolith until scale proves a need to split services. The goal is financial correctness and iteration speed, not infrastructure theater.
Layer
Recommendation now
Why
Web
Next.js + TypeScript PWA
Matches your UI work; fast iteration; low-install-friction product.
API
TypeScript Fastify/Hono/Nest-style modular API
Long-running domain API should be independent from UI deployment. Keep domain modules explicit.
Workers
Node/TypeScript worker process
Provider polling/stream handling, settlement and replay jobs should not live in request handlers.
Domain library
Pure TypeScript package
Odds math, liability, state transitions and ledger rules should have no framework dependency.
Database
PostgreSQL
Transactions, constraints and append-only financial records. Add partitioning/Timescale only if odds history volume requires it.
Simulation/analysis
Python notebooks/scripts
Monte Carlo analysis, bettor simulation, plotting, replay comparison. Keep production domain rules canonical in one implementation.
Cache/queue
None initially or Redis/DB-backed queue later
Avoid Kafka until data volume/consumer count demonstrates a real need.
Realtime
WebSocket/SSE from API
UI price updates and internal dashboards.
Avoid for V0: Kubernetes, Kafka, service mesh, a dozen microservices, proprietary live pricing ML and a public exchange. Sharpline demonstrates those technologies well, but its infrastructure choices are a study reference, not a requirement for a solo founder.
## 4. Freeze the domain vocabulary before building backend features
Entity
Meaning
Minimum fields
Competition
League/tournament
id, provider mappings, name, country, status
Event
A fixture/match
id, competition_id, home, away, scheduled_at, state, result_version
Market
A proposition inside an event
id, event_id, type (1X2), period, state, ruleset_version
Selection
One mutually exclusive choice
id, market_id, key HOME/DRAW/AWAY, label
PriceSnapshot
Observed external price
selection_id, provider, decimal_odds, provider_ts, received_ts, version
FairPrice
Your normalized fair-value estimate
selection_id, fair_probability, method, input_set_id, calculated_at
Quote
Price offered to a user
quote_id, user_id, selection_id, offered_odds, max_stake, expires_at, pricing_version
Bet
Accepted wager contract
bet_id, user_id, stake, accepted_at, status, quote_id, ruleset_version
BetLeg
Selection in a bet
bet_id, market_id, selection_id, accepted_odds
LedgerEntry
Financial journal line
transaction_id, account_id, debit/credit amount, currency, event_ref
ExposureSnapshot
Risk view at time T
event/market/selection exposures, worst_case_pnl, expected_pnl, generated_at
Settlement
Grading decision
bet/leg, outcome, result_version, ruleset_version, settled_at
AuditEvent
Append-only operational event
event_type, actor, entity, payload_version, correlation_id, timestamp
## 5. Chronological roadmap at a glance
Phase
Deliverable
Why this order
0
Repository, domain vocabulary, injected clock, money/odds types
Everything else depends on consistent types and replayability.
1
Real fixtures/results ingestion + provider normalization
You need canonical events before you can price or settle anything.
2
Odds ingestion + full odds-history store + freshness/latency
You need a market tape before you can quote customers.
3
Odds math + fair-value/reference pricing engine
Turn external bookmaker/exchange prices into a defensible reference probability.
4
Market state machine + quote/version engine
Control when the book can accept bets and exactly what price was offered.
5
Fake-money double-entry ledger
Make money movement correct before accepting wagers.
6
Single-bet engine for football 1X2
First complete customer contract: quote → validate → lock → accept/reject.
7
Liability/exposure engine + basic risk limits
Know what happens to operator P&L under every possible match result.
8
Settlement + void/review workflow
Close the economic loop against real results.
9
Reconciliation + trading P&L/accounting dashboard
Prove the ledger, bets and settlements agree and measure the business correctly.
10
Deterministic historical replay engine
Rerun the same football weekend with different policies.
11
Synthetic bettor simulator
Stress the book with realistic populations and behavioral bias.
12
Risk automation + bankroll/capital model
Optimize acceptance/limits and measure GGR per unit of risk capital.
13
Accumulators/parlays
Only after single-event correctness is proven.
14
Exchange/CLOB simulator
Compare participant-to-participant matching against sportsbook economics.
15
Hybrid netting/exposure router
Instant sportsbook UX with internal opposing-flow accounting.
16
External hedge simulator
Measure hypothetical hedge costs, slippage and capacity without real trading.
17
Scale, observability, failover and chaos tests
Prove operational resilience.
18
KYC/payment/regulator adapter stubs and compliance configuration
Prepare integration seams; keep all real-money functions disabled.
19
Social/creator system linked to market data
Connect your existing UI/UX and growth loop to the financially correct engine.
## 6. Phase 0 — Foundation: domain, time, money and reproducibility
Objective: Create the substrate that prevents the simulator from becoming impossible to replay or audit later.
What to build
Create a monorepo with web, API, worker and pure domain packages. Keep odds/risk/ledger math out of UI code.
Create a Clock interface: now(). Production uses system time; replay uses a deterministic virtual clock.
Create a seeded RandomSource interface. Synthetic simulation must be repeatable from seed + scenario version.
Represent ETB as integer minor units (for example cents/santim-equivalent policy chosen explicitly). Never post money using float.
Represent decimal odds with a fixed decimal scale or a decimal library. Define a single rounding policy for quoted odds and payouts.
Implement correlation IDs and idempotency keys in request/worker infrastructure.
Write architecture decision records for provider independence, money representation, time/replay design and simulator-only boundary.
Minimum data model / interfaces
Money(amount_minor, currency)
DecimalOdds(value, scale)
Clock.now()
RandomSource.next()
CorrelationId
IdempotencyKey
ProviderMapping(internal_id, provider, external_id)
Tests that must pass
Money addition/subtraction cannot mix currencies.
Payout rounding is deterministic and documented.
Same seed produces same simulated arrivals/selections/stakes.
Virtual clock can advance without sleeping.
Metrics/telemetry to expose
build version
scenario version
clock mode
random seed
uncaught error rate
Common mistakes
Do not let Date.now() appear directly inside domain rules.
Do not store money as float/double.
Do not use provider IDs as your own primary keys.
Study these references
Sharpline: https://github.com/anpl1623/sharpline — Study its domain separation and explicit simulation boundary.
Open Exchange: https://github.com/openexch/match — Study fixed-point arithmetic and separation between matching, OMS, balances and operations.
Definition of done: A test command can run all pure domain tests without database/network access, and a replay clock can deterministically move a toy event from 12:00 to 14:00.
## 7. Phase 1 — Sports fixture/result ingestion
Objective: Ingest real football fixtures and final results while keeping the internal model provider-neutral.
What to build
Start with EPL only. Pull upcoming fixtures, participants, kickoff time, status and final score.
Persist the exact raw provider response for debugging/reprocessing, then normalize into canonical tables.
Maintain provider mappings so a fixture can later be sourced from multiple providers.
Build deduplication: retries or repeated pulls update one event rather than create duplicates.
Track provider timestamp, received timestamp and normalized timestamp.
Create a result-version concept. Provider corrections must create a new version, not silently overwrite the prior result.
Run a worker that updates event state around kickoff and final result.
Minimum data model / interfaces
events
participants
competitions
provider_event_map
raw_provider_messages
event_results(versioned)
Tests that must pass
Calling ingest twice with the same fixture does not duplicate it.
Provider correction creates a new result version.
An unknown provider team can be mapped without rewriting existing bets.
Timezone conversion and kickoff storage are UTC-safe.
Metrics/telemetry to expose
ingest success/failure
provider latency
fixtures discovered
mapping failures
result correction count
Common mistakes
Do not join all future code directly to one provider schema.
Do not treat a provider correction as impossible.
Study these references
Sportmonks fixtures: https://www.sportmonks.com/glossary/fixtures/ — Good prototype model for fixture-centric data.
Sportmonks livescores: https://www.sportmonks.com/football-api/solutions/livescore-api/ — Shows initial board + latest-updated polling pattern.
Definition of done: The UI can show a real upcoming EPL match from your normalized database, and a completed match can be resolved to a versioned result without reading provider JSON directly.
## 8. Phase 2 — Odds ingestion and market tape
Objective: Create a durable historical record of how external market prices move over time.
What to build
Start with pre-match 1X2 only. Pull at least several bookmaker/reference prices per fixture where available.
Normalize provider market names into canonical MARKET=FULL_TIME_1X2 and selections HOME/DRAW/AWAY.
Store each meaningful change as an immutable price snapshot. Include provider timestamp and your received timestamp.
Compute feed age = received_at - provider_timestamp and display it everywhere internally.
Create stale thresholds: warning, stale, unusable. Thresholds are config, not hardcoded.
Keep raw messages for forensic debugging and replay parser changes.
Build a WebSocket/SSE internal feed so your UI can plot price history without querying raw provider APIs.
Minimum data model / interfaces
price_snapshots(id, event_id, market_id, selection_id, provider, decimal_odds, provider_ts, received_ts)
raw_odds_messages
provider_market_map
provider_selection_map
Tests that must pass
Out-of-order updates do not corrupt latest price.
Duplicate snapshots are idempotent.
A stale update cannot replace a newer latest price.
Price history can be reconstructed in chronological order.
Metrics/telemetry to expose
updates/sec
feed age p50/p95/p99
stale selection count
mapping errors
provider downtime
Common mistakes
Do not poll faster than the provider meaningfully updates.
Do not overwrite price history with a latest_price column only.
Study these references
Sportmonks Premium Odds: https://www.sportmonks.com/football-api/premium-odds-feed/ — Prototype reference odds with timestamps/history.
The Odds API: https://the-odds-api.com/ — Simple multi-book prototype API.
The Odds API historical: https://the-odds-api.com/historical-odds-data/ — Historical snapshots for backtest/replay.
Definition of done: For one EPL match you can render a graph of HOME/DRAW/AWAY external prices from your own database, with provider timestamps and stale-state indicators.
## 9. Phase 3 — Odds math and the reference pricing engine
Objective: Turn external bookmaker/exchange prices into your own reference fair probabilities and configurable quoted margin.
What to build
Implement odds conversion: decimal odds to/from implied probability. For decimal odds o, raw implied probability q = 1/o.
Implement book overround: sum(raw implied probabilities) - 1. Keep it distinct from realized hold.
Implement at least multiplicative normalization/devig for V0. Add additive/power/Shin methods only after tests and comparison.
Create a reference-price aggregator: choose trusted providers, devig them, then combine fair probabilities using a configurable weighting policy.
Persist every pricing calculation with input snapshot IDs, method version and output probabilities.
Create margin application as a separate step from fair-value estimation. Do not mix risk shading into the base fair-price function.
Expose pricing confidence/freshness based on provider count, disagreement and data age.
Minimum data model / interfaces
pricing_input_set
fair_price_snapshot(selection, p_fair, method_version)
quoted_price_candidate(selection, odds, target_margin)
pricing_policy(version)
Tests that must pass
Fair probabilities sum to ~1 after devig.
Known test books produce expected overround.
Pricing is deterministic for the same input IDs/version.
Input disagreement triggers lower confidence according to config.
Metrics/telemetry to expose
reference provider count
provider dispersion
fair probability
target margin
quoted overround
pricing computation latency
Common mistakes
Do not assume overround equals expected/realized GGR.
Do not create your own football forecasting model yet.
Do not risk-shade the same function that estimates fair probability.
Study these references
Sharpline odds math: https://github.com/anpl1623/sharpline — Its README documents multiplicative/additive/power/Shin devig, fair odds, CLV and property tests.
Genius Edge: https://www.geniussports.com/newsroom/genius-sports-launches-revolutionary-edge-solution-to-increase-sportsbook-profitability/ — Production example of liability- and bet-aware price recalculation; study concept, do not try to reproduce all sophistication.
Definition of done: Given three external 1X2 books, your engine produces versioned fair probabilities and a customer-facing price candidate with a configurable target margin, fully reproducible from stored inputs.
## 10. Core sportsbook math you should implement as tested pure functions
Concept
Formula / definition
Why it matters
Raw implied probability
q = 1 / decimal_odds
Turns a quoted decimal price into a probability-like number.
Overround
sum(q_i) - 1
Measures bookmaker margin embedded in a mutually exclusive market before devigging.
Simple devig
p_i = q_i / sum(q)
Produces normalized probabilities that sum to one. Good V0, not universal truth.
Winner payout
stake × decimal_odds
Gross amount returned to a winning customer, including stake.
Operator P&L for winning bet
-stake × (odds - 1)
Net loss to operator on that bet if the selected outcome wins.
Operator P&L for losing bet
+stake
Net gain to operator if the selection loses.
Bettor EV under fair p
stake × (p × odds - 1)
Useful for synthetic sharp bettors and pricing sanity checks.
Operator expected P&L
stake × (1 - p × odds)
Opposite sign of bettor EV before fees/tax.
Realized hold
GGR / handle
Observed revenue efficiency after results; volatile over short samples.
Worst-case event P&L
min(P&L outcome vector)
The single outcome that hurts the current book most.
Important: A sportsbook does not need perfectly balanced stakes on every outcome. The objective is controlled risk and profitable pricing, not mechanically equal money on all sides.
## 11. Phase 4 — Market lifecycle and quote/version engine
Objective: Make market availability explicit and guarantee that an accepted wager can be traced to the exact offered price and rules.
What to build
Implement market states: PREOPEN → OPEN → SUSPENDED → CLOSED → SETTLING → SETTLED, with VOID as an explicit terminal alternative.
Implement allowed-transition validation. A CLOSED market cannot become OPEN without an explicit operational override event.
Create Quote objects with quote_id, offered odds, max stake, pricing_version, created_at and expires_at.
A quote is not a bet. It is a short-lived offer subject to market state, funds and risk validation.
Define quote TTL and stale-price policy. For V0 pre-match, a few seconds is enough to learn the mechanism; make it configuration.
When external price changes materially, invalidate outstanding quotes based on policy.
Every acceptance or rejection records a machine-readable reason.
Minimum data model / interfaces
market_state_history
quotes
quote_invalidation_events
market_ruleset_version
Tests that must pass
Illegal state transition rejected.
Expired quote cannot become a bet.
Accepted quote preserves price even if latest market price changes afterward.
Duplicate accept request cannot create two bets.
Metrics/telemetry to expose
quotes issued
quote acceptance rate
quote expiration rate
price-change rejection rate
market suspension duration
Common mistakes
Do not silently accept a newer price than the one the user confirmed.
Do not let UI decide whether a market is open.
Study these references
Polymarket order lifecycle: https://docs.polymarket.com/trading/place-orders — Good example of explicit order status and execution semantics; your sportsbook quote is simpler but should be just as explicit.
Betfair Stream API: https://support.developer.betfair.com/hc/en-us/articles/360000402291-Market-Order-Stream-API-How-does-it-work — Study snapshot + incremental update semantics for live market state.
Definition of done: A user can request a fake quote for Arsenal, wait for it to expire, receive a clean rejection, request a fresh quote, and the system can prove exactly which price/rules version was offered each time.
## 12. Phase 5 — Fake-money double-entry ledger
Objective: Make every simulated ETB movement financially auditable before any bet can be accepted.
What to build
Create ledger accounts: CUSTOMER_AVAILABLE, CUSTOMER_LOCKED_STAKE, CUSTOMER_BONUS (optional later), OPERATOR_RISK/REVENUE, CLEARING and adjustment accounts.
Every transaction contains balanced debit/credit lines whose sum is zero in the currency.
A simulated top-up is a ledger transaction, not a direct wallet balance mutation.
Placing a bet moves stake from AVAILABLE to LOCKED_STAKE atomically with bet acceptance.
Settlement moves locked stake and payout effects through explicit accounts according to a documented chart of accounts.
Balance shown in UI is a projection/cache from ledger entries; ledger remains the source of truth.
Manual corrections are compensating transactions with reason and actor; never UPDATE historical journal rows.
Minimum data model / interfaces
ledger_accounts
ledger_transactions
ledger_lines
wallet_balance_projection
Tests that must pass
Every transaction balances exactly.
Same idempotency key cannot post twice.
Bet acceptance and stake lock are atomic.
Settlement cannot pay twice.
Rebuilding projection from ledger yields same wallet balance.
Metrics/telemetry to expose
ledger imbalance count (=0)
posting latency
idempotency collisions
projection drift (=0)
manual adjustments
Common mistakes
Do not store customer balance as the authoritative field.
Do not use float money.
Do not allow bet engine to write arbitrary ledger rows.
Study these references
Sharpline: https://github.com/anpl1623/sharpline — Explicitly documents a real double-entry play-money ledger for stake, payout, void and adjustments.
Open Exchange OMS context: https://github.com/openexch/match — Architecture references balances/ledger in its companion OMS; study separation of matching and financial state.
Definition of done: A fake customer can receive Br1,000 simulated balance, place no bets, and you can reconstruct every displayed balance exactly from immutable journal lines.
## 13. Phase 6 — First complete bet engine: single 1X2 only
Objective: Create the first end-to-end economic contract: customer quote → risk check → atomic stake lock → accepted bet receipt.
What to build
Request quote for a selection and proposed stake.
Validate account state, fake-money funds, market OPEN state, quote TTL, price version and stake minimum/maximum.
Call risk policy interface even if V0 policy simply accepts below a static limit.
Within one database transaction: create bet, persist accepted legs/price, lock stake in ledger, append audit event.
Return ACCEPTED or a typed rejection: INSUFFICIENT_FUNDS, PRICE_EXPIRED, MARKET_SUSPENDED, MAX_STAKE, RISK_LIMIT, DUPLICATE_REQUEST.
Create immutable customer receipt including stake, accepted odds, potential payout, market, selection, accepted timestamp and rules version.
Minimum data model / interfaces
bets
bet_legs
bet_receipts
risk_decisions
bet_events
Tests that must pass
Parallel duplicate requests create one accepted bet.
Insufficient funds never produce partial ledger state.
Accepted bet survives later provider price changes unchanged.
Potential payout uses documented rounding.
Metrics/telemetry to expose
attempted handle
accepted handle
rejected handle
acceptance rate
rejection reasons
bet placement latency
Common mistakes
Do not add parlays or live betting yet.
Do not use a front-end-calculated payout as authoritative.
Study these references
Sharpline betting module: https://github.com/anpl1623/sharpline — Closest public production-shaped simulator to the flow you are building.
Definition of done: One fake customer can place a Br100 Arsenal bet at a versioned quote; the bet receipt and ledger lock are consistent, immutable and idempotent.
## 14. Phase 7 — Liability, exposure and risk engine
Objective: Know the operator P&L for every possible event outcome before accepting the next bet.
What to build
Represent a 1X2 event book as an outcome P&L vector: [HOME_PNL, DRAW_PNL, AWAY_PNL].
For each accepted bet, add +stake to losing outcomes and -stake×(odds-1) to the selected winning outcome.
Maintain event, market and selection exposure projections, but make them reconstructable from accepted bets.
Calculate gross liability, net exposure, worst-case P&L and best-case P&L.
Create RiskPolicy interface returning ACCEPT, ACCEPT_REDUCED, REPRICE (later), REJECT or SUSPEND.
Start with limits: max stake/bet, max payout/bet, max worst-case event loss, max selection liability, max customer daily stake (simulated).
Persist the complete risk decision inputs and policy version so replay can explain every decision.
Minimum data model / interfaces
event_exposure_projection
risk_policy_versions
risk_decisions(input_snapshot, decision, reason, max_accepted_stake)
Tests that must pass
Exposure after N bets equals a fresh recomputation from bets.
A proposed bet that breaches max event loss is reduced/rejected deterministically.
Void/removal reversal restores exposure correctly through explicit state change.
Metrics/telemetry to expose
worst_case_pnl
best_case_pnl
gross liability
net handle by selection
limit utilization
rejected/reduced handle
Common mistakes
Do not think “balance the book” is the only goal.
Do not store only gross payout; store outcome-specific net P&L.
Study these references
Genius Trading Services: https://www.geniussports.com/bet/genius-trading-services/ — Production example of pricing/risk driven by liabilities and bets.
Sportradar MTS: https://sportradar.com/betting-gaming/trading-risk-management/managed-trading-services/mts-package/ — Shows the real production category you are simulating.
Kambi fact sheet: https://www.kambi.com/wp-content/uploads/2025/01/Kambi-Turnkey-Sportsbook-Fact-Sheet.pdf — Liability management, pricing controls and player profiling as production sportsbook functions.
Definition of done: The internal dashboard can answer “If home/draw/away wins right now, what is our exact P&L?” and the next bet is accepted/reduced/rejected using a versioned policy.
## 15. Phase 8 — Settlement and rules engine
Objective: Close accepted wagers against a versioned real-world result and produce exactly-once ledger effects.
What to build
Implement pre-match full-time 1X2 settlement first.
Results are versioned and must reach a finality state before automated settlement.
Settlement references result_version and ruleset_version.
Outcome states: WON, LOST, VOID, REVIEW. Add PARTIAL_VOID only when parlays require it.
A settlement command is idempotent. Re-running it produces no second payout.
Provider corrections after settlement create a controlled re-grade workflow; never mutate the historical settlement invisibly.
Add manual-review queue and operator notes for ambiguous/postponed/abandoned events, but keep V0 rule scope intentionally narrow.
Minimum data model / interfaces
settlements
settlement_events
rulesets
manual_review_cases
Tests that must pass
Winning payout posts once.
Lost bet releases/recognizes funds exactly once.
Void returns stake according to rules.
Result correction creates explicit re-grade event and balanced adjustment.
Metrics/telemetry to expose
settlement latency
manual-review count
regrade count
void count
payout errors (=0)
Common mistakes
Do not add dozens of sport-specific rules at once.
Do not trust a single transient live score as final settlement input.
Study these references
Sportmonks fixture/results: https://www.sportmonks.com/glossary/fixtures/ — Reference result source for the simulator.
Sharpline settlement: https://github.com/anpl1623/sharpline — Study its separation of results/settlement/ledger.
Definition of done: A real completed EPL fixture automatically grades every fake 1X2 bet, posts winnings/losses exactly once and leaves a complete receipt/audit trail.
## 16. Phase 9 — Reconciliation, P&L and economic truth
Objective: Prove that your sportsbook accounting is internally coherent and distinguish theoretical margin from realized business economics.
What to build
Create daily/event reconciliation checks: accepted stakes == ledger locked movements; settlements == payout/revenue postings; displayed wallet balances == ledger projection.
Compute handle = sum accepted stakes in period.
Compute GGR = accepted stakes - customer returns for settled bets using a consistent accounting policy.
Compute realized hold = GGR / handle, with sample-size warning.
Track open liability separately from settled GGR.
Add simulated cost model: provider fee, payment fee, creator/affiliate cost, bonus/promo cost, gaming tax/commission placeholder, support/fraud placeholder.
Calculate contribution margin and EBITDA-like simulation, but mark unknown Ethiopia tax rules as parameters.
Add bankroll/capital requirement metrics: worst historical drawdown, peak worst-case liability, capital-at-risk and GGR per unit of capital.
Minimum data model / interfaces
reconciliation_runs
reconciliation_issues
period_pnl
cost_assumptions(versioned)
capital_metrics
Tests that must pass
No ledger/bet reconciliation differences in normal flow.
Changing tax assumption changes net P&L without changing GGR.
Open bets never appear as realized revenue.
Metrics/telemetry to expose
handle
GGR
realized hold
expected/theoretical margin
open liability
net contribution
peak capital-at-risk
GGR/risk-capital
Common mistakes
Do not call handle revenue.
Do not infer profitability from positive GGR before supplier/tax/acquisition/payment costs.
Study these references
EveryMatrix OddsMatrix: https://everymatrix.com/oddsmatrix/sportsbook/ — Production reference for bet engine, pricing control, settlement/back-office scope.
Kambi product portfolio: https://info.kambi.com/product-portfolio — Shows turnkey vs modular sportsbook economics/control tradeoff.
Definition of done: For a completed simulated match, one dashboard shows handle, payouts, GGR, hold, costs, contribution, exposure history and zero reconciliation differences.
## 17. Phase 10 — Deterministic historical replay
Objective: Turn the product into a laboratory: replay the same historical market tape/results under different pricing and risk policies.
What to build
Define ReplayScenario: event set, price tape, result tape, synthetic customer seed, pricing policy version, risk policy version and cost assumptions.
Virtual clock advances to the timestamp of the next external/synthetic event rather than sleeping.
Feed stored odds updates through the exact same normalization/pricing/market code used by live simulation.
Feed synthetic bet requests through the exact same quote/bet/risk/ledger path used by interactive users.
Store replay outputs with scenario hash so results are reproducible and comparable.
Build “Replay” button in internal dashboard: duplicate scenario with one changed parameter and compare side by side.
Minimum data model / interfaces
replay_scenarios
replay_runs
replay_event_log
scenario_parameters
run_metrics
Tests that must pass
Same scenario hash produces same bets/decisions/P&L.
Changing one policy parameter is the only difference between paired runs.
Replay can run faster than wall clock without domain code knowing.
Metrics/telemetry to expose
events processed/sec
runtime
determinism checksum
P&L comparison
acceptance comparison
capital comparison
Common mistakes
Do not implement replay as a separate fake codepath. Replay must drive the same domain functions as “live” simulation.
Study these references
Betfair Historical Data: https://support.developer.betfair.com/hc/en-us/articles/360002407732-What-data-is-provided-by-the-Historical-Data-service — Official historical exchange prices/settlement for backtesting.
The Odds API historical: https://the-odds-api.com/historical-odds-data/ — Simpler historical bookmaker snapshots.
flumine: https://github.com/betcode-org/flumine — Study event simulation/paper trading architecture.
Definition of done: You can replay one prior EPL weekend repeatedly with identical synthetic customer flow and compare 4% vs 6% target margin, different limits and different risk policies.
## 18. Phase 11 — Synthetic bettor simulator
Objective: Generate realistic enough customer flow to stress accounting/risk behavior without pretending synthetic results prove market demand or real profitability.
What to build
Model arrival intensity as a function of time-to-kickoff; start with a Poisson process plus configurable match-day spikes.
Model stake size with a right-skewed distribution (for example lognormal/gamma) calibrated later from real free-product behavior.
Create bettor archetypes: recreational favorite bettor, team-loyal bettor, longshot bettor, price-insensitive bettor, accumulator-heavy bettor, price-sensitive bettor, sharp/value bettor, stale-price attacker.
Each archetype gets parameters: market preference, selection bias, stake distribution, price sensitivity, timing, frequency, abandonment rate.
Sharp bettor compares your quote against a reference fair probability and only bets positive expected value above a threshold.
Stale-price attacker acts shortly after large reference moves but before your quote invalidation; this tests latency controls.
Run scenarios with extreme local bias such as 70–90% recreational interest on a famous club to test one-sided books.
Version every population model. Never silently tune synthetic distributions after seeing desired P&L.
Minimum data model / interfaces
bettor_archetypes
simulation_populations
synthetic_users
arrival_events
population_version
Tests that must pass
Seeded population is deterministic.
Removing sharp/stale archetypes changes expected loss patterns in the anticipated direction.
Stake/arrival distributions match configured quantiles.
Metrics/telemetry to expose
bets/archetype
handle/archetype
operator P&L/archetype
CLV proxy
rejection rate/archetype
latency exploitation loss
Common mistakes
Do not call synthetic users “proof of product-market fit.”
Do not tune the population to force profitability. The purpose is stress testing assumptions.
Study these references
flumine: https://github.com/betcode-org/flumine — Study simulation and paper execution architecture.
Betfair historical: https://developer.betfair.com/ — Use historical exchange movement to build realistic market-time context.
Definition of done: You can run 10k–1m deterministic fake bet attempts through a real historical match/weekend and break down operator economics by bettor type.
## 19. Phase 12 — Risk automation and bankroll/capital model
Objective: Move from static limits to policies that optimize risk-adjusted economics and quantify how much capital the book needs.
What to build
Add configurable max-event-loss as a percentage of simulated bankroll.
Add dynamic max stake based on current worst-case P&L, price confidence and bettor risk category.
Add automatic market suspension when data is stale, result state conflicts, provider disagreement exceeds threshold or event state changes unexpectedly.
Experiment with limited price shading only after the fair-price and risk layers are separate and replayable.
Track drawdown distribution across thousands of simulated match sets/seasons.
Estimate capital requirement from stress scenarios rather than average GGR. Use conservative quantiles and explicit assumptions.
Compare policies using GGR, acceptance rate, customer price competitiveness, worst-case loss and GGR/risk-capital.
Minimum data model / interfaces
bankroll_policy
dynamic_limit_policy
suspension_policy
risk_scenario_results
Tests that must pass
Risk limit always prevents configured max event loss from being exceeded under accepted bets.
Provider outage suspends before accepting stale bets.
Policy changes are fully replayable/versioned.
Metrics/telemetry to expose
max drawdown
peak liability
GGR/risk-capital
accepted handle %
price competitiveness
suspension uptime
Common mistakes
Do not optimize only for margin; terrible prices can destroy volume.
Do not use synthetic “sharp” scoring as a real customer restriction policy without future legal/compliance review.
Study these references
Genius Trading Services: https://www.geniussports.com/bet/genius-trading-services/ — Production example of automated risk/pricing using liabilities and player/bet data.
Kambi: https://www.kambi.com/ — Production network example of pricing/risk informed by large bet datasets.
Definition of done: You can explain why policy A is superior/inferior to policy B in terms of accepted handle, margin, drawdown and required bankroll—not merely total GGR.
## 20. Phase 13 — Accumulators/parlays after singles are proven
Objective: Add the product behavior African bettors heavily use without corrupting core accounting or ignoring correlation.
What to build
Start with multi-event accumulators only, one selection per independent match.
Quoted parlay decimal odds = product of leg odds only when your independence assumption is acceptable for the product scope.
Persist accepted odds on every leg and a final parlay price/version.
Define void-leg rule explicitly; settlement should reprice according to rules rather than ad hoc calculations.
Calculate parlay liability and outcome combinations carefully; do not approximate by individual-leg exposure only.
Same-game parlays/bet builders are a later vendor/buy decision because correlations materially complicate pricing.
Minimum data model / interfaces
bet.type=SINGLE|ACCUMULATOR
bet_legs
parlay_pricing_version
void_leg_policy
Tests that must pass
All-win parlay pays correct product odds.
One losing leg loses entire parlay according to rules.
Void leg follows rules version.
Duplicate settlement cannot double-pay.
Metrics/telemetry to expose
parlay handle
average legs
parlay GGR
liability
void frequency
Common mistakes
Do not multiply same-game leg odds and assume independence.
Study these references
Genius Trading Services: https://www.geniussports.com/bet/genius-trading-services/ — Shows betbuilder as a specialized managed product.
Kambi product portfolio: https://info.kambi.com/product-portfolio — Bet Builder is sold as a distinct product—evidence that correlation pricing is not trivial.
Definition of done: Simple multi-event accumulators work end-to-end in replay and accounting with explicit void rules; same-game correlated products remain out of scope.
## 21. Phase 14 — Exchange/CLOB simulator
Objective: Learn exchange mechanics using the same sports events without making the public product depend on exchange liquidity.
What to build
Create a separate execution mode rather than modifying sportsbook bet logic into an order book.
Define order: side, selection/outcome, price, quantity/stake, time-in-force, status, created_at, priority_sequence.
Implement price-time priority matching for V0.
Support GTC and IOC first; partial fills; cancel; cancel/replace. Add FOK/GTD later if useful.
Store order book levels and trades. Use fixed-point integer price/quantity arithmetic.
Implement collateral/reservation so an order cannot create a negative uncollateralized position.
Create positions and mark-to-market display separately from settled cash P&L.
Replay synthetic makers/takers against real historical sports market movement.
Minimum data model / interfaces
orders
order_events
trades
positions
order_book_projection
collateral_reservations
Tests that must pass
Price-time priority is deterministic.
Partial fills preserve remaining quantity.
Cancel releases reserved collateral exactly once.
Same event sequence produces identical book/trades.
Metrics/telemetry to expose
spread
depth at N ticks
fill rate
time to fill
slippage
maker/taker volume
book imbalance
Common mistakes
Do not build this before sportsbook replay works.
Do not expose exchange UX to customers just because the simulator exists.
Study these references
Polymarket orders: https://docs.polymarket.com/trading/place-orders — Official market vs limit order and order status reference.
Betfair Exchange API: https://developer.betfair.com/exchange-api/ — Sports-specific market/volume/order mechanics.
Open Exchange: https://github.com/openexch/match — Serious matching-engine architecture; study rather than copy blindly.
Definition of done: A simulated 1X2 market can accept maker/taker orders, partially fill/cancel them, maintain collateral and produce a complete trade/position history.
## 22. Phase 15 — Hybrid opposing-flow/netting simulator
Objective: Measure the economic benefit of sportsbook-style instant execution while recognizing offsetting customer exposure internally.
What to build
Keep customer contract as fixed-odds sportsbook bet in this mode.
After acceptance, translate accepted liabilities into internal exposure inventory by outcome.
Calculate how much new customer flow naturally reduces versus increases existing worst-case exposure.
Classify exposure as CUSTOMER_OFFSET, HOUSE_RETAINED and HEDGE_NEEDED (simulated).
Do not pretend internal “netting” changes what the customer is owed; it only changes operator risk accounting.
Compare sportsbook-only vs hybrid accounting under exactly the same replay/bet sequence.
Minimum data model / interfaces
exposure_routes
offset_events
house_inventory
hedge_requirement_projection
Tests that must pass
Customer payout remains identical regardless of exposure route.
Netting reduces risk metrics only when opposing outcome exposure truly offsets.
Replaying same accepted bets produces identical customer ledger and different internal route metrics only.
Metrics/telemetry to expose
offset percentage
house-retained liability
hedge-needed liability
risk-capital reduction
customer fill rate
Common mistakes
Do not call internal exposure offsetting a customer-to-customer legal exchange. Legal characterization depends on future rules.
Study these references
Betfair developer resources: https://developer.betfair.com/ — Use exchange prices/depth as a mental model for external liquidity.
Genius/Sportradar managed trading: https://www.geniussports.com/bet/genius-trading-services/ — Reference how production books actively manage liability rather than rely on passive balance.
Definition of done: You can quantify how much capital/exposure is reduced by natural opposing customer flow without changing customer-facing sportsbook contracts.
## 23. Phase 16 — Hedge simulator
Objective: Estimate what it would cost to reduce excess book risk using hypothetical external liquidity, without placing real trades.
What to build
Create ExternalLiquidityVenue adapter with getBook/quoteHedge/estimateFill methods; no live execution method in pre-license simulator.
Use Betfair historical/live public/developer data where legally and commercially permitted to model external prices and depth.
Calculate hedge size that moves worst-case P&L toward a target rather than blindly “fully hedging.”
Include spread, commission/fees, slippage, partial-fill risk and latency in estimated hedge cost.
Record pre-hedge P&L vector, proposed hedge, estimated cost and post-hedge P&L vector.
Run scenario where external venue is unavailable or too shallow; fallback is lower customer limits/suspension, not fictional liquidity.
Minimum data model / interfaces
external_market_snapshots
hedge_estimates
hedge_scenarios
Tests that must pass
Hedge cost increases with worse depth/slippage assumptions.
Venue outage produces no fake fill.
Post-hedge simulated exposure reconciles mathematically.
Metrics/telemetry to expose
hedge-needed %
estimated hedge cost/handle
slippage
unhedgeable liability
capital reduction
Common mistakes
Do not assume Ethiopia will permit cross-border hedging. This phase is economic research only until counsel/regulator confirms legality.
Study these references
Betfair Exchange API: https://developer.betfair.com/exchange-api/ — Official reference for sports exchange prices/volumes.
Betfair Historical Data: https://support.developer.betfair.com/hc/en-us/articles/360002407732-What-data-is-provided-by-the-Historical-Data-service — Backtest hedge assumptions against historical price/depth data.
Definition of done: The simulator can estimate the cost and capacity of reducing exposure using historical/external liquidity and can correctly choose “do not accept more risk” when liquidity is insufficient.
## 24. Phase 17 — Reliability, observability and provider failover
Objective: Make the simulator behave like an operator system under bad data, downtime and bursts—not just a happy-path demo.
What to build
Central structured logs with correlation IDs linking provider update → price calculation → quote → bet → ledger → settlement.
Metrics: provider feed age, API latency, quote latency, bet placement latency, DB transaction latency, worker queue lag, settlement lag, WebSocket connections.
Alerts for stale odds, result conflicts, ledger/reconciliation failures and exposure breaches.
Provider circuit breakers. One broken feed cannot continue producing customer quotes indefinitely.
Add secondary reference data provider before production; map both into the same canonical schema.
Load test synthetic match-day bursts; first objective is correctness under concurrency, then speed.
Chaos tests: duplicate provider messages, out-of-order messages, database retry, worker crash during settlement, provider outage at kickoff.
Minimum data model / interfaces
incident_events
provider_health
system_metrics
alert_rules
Tests that must pass
Settlement worker crash/retry cannot double-pay.
Out-of-order odds do not regress latest price.
Feed outage suspends quotes.
High concurrency preserves idempotency/ledger invariants.
Metrics/telemetry to expose
p95/p99 latency
error rate
stale quote rate
reconciliation incidents
message lag
recovery time
Common mistakes
Do not add Kafka/Kubernetes just to look “production.” Add infrastructure only when measured workload/operational needs justify it.
Study these references
Sharpline: https://github.com/anpl1623/sharpline — Study its snapshot/delta WebSocket model, backpressure, load/observability choices.
Betfair Stream API: https://support.developer.betfair.com/hc/en-us/articles/360000402291-Market-Order-Stream-API-How-does-it-work — Good reference for real-time snapshot + update cache mechanics.
Definition of done: A scripted failure suite can kill/restart workers, duplicate messages and stop a provider feed without corrupting bets, balances or settlements.
## 25. Phase 18 — Regulatory/payment/KYC seams (still fake money)
Objective: Prepare interfaces for the future Ethiopian legal regime without guessing rules or connecting real gambling money.
What to build
Define configurable jurisdiction policy: minimum age, allowed products, live betting enabled, exchange enabled, KYC timing, reporting cadence, tax basis/rate placeholder, reserve requirements and advertising/affiliate switches.
Create KYC provider interface and mock states: UNVERIFIED, PENDING, APPROVED, REJECTED, REVIEW.
Create payment provider interface and mock deposit/withdrawal state machine, but no production gambling merchant credentials or real-money activation.
Create append-only regulatory event journal fed from canonical domain events.
Build export adapter framework for JSON/CSV/REST/webhook/XML/scheduled files; exact Ethiopia schema comes later.
Create hard launch gate: REAL_MONEY_ENABLED=false cannot be flipped by UI or ordinary environment mistake.
Minimum data model / interfaces
jurisdiction_config
kyc_cases
payment_intents(mock)
regulatory_events
regulatory_exports
Tests that must pass
Unknown tax basis can be changed without rewriting ledger/bet engine.
Mock payment webhook duplicate is idempotent.
All accepted bets generate auditable regulatory events.
Real-money path is absent/disabled in simulation environment.
Metrics/telemetry to expose
regulatory event completeness
mock KYC latency
export success
configuration version
Common mistakes
Do not hard-code guessed Ethiopian tax/KYC/payment rules.
Do not connect real deposits before licensing/merchant approval.
Study these references
Genius/Kambi/EveryMatrix: https://www.kambi.com/ — Study how real suppliers separate platform/trading capabilities from jurisdiction-specific operator obligations.
Definition of done: A regulatory rules change can be represented as configuration + adapter mapping, while the invariant sportsbook core remains unchanged and fake-money mode stays enforced.
## 26. Phase 19 — Connect the financially correct engine to your social product
Objective: Make the polished consumer UI and growth loops sit on top of a market system you can explain and audit.
What to build
Match pages read canonical fixtures/prices, not scraped display-only data.
Graph price history from your PriceSnapshot table. Label sportsbook implied probability separately from community prediction percentage.
Fake-money bet slip uses Quote API and displays accepted odds/expiry changes explicitly.
My Bets reads immutable bet/settlement state; Wallet reads ledger projection.
Squads/creators can make free predictions independent of wagers; keep social predictions and financial bets as separate domain objects.
Share cards deep-link to exact match/selection/creator context.
Instrument the funnel: shared link → page view → signup → free prediction → simulated wager → return on match day.
Minimum data model / interfaces
predictions(non-financial)
creator_profiles
squads
referrals
analytics_events
deep_links
Tests that must pass
A free prediction cannot accidentally lock funds.
Graph labels cannot present crowd % as market-implied probability.
Bet slip price changes are server authoritative.
Metrics/telemetry to expose
D1/D7/D30
share rate
referral conversion
prediction-to-sim-bet conversion
match-day retention
quote acceptance
Common mistakes
Do not let growth experiments bypass financial-domain rules.
Do not merge “prediction accuracy” and real-money performance metrics.
Study these references
Polymarket docs: https://docs.polymarket.com/trading/quickstart — Reference market/price clarity, not product/legal structure.
Betfair: https://developer.betfair.com/exchange-api/ — Reference sports market depth/prices.
Sharpline: https://github.com/anpl1623/sharpline — Reference live odds board and simulation architecture.
Definition of done: A real EPL match can move from your data provider through pricing/risk/ledger/settlement while the consumer sees a clean social sports UX and every number on screen has a canonical source.
## 27. Your immediate sprint: build one Arsenal–Chelsea laboratory
If you are currently finishing the UI, this is the exact backend project to start next. Resist adding other sports or markets until this exists.
Pick one upcoming EPL match.
Ingest canonical fixture + teams + kickoff.
Ingest external 1X2 prices from at least one source; preferably multiple references.
Persist the odds tape with provider/received timestamps.
Devig/normalize reference prices into fair probabilities.
Apply a configurable target margin and create versioned customer quotes.
Give 100 fake users simulated ETB through the ledger.
Accept single bets through the server-side bet engine.
Show live outcome P&L vector and worst-case event loss.
Apply static max stake/event liability policy.
When match finishes, ingest final result and settle all bets exactly once.
Show handle, payouts, GGR, hold, open/closed liability, hypothetical fees/tax and contribution.
Save the whole market tape and synthetic bet stream as a replay scenario.
Replay the same scenario with different margin/limit settings.
Only when all of that is trustworthy, increase users to 10k and add synthetic archetypes.
## 28. Internal trading dashboard: exact panels to build
Panel
Must show
Event header
Teams, kickoff, state, provider health, latest result state, market suspension status.
Price tape
External providers, latest odds, fair probability, your offered odds, provider age, pricing version, chart over time.
Flow
Bet count, attempted handle, accepted handle, rejected/reduced handle, average/median stake, large bets.
Outcome P&L
HOME/DRAW/AWAY current net P&L, gross liability, worst-case result, best-case result.
Risk
Limit utilization, max additional stake per selection, policy version, suspension/rejection reasons.
Customer mix
Handle and P&L by synthetic bettor archetype / real free-product cohort later.
Settlement
Result version, ruleset, settled count, manual review count, payouts, regrades.
Economics
Handle, GGR, realized hold, expected margin proxy, provider cost, simulated tax/payment/acquisition cost, contribution.
Capital
Peak liability, current capital at risk, max drawdown, GGR/risk-capital.
Audit
Correlation timeline for any bet: quote → risk → bet → ledger → settlement.
## 29. Scenario matrix you should eventually run every weekend
Dimension
Examples
Target margin
3%, 5%, 7%, 9% equivalent pricing policies
Fan bias
Balanced; 60% favorite; 80% Arsenal; 90% famous-club extreme
Sharp share
0%, 1%, 5%, 10% value-sensitive bettors
Latency
Normal; 2s lag; 10s lag; provider outage around major event
Limits
Loose; moderate; bankroll-linked; extremely conservative
Stake distribution
Low-ticket mass; mixed; fat-tail/high-roller stress
Hedging
None; perfect fictional; realistic depth/slippage; venue unavailable
Acquisition cost
0 pre-license; creator CPA scenarios; promo/bonus scenarios
Tax assumption
GGR-based placeholders; handle-based stress case; unknown config
Result sequence
Favorite wins streak; underdogs; draw-heavy; high-variance weekend
## 30. What not to build yet
Proprietary EPL live win-probability models. Buy/reference prices first.
Same-game parlay correlation engine.
Casino/virtual games/Aviator clone.
National-scale public exchange or market-maker program.
Cross-border hedge execution.
Real payment integration for gambling before authorization.
Microservice decomposition, Kafka or Kubernetes purely for résumé value.
AI risk/pricing models before you have a clean, versioned dataset and simple baselines.
Hundreds of sports and thousands of obscure markets.
## 31. Buy/reference vs own: the strategic boundary
Capability
V0 approach
Long-term position
Fixtures/results
Buy/API
Remain vendor-abstracted; add failover.
Reference bookmaker odds
Buy/API
Multiple sources; keep historical tape.
Production official/live odds
Likely buy from licensed supplier
May still buy; your edge is policy/local flow, not raw feed collection.
Managed trading
Study / possibly buy at launch
Use selectively; do not let supplier own customer/ledger/data/control plane.
Fair-price baseline
Derive from external market
Gradually add proprietary local adjustments/models after data accumulates.
Quote/risk policy
Build
Core IP/control plane.
Ledger/reconciliation
Build
Non-negotiable core.
Settlement orchestration
Build around official result source
Core auditability; result feed remains external.
Customer/social graph
Build
Core moat.
Creator/referral system
Build
Core distribution asset.
KYC/payment rails
Integrate approved providers later
Own orchestration and audit trail, not underlying regulated rail.
Regulatory reporting
Build adapter layer
Core compliance readiness; exact schema set by regulator.
## 32. What existing operators often outsource — and why that matters
A sportsbook operator does not have to build all of the machinery described in this roadmap. The B2B industry exists precisely so an operator can outsource major layers: odds, live pricing, risk management, settlement support, player/account platforms, front-end components and back office. Kambi markets complete, flexible and modular sportsbook packages; Genius and Sportradar sell managed trading/risk; EveryMatrix sells a betting engine, odds aggregation, risk/settlement and back office. This can be a rational and profitable operator model.
Your reason to build the simulation is not “vendors are bad.” It is to understand the economics and retain control of the layers that create a differentiated Ethiopian business: the customer relationship, social/distribution network, ledger, risk policy, local flow data, product experience, audit trail and ability to switch suppliers.
Key distinction: Betfair is not merely a branded front end over someone else’s sportsbook. It operates an exchange and exposes market/order data and developer interfaces. Use Betfair to learn market mechanics; use Kambi/Genius/Sportradar/EveryMatrix to learn what conventional operators can outsource.
## 33. Invariants: the tests that should never be allowed to fail
Every ledger transaction balances to zero.
No accepted stake exceeds available simulated funds.
A bet can be accepted at most once per idempotency key.
A settlement can affect money at most once unless an explicit versioned re-grade posts compensating entries.
Accepted odds never change after acceptance.
Market CLOSED/SUSPENDED cannot accept a new bet.
Latest price cannot move backward because an older provider message arrives late.
Exposure projection equals recomputation from canonical accepted/open bets.
Replaying the same scenario/version/seed produces the same decisions and P&L.
Customer financial outcome is independent of internal exposure-routing classification.
Every displayed balance can be rebuilt from the ledger.
Every bet can be traced through quote → pricing inputs → risk decision → ledger → settlement.
Provider outage or stale data fails closed: no new price-sensitive betting acceptance.
## 34. The learning path while you build
Module
Goal
Week/Module 1 — sportsbook math
Read Sharpline odds math docs/code; implement implied probability, overround, devig, payout, liability and outcome P&L as pure tests.
Module 2 — exchange mechanics
Use Betfair beginner/developer materials and inspect market books: back/lay, spread, depth, traded volume, matched/unmatched orders.
Module 3 — replay
Download/buy appropriate Betfair historical data or use The Odds API historical snapshots; reconstruct one market tape.
Module 4 — trading frameworks
Run flumine in paper/simulation mode and read betfairlightweight streaming/historical examples.
Module 5 — CLOB internals
Read Polymarket order docs and Open Exchange architecture. Implement toy price-time matching only after sportsbook system works.
Module 6 — production buy-side
Read Genius, Sportradar, Kambi and EveryMatrix product pages to understand which hard problems mature operators outsource.
## 35. Source & code atlas — where this has already been done
The resources below serve different purposes. Do not treat any one repository as “the sportsbook source code.” A real operator is a combination of market data, pricing, order/bet lifecycle, financial control, risk, settlement, operations and compliance.
1. Sharpline - production-shaped play-money sportsbook simulation — Best single code reference for ingest -> normalize -> price -> stream -> bet -> double-entry ledger -> settlement -> risk accounting. Explicitly simulation only.
https://github.com/anpl1623/sharpline
2. Betfair Exchange API — Official sports exchange API: markets, odds/volumes, orders, accounts, streaming.
https://developer.betfair.com/exchange-api/
3. Betfair developer home / historical data — Official entry point for Exchange API and Historical Data. Historical data is designed for analysis/backtesting.
https://developer.betfair.com/
4. Betfair Historical Data documentation — Historical market, price and settlement data from April 2015; useful for replay/backtesting.
https://support.developer.betfair.com/hc/en-us/articles/360002407732-What-data-is-provided-by-the-Historical-Data-service
5. Betfair Stream API explanation — How snapshot + delta market/order streaming works; good model for real-time caches.
https://support.developer.betfair.com/hc/en-us/articles/360000402291-Market-Order-Stream-API-How-does-it-work
6. betfairlightweight — Current Python wrapper for Betfair API-NG, live streaming and historical parsing.
https://github.com/betcode-org/betfair
7. flumine — Event-driven sports trading framework with paper trading and historical simulation.
https://github.com/betcode-org/flumine
8. Polymarket trading quickstart — Official CLOB trading flow: outcome tokens, market orders, positions.
https://docs.polymarket.com/trading/quickstart
9. Polymarket order placement — Limit orders, market orders, order status, partial fills, tick sizes and order book context.
https://docs.polymarket.com/trading/place-orders
10. Polymarket liquidity rewards — Reference for incentivizing resting liquidity; useful later, not a launch feature.
https://docs.polymarket.com/programs/liquidity-rewards
11. Open Exchange matching engine — Open-source low-latency matching engine and companion OMS/ledger stack. Study architecture; beta and not externally audited.
https://github.com/openexch/match
12. Sportmonks Football API — Fixtures, livescores, events, lineups, results, pre-match/in-play odds; practical prototype source.
https://www.sportmonks.com/football-api/
13. Sportmonks Premium Odds Feed — Bookmaker odds, timestamps, opening odds and odds history for prototype/reference pricing.
https://www.sportmonks.com/football-api/premium-odds-feed/
14. The Odds API — Simple multi-book odds API for prototyping.
https://the-odds-api.com/
15. The Odds API historical data — Historical snapshots for backtests; good lower-complexity alternative to exchange data.
https://the-odds-api.com/historical-odds-data/
16. Genius Trading Services — Illustrates what can be bought in production: official data, pre-match/in-play pricing, liability-aware risk management, managed trading.
https://www.geniussports.com/bet/genius-trading-services/
17. Sportradar Managed Trading Services — Production reference for bought odds/trading/risk services.
https://sportradar.com/betting-gaming/trading-risk-management/managed-trading-services/mts-package/
18. Kambi product portfolio — Shows full turnkey versus modular sportsbook services; useful for understanding what operators outsource.
https://info.kambi.com/product-portfolio
19. Kambi sportsbook fact sheet — Good high-level reference for trading/risk, liability management, pricing controls, front-end differentiation.
https://www.kambi.com/wp-content/uploads/2025/01/Kambi-Turnkey-Sportsbook-Fact-Sheet.pdf
20. EveryMatrix OddsMatrix sportsbook — Another real B2B sportsbook stack: odds aggregation, risk, settlement, bet engine, back office.
https://everymatrix.com/oddsmatrix/sportsbook/
## 36. Decision checkpoints: when to choose sportsbook vs exchange vs hybrid
Question
Sportsbook signal
Exchange signal
Hybrid signal
Customer expects instant execution
Strong
Weak unless deep liquidity
Strong
You can reliably seed two-sided liquidity
Not required
Required
Helpful but not required
Regulator permits peer-to-peer/exchange mechanics
Not required
Required
May matter depending on implementation
You want simple African mass-market UX
Strong
Usually weaker
Strong
Risk capital burden
Operator carries it
Participants/market makers collateralize
Operator carries residual after offsets/hedges
Main launch recommendation
Yes
No, simulation/research only
Internal accounting concept first
Current recommendation: Launch architecture assumption: fixed-odds sportsbook UX and contracts, exchange-style internal exposure accounting, with exchange and hedge modes kept as research/simulation until Ethiopian rules and real liquidity conditions are known.
## 37. Definition of a genuinely launch-ready simulator
Months of real fixture/odds tapes stored in your own normalized database.
Hundreds of real matches replayed end-to-end with deterministic scenarios.
Millions of fake wager attempts processed without ledger or settlement invariants breaking.
Known behavior under favorite bias, sharp flow, stale prices, provider outages and result corrections.
Measured relationship between pricing margin, accepted handle, realized GGR, drawdown and risk capital.
Clear answer for each market: how much additional stake can be accepted right now and why.
Historical comparison of sportsbook-only, internal-netting and hypothetical-hedged exposure.
Simple accumulators proven; correlated same-game pricing still vendor-dependent unless separately validated.
Provider interfaces can be replaced without rewriting the core domain.
Audit trail can reconstruct every fake birr and every accepted/settled contract.
Consumer UI never invents financial state; all critical values are server/domain sourced.
REAL_MONEY_ENABLED remains false until future licensing, payment/KYC approval, tax/reporting requirements, audits and operational launch gates are met.
## 38. If you finish UI tomorrow: the next 10 commits
Commit/milestone
Deliverable
01-domain-types
Money, odds, event/market/selection IDs, Clock, RandomSource, state enums + tests.
02-db-schema
Postgres migrations for events, provider mappings, raw messages, market/selection.
03-fixture-ingest
Sportmonks/The Odds API adapter; EPL fixture normalization.
04-odds-tape
1X2 odds ingestion + immutable snapshots + freshness metrics.
05-odds-math
implied probability, overround, devig, fair price + property/table tests.
06-market-quotes
market lifecycle + quote TTL/versioning API.
07-ledger
fake top-up + double-entry journal + wallet projection.
08-single-bet
atomic quote acceptance + stake lock + receipt.
09-exposure
HOME/DRAW/AWAY P&L vector + max event loss risk rule.
10-settle-pnl
real result ingest + exactly-once settlement + event P&L dashboard.
## 39. Final operating principle
Build sequence: Correctness → observability → replay → simulation → risk optimization → product breadth → exchange research → scale. Do not reverse this order.
The goal is not to prove that a synthetic sportsbook will definitely be profitable in Ethiopia. Synthetic customer assumptions cannot prove future demand. The goal is to know, before the legal market opens, that your financial machinery is correct, your risk is measurable, your pricing decisions are reproducible, your costs are parameterized, and your operator can explain what happens under thousands of different market/customer scenarios. Real free-product users can later replace some synthetic behavior assumptions with observed match/prediction behavior, while real-money operation stays licensing-gated.
