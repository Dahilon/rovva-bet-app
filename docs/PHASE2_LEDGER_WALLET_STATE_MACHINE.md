# Phase 2 — Ledger and wallet state machine: implementation brief

Part of `REAL_MONEY_WALLET_CHAPA_READINESS_PLAN.md`. Prerequisite: Phase 1 exit criteria met, including the PostgreSQL isolation run. All paths are in `rovva-bet-backend` unless noted. Everything stays fake money (ETB test mode); this phase changes the *shape* of money handling, not what is enabled.

## Implementation status (2026-10-16)

Sub-phases 2A–2F are built; 2G is partly done (wallet card shows held and pending amounts; transaction history does not yet show per-transaction state). Verified against a real PostgreSQL 14 scratch database: 189 backend tests pass (22 in the PostgreSQL suite), 38 frontend tests pass, and the production build succeeds.

**Decisions taken (the five open questions in section 7), all the recommended option:**

| # | Decision | Where it lives |
|---|----------|----------------|
| 1 | A deposit that is reversed or refunded after the money was spent is **parked, not debited**: the transaction moves to `reconciliation_required` and a `reconciliation_items` row is opened. No balance moves automatically. Blocking withdrawals while an item is open is **not built yet** | `flagForReconciliation`, webhook handler in `server/index.js` |
| 2 | A pending withdrawal is shown as **held** (and also as `pendingOutMinor`) | `readWallet` |
| 3 | ETB only; every row carries `currency` with a CHECK | migration 013 |
| 4 | Fees: **not implemented**; the `fee` kind and its state graph exist but nothing posts fees. Needs Chapa's actual fee terms | open |
| 5 | Settlement: the stake always moves held → house on settlement, then the house pays `creditMinor` (winnings, returned stake on void, cash-out value). Loss pays nothing | `settleBetTransaction` |

**What exists**

- `db/migrations/013_ledger_state_machine.sql`: accounts, transactions, state history, the transition-rule table, append-only and balanced-legs triggers, `webhook_inbox`, `reconciliation_items`. It converts existing wallets in place: an opening-balance transaction per wallet, one balanced transaction per legacy entry, and open-bet stakes and in-flight withdrawals re-classed into held. `test/ledgerMigration.postgres.test.js` proves this on old-shape data.
- `server/ledger/`: the only code allowed to change money (`ledgerService.js`), the state graph (`transitions.js`), accounts, invariants and rebuild (`invariants.js`), and the start-up self-check (`selfCheck.js`).
- `server/postgresStore.js`: deposits, withdrawals, bets, settlements, cash-outs, synthetic top-ups, signup funding and the simulation purge all go through the ledger. Payment intents link to their transaction (`transaction_id`).
- `server/index.js`: signed webhooks are recorded once in `webhook_inbox` (an identical redelivery no longer calls Chapa again); refunds and reversals open reconciliation items instead of logging; amount, currency and mode mismatches open items and still answer 409.
- Tests: `test/ledger.postgres.test.js` (14), `test/ledgerMigration.postgres.test.js` (1), `test/ledgerGuards.test.js` (5, no database).

**Where the build differs from the brief**

- **System accounts are not sequenced or locked.** Only the two user accounts carry `seq` and a cached balance; `house` and `provider_clearing` balances are derived by `SUM`. Locking a single `house` row would have serialised every settlement in the system.
- **Lock order is wallet → transaction row**, not transaction → wallet. Inserting a row that references the wallet takes a shared key lock on it, and upgrading that to `FOR UPDATE` later deadlocked 49 of 50 parallel bets in the first version (46 s, 2 succeeded). Taking the wallet lock first fixed it (100 ms, exactly 10 succeed).
- **Held-bucket and counterparty legs are internal.** The user's statement (`GET /api/wallet/ledger`) still lists only movements of spendable money, with the same fields as before, and hides the internal `opening_balance` entry.
- **The JSON development store has no double-entry ledger.** It tracks `heldMinor`, reconciliation items and webhook dedupe, and answers the same methods, but `verifyLedger` there only compares balances with its entries. It is for tests and offline work.
- **A failed payment is never credited by a late "success".** Previously the JSON and PostgreSQL stores credited it; now it opens a `manual_review` item.
- A detail of the first migration draft, caught by `verifyLedger` on the legacy test data: backfilled held-bucket entries had no `balance_after`. Fixed in the migration.

**Added after the first build (2026-10-17)**

