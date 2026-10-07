# Match chat and simulated population: implementation plan

Status date: 6 October 2026. Fake-money, unlicensed demo; nothing here is for production use of synthetic users.

## Goal

1. Replace the scripted "3 chatting" preview on the match page (beside the bet slip) with a real chat backed by the backend, using the UI we already have.
2. Populate every match with synthetic users (chat and fake-money bets) that go through the real code paths, so we can test the UX and then test under load.
3. Extend to the rest of the app: home featured card, other matches, squads.

## Principles

- **Reuse the existing UI.** Same `match-chat-card`, rows, composer, expand button, colors. Only the data source and the missing states change.
- **Synthetic users are real rows** (`users.is_synthetic = true`) that post and bet through the same endpoints as people. That is what makes the test meaningful.
- **Guardrails:** simulation runs only with `ROVVA_SIMULATION=1`; the server refuses to start with it in production mode; synthetic users are excluded from leaderboards and analytics; one command purges them; the existing "FAKE MONEY" banner stays.
- **Low data:** chat fetches only new messages (cursor), pauses when hidden, follows the poll policy in `src/domain/pollPolicy.js`.

## What exists today

- Match chat is a scripted ticker (`featuredActivityMessages`) plus an in-memory `localMatchChatMessages` Map; "3 chatting" and "is typing..." are hardcoded; nothing is stored or shared.
- Squad chat has endpoints and a `squad_posts` table, but no realtime and a fake typing line.
- The replay backend uses an isolated in-memory store with its own clock; Postgres is only used by the normal server (docker-compose).

## Data model (migration 007)

- `users.is_synthetic BOOLEAN NOT NULL DEFAULT false`, `users.persona JSONB`.
- `match_chat_messages(id, event_id, user_id, body, kind, bet_id NULL, created_at)` with `kind` in (`user`, `pick`, `system`) and an index on `(event_id, created_at)`.
- Mirror every store method in both `server/store.js` (dev/replay) and `server/postgresStore.js`.

## API

