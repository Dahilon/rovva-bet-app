# Implementation milestones

This log records verified changes, not inferred completion from screenshots.
Earlier work is described in the existing roadmap; no retroactive dates are invented.

## 2026-10-06 — Demo cash-out and settlement-authority hardening (partial next gate)

- Added a two-step cash-out offer for open match-result demo bets. The backend prices
  a 20-second offer from current implied value with a clearly disclosed illustrative
  5% haircut, then rechecks market availability, expiry, and exact odds before
  acceptance. Credits the accepted quote once and persists the returned amount.
- Generic caller-selected settlement can no longer fabricate `cashed_out` at a fixed
  90% of stake. Ordinary result recording now requires an authenticated ID listed in
  `ROVVA_SETTLEMENT_OPERATOR_IDS`; isolated historical replay retains its own result
  validation. This is a demo control, not an authoritative results integration.
- Verification: backend `npm test` **52 passed, 1 PostgreSQL test skipped** because
  `ROVVA_TEST_DATABASE_URL` was unset; frontend `npm test` **36 passed**; frontend
  production build and both repositories' `git diff --check` **passed**. The isolated
  `npm run history:verify` then passed **12 fixtures, 31 accepted bets, 31 rejected
  suspended-market quotes, 0 unresolved bets, reconciled ledger**. The verifier now
  also recognizes the archived two-way basketball moneyline as a supported winner
  market instead of implying it is a football 1X2. No browser window was available
  in this session, and localhost ports were not reachable from the test shell, so
  frontend visual interaction was not verified.
- This does **not** complete Build/Buy Gate 3. Result-provider versioning, scheduled
  settlement worker, correction workflow, operator audit attribution, PostgreSQL
  concurrency/recovery, and multi-account isolation remain open. Cash-out is a demo
  implementation and was not a prerequisite in the dependency-ordered plan.

## 2026-10-06 — Ordinary football offer-source consistency

- The simulated The Odds API path now chooses one complete bookmaker 1X2 market, not a best-price basket across three bookmakers. Event odds, market rows, quotes and observed implied-probability chart points use that source. Missing/incomplete 1X2 returns unavailable instead of invented prices; switching bookmaker invalidates an outstanding fake-money quote.
- The ordinary event path writes selected-bookmaker snapshots to the existing development/PostgreSQL snapshot store. Its observed chart can reload after restart; list and detail endpoints use the same saved observations. The frontend disclosure no longer says those observations are only in memory.
- Verification via terminal, without a browser/frontend agent: latest backend `npm test` **35 passed** (including a concurrent thumbnail test); frontend `npm test` **25 passed**; frontend `npm run build` **passed**. New focused odds tests cover one-book consistency, missing outcomes, quote invalidation and history reload. No real supplier API key or live entitlement was tested.
- `npm run history:verify` remains **failing** in its existing replay workflow: after fixtures whose selected recorded market has no exposed supported `availableMarkets`, legacy home/draw/away quote assertions expect a playable market. The verifier initially reports `Recorded market price is unavailable. No bet was placed.` This must be resolved separately; do not report the archive suite as passing.
- Still open: live developer-key coverage/quota measurement, production-grade freshness and trading decisions, PostgreSQL concurrency testing for this ordinary path, browser visual/interaction review and licensed real-money integrations.

## 2026-10-06 — Simulated feed freshness gate

- Researched Sportradar's public Managed Trading Services acceptance and feed recovery documentation. Used two design rules: default to rejecting price changes at validation, and suspend live markets when the odds feed fails. Sportradar permits a configurable pre-match outage grace period; that behavior is vendor-specific and was treated as a reference, not a universal standard.
- Added configurable development thresholds: live/near-kickoff offers pause immediately after a failed refresh and age out after two polling intervals (120 seconds at the default 60-second poll); far pre-match offers age out after ten minutes. “Near kickoff” currently means within two hours of scheduled time or later. Distinguishes last successful Rovva feed receipt from bookmaker's last price-change timestamp.
- Stale/incomplete offers are reported unavailable; quotes and fake-money acceptance fail closed. UI shows a compact paused/stale message and disables the outcomes. No stale line silently carries forward as a selectable price.
- These intervals are initial simulator policy. The Odds API is a polling source with no established Rovva live-betting SLA; thresholds require calibration against a real developer feed and vendor cadence. They do not make the data production-grade.
- Verification: backend `npm test` **36 passed**; frontend `npm test` **25 passed**; frontend production build **passed**; `git diff --check` **passed**. The historical replay verifier still fails separately on an unsupported archived market (`Recorded market price is unavailable`); it is not a freshness-gate failure and needs its own fixture/market-support repair. Terminal checks only; no browser agent was used.

