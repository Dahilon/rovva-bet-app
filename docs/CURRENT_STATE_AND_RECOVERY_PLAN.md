# Rovva: current state and plan for a reliable sportsbook

Audit date: 4 October 2026, America/Los_Angeles. Scope: the frontend and backend repositories in this workspace. This is a code-and-test audit of the local fake-money product, not a production certification.

## 1. Decision

Keep the existing frontend, domain logic, provider adapters and database work. Make the next milestone one coherent football bet lifecycle: recorded offer → displayed odds and chart → funded request → acceptance decision → receipt → result → settlement → reconciled balance.

The project has useful working components. Its main weakness is disagreement between data paths, incomplete external acceptance handling, and insufficient verification of the complete system. More historical data alone will not resolve those problems. A wholesale rewrite is not justified by this audit.

The archive verification failure found during this audit has now been repaired. Next, prioritize a single consistent offer source, durable observations, and safe bet acceptance. Evaluate the integration requirements of a managed trading supplier in parallel. Continue using simulated decisions until a supplier sandbox is available.

This document updates the immediate work order in [BUILD_OWN_BUY_LAUNCH_PLAN.md](BUILD_OWN_BUY_LAUNCH_PLAN.md). Older milestone reports remain historical evidence; fresh failures below take precedence over earlier pass counts.

## 2. Evidence checked today

| Check | Current result | What it establishes |
|---|---|---|
| Backend `npm test` | 25 passed | Existing domain, request-handler, replay, auth, squad and asset tests pass. |
| Frontend `npm test` | 16 passed | Existing domain/provider/presentation-data tests pass. These are not browser interaction tests. |
| Frontend `npm run build` | Passed | Production assets compile. The existing JavaScript chunk exceeds 500 kB. |
| Initial backend `npm run history:verify` | Failed | The verifier requested odds during a recorded suspension and assumed every replay started with no score. |
| Follow-up backend `npm run history:verify` | **Passed after the replay-start fix** | 12 fixtures, 31 accepted bets, 31 rejected quote attempts during suspensions, 0 unresolved bets; ledger reconciled and the existing replay wallet was unchanged. |
| Local archive inspection | 13 fixtures; 12 marked replayable; 1,239,083 outcome observations | Historical data is present locally. The observations span many markets and bookmakers; this is not the number of chart points for one market. |
| Restart-time inspection | 3 of 12 replayable fixtures inactive at their calculated restart time | Union Omaha–One Knoxville and both tennis fixtures need explicit handling of the opening suspension/gap. |

The archive contains seven soccer, four basketball and two tennis fixtures, approximately 88 MiB of normalized fixture files. It is ignored by Git. Twelve replayable flags describe supported market mapping, not twelve passing full-match tests today.

The archive verifier creates a temporary run directory and removes it afterward; it does not reset the user's replay wallet. The replay now begins at the last recorded active pre-match price when a fixture has one, preserving an actual suspension at kickoff. The verifier checks real suspended intervals, an explicit suspension/resume, accepted outcome bets, settlement and ledger reconciliation.

Not exercised today: browser interaction/visual testing, real PostgreSQL concurrency and crash recovery, a running Supabase deployment, live supplier requests, or a trading-provider sandbox. Passing the current test suite does not establish those properties.

## 3. What we have built

| Area | Present implementation | Boundary |
|---|---|---|
| Frontend | Vite/vanilla JavaScript; home feature, sports navigation, search, match charts, slip, bets, wallet and social views | Much of the rendering and interaction lives in `src/main.js`. Visual work does not establish backend correctness. |
| Interface refinements | Team-logo rendering, draw marker, odds controls, chart layout/time labels, chat spacing/animation, search logos and one-click football/basketball filtering | Featured chat includes demo content; it is separate from actual squad chat. Recent UI changes were build-tested, not browser-tested in this audit. |
| Ordinary odds feed | The Odds API adapter and simulated sportsbook wrapper | Read-only bookmaker data with local simulated bet acceptance. |
| Recorded replay | Saved OddsPapi fixtures; pause/play/advance/finish; selected recorded bookmaker; isolated persisted fake-money runs | Only explicitly supported match-result markets are playable. Many archived markets remain unsupported. |
| Accounts and money | Supabase authentication integration; PostgreSQL store/migrations; integer minor-unit amounts; bet, ledger and settlement operations | Development demo-user behavior remains available. No real-money rail or external trading acceptance is connected. |
| Social | Squad membership, permissions, chat and sharing endpoints | Some frontend community states remain local/demo; a working endpoint does not prove all screens use it. |
| Logos | Persistent team registry, local image cache, verified asset lookup and initials fallback | Coverage is incomplete. Asset rights are a separate question from successful downloading. |

