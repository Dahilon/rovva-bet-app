# Current odds and match-data status

Checked against the running local app on October 6, 2026 (Pacific Time). The API payload timestamps below are UTC.

## What is connected

- The running backend reports `The Odds API sportsbook feed (simulated execution)`. `THE_ODDS_API_KEY` is present in the server environment; the secret is never sent to the browser.
- A read of `GET /api/events` returned 20 events, all EPL fixtures and all scheduled. The sample feed retrieval time was `2026-10-07T05:27:33Z` (about five seconds old when read). The listed matches kicked off from October 10 onward.
- The feed contains match metadata (teams, competition, scheduled start) and bookmaker odds. It is not only odds, but it is not a full match center: the current integration does not retrieve authoritative live scores, game clocks, or detailed play-by-play.
- The frontend currently asks for the single configured sport `soccer_epl`, regions `uk,eu`, and market `h2h`. The UI selects one complete bookmaker quote per event; the inspected example showed Betano (UK). Although the upstream event payload can contain many bookmaker offer entries, Rovva currently presents the match-result market only. Other sports tabs do not yet select their own Odds API sport keys.
- No event in the inspected payload was in play. The code infers “started/live” from kickoff time, but marks that match state unverified and pauses betting. It does not treat kickoff time as a score or authoritative live-state feed.

## Why the chart looks stale

- The browser polls the backend about every 10 seconds. The backend caches upstream odds for 60 seconds, so those browser polls usually display the same provider snapshot. This is intentional quota control, not a new odds pull every 10 seconds.
- At capture time the first event’s API fetch was about five seconds old, but its bookmaker market timestamp was `2026-10-07T05:25:28Z`, roughly two minutes older. These are different clocks: when Rovva fetched a response versus when the bookmaker last updated that market.
- A follow-up comparison 62 seconds later returned a new fetch time (`05:31:41Z` → `05:32:43Z`), but all 20 odds and every market `last_update` timestamp were identical across the two snapshots. This proves Rovva's polling path fetched again; it does not prove the source bookmaker refreshed its quotes during that minute.
- Initial diagnosis found that the stale-quote calculation used the event fetch time rather than the selected bookmaker market's `last_update`; that bug has since been corrected below.

### Freshness correction (6 Oct)

- Freshness now uses the selected bookmaker's `market.last_update` (or bookmaker `last_update` if the market timestamp is absent), separately from Rovva's feed receipt timestamp. Missing source quote time is unknown/stale for wager acceptance; a recent fetch cannot refresh an old quote.
- The UI reports both the upstream quote update age and when Rovva last checked the feed. Historical observations remain tied to provider timestamps and unchanged quote values do not imply price movement.

### Latency target versus provider reality

“Microsecond updates” are not a credible user-facing promise for this integration. The Odds API publishes featured 1X2 odds on roughly 60-second pre-match and 40-second in-play intervals; polling it every millisecond would not make bookmakers reprice faster, and would consume quota. A reasonable engineering objective for a future push-capable feed is sub-second propagation from Rovva ingest to connected clients, while separately displaying the provider quote's age. That is an internal delivery target, not a guarantee that the underlying market updated within that second.

For production, separate these clocks and contracts: event/score provider update, bookmaker quote update, Rovva receive time, client display time, and execution acceptance time. Use the provider's streaming/delta channel where the licensed product supports it; otherwise poll only at the contracted update cadence, push changes from Rovva to browsers, and suspend/expire offers according to provider timestamps and outage state. Do not show a match clock as live unless an authoritative match-state feed supplies it. Current Odds API integration is polling-only and does not meet a live sportsbook execution SLA.
- The sample chart returned 72 stored observations for Arsenal–Leeds, but only one distinct probability value across them; several other examples had one or two distinct values. The graph is therefore showing real recorded observations, many with unchanged prices. A flat line can be accurate, but it should not be mistaken for 72 independent price moves or a full historical archive.
- The code stores snapshots from the time Rovva starts collecting. The historical provider archive is not being used for this current live/upcoming feed.

