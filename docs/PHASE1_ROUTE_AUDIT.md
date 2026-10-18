# Phase 1 route and store audit

Companion to the Phase 1 brief in `REAL_MONEY_WALLET_CHAPA_READINESS_PLAN.md`. Line numbers refer to `rovva-bet-backend` as of 2026-10-15 and will move when the identity change lands. The failing tests in `test/identityBoundary.test.js` encode the target behaviour.

## Findings, highest risk first

| # | Finding | Where | Effect today | Fix |
|---|---------|-------|--------------|-----|
| 1 | Identity chain ends in `\|\| 'demo-user'` | `server/index.js:285` | Any request without an accepted identity acts as the shared demo user | Remove; resolve principal first, 401 if none |
| 2 | Anonymous account access is on by default in historical replay | `index.js:~190` `allowAnonymousAccount = options.allowAnonymousAccount ?? Boolean(replay)` | The currently running local stack lets every anonymous visitor share one wallet and bet history | Replace with per-session `dev:<uuid>` principals; delete the flag |
| 3 | `POST /api/quotes` is not a protected route | `index.js:276` (`protectedRoute` covers only `/api/auth/me`, `/api/wallet*`, `/api/bets*`, `/api/squads*`) | Anyone can issue quotes; the audit event is written against `demo-user` | Classify as `account` in `routePolicy.js` |
| 4 | `/api/squads*` is enforced only when `ROVVA_AUTH_MODE=required` or a token is sent | `index.js:~282` | Anonymous callers read and create squads as `demo-user` | Classify as `account`; always require principal |
| 5 | Match chat accepts the fallback `userId` and an anonymous `displayName` | `index.js:~479`, `matchChat.js:70-99` | Anonymous chat posts attach to `demo-user` unless `authRequired()` | Posting is an `account` action; reading can stay `public` |
| 6 | Store methods default `userId = 'demo-user'` | `postgresStore.js:113,119,120,148,149,150,302`; `store.js:26,62,71,74,75,79,201,205` | A route bug that forgets the id silently reads the demo account | Make `userId` required and throw when empty |
| 7 | Dev identity is the single literal `demo-user` | `index.js:135` (`developmentUserFrom`), `src/api/client.js:11,15`, `src/main.js:117,1245,1248,1304,1306` | Every skip-login browser shares one wallet | `dev:<uuid>` per `sessionStorage` session |
| 8 | `db/schema.sql:90` still has a global `idempotency_key UNIQUE` | `db/schema.sql` | Migrated databases are correct (migration 011 made it per user); a database built from `schema.sql` alone is not | Update `schema.sql` to `UNIQUE (user_id, idempotency_key)` to match migration 011 |

## Already correct, keep it

- **Per-user bet idempotency:** migration `011_bet_idempotency_fingerprints.sql` drops the global key and adds `bets_user_id_idempotency_key_idx (user_id, idempotency_key)`. The bet insert takes an advisory lock on `bet-key:<userId>:<key>`. No new migration is needed.
- **Chapa intents:** `ON CONFLICT (user_id, idempotency_key)`.
- **Chapa callback and webhook ownership:** the user comes from `store.chapaIntentByRef(txRef)`, not from request parameters. The webhook verifies the signature first and the callback verifies with Chapa server-side. Keep both as they are and classify them `provider-webhook`.
- **Store scoping on bets and ledger:** `bets WHERE user_id = $1`, `bet WHERE id = $1 AND user_id = $2`, `ledger JOIN wallets WHERE w.user_id = $1`.

## Proposed route classes

| Class | Routes |
|-------|--------|
| `public` | `/health`, `GET /api/events`, `/api/sportsbook-feed/*`, `/api/market-data/*`, `GET` match chat history, `/api/replay` (read) |
| `account` | `/api/auth/me`, `/api/wallet*` (including `/api/wallet/chapa/*`), `/api/bets*`, `POST /api/quotes`, `/api/squads*`, chat posting and typing |
| `development-only` | `/api/dev/*`, `/api/replay/control` (must also be off when `NODE_ENV=production`) |
| `simulation-internal` | in-process `sim:` calls only, never reachable from the network |
| `provider-webhook` | `/api/payments/chapa/callback`, `/api/payments/chapa/webhook` |

## Not yet audited

- Squad store methods beyond `listSquads` (membership checks look right in `loadSquadForViewer`, but the store methods themselves were not read).
- `server/sim/*` and `historicalReplay.js` paths that set `simulatedUserFrom(req)`: confirm the `sim:` principal can't be forged from a header.
- Whether `/api/dev/sportsdataio/*` is gated in production.
- Seed and reset scripts (`importHistory.js`, `runReplay.js`): confirm a reset can't delete or merge real user rows.