Relevant code: [frontend main](../src/main.js), [chart](../src/eventChart.js), [API client](../src/api/client.js), [request handler](../../rovva-bet-backend/server/index.js), [PostgreSQL store](../../rovva-bet-backend/server/postgresStore.js), [replay](../../rovva-bet-backend/server/historicalReplay.js), [team assets](../../rovva-bet-backend/server/teamAssets.js).

## 4. Findings that explain the fragmented behavior

### A. Ordinary odds are a basket of different bookmakers

Confirmed: `bestH2HOdds()` selects the largest price independently for each outcome. Home, draw and away can therefore come from different bookmakers. Normalizing their inverse odds into percentages does not turn that basket into one bookmaker's offer.

Required change: define one explicit offer source for each market. In development, select one recorded bookmaker with a complete outcome set. Preserve the supplier, bookmaker, market, selection, timestamps, version and availability. Keep comparison prices separate if they are retained.

Evidence: [simulatedSportsbookProvider.js](../../rovva-bet-backend/src/providers/simulatedSportsbookProvider.js), `bestH2HOdds`, `currentProbabilitySnapshot`, `getQuote`.

### B. Graph history has multiple disconnected paths

Confirmed: ordinary `/api/events` builds changed probability observations in an in-memory map, capped at 1,000 per event. A restart loses this history. Separate `/api/sportsbook-feed/*` endpoints save snapshots, but the ordinary chart path does not read those saved snapshots. The wrapper's `getEvent()` also calls `toRovvaEvent(event)` without passing its accumulated history, unlike `getEvents()`.

Required change: write normalized offers to persistent storage and derive both current price and graph history from that record. List and detail endpoints must expose consistent history. Retain provider timestamps and receive timestamps separately. Chart percentages must document their formula; normalized implied probability is an estimate, not a measured chance of winning.

Evidence: [simulated provider](../../rovva-bet-backend/src/providers/simulatedSportsbookProvider.js), [snapshot routes](../../rovva-bet-backend/server/index.js), [snapshot migration](../../rovva-bet-backend/db/migrations/005_sportsbook_feed.sql).

### C. Stale prices and live state need explicit rules

Confirmed: the ordinary provider caches upstream events for 60 seconds by default and returns cached events after refresh errors. Quote acceptance checks against the cached price, but there is no explicit feed-age rejection in that path. Its live status derives from `live_or_started`; this is not a verified match clock or final-result feed.

Required change: define freshness thresholds, represent unavailable/stale/suspended states, and refuse new acceptance when the configured safety conditions fail. Preserve expired prices for history while stopping their use as current offers. Obtain actual event status/results independently of scheduled kickoff.

### D. Replay currently has a verification regression and approximate score timing

Confirmed: restart chooses the later of kickoff and the first complete price. A market can be suspended at that later time. The verifier immediately asks for quotes, causing today's failure. It also assumes the initial score is always null; the City–Sunderland kickoff display can legitimately be 0–0 after the newer timeline change.

Confirmed: one goal timeline is hardcoded in `historicalReplay.js` with a source link to a Manchester City report. It supplements the archive; it is not a general supplier event stream. The displayed minute scales the interval from start to end into 90 minutes. That cannot precisely account for halftime, stoppage time and actual event timestamps. The cited report was not independently revalidated in this audit.

Required change: preserve real suspension behavior. Have the verifier inspect market availability and advance to a valid recorded interval when testing successful acceptance; separately assert rejection while suspended. Report fixture-specific failures. Model periods and event timestamps explicitly, or label the clock as approximate until that data exists. Do not change real history to make a test pass.

Evidence: [replay implementation](../../rovva-bet-backend/server/historicalReplay.js), [archive verifier](../../rovva-bet-backend/server/verifyHistory.js).

### E. Bet placement is not ready for external acceptance

Confirmed: `POST /api/bets` calls `provider.placeBet()` before loading the wallet, validating the local bet and committing its debit. PostgreSQL does lock the wallet and atomically record the local bet/debit/audit; that protects the local transaction. It cannot undo an earlier external acceptance. The provider call does not receive the request's idempotency key, and the route assumes the returned decision is acceptable rather than branching over rejection/pending/unknown outcomes.

Required change: persist an attempt and reserve funds before dispatch; use a durable outbound request and stable provider reference; process accepted/rejected/changed/unknown decisions explicitly. Keep an ambiguous timeout pending with the reservation retained until reconciliation proves the outcome. Do not hold a database transaction open while waiting for the network.

