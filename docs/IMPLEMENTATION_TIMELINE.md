# Implementation milestones

This log records verified changes, not inferred completion from screenshots.
Earlier work is described in the existing roadmap; no retroactive dates are invented.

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
