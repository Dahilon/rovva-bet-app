# Rovva System Roadmap: Everything Left, In Order

> Historical baseline below: the 28 September snapshot is not the current status.
> See [the implementation timeline](IMPLEMENTATION_TIMELINE.md) for the 2 October
> recorded-data replay milestone. Auth and squad APIs have also progressed beyond
> this baseline; consult the current backend README before planning from old claims.

**Status date:** 28 September 2026
**Purpose:** A single, ordered reference for what remains to turn Rovva from a UI/UX skeleton with a promising but disconnected prototype backend into a real, multi-user product. This document covers **both repositories** — the frontend (`RovvaBetApp`) and the backend (`rovva-bet-backend`) — and the gap between them. It complements, not replaces, `ROVVA_PRODUCT_SKELETON_STATUS.md` (which tracks frontend UI/UX completion) and the backend's own `README.md` (which tracks its own build order).

This document should be updated whenever a phase below is completed or the plan changes. It is not a claim that any part of Rovva is production-ready.

---

## 1. Where things actually stand today

### Frontend (`RovvaBetApp`)
A vanilla-JS single-page app. The UI/UX skeleton is far along: full discovery → match → bet-slip → confirm → receipt → My Bets → settlement → Wallet lifecycle, dark and light themes on a shared design-token system, a working universal search (matches/groups/people), and a Groups ("Squad") feature with chat, positions, invites, campaigns, and shareable pick codes. Two things changed underneath it very recently:
- `src/api/client.js` is a real fetch-based HTTP client, and `src/main.js` now genuinely calls it — **events, wallet balance, bet list, and ledger history are fetched live from a backend**, not read from `localStorage`, as of the last few commits.
- Authentication and every social/Groups feature (squads, chat, invites, campaigns, follows) are **still 100% local** — `localStorage` only, no server round-trip.

So the frontend is currently a **hybrid**: part of it talks to a real backend, part of it is still a single-browser demo pretending to be multi-user.

### Backend (`rovva-bet-backend`)
A separate, deliberately small Node.js service (raw `node:http`, no framework) backed by real PostgreSQL, with a genuinely well-engineered money/ledger core:
- Integer minor-units money math, idempotent bet placement (DB-enforced), row-level-locked transactions, an append-only ledger with a reconciliation checker, and double-settlement protection enforced at three separate layers (domain state machine, application logic, and a partial unique DB index).
- Verified live end-to-end: quote → bet → settle → double-settle-rejected, all confirmed by curl against the running server.
- Runs on `node:test` (no external test framework), 10/10 tests passing, including one real integration test that drives the actual HTTP handler.

But it is **single-tenant by construction** — every request is hardcoded to one `demo-user`/`demo-wallet` — and several pieces of its own schema and stated roadmap don't exist yet (see below).

### The core problem this document exists to solve
The backend's schema is already multi-tenant-shaped (`user_id` on every table) and already has a `squads` schema for groups. The frontend already has a fully-built Groups UI. **Neither side is wired to real identity**, so none of it can actually be multi-user yet. Closing that gap is the single highest-leverage piece of work on this list — everything else in "Phase 1–3" below exists to unlock it.

---

## 2. The ordered plan

Each phase lists **what**, **why it's in this position**, **concrete tasks**, and an **exit criterion** you can literally test for. Phases are ordered by dependency, not by difficulty — some early phases are small, some later ones are large.

### Phase 1 — Real authentication (backend)

**Why first:** every other multi-user feature — wallets that belong to a real person, groups you can actually invite a friend into, a leaderboard that means something — is blocked on this. The `sessions` table already exists in the schema but is completely unused; this phase is about actually using it.