The provider currently documents featured pre-match odds updates at roughly 60-second intervals and in-play updates at roughly 40-second intervals; actual price changes depend on bookmakers. See [The Odds API update intervals](https://the-odds-api.com/sports-odds-data/update-intervals.html) and [API v4 documentation](https://the-odds-api.com/liveapi/guides/v4/).

## What is missing before calling this a live multi-sport feed

1. Load the provider’s active sport list and map Rovva’s sport pages to supported sport keys and competitions. Today all event-list requests use `soccer_epl`.
2. Add a match-state source. The Odds API has a `/scores` endpoint for covered competitions and documents live score updates at approximately 30 seconds, but Rovva does not call or display that endpoint today. Confirm each target league’s score coverage before depending on it.
3. Preserve provider quota headers and expose provider-call cost/remaining credits in operations telemetry. The current adapter parses the JSON body but discards upstream request-remaining and request-cost headers.
4. Add explicit unchanged-price markers and provider quote timestamps to history views so stable repeated observations are clearly identified as unchanged prices.
5. Test concurrent, isolated real accounts with two Supabase users. The local Skip account is the shared seeded `demo-user`, so it cannot establish multi-user behavior.

## Local app and wallet verification status (6 Oct)

- At the time of this check, neither `127.0.0.1:5173` (frontend) nor `127.0.0.1:8787` (backend health) was listening. The configured PostgreSQL endpoint `127.0.0.1:5433` also did not respond. So the browser wallet cannot currently be tested against the running backend/database.
- Backend unit/integration suite: 83 passed, 0 failed; 3 PostgreSQL integration tests skipped because `ROVVA_TEST_DATABASE_URL` was not configured. This supports domain logic correctness, not end-to-end PostgreSQL wallet reliability.
- Next wallet gate: start the configured database and migrations, run the skipped PostgreSQL tests, then exercise the browser/API workflow for two isolated users: initial balance → one accepted single → one debit/ledger row → duplicate submission is idempotent → rejected/stale quote leaves balance unchanged → win/loss/void/correction reconciliation → reload retains that user's records and never exposes them to the other user.

Official source: [The Odds API sports coverage and score availability](https://the-odds-api.com/sports-odds-data/sports-apis.html).

## Refresh outage follow-up (7 Oct 2026)

- A read-only request to the running backend returned Arsenal–Leeds with the last successful feed receipt at `2026-10-07T07:26:01Z` and bookmaker quote timestamp `2026-10-07T07:25:32Z`; at the 08:11Z check, the quote was about 46 minutes old and betting was correctly disabled.
- The backend classified its refresh failure as `provider-auth` (HTTP 401 from The Odds API). This means the configured server key is being rejected; check/replace it in the provider account and verify access before expecting new odds. Never put the key in frontend variables, logs, or chat.
- The backend now puts the safe failure category and last attempt/success timestamps on stale event data, logs a sanitized failure category, and bounds provider requests to 8 seconds by default. On a cold start with an upstream failure, it restores saved odds from PostgreSQL so the fixture can still render as stale/paused rather than disappearing.
- The UI now explains authentication/access, quota, timeout, and connection failures instead of implying every stale quote will clear shortly. It continues to block bets until the provider returns a sufficiently fresh bookmaker quote.

### Quota diagnosis correction (7 Oct 2026)

- A safe direct check showed the API key can access `/sports/` (HTTP 200), but the configured odds request returns `OUT_OF_USAGE_CREDITS` (HTTP 401). This is not evidence of a bad key: the provider reports 499 credits used and 1 remaining.
- The current odds request asks for one market (`h2h`) across two regions (`uk,eu`). The provider documents a cost of one credit per market per region, so the request costs 2 credits and fails with only 1 left. The adapter now maps this provider error to `provider-quota`, and the UI says the request lacks enough credits instead of instructing the user to replace a valid key.
- No odds refresh was forced with a one-region request, because that would consume the final available credit and still would not sustain ongoing refreshes. Restore a sufficient quota or wait for reset before verifying a fresh quote. Provider references: [API error codes](https://the-odds-api.com/liveapi/guides/v4/api-error-codes.html) and [v4 quota-cost documentation](https://the-odds-api.com/liveapi/guides/v4/).