Evidence: [bet endpoint](../../rovva-bet-backend/server/index.js), [placement domain application](../../rovva-bet-backend/src/application/placeBet.js), [local acceptance transaction](../../rovva-bet-backend/server/postgresStore.js).

### F. Settlement authority and risk remain development mechanisms

Confirmed: ordinary `POST /api/bets/:id/settle` uses caller-supplied `result` for the caller's bet. Replay adds result validation, but the ordinary route has no operator-role/result-authority check in the inspected handler. This is a demo mechanism and cannot remain a customer-authorized settlement path in a live service.

Confirmed: the ordinary simulated provider does not obtain a risk decision based on portfolio exposure. A changed price check is not risk management. The UI's simulated sale uses 90% of original stake; it is not a current executable cash-out quote.

Required change: make trusted results and authorized audited corrections the settlement authority. Build a minimal exposure/limits simulator, and define the provider boundary for real acceptance decisions. Disable unsupported sale behavior outside explicitly labeled development flows until there is a cash-out contract.

### G. Passing tests leave important gaps

The inspected HTTP integration and replay tests use development stores/request-handler invocation. They do not establish production database behavior under simultaneous requests, network ambiguity or process failure. Some documentation is already inconsistent: the workspace README says odds are not continuously refreshed although frontend polling and upstream caching now exist; the frontend footer still describes external chart history as synthetic although the ordinary provider records observations.

Required change: add targeted PostgreSQL and browser integration checks around the core flow. Update startup instructions and visible source/mode descriptions from the actual runtime mode. Avoid exposing implementation details in customer screens; maintain detailed diagnostics in development/operator views.

## 5. Target behavior and ownership

Rovva owns the customer experience, canonical identities, account balances, accepted-bet receipts, ledger, audit and reconciliation. A trading adapter owns communication with whichever simulated or contracted service decides prices and acceptance. A sports-data adapter supplies event state and results. One supplier may deliver multiple services, but their responsibilities must remain explicit.

The target transaction is:

1. Ingest and persist a complete market offer and its availability/version.
2. Render cards, chart endpoints, slip and quote from that same offer identity.
3. Validate the request; atomically create an idempotent attempt, reserve funds, and queue its dispatch.
4. Send the request with a stable provider reference. Record the provider's actual decision and ticket.
5. On acceptance, consume the reservation and create the confirmed receipt. On confirmed rejection, release it. On uncertainty, reconcile before release or retry.
6. Apply an authoritative, versioned result through settlement rules; append payouts/refunds/corrections and audit entries.
7. Reconcile customer funds, reservations, tickets, stakes, settlements and exposure, including after a restart.

Frontend states must distinguish an unsubmitted selection, changed offer, pending request, accepted ticket, rejected request and settled bet. A network timeout must never be displayed as a confirmed acceptance or definitive rejection without evidence.

## 6. Data acquisition decision

Use the existing archive first. Start with Manchester City–Sunderland, then the other two archived Premier League fixtures. Reuse the selected complete bookmaker market consistently. Large counts of archived markets do not mean their rules or UI are implemented.

| Need | Next action | Acceptance evidence |
|---|---|---|
| Odds movement | Reuse local recorded 1X2 prices, active flags and timestamps | The displayed price and graph agree at selected replay timestamps; no future points leak. |
| Match progression | Validate the curated timeline; acquire corresponding kickoff, period, goals/cards and final-status timestamps where available | Score and clock follow sourced events; approximate timing is explicit. |
| Results | Preserve source, result version and supported settlement rules | Every playable outcome grades correctly; corrections are auditable. |
| Broad pre-match regressions | Optionally import Football-Data.co.uk results and pre-closing/closing prices later | Useful for batch result/pricing tests; never presented as in-play history. |
| Operational edge cases | Generate deterministic outages, duplicate callbacks, rejects, limits and synthetic customer bets | Reproducible expected outcomes and zero unexplained money differences. |

No additional paid feed is necessary to begin these repairs. The missing play-by-play timestamps may require a different source; do not infer them from odds changes or stretch the match clock to appear synchronized.

