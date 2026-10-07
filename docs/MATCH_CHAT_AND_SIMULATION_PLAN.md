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