## 2026-10-04 — Replay opening and archive verification repair

- The earlier archive verifier could choose a kickoff timestamp where the recorded
  market was suspended, then incorrectly expect a quote to succeed.
- Replay runs now start at the latest complete active pre-match price at or before
  kickoff when available; fixtures without one start at their first later open price.
  Recorded suspension at kickoff remains part of the replay.
- The archive verifier now asserts suspended-market quote rejections, advances to a
  valid recorded market where required, temporarily suspends/resumes each fixture,
  places each supported outcome, finishes and checks one settlement per accepted bet.
- `npm run history:verify`: 12 fixtures, 31 accepted bets, 31 suspended quote
  rejections, zero unresolved bets, reconciled ledger, and the existing replay wallet
  unchanged. This command exercises the HTTP request handler against temporary replay
  storage. It does not replace PostgreSQL concurrency tests or browser testing.

## 2026-10-02 — Recorded sportsbook replay

- Temporary OddsPapi acquisition adapter; quota guard, cached raw responses and
  persistent canonical identities separate from supplier IDs.
- 13 imported fixtures across worldwide football, basketball and tennis; 12
  supported replay markets. Other markets remain archived, not misrepresented as usable.
- Isolated fake-money replay clock, quote validation, settlement, corrections,
  and preserved wallets per run through the existing application APIs.
- Frontend recorded charts, two-/three-outcome handling, replay controls, polling,
  sport filtering and shared participant badge rendering.
- `npm run dev:replay` starts both repositories without changing `.env` or touching
  the existing database. Regular development mode remains available.
- 21 backend tests and 15 frontend tests passed. Real archive verification covered
  12 fixtures and 31 bets, with reconciled ledgers and zero unresolved bets.
- Build passed with the existing bundle-size warning. User owns visual review;
  no mouse/browser UI tests were performed.
- Outstanding external verification: rerun badge import; the tool's approval-service
  usage limit blocked image verification after correcting the CDN allowlist.

Full design, commands and boundaries:
[backend implementation document](../../rovva-bet-backend/docs/HISTORICAL_REPLAY_IMPLEMENTATION.md).

No production/live entitlements, trading-risk services, real-money authorization,
or universal logos are implied by this milestone.

## 2026-10-02 — Market refresh and slip price synchronization

- Visible frontend pages poll the backend for changed odds and chart history every
  10 seconds; wallet, bet, and ledger refreshes run separately so an account API
  failure cannot block market updates.
- Unsubmitted selections track the current market odds, recalculate potential
  returns, and show the previous and updated prices. If a quote moves between
  display and submission, the first attempt stops and asks the user to review it.
- Stake entry keeps focus and its current value during a market refresh.
- The homepage probability chart spaces observations by their actual timestamps
  and preserves missing/suspended intervals.
- In The Odds API mode, the backend refreshes upstream no more than once per
  minute by default and records changed implied-probability snapshots in memory.
  These are observations since backend start, not the provider's historical feed;
  they disappear when the backend restarts. Set
  `ROVVA_ODDS_REFRESH_INTERVAL_MS` to change the upstream cache interval.
- Verification: frontend production build and backend syntax check passed. No
  browser interaction or UI inspection was performed.
## 2026-10-02 — Shared persistent team logos

The backend now serves locally saved logos from a shared team registry. Frontend badges resolve the backend image URL on home cards, featured rows, match markets, slips, positions and share cards. Bet responses retain event identity snapshots for historical display. Logo.dev awaits a backend secret key; public-source imports already populate available teams. See `../../rovva-bet-backend/docs/TEAM_LOGOS.md` for setup, limitations and re-import instructions.
## 2026-10-03 — Tie markers and logo tiles

- Replaced the initial-letter Draw badge with a neutral “=” tie marker, matching the reference.
- Removed the colored rounded tile behind actual team logos; fallback initials retain their readable badge treatment.