- **Withdrawals pause while a payment is under review.** If a user has any open reconciliation item, new withdrawals return 409 (`code: reconciliation_open`) before a payment record is created, and the ledger refuses the reservation itself (so the check also holds when a request races a reversal). Deposits and bets are not affected. `GET /api/wallet` now includes `withdrawalsBlocked` and `openReconciliationItems`.
- **Operator endpoints:** `GET /api/operator/reconciliation?status=open|resolved|dismissed` and `POST /api/operator/reconciliation/:id/resolve` with `{ resolution: "resolved" | "dismissed", note }`. Only user ids listed in `ROVVA_OPERATOR_IDS` (comma-separated, empty by default) may call them; a note is required; resolving twice is harmless; each resolution writes an audit event.
- Resolving an item **only closes it and lifts the pause**. It does not move money. If an operator decides a parked payment really did succeed or fail, that needs a separate, audited posting, which is not built (see follow-up 3).
- Tests: `test/reconciliation.test.js` (JSON store, through the HTTP handler) and `test/reconciliation.postgres.test.js` (including a reversal racing a withdrawal reservation).

**Known gaps and follow-ups**

1. ~~Blocking withdrawals while a reconciliation item is open~~ (done, see above).
2. Fees (decision 4).
3. An audited operator posting that settles a parked payment (credit a deposit, release or consume a held withdrawal) when the decision is "it really succeeded / failed". Today an operator can only close the item.
4. Per-transaction state in the wallet history UI (2G).
5. The migration has run against test data only. Docker was not running during the build, so it has **not** been run on the real development database; `scripts/dev-all.mjs` will apply it automatically on the next start. Back up `rovva_dev` first if its data matters.
6. Production start-up refuses to run if the fake-funding account ever funded anything. Migration 001 seeds a demo wallet, so a production database must be created without development seed data (Phase 8 checklist).
7. Two PostgreSQL tests have failed once each in repeated full runs and passed on rerun: the squad-post cursor assertion in `matchChat.postgres.test.js`, and "simultaneous first quotes" in `concurrency.postgres.test.js` (it relies on a match no earlier test quoted, so a reused scratch database can trip it). Neither involves money. Use a fresh scratch database for a clean run.

**How to run the PostgreSQL tests**

```
createdb rovva_test                      # any scratch database, never rovva_dev
ROVVA_TEST_DATABASE_URL=postgres://<user>@127.0.0.1:<port>/rovva_test npm run test:postgres
ROVVA_TEST_DATABASE_URL=... node --test --test-concurrency=1     # whole suite, nothing skipped
```

## 1. Why this phase exists

Today's money handling works for a prototype but cannot be audited or reconciled. Read from the code (2026-10-16):

| # | Current behaviour | Where | Problem for real money |
|---|-------------------|-------|------------------------|
| 1 | One mutable balance per user: `wallets.balance_minor`, `CHECK >= 0` | `db/schema.sql:76` | No separate held / pending amounts; balance can be changed by any code that updates the row |
| 2 | Ledger rows record `balance_after_minor` and free-text `type` | `schema.sql:102` | No per-wallet sequence, no link to the payment or bet that caused it, no idempotency key, no immutability, no way to prove the balance is the sum of the entries |
| 3 | Balance mutation is copy-pasted inline in at least 5 places: `completeChapaIntent`, `reserveChapaWithdrawal`, `acceptBetTransaction`, `settleBetTransaction`, the synthetic top-up (~`postgresStore.js:407`) | `server/postgresStore.js` | Every new feature (void, correction, fee, refund) means a sixth copy and a new chance of a double-credit |
| 4 | A withdrawal reserve immediately debits the balance and flips `funds_reserved` on the intent | `reserveChapaWithdrawal` | "Held" funds exist only as a boolean on a payment row; the user cannot see or reason about them, and a bet stake has no equivalent |
| 5 | Intent states are `initializing / pending / success / failed` | `db/migrations/012_chapa_test_payments.sql` | No `cancelled`, `expired`, `reversed`, `refunded`, `reconciliation_required`; no transition history; no rule stopping `failed → success` |
| 6 | Refund / reversal webhooks only `console.error('[chapa-review] …')` | `server/index.js` (webhook handler) | A reversal is detected and then forgotten; nothing durable, nothing an operator can work from |
| 7 | New wallets are seeded with 1000 ETB (`100000` minor) on signup | `postgresStore.js:~121`, `~417` | Fine for fake money; must be impossible to reach in production |

What already works and should be kept: row locking with `FOR UPDATE` on the wallet, `pg_advisory_xact_lock` on bet idempotency, per-user idempotency keys, intent ownership read from the stored row.

## 2. Target model

### 2.1 Balances

Each user wallet has two ledger buckets plus derived views:

