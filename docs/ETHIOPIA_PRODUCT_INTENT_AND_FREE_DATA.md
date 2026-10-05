# Rovva product intent and free development data

**Recorded:** 1 October 2026  
**Purpose:** Preserve the product goal and the current no-cost data options so future work does not drift into customer validation or treat demo data as production data.

## Product intent

Rovva is being built with an Ethiopia-focused future launch in mind, but it is intended to support worldwide sports, leagues, teams, and competitions—not only Ethiopian sports. Ethiopia is the initial market and regional focus, not a restriction on the product's global sports coverage. Sports wagering is not enabled for this development work. Until the applicable Ethiopian legal, licensing, payments, and operating requirements are confirmed and satisfied, the product is a local, fake-money simulation only.

The current objective is to build and rehearse the complete operating system before launch—not to test demand with a small user cohort. Use historical and replayed real sports data where available, plus clearly labeled synthetic scenarios, to test the product locally end to end:

- Worldwide fixtures, event states, markets, selections, and changing prices, including Ethiopian competitions where coverage is available
- Bet placement, accepted-price receipts, wallet ledger, and portfolio
- Wins, losses, draws, voids, postponements, result corrections, and resettlement
- Exposure, liability, risk limits, and simulated operator profit and loss
- Chat, squads, user actions, and the way those features interact with match and bet states
- Duplicate, late, missing, stale, and out-of-order provider messages; outages and recovery
- Reconciliation, audit history, and deterministic replay of the same scenario

Real sports data can exercise the ordinary event and odds path. It will not provide Rovva's own wallet actions, user mistakes, chats, squads, provider failures, or every settlement edge case. Those must be tested with deterministic fixtures, seeded simulated accounts, and fault-injection scenarios. Keep real-provider inputs, synthetic test events, and fake-money accounting distinguishable in storage and in the UI.

## Product and supplier strategy

Do not default to buying a complete white-label sportsbook. Preserve Rovva's customer experience and product identity. Keep the canonical event/market model, customer-facing app, wallet ledger, bet receipts, audit trail, reconciliation, replay harness, and product-specific social features under Rovva's control.

For a future licensed operation, evaluate modular suppliers for official sports data, bookmaker odds, pricing/trading, and risk/liability coverage. A vendor may provide one or more of those components, and managed trading may run for Rovva or alongside an in-house desk. It does **not** follow that a supplier assumes Rovva's financial liability or guarantees a profit. Contract review must establish liability allocation, price/limit control, bet acceptance and rejection authority, service levels, data rights, total fees/revenue share, record portability, and exit terms. A supplier's marketing claims are not independent evidence of improved margins.

The intended decision order is:

1. Use free and local sources to build/test the data adapters and replay workflow.
2. Own the internal financial and operational correctness; test P&L against replay and simulated customer behavior.
3. When launch requirements and budget are clearer, compare modular data/odds and managed trading/risk offers.
4. Consider a full platform/white-label only if modular integration, licensing, economics, or operational requirements make it the better evidenced choice.

## Free or no-cost development sources reviewed

“Official” needs precision. A real odds response from an aggregator is not necessarily a league/rightsholder's official event feed, nor does it imply production, redistribution, or wagering rights. The options below are for local development and evaluation; verify current terms, coverage, key limits, and permitted use before relying on them.