Tasks:
1. Add `users` fields needed for real identity: password hash (if email/password) or OAuth subject ID (if Google/Apple), phone number, verification status.
2. Real phone OTP verification for Ethiopian numbers (`+251...`) — replacing the frontend's visible fake code (`251251`) with a real SMS provider integration (or at minimum a server-generated, server-verified code).
3. Google/Apple OAuth (the frontend's login modal already advertises both) — actually exchange tokens server-side rather than fabricating a local session.
4. Session issuance: on successful login, create a real row in `sessions`, return a token (JWT or opaque session token) to the client.
5. Auth middleware: every existing route (`/api/wallet`, `/api/bets`, `/api/quotes`, etc.) must validate the token and resolve a **real** `userId` instead of the hardcoded `'demo-user'` literal that currently appears in `server/index.js` and `postgresStore.js`.
6. Rate limiting / brute-force protection on login and OTP-verify endpoints specifically (there is currently no rate limiting anywhere in the backend).
7. Frontend: replace `signInDemo()` in `src/main.js` with real calls to the new auth endpoints; store the returned token; attach it as an `Authorization` header in `src/api/client.js` (currently sends no auth header on any request at all).

**Exit criterion:** Two different browsers/devices can create two different accounts, each with their own wallet balance and bet history, and neither can see or affect the other's data.

### Phase 2 — Multi-tenancy wiring

**Why second:** this is the "finish the job" half of Phase 1 — the schema already supports it, so once real user IDs exist, this is mostly about removing hardcoded literals, not new design.

Tasks:
1. Remove every hardcoded `'demo-user'` / `'demo-wallet'` string in `server/index.js` and `server/postgresStore.js`; resolve from the authenticated session instead.
2. Wallet creation on signup (currently one wallet is seeded once, via migration).
3. Confirm all the existing money/ledger guarantees (idempotency, row locking, double-settlement protection) still hold under concurrent multi-user load — they were built for one user at a time by construction, and while the design should generalize cleanly (locks are per-row already), this needs a real concurrency test pass, not just an assumption.

**Exit criterion:** The existing backend test suite (`npm test` in `rovva-bet-backend`) passes with a parameterized/multi-user variant, and a manual test placing simultaneous bets from two accounts shows no cross-contamination.

### Phase 3 — Groups/Squads backend API

**Why third:** the `squads`, `squad_members`, `squad_posts` tables already exist in the backend schema with **zero API routes** reachable. The frontend's entire Groups feature — crews, invites, campaigns, chat, shareable codes — is fully built on the *frontend* but is pure `localStorage`, meaning a shared invite code or pick literally cannot reach a friend on a different device today. This is core to the product's stated identity ("Sleeper-style sharing"), so it comes before real-time, settlement automation, or odds — those matter less if the social loop doesn't actually work across devices.

Tasks:
1. `POST /api/squads`, `GET /api/squads`, `GET /api/squads/:id` — create/list/read.
2. `POST /api/squads/:id/members` (join via invite code), `DELETE /api/squads/:id/members/:userId` (leave/remove).
3. `POST /api/squads/:id/posts` (chat/pick-share messages, optionally linked to a `bet_id` — the schema already supports this).
4. Invite-code generation and lookup (the frontend already has a `code` concept per group; the backend needs an endpoint that resolves a code to a squad).
5. Campaigns: either extend the schema (currently no `campaigns` table exists in the backend at all — this is 100% frontend-local right now) or explicitly scope campaigns as a later addition.
6. Frontend: replace every `localStorage.setItem('rovva-groups', ...)` / `'rovva-group-posts'` / `'rovva-group-invites'` call path in `src/main.js` with real calls to the new endpoints, the same way `loadBackendAccount()` already replaced local bet/wallet reads.

**Exit criterion:** A user creates a squad on one device, shares the real invite link, and a second logged-in account on a different device/browser can open that link and actually join — no shared `localStorage` involved.

### Phase 4 — Real odds data

**Why fourth:** the hard part is already done and just not switched on. `src/providers/footballDataProvider.js` in the backend is a genuine, working football-data.org client — but `server/index.js` always constructs `mockSportsbookProvider()` regardless of the `SPORTS_DATA_PROVIDER` env var, which is documented in `.env.example` but never actually read anywhere in the runtime code.

Tasks:
1. Read `SPORTS_DATA_PROVIDER` in `server/index.js` and actually select between mock and football-data providers.
2. Since football-data.org supplies fixtures but not odds, decide the odds strategy: synthetic odds generated server-side from some model, a second odds provider, or keeping odds manually curated per real fixture for now while scores/status become real.
3. Persist ingested fixtures (currently `server/footballIngest.js` only prints to stdout — nothing is written to the `events` table from a real fetch yet).
4. Handle provider failures gracefully (API downtime, rate limits) — fall back to cached/last-known data rather than erroring the whole events list.

**Exit criterion:** `/api/events` returns real, currently-scheduled football fixtures with real team names and kickoff times, not the same 21 hardcoded fixtures every time.

### Phase 5 — Automated settlement

**Why fifth:** depends on Phase 4 (you need to know a real result to settle against). Right now `POST /api/bets/:id/settle` requires a human to call it with the answer already known — matching the frontend's own manual "Betting State Lab" pattern. A `simulationClock` already exists in the domain layer for exactly this purpose but isn't wired to anything.

Tasks:
1. A background job (polling football-data.org results, or another results feed) that detects a finished match and its final score.
2. Map the final score to each open bet's outcome and call the existing `settleBet` application logic automatically — the settlement *logic itself* (crediting, ledger, double-settlement protection) is already solid; this phase is purely about triggering it from a real event instead of a manual call.
3. Handle postponements/abandonments/void scenarios (the frontend's demo State Lab already enumerates these states conceptually — the backend needs the same vocabulary).
4. Correction workflow for when a result is disputed or later overturned — the domain layer (`settlements.js`, `correctSettlement`) already supports signed-delta corrections; this phase wires a real trigger to it.

**Exit criterion:** A real football match that was bet on finishes, and within a defined window (e.g., a few minutes) the bet is automatically settled and the wallet/ledger update without any manual API call.

### Phase 6 — Real-time updates

**Why sixth:** valuable, but not blocking anything else — the app is fully usable via polling while this is built. This is a "feel alive" investment, best done once there's real data (Phase 4) and real settlement (Phase 5) actually changing underneath the user, or the real-time layer has nothing meaningful to push yet.

Tasks:
1. Pick a mechanism — WebSocket or Server-Sent Events (SSE is simpler and sufficient for one-way score/odds/settlement pushes; only move to WebSocket if you need client→server real-time too, e.g. live chat typing indicators).
2. Push events: live score/minute updates, odds movement, bet settlement, new squad chat messages.
3. Frontend: subscribe on relevant pages (event page, My Bets, squad chat) and patch the DOM directly (matching the existing "don't lose focus on live-updating inputs" pattern already used for the stake input and search dropdown) rather than a full re-render.

**Exit criterion:** A live match's score updates on screen without the user refreshing, and a squad chat message sent from one device appears on another device's open squad view within a couple of seconds.

### Phase 7 — Admin, risk, and audit surfacing

**Why seventh:** becomes urgent as soon as Phase 1 (real auth) ships, because right now `POST /api/bets/:id/settle` is a **public, unauthenticated endpoint that can resolve any bet with any result** — acceptable only while the whole system is single-user and localhost-only. This phase both adds visibility (admin dashboard, audit reads) and closes that hole.

Tasks:
1. An `admin` role (the `squad_members.role` enum already has `owner`/`admin`/`member` as a pattern to borrow from) and route-level authorization checks.
2. Lock the settlement endpoint behind admin auth once Phase 1 exists.
3. `GET /api/audit-events` — the `audit_events` table is already written to on every bet acceptance and settlement, but there is currently no route to read it back; it's write-only.
4. A minimal internal dashboard: open exposure by market, pending settlements queue, recent audit log — even a bare-bones read-only page is enough to start.

**Exit criterion:** Settling a bet requires an admin-authenticated request; a non-admin call to the settlement endpoint is rejected; an admin can view the audit trail for any bet.

### Phase 8 — Production hardening

**Why eighth:** these don't block features from working, but they block *trusting* any of the above once real users touch it. Roughly ordered by how cheap and how urgent each is:
1. **CORS**: currently wide open (`Access-Control-Allow-Origin: *` on every response) — scope to the actual frontend origin(s).
2. **Rate limiting**: none anywhere; add it especially to auth and bet-placement endpoints.
3. **Structured logging**: currently just `console.log`; add log levels and request correlation IDs so a production incident is debuggable.
4. **Graceful shutdown**: no `SIGTERM`/`SIGINT` handling — the Postgres pool and HTTP server should drain cleanly on deploy/restart.
5. **Dockerfile for the app itself**: only Postgres is containerized today (via `docker-compose.yml`); the Node server has no image.
6. **CI**: no `.github/workflows` exist yet — even a basic "run both test suites on push" pipeline is a meaningful floor.
7. **Secrets hygiene**: the local dev Postgres password is duplicated across `docker-compose.yml`, `.env.example`, and a fallback default in `server/database.js` — fine for localhost, but needs a real secrets story (env-injected, never defaulted) before any shared/staging environment.

**Exit criterion:** The backend can be deployed to a staging environment reachable by more than one developer without any of the above being a live concern.

### Phase 9 — Payments (deposits and withdrawals)

**Why ninth:** correctly deferred until now — `REAL_MONEY_ENABLED` is hardcoded `false` with a kill-switch that throws if anyone flips it, and that should stay true until this phase is deliberately started. This is also, realistically, the largest single body of work on this entire list.

Tasks:
1. Provider integration for telebirr, M-PESA, CBE Birr (matching what the frontend's deposit modal already advertises as options).
2. Deposit/withdrawal initiation, provider callback handling, and reconciliation against the ledger — the ledger's append-only, reconciliation-checked design (already built) is the right foundation for this, but real provider webhooks add a whole new failure-mode surface (retries, duplicate callbacks, partial failures) that needs its own idempotency handling, similar in spirit to the existing bet-placement idempotency key.
3. KYC — identity verification before real withdrawals, at minimum.
4. Fraud/AML basics — velocity checks, suspicious-pattern flags.

**Exit criterion:** A real user can deposit real ETB via a real provider, see it reflected in their wallet balance through the existing ledger system, and withdraw it back out, with every movement reconciled.

### Phase 10 — Licensing and compliance

**Why last:** this isn't engineering work at all, but it gates everything above it from ever going live with real money, so it belongs at the end of this list as the actual finish line, not an afterthought. Ethiopian gambling licensing, responsible-gambling controls (self-exclusion, deposit/stake limits enforced server-side, not just UI-suggested), and regulator reporting all need to be nailed down in parallel with, not after, Phase 9.

---

## 3. Frontend-only gaps not covered above

These don't depend on the backend and can be picked up independently, at any point:
- **Standalone creator/member profile pages** — currently a person is only viewable inside the context of a group they're in (`/social/member/:groupId/:memberId`); there's no single canonical profile.
- **Friend landing experience for a shared pick** — opening a shared link while logged out doesn't yet show a lightweight preview with an install/sign-up CTA; this becomes meaningful once Phase 3 makes sharing cross-device.
- **Loading/skeleton/offline/reconnecting states** — not yet built; will matter more once real network calls (Phase 1 onward) can actually be slow or fail.
- **Accessibility pass** — keyboard navigation and screen-reader behavior haven't been audited.
- **Lite/low-data mode** — reduced imagery/motion and a text-first fallback for weak connections, relevant given the Ethiopia-first target market.
- **Full mobile/tablet QA** — responsive foundations exist but haven't been systematically tested across common device sizes.

---

## 4. Quick-reference: what's genuinely solid today

Worth knowing so effort isn't wasted re-litigating already-good decisions:
- The **money/ledger core** (integer minor units, idempotent placement, transactional row-locking, append-only ledger with reconciliation, triple-layered double-settlement protection) is well-built and should be trusted as the foundation for Phases 1–2, not redesigned.
- The **database schema** is already multi-tenant-shaped and already has a squads/social schema — Phases 1–3 are substantially about *using* what's already modeled, not inventing new structure.
- The **frontend design system** (color tokens, light/dark theming, responsive patterns) is mature enough that new backend-driven features should slot into existing components rather than needing new visual language.