| Bucket | Meaning | Spendable? |
|--------|---------|-----------|
| `available` | Money the user can bet or withdraw now | yes |
| `held` | Money committed to something unfinished: open-bet stakes and withdrawals in flight | no |
| pending-in (derived) | Deposits initialised but not yet verified. **Not a balance**; shown from `financial_transactions` where `kind='deposit'` and state is `pending` | no |

Wallet API returns `{ availableMinor, heldMinor, pendingInMinor, pendingOutMinor, currency, ledgerSeq }`. Keep the existing `balance` field for one release as an alias for `availableMinor`, then remove it.

### 2.2 Double-entry, kept simple

Every money movement is one `financial_transaction` that posts two or more signed **legs** into `ledger_entries`; the legs of a transaction **must sum to zero**. This is what makes reconciliation possible: Rovva's records can be compared leg-for-leg against Chapa's.

Accounts (`ledger_accounts`):

| Account | Owner | Can go negative? |
|---------|-------|------------------|
| `user_available` | one per wallet | no |
| `user_held` | one per wallet | no |
| `system_provider_clearing` | Chapa (one per provider) | yes (it mirrors money in transit) |
| `system_house` | the book (stakes won/lost, payouts) | yes |
| `system_fake_funding` | dev/test only: source of the 1000 ETB seed and top-ups | yes; **must not exist in production** |

Example postings (amounts in minor units, e.g. 5,000 = ETB 50.00):

| Event | Legs |
|-------|------|
| Deposit verified | `provider_clearing −5000`, `user_available +5000` |
| Bet accepted (stake 1,000) | `user_available −1000`, `user_held +1000` |
| Bet won, return 2,500 | `user_held −1000`, `house +1000`, `house −2500`, `user_available +2500` |
| Bet lost | `user_held −1000`, `house +1000` |
| Bet void / cancelled | `user_held −1000`, `user_available +1000` |
| Cash-out for 1,400 | `user_held −1000`, `house +1000`, `house −1400`, `user_available +1400` |
| Withdrawal requested (3,000) | `user_available −3000`, `user_held +3000` |
| Withdrawal paid out | `user_held −3000`, `provider_clearing +3000` |
| Withdrawal failed / reversed | `user_held −3000`, `user_available +3000` |
| Dev seed (fake money only) | `fake_funding −100000`, `user_available +100000` |

Rules that make this safe:

- `ledger_entries` is **append-only**. A trigger rejects `UPDATE` and `DELETE`. Mistakes are fixed by a *correcting transaction* whose entries point at the original via `reverses_transaction_id`.
- Every entry has `seq`, a per-account monotonically increasing integer, with `UNIQUE (account_id, seq)`. It gives a total order per wallet and makes a replayed or lost write detectable.
- `wallets.balance_minor` (available) and a new `wallets.held_minor` stay as a **cache**, updated in the same database transaction as the entries, and re-derivable from them. The rebuild check in §6 proves they match.
- A deferred constraint trigger verifies each transaction's legs sum to zero at commit.

### 2.3 Tables

New in migration `013_ledger_state_machine.sql` (next free number after `012`):

```
ledger_accounts        id, kind, wallet_id NULL, user_id NULL, provider NULL, currency, created_at
financial_transactions id, user_id NULL, wallet_id NULL, kind, state,
                       amount_minor, currency,
                       idempotency_key, provider, provider_ref,
                       bet_id NULL, intent_id NULL,
                       reverses_transaction_id NULL,
                       created_at, updated_at, state_changed_at
                       UNIQUE (user_id, kind, idempotency_key)
                       UNIQUE (provider, provider_ref) WHERE provider_ref IS NOT NULL
financial_transaction_events   id, transaction_id, from_state, to_state,
                       reason, actor ('user'|'system'|'provider'|'operator'),
                       provider_event_hash NULL, created_at       -- append-only
financial_transition_rules     kind, from_state, to_state          -- the allowed graph, as data
ledger_entries         (existing table, extended) + transaction_id, account_id, seq,
                       direction CHECK (amount_minor <> 0), reverses_entry_id NULL
reconciliation_items   id, transaction_id NULL, provider, provider_ref NULL, kind, status,
                       detail JSONB (no PII, no secrets), opened_at, resolved_at NULL, resolved_by NULL
webhook_inbox          id, provider, event_hash UNIQUE, signature_valid, received_at,
                       processed_at NULL, result, transaction_id NULL     -- also needed by Phase 5
```

`chapa_payment_intents` stays as the provider-facing record (checkout URL, provider payload). Each intent gets a `transaction_id` so the money record and the provider record are one-to-one. Do **not** duplicate state in both places: the intent's `status` becomes a read-only mirror of the transaction state, set only by the ledger service.