Official references previously checked on 4 October: [OddsPapi history contract](https://oddspapi.io/us/docs/get-historical-odds), [quota rules](https://oddspapi.io/us/docs/requests-and-quota), [Football-Data downloads](https://football-data.co.uk/downloadm.php), [SportsDataIO Replay](https://sportsdata.io/developers/replay). SportsDataIO advertises free replay; the actual soccer endpoints and packages available to our account remain unverified. These sources do not establish production wagering/display rights for Rovva.

## 7. Ordered implementation work

These are planning targets for focused development, not promises of production readiness. Estimates assume the present repository and local dependencies are usable.

| Priority / target window | Deliverable | Required pass condition |
|---|---|---|
| P0 — completed 4 Oct | Start each replay at an actual open recorded price; verify suspension, acceptance and settlement across the supported archive | `npm run history:verify` passes for all 12 fixtures, with 31 accepted bets, 31 rejected suspended-market quote attempts, zero unresolved bets and reconciled ledgers. |
| P1 — following 1–3 focused days | Consistent offer/source/version plus persistent chart observations | One fixture agrees across home, detail, slip, quote and stored history. Restart preserves history. Stale feeds stop acceptance. |
| P2 — approximately days 3–7 | Fund reservation, persistent bet attempts, simulated trading decisions and reconciliation | Duplicate requests, concurrent spending, rejection, price change and timeout cause no duplicate ticket/debit or unbacked acceptance. PostgreSQL tests demonstrate it. |
| P3 — approximately days 7–14 | Trusted result pipeline, restricted correction path and full-match browser exercise | Goal/period timing is sourced or explicitly approximate. Win/loss/draw/void/correction settle correctly. Customers cannot choose their result. |
| P4 — after that baseline, within the next 30-day cycle if feasible | Multi-user historical scenarios and operator exposure view | Balances and reservations reconcile; configured liability limits hold; unresolved supplier tickets are visible. |
| Parallel discovery | Trading-provider integration requirements and experienced technical review | Written interface/eligibility information; review of request states, recovery and liability responsibilities. No supplier access or contract is assumed. |

For P2, explicitly test these failure points: crash after reserving but before sending; provider acceptance followed by lost response; local write failure after supplier acceptance; two requests against the same balance; duplicate/out-of-order callbacks; changed or suspended offer; restart while pending. Recovering an ambiguous request requires status lookup or another provider-supported reconciliation mechanism.

For P3, include one browser session that places a fake bet, sees an odds change while the slip is open, encounters a suspension, resumes the match and observes final settlement. API tests alone will not catch an out-of-date card or false success message.

Progress is established by reproducible tests and reconciled records. If the current supplier cannot support reliable ticket references, decision recovery, supported market rules or suitable event data, change the supplier contract/adapter before expanding the catalogue.

## 8. Trading, risk and the specialist we need

Evaluate a managed trading service for offered prices, suspension, stake acceptance/limits, customer/event exposure and settlement integration. An odds aggregator provides useful input but does not provide all of those decisions.

[Sportradar MTS](https://sportradar.com/betting-gaming/sportsbook/trading-risk/managed-trading-services/) describes pricing, screening, settlement and liability management. [Its transaction documentation](https://docs.sportradar.com/transaction30api/api-description/introduction) is useful for studying ticket integration. [Kambi's product description](https://www.kambi.com/news-insights/resources/news/kambi-reveals-expanded-product-suite-becoming-the-home-of-premium-sports-betting-solutions-kambi/) distinguishes odds delivery and managed trading. These are candidates for discovery, not a verified supplier choice for Rovva.

Before committing, obtain answers on supported jurisdiction/operator stage, sandbox access, minimum fees, supported competitions and markets, ticket idempotency/status recovery, delays/repricing/rejections, results/corrections, data retention/export, and who bears betting losses. Outsourcing trading does not by itself transfer financial liability. Costs and Ethiopian eligibility are unknown today.

Seek a bounded architecture review from a backend engineer who has integrated sportsbook ticketing and wallet systems, with input from a trading/risk operations specialist. Ask for evidence of handling provider timeouts, reservations, settlement disputes and exposure controls. The first deliverable should be a reviewed lifecycle and failure matrix, not a broad rewrite proposal.

Production activation remains conditional on actual supplier contracts, authorization, payments/account controls and operational review. This document does not resolve those external dependencies or establish a live-launch date.

## 9. Local verification and handoff

From `rovva-bet-backend/`:

```sh
npm test
npm run history:verify
```

From `RovvaBetApp/`:

```sh
npm test
npm run build
npm run dev:replay
```

The replay launcher starts the backend at `127.0.0.1:8787` and frontend at `127.0.0.1:5173`, with isolated replay storage and without the Supabase/PostgreSQL development stack. It leaves environment files unchanged. If ports are occupied, stop the known processes in their own terminals; do not clear databases or delete the archive. Open `/demo/states`, select the intended fixture and start a run. Regular `npm run dev` starts a different workflow and does not automatically turn ordinary fixtures into historical replays.

After each milestone, append the exact commands, results and remaining limitations to [IMPLEMENTATION_TIMELINE.md](IMPLEMENTATION_TIMELINE.md). Keep the initial failure recorded alongside its fix. The immediate handoff is P1: make one selected bookmaker offer and persistent price history drive the event card, chart, quote and slip consistently.