| Source | No-cost access found | Useful for | Limitations / checks |
|---|---|---|---|
| [SportsDataIO Replay](https://sportsdata.io/developers/replay) | Provider advertises Replay as free and unlimited; sign-in and a replay package are required. | Best candidate found for real, timestamped archived data replayed on a live-like schedule. Its API materials describe replaying play-by-play and odds action. | Replay is session/package based and only select sports are available. Soccer coverage pages do not by themselves prove that a soccer replay with odds is enabled for this account. First check the portal for soccer, exact odds endpoints, available dates, and replay permissions. Not a substitute for a commercial production feed. |
| [football-data.co.uk CSV files](https://www.football-data.co.uk/downloadm.php) | Historical CSV downloads are described as free for quantitative testing. | Immediately downloadable European football results and bookmaker odds. The site documents pre-closing and closing odds sets, with broad season history. Good seed data for event, result, and pre-match pricing/settlement tests. | Not an official league data feed; not a live or in-play tick stream; not Ethiopian league coverage. Check the site's notes and terms before storing or reusing data outside local analysis. |
| [API-Football](https://www.api-football.com/pricing/) | Free plan currently lists 100 requests/day and includes pre-match and in-play odds endpoints. | Low-volume test of a real API adapter, fixture lookups, and available odds endpoints. | Its own guide describes odds as typically available 1–14 days before a fixture, updated about every 3 hours, with a 7-day history. Too shallow/coarse for full historical in-play replay. Confirm Ethiopian competition and bookmaker availability before depending on it. |
| [The Odds API](https://the-odds-api.com/) | Free Starter currently lists 500 credits/month and live/upcoming odds. | Simple bookmaker-odds API integration smoke tests and provider normalization. | Historical odds are excluded from the free plan; the historical product is paid. Credit use varies by requested markets/regions, so 500 credits is not 500 arbitrary multi-market polls. Not a source for full free historical replay. |
| [OpenLigaDB](https://api.openligadb.de/index.html) | Public API, no key or quota account required; published limit is 60 requests/minute, data under ODbL 1.0. | Low-friction football fixtures/results for supported competitions; a separate source from odds. | Community-maintained/open football data, not a bookmaker odds feed or official rightsholder feed. Observe its rate guidance and ODbL obligations. No Ethiopia coverage has been established here. |

### Practical no-cost development setup

- Start with football-data.co.uk CSVs for historical match/results and pre-match bookmaker-price examples.
- Check SportsDataIO Replay access for a real time-ordered stream. Do not assume soccer or soccer-odds replay is available until the logged-in package confirms it.
- Use API-Football or The Odds API's free plan only for small live adapter tests. Cache responses, respect quotas, and never make a local simulator depend on an always-running free quota.
- Use OpenLigaDB only where its competition coverage fits, for event/result plumbing—not as odds data.
- Build a local replay clock and deterministic scenario fixtures so the app can run 24/7 without repeatedly calling an external provider. The external feed is an input, not the simulation engine.
- If a source cannot supply Ethiopian league events or bookmaker odds, keep that gap explicit. Do not silently substitute synthetic prices for real odds or label another league's data as Ethiopian.

## What must be measured in the simulator

The simulator is for operational and economic readiness. At minimum, replay scenarios should report:

- Stakes accepted/rejected and the exact quote version accepted
- Gross gaming revenue (stakes minus winnings paid), refunds/voids, and net simulated P&L after defined costs
- Exposure and worst-case liability by event, market, and selection
- Price freshness, provider-to-ingestion latency, missing updates, duplicate handling, and market suspension time
- Ledger reconciliation and settlement/correction counts
- Outcome and behavioral slices, with synthetic-account activity labeled as simulation—not evidence about real users

Use integer minor units for money, append-only financial records, idempotent event processing, explicit state machines, provider timestamps plus ingestion timestamps, and a controllable clock. Refer to [SPORTSBOOK_SIMULATION_BUILD_ROADMAP.md](SPORTSBOOK_SIMULATION_BUILD_ROADMAP.md) for the dependency-ordered engineering plan and [ODDS_HISTORY_DATA.md](ODDS_HISTORY_DATA.md) for the chart data contract.

## Unknowns to resolve before production

- No free source reviewed here is established as a licensed, production-grade sportsbook odds feed for every sport or market Rovva may support.
- Availability of any specific league—including Ethiopian competitions—must be checked with each provider; do not infer coverage from general sport or soccer coverage.
- Free developer/replay access does not establish commercial, public display, redistribution, or wagering rights.
- Current Ethiopian authorization and launch conditions require confirmation from the relevant authorities and qualified local counsel before any real-money operation.
- A live odds/data provider is not the same thing as a managed trading/risk provider, and neither necessarily assumes operator liability.

## Primary references

- [SportsDataIO Replay](https://sportsdata.io/developers/replay) and [developer access models](https://sportsdata.io/developers)
- [SportsDataIO replay/API capabilities](https://sportsdata.io/developers/apis)
- [football-data.co.uk downloadable files and collection notes](https://www.football-data.co.uk/downloadm.php)
- [API-Football pricing and free-plan limits](https://www.api-football.com/pricing/) and [odds/history guide](https://www.api-football.com/news/post/how-to-get-started-with-api-football-the-complete-beginners-guide)
- [The Odds API pricing/free quota](https://the-odds-api.com/) and [historical odds access/intervals](https://the-odds-api.com/historical-odds-data/)
- [OpenLigaDB API, rate guidance, and data license](https://api.openligadb.de/index.html)