### 2.4 State machine

States: `created`, `pending`, `submitted`, `held`, `succeeded`, `failed`, `cancelled`, `expired`, `reversed`, `refunded`, `reconciliation_required`.

Allowed transitions by `kind` (this is the content of `financial_transition_rules`; anything not listed is rejected):

| Kind | Transitions |
|------|-------------|
| `deposit` | `created → pending`; `pending → succeeded \| failed \| cancelled \| expired`; `succeeded → reversed \| refunded`; any non-terminal → `reconciliation_required`; `reconciliation_required → succeeded \| failed` (operator only) |
| `withdrawal` | `created → held` (funds reserved); `held → submitted`; `submitted → succeeded \| failed`; `held → failed \| cancelled` (before submission); `succeeded → reversed`; any non-terminal → `reconciliation_required` |
| `bet_stake` | `created → held`; `held → succeeded` (settled) `\| cancelled` (void / rejected) |
| `bet_settlement` | `created → succeeded`; `succeeded → reversed` (result correction) |
| `cash_out` | `created → succeeded` |
| `fee`, `adjustment` | `created → succeeded`; `adjustment` requires `actor='operator'` plus a second approver (Phase 6) |
| `dev_funding` | `created → succeeded`; refused when `NODE_ENV=production` |

Terminal states (no outgoing transitions except those listed above): `failed`, `cancelled`, `expired`, `refunded`, `reversed`.

Enforcement in two layers: the service checks the rule table before every transition, and a trigger on `financial_transactions` rejects any state update that has no matching rule row. A bug in the service therefore cannot create an impossible state.

## 3. Code structure and naming

A single module is the only code allowed to change money:

```
server/ledger/
  ledgerService.js     post(client, spec), transition(client, txId, toState, ctx), openHold, releaseHold
  transitions.js       rule table mirrored in code, TX_KIND, TX_STATE constants
  accounts.js          getOrCreateUserAccounts(client, walletId), system account lookup
  invariants.js        checkBalanced(txId), checkNoNegative(account), checkAgainstCache(walletId)
  rebuild.js           rebuildWalletFromLedger(walletId) -> { availableMinor, heldMinor, lastSeq }
  errors.js            LedgerError subclasses with statusCode (409 insufficient funds, 409 illegal transition, 422 imbalance)
```

Rules for callers:

- `postgresStore.js` and routes **never** `UPDATE wallets`. They call `ledgerService`. A test greps the source tree for `UPDATE wallets` outside `server/ledger/` and fails if it finds one.
- Lock order is always: wallet row `FOR UPDATE` → transaction row `FOR UPDATE` → bet row. One fixed order prevents deadlocks between a settlement and a withdrawal for the same user.
- A bet, a deposit, and a withdrawal each carry `idempotency_key`; `ledgerService.post` returns the existing transaction when the `(user_id, kind, idempotency_key)` already exists and the request fingerprint matches, and 409 when the key is reused with different content (same rule the bets table already has).
- Name constants `TX_KIND.*` and `TX_STATE.*`; never compare against raw strings elsewhere. This is what makes the sportsbook integration easy to grep for later.

## 4. Sub-phases

| Step | Work | Days | Done when |
|------|------|------|-----------|
| 2A | Decide the open questions in §7. Write migration 013 and the transition rule rows. Update `db/schema.sql` to match | 1–2 | Migration applies to an empty DB and to a migrated 012 DB; `schema.sql` and migrations agree |
| 2B | Build `server/ledger/` with unit tests: balanced posting, hold/release, illegal transition, idempotent replay, immutability trigger | 2–3 | All ledger unit tests pass with no route or store changes |
| 2C | Move Chapa deposits and withdrawals onto the service. Add `webhook_inbox` and the reversal → `reconciliation_required` path (replacing the `console.error`) | 2 | Existing Chapa tests pass unchanged; reversal webhook creates a `reconciliation_items` row |
| 2D | Move bet acceptance, settlement, void, and cash-out onto the service using the hold model | 2–3 | Existing bet / cash-out tests pass; wallet shows `heldMinor` equal to the sum of open stakes |
| 2E | Replace the synthetic top-up and the 1000 ETB signup seed with `dev_funding` transactions from `system_fake_funding` | 1 | Production start-up refuses to create the fake funding account |
| 2F | Rebuild verifier, property tests, concurrency tests; wire the verifier into `npm test` and a start-up self-check | 1–2 | Exit criteria in §6 |
| 2G | Wallet API and UI: show available / held / pending; transaction history shows state | 1–2 | UI shows separate figures; no regression in existing frontend tests |