- `GET /api/events/:id/chat?after=<messageId>&limit=30` returns `{ messages, chatting }` (public, ETag/304 friendly). `chatting` is the count of distinct users who posted or polled in the last 5 minutes, so it is true for whoever is there.
- `POST /api/events/:id/chat` (login required): trims, max 240 chars, rate limit per user, optional `betId` (must be the poster's own bet) to post a pick.
- Later: `GET /api/chat/previews?eventIds=...` returns the last three messages for the featured home cards in one request.

## Frontend (reuse current look)

- Collapsed card keeps today's 3-row window, now showing the latest real messages; expand button opens a taller scrollable list (same row component).
- States to add: loading, empty ("Be the first to say something"), sending, failed ("Not sent. Tap to retry"), rate-limited, offline, login gate (exists).
- Optimistic send marked pending, confirmed or failed by the server response; fix the squad chat's "looks sent but wasn't" problem the same way.
- Poll only while the card is visible; slower on 2G/3G/Save-Data via `pollDelayMs`.
- Touch points are in `main.js` (`matchChatTemplate`, the submit handler, `featuredActivityMessages`), so edits stay small and staged by hunk because another agent is editing the same file.

## Simulation engine (backend, `sim/`)

- **Personas:** 20-40 archetypes (chatty fan, lurker, sharp bettor, hot-headed gambler, team loyalist) with handle generators, avatar gradient classes, stake distribution, chat rate, language mix (English / Amharic / mixed to be decided).
- **Population manager:** deterministic, idempotent creation of N synthetic users with funded fake-money wallets.
- **Event-driven chatter:** driven by match data. In replay it reads the replay clock, `matchEvents`, score and odds swings (kickoff, goals, cards, big odds moves, half-time, full-time). For scheduled fixtures it produces pre-match talk ("who are you picking?").
- **Phrases:** templates with slots (`{team}`, `{player}`, `{score}`, `{pct}`) by event type x persona. A one-off script (`npm run sim:phrases`) can use a small model (Claude Haiku 4.5) to generate larger phrase pools, which we review and commit. No model calls at runtime.
- **Activity model:** an importance score (league tier, live status, time to kickoff, real viewers) sets how many bots are active and their message/bet rates. Poisson timing, bursts after goals, lulls at half-time, per-match cap, no immediate repeats. Seeded RNG for repeatable tests.
- **Bet bots:** place bets through the real API with idempotency keys from their own wallets, with persona stake distributions and outcome choice weighted by implied probability plus noise. Some bets also post a `pick` message.
- **Clock:** in replay it follows the replay clock; otherwise wall clock.

## Phases

| Phase | Scope | Done when | Effort |
|---|---|---|---|
| 1 | Migration, store parity, chat endpoints, frontend wiring of the match-page card, all UI states | A real user can post, another browser sees it after a poll, failures show "not sent", tests pass | 2 days |
| 2 | Simulation engine: personas, phrases, event-driven chatter, activity scaling, guardrails, purge | A big live replay match shows a lively, on-topic chat; a small match is quiet | 2 days |
| 3 | Bet bots through the real API; picks in chat; "chatting" and bettor counts from real rows | Bots' bets appear in wallets, ledger, positions and reconcile | 1 day |
| 4 | Other matches and surfaces: home featured previews, live page, squad chat on the same pattern, squad polling fix | Every match and squad has the same behavior without extra per-page code | 1.5 days |
| 5 | Load harness on PostgreSQL: ramp from tens to thousands of simulated clients; invariants report | No double debits or duplicate tickets; ledger equals balances; p95 and error rates recorded | 2 days |
| 6 | Optional: realtime push (SSE/managed pub-sub), moderation tooling | Needed before large real audiences | later |

## Tests

- Unit: activity model with a fixed seed, phrase slotting, cursor pagination, rate limit.
- Integration: post/fetch ordering, auth, own-bet-only picks, synthetic purge.
- UI (Chrome via DevTools protocol, as in `scripts/`): each chat state renders and the page shows no script errors.
- Phase 5 invariants: ledger sums, wallet balances, ticket uniqueness, settlement totals.

## Risks and open questions

- Replay uses an isolated in-memory store per run, so replay chat resets with each run (acceptable); real concurrency testing needs the PostgreSQL store.
- A laptop shows hundreds to a few thousand clients; 100k concurrent users needs a cloud test and a realtime layer.
- Abuse and moderation are required before real people chat.
- Decide: language mix for bots, default bot counts for a big vs small match, and whether to show a "demo" chip on simulated messages during outside demos.

## Status (7 Oct 2026)

**Phase 1 done:** real match chat (backend, store parity, migration 007, frontend card with send/retry states).

**Phase 2 done (chat only; bets are Phase 3):** `server/sim/` in the backend.

- Decisions applied: bots speak English and Amharic (Latin-script and Ge'ez), in an Arada street voice mixed with betting-forum tone; crowd size follows how live and how important the match is.
- Importance (`importance.js`): competition weight, club fame (including Ethiopian clubs), derbies, and time to kickoff. A live derby gets a crowd of 250 and about 24 messages a minute; an ordinary live match about 100 and 11; a big match next week 20 and under one a minute; a small one next week a handful; matches more than two weeks away are silent.
- Population (`personas.js`): 400 deterministic synthetic users (`sim-0001`...), seven personalities (Arada fan, analyst, sharp, degen, lurker, newbie, banter) with club loyalties and language mixes.
- Voice (`phrases.js`): about 170 lines in 20 situations, with slots filled from the match (teams, score, scorer, odds, price swings). Amharic is short and common and needs native review before outsiders see it.
- Engine (`engine.js`): reacts to goals (supporters cheer or groan), kickoff, half-time, full-time and price swings, plus background talk that bursts after big moments. Nobody speaks twice within 90 s; recent lines are not repeated.
- Guardrails: `ROVVA_SIMULATION=1` only, refuses `NODE_ENV=production`, users flagged `is_synthetic`, `npm run sim:purge` removes them (users with bets are kept).

Run it: `ROVVA_SIMULATION=1 npm run replay` (or `npm run server`) in `rovva-bet-backend`. Settings: `ROVVA_SIM_USERS` (400), `ROVVA_SIM_MAX_CROWD` (250), `ROVVA_SIM_LIVE_MSGS_PER_MIN` (24), `ROVVA_SIM_SEED` (1), `ROVVA_SIM_INTERVAL_MS` (2000).

Known limits: a fixed phrase library eventually repeats in long sessions (the optional model-generated phrase pools in the plan would extend it); simulated chat does not yet react to real users' messages; no demo chip on simulated messages yet (the `synthetic` flag is already in the chat payload).

**Phase 3 done (7 Oct 2026):** simulated users now place fake-money bets, and the home featured card shows the live chat.

- Bets go through the real routes in-process (`server/sim/invoke.js`): `POST /api/quotes`, then `POST /api/bets` with an idempotency key, so quotes, wallets, the ledger, audit and price-changed rejections are all exercised. A marker only the in-process caller can set (`server/sim/trust.js`) identifies the simulated user; a request over the network with the same header is ignored.
- Behavior: outcome choice follows the odds with personality (supporters back their club, degens like longshots, newbies like favourites); stakes are a small share of the balance in multiples of five; bet volume follows the same importance/crowd model as chat (a live derby up to about 6 bets a minute); a moved price triggers one re-quote; about a third of bets are announced in chat as picks linked to the poster's real bet.
- Verified: every simulated wallet reconciles with its ledger (opening balance plus ledger movement equals balance), no negative balances, no duplicate tickets, picks link to the poster's own bets; the same checks pass against PostgreSQL. `npm run sim:purge` removes simulated users with their bets, ledger entries, wallets and chat.
- Home featured card: `GET /api/chat/previews` returns the latest messages for several matches in one request (revalidated with ETag); the card's rotating ticker now shows real messages, with loading, empty and unavailable states, and polls every 8 s (slower on weak connections, paused when hidden).
- Log line every minute shows messages, bets placed and the top rejection reasons (`ROVVA_SIM_REPORT_MS` to change).

Next: Phase 4 (squad chat on the same pattern, live page, the squad polling fix) and Phase 5 (load harness on PostgreSQL).

**Phase 4 done (7 Oct 2026):** squad chat uses the same pattern, and simulated users populate squads.

- Backend: squad chat is cursor based (`GET /api/squads/:id/chat?after=<seq>&limit=`, migration 009 adds `squad_posts.seq`); the default page is now the latest 50 instead of every message.
- Frontend: an open squad chat polls only for newer messages (5 s, slower on weak connections, paused when hidden) and updates the list in place; a message that fails to send shows "Not sent · Tap to retry" instead of looking sent; the fake "Someone is typing…" line is gone; messages that share a bet show the position card.
- Simulation: synthetic users join public squads, chat through the real squad route, and sometimes share their own real bet (a bet is shared once). Squad volume scales with squad size; `ROVVA_SIM_SQUAD_BOOST` speeds it up for demos. Purge also removes their squad memberships and posts.
- Verified in memory and on PostgreSQL: only members post, shared bets belong to the poster, the cursor returns only newer posts.
- Not exercised in a browser: the squad "Not sent" retry path (the squad route has no rate limit to trigger it).

To see the simulated crowd in the dev app: set `ROVVA_SIMULATION=1` in the backend `.env` and restart `npm run dev`.

Next: Phase 5 (load harness on PostgreSQL) and moderation (report/block) before any real audience.

**Chat language (7 Oct 2026):** the chat follows the header language selector.

- Every simulated message is stored with an English and an Amharic (Ge'ez) version (`server/sim/translations.js`, one counterpart for each of the 201 phrases, checked by a test for missing entries and mismatched placeholders). The chat, previews and squad chat endpoints take `?lang=en|am` and return the matching version; people's own messages are never translated. The frontend sends the header language on every chat request, refetches when it changes, and shows the chat's own interface text and the "N chatting" heading in the chosen language.
- English viewers keep the Arada flavour (Latin-letter Amharic such as "Gol gol gol!!"); Amharic viewers see the same message in Ge'ez script. The Amharic still needs a native speaker's review.

**Phase 5 done (7 Oct 2026):** load and money-safety harness, `npm run load` in the backend.

- Run against a scratch PostgreSQL database (the name must contain load, test or scratch): ramped mixed traffic (events, chat, quotes, bets, squad chat, wallet), then one wallet hit by 60 simultaneous bets, 40 simultaneous requests with the same idempotency key, and 150 users posting to one match and one squad at once, then optional real-HTTP reads with compression. Afterwards it checks that every wallet equals its opening balance plus its ledger, no wallet is negative, every bet has exactly one stake entry, stakes equal ledger debits, no duplicate idempotency keys, chat and squad sequence numbers are unique, and nothing returned a server error. It exits non-zero on any failure and writes a JSON report.
- Result on a laptop (in-process, pool of 20 connections, 400 users, 10/50/150/300 concurrent): about 2,200 requests a second at 300 concurrent with zero server errors and every invariant intact. At 300 concurrent the connection pool was the limit (up to 276 waiting) and database operations had p95 of 140-260 ms and p99 of 400-700 ms; reads of the events list and chat stayed at about 1 ms median in process and about 15-20 ms median over real HTTP. A laptop run does not prove 100,000 real concurrent users: that needs a cloud test, a connection pooler, and a push layer for chat.
- Bugs it found and fixed: simultaneous first quotes for a new match returned 500; double-tapping a bet returned 500 in about half of the simultaneous attempts (final state was correct, now answered with the original bet); a connection-pool deadlock in the first fix; concurrent migrations racing. `npm run test:postgres` keeps the concurrency cases covered.

To see the crowd in the dev app: set `ROVVA_SIMULATION=1` in the backend `.env`, run `npm run db:migrate`, and restart `npm run dev`.

Still open before real users: report and block, abuse handling, a connection pooler, cloud load test, native review of the Amharic.

**Crowd answers real people (7 Oct 2026):** when a real person writes in a match chat, one or two simulated users reply 3-16 seconds later, addressing them by name ("@Meron ...") in the viewer's language. A greeting is greeted back, a question gets an opinion or a pick with odds, anything else gets a light reaction. It never answers history from before it started watching, never answers other bots, answers each person at most once every 20 seconds, and always finds someone to reply even in a small crowd. Squad chat replies are not done yet.

**Guard against lost store methods:** `test/storeParity.test.js` fails if the development store and the PostgreSQL store stop offering the same methods.

**Measured for the low-data plan (where the 85 kB of first-load JavaScript goes, gzipped, by feature):** event page and markets about 27 kB, squad and social about 25 kB, wallet / My Bets / profile about 15 kB, home and sports about 12 kB, demo and replay tooling about 5 kB. Splitting squad, account and demo tooling into lazily loaded modules could take first-load JS from about 85 kB to about 45-50 kB, but it means moving large parts of `main.js`, so it needs a quiet window with nobody else editing that file.

**Hundreds per match, own timers, match-event feed (7 Oct 2026):**

- Each match room holds up to 600 simulated people (default 2,000 users overall), scaled by how live and how important the match is; even a match three weeks away has a few early fans, and matches more than a month away are silent. Every person present has their own random timer and the room's total chat speed (up to 60 messages a minute for a big live match, up to 40 before kickoff) is shared out by personality, so nothing happens in lockstep. In a ten-minute test on all 20 demo matches, 110-265 different people chatted in each match at 17-45 messages a minute, and the heading shows 300-550 "chatting" (everyone in the room) from the first second.
- **Match-event feed (`server/sim/matchFeed.js`).** All match moments reach the crowd as normalized events: `kickoff`, `goal { side, player?, score?, minute? }`, `red_card`, `halftime`, `second_half`, `fulltime { winnerSide }`, `swing { from, to }`, `restart` (reserved for later: yellow_card, substitution, lineup, injury, var). Today they are derived by comparing provider snapshots. **To plug in a real feed later, call `engine.pushMatchEvent(matchId, { type: 'goal', side: 'home', player: 'Haaland', minute: 23 })` for each event; nothing else in the crowd changes.** A goal makes about 30% of the room (up to 60 people) react within seconds, supporters of the scoring side cheering and the other side groaning, and the whole room talks faster for about 75 seconds.
- Settings (backend `.env`): `ROVVA_SIM_USERS` (2000), `ROVVA_SIM_MAX_CROWD` (600 per match), `ROVVA_SIM_DENSITY` (1; raise for a busier demo), `ROVVA_SIM_LIVE_MSGS_PER_MIN` (60), `ROVVA_SIM_PRE_MSGS_PER_MIN` (40), `ROVVA_SIM_INTERVAL_MS` (1000), `ROVVA_SIM_SQUAD_BOOST`.
- The chat window on the match page is a fixed 300 px with its own scroll.

**Correction, 7 Oct 2026 (replaces the "backlog" idea above):** there is no pre-written history. A chat opens on whatever has actually been said, and the people present talk live from the first second (from a cold start: about 7 different people in 10 seconds, 44 in a minute, 137 in three minutes in a big live match). The backdated-backlog code and `ROVVA_SIM_BACKLOG` were removed.

**Back-and-forth between the simulated people:** a question, greeting, pick or opinion draws one to three replies a few seconds later, addressed by name ("@name ..."); the person who asked usually answers back, and a third person sometimes joins in, never more than a few levels deep. About 27% of messages are replies. Everyone keeps a minimum gap between their own messages.