Total about 10–15 working days, in line with the readiness plan's 5–10 day estimate once 2G and the webhook inbox are counted.

## 5. Data migration

All current money is fake and the database can be rebuilt. Recommended approach:

- **Dev databases:** apply migration 013, then run a one-off script `server/ledger/backfillDev.js` that creates accounts for existing wallets, assigns `seq` to existing `ledger_entries` by `created_at`, and posts one `dev_funding` opening entry per wallet so the rebuild check passes. Older rows without a transaction get a synthetic `legacy` transaction.
- **If the script is more trouble than it is worth,** wipe the dev database. Nothing real is lost, and that is cheaper than a clever backfill.
- **Production:** there is no production money yet, so there is no backfill. Do not carry the legacy path into production code; delete `backfillDev.js` before Phase 8.

## 6. Tests and exit criteria

Write these first; they define done.

**Invariants (property-based, many random operation sequences):**

1. Every committed transaction's legs sum to zero.
2. `available + held` for a wallet equals the sum of its ledger entries, and `rebuildWalletFromLedger` matches the cached columns exactly.
3. No user account is ever negative.
4. A state never moves along an edge that is not in `financial_transition_rules`.
5. Replaying any provider callback, webhook, retry, or payout response any number of times leaves balances unchanged.

**Concurrency (PostgreSQL, real transactions):**

- 50 parallel bets from one wallet that can afford only 10: exactly 10 succeed, the rest get 409, no negative balance.
- Settlement of a bet while the same user requests a withdrawal: both complete, no deadlock, totals correct.
- Same idempotency key sent 20 times in parallel: one transaction.
- Two different users with the same idempotency key: two independent transactions.

**Failure cases (extends the readiness plan's Chapa matrix):**

- Process killed between `INSERT ledger_entries` and `COMMIT`: after restart the wallet shows no partial entry.
- Deposit reversal arrives after the user has bet the money: transaction moves to `reconciliation_required`, an item is opened, nothing is silently debited below zero.
- Webhook with a bad signature never creates a transaction or an inbox row marked valid.
- Amount or currency mismatch moves a transaction to `reconciliation_required` instead of crediting.

**Guards:**

- The immutability trigger rejects `UPDATE` / `DELETE` on `ledger_entries` and `financial_transaction_events`.
- A source-tree test fails on any `UPDATE wallets` outside `server/ledger/`.
- Production start-up fails if a `system_fake_funding` account exists.

**Exit criteria:** all of the above pass against PostgreSQL; a full rebuild of every wallet from the ledger matches the stored balances to the minor unit; every existing backend and frontend test still passes; the wallet endpoint returns separate available / held / pending figures.

## 7. Decisions needed before 2A

1. **Deposit reversed after the money was spent.** Options: (a) allow `available` to go negative and flag the account, (b) debit only what is available and open a reconciliation item for the shortfall, (c) block withdrawals until resolved. Recommended: (b), plus block withdrawals while an item is open. Needs Chapa's actual reversal semantics (readiness plan, Phase 5 written confirmation).
2. **Is a pending withdrawal shown as held?** Recommended yes: it is the same money, not spendable, visible to the user.
3. **Single currency.** Recommended: ETB only for now, with `currency` on every row so it is not a rewrite later.
4. **Fees.** Does Rovva or the user bear Chapa's fee? Changes the legs of a deposit and a withdrawal; decide before 2C.
5. **Settlement posting.** Recommended: lose posts only the stake to the house; win posts stake plus profit. Confirm that matches how the bookmaker provider reports results, since that provider is unconfirmed.

## 8. Out of scope for Phase 2

KYC and limits (Phase 6), the full reconciliation worker and operator UI (Phase 5/6; here we only create the tables and open items), multi-currency, accumulator bets, real settlement authority (Phase 4), and Row-Level Security.

## 9. Suggested split between two AIs

Same pattern as Phase 1, split by files so they cannot collide:

| Spec and tests (no production code) | Implementation |
|---|---|
| `test/ledger*.test.js` invariant, property, and concurrency tests; `test/ledgerGuards.test.js` source-tree and trigger tests | `db/migrations/013_ledger_state_machine.sql`, `server/ledger/*`, edits to `postgresStore.js` / `store.js` / `index.js` |
| Rebuild verifier script and CI wiring | Frontend wallet / history UI changes |
| Decision log for §7 | Refactor of the five inline mutation sites |

The in-memory development store (`server/store.js`) has to follow the same ledger rules or the two stores will drift. `test/storeParity.test.js` already exists for this; extend it rather than letting the JSON store keep its own balance logic.
