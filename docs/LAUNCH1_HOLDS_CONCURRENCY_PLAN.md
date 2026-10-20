# Task 1.5: stake holds and concurrent spending

Prepared 19 October 2026. Status: researched implementation/test specification; not executed or signed off. Task 1.4 remains open with the parallel backend owner. Parent: [lifecycle execution plan](LAUNCH1_BET_LIFECYCLE_EXECUTION_PLAN.md).

## Goal and boundary

Prove that simultaneous actions cannot spend the same fake ETB twice, create an accepted ticket without its stake, or strand a hold without an obligation. Reuse PostgreSQL, the existing double-entry ledger, store methods and payment test adapter. Do not build a new ledger, wallet cache, distributed lock service or sportsbook simulator.

Rovva owns accurate account balances, posting identity, reservation lifecycle, recovery and customer display. BetConstruct's future acceptance/result authority and wallet callback model remain contractual inputs. Current local acceptance is atomic and does not need a speculative pre-send sportsbook hold. Chapa and BetConstruct remain final external integrations, not prerequisites for these internal tests.

## Research and implications

1. PostgreSQL's [explicit locking documentation](https://www.postgresql.org/docs/14/explicit-locking.html) explains that row locks last through transaction end and recommends consistent lock acquisition order to avoid deadlocks. Apply this to the entire acceptance/payout/result path, including implicit foreign-key locks—not just the last balance update.
2. PostgreSQL's [transaction isolation documentation](https://www.postgresql.org/docs/14/transaction-iso.html) describes concurrency visibility and transaction failures. A frontend balance check is advisory; the decisive funds check must use serialized database state. Do not assume changing isolation level alone fixes business invariants.
3. PostgreSQL's [LOCK documentation](https://www.postgresql.org/docs/14/sql-lock.html) also stresses consistent object order and strongest-needed lock mode first. Avoid lock upgrades and borrowing another pool connection from inside an already-running transaction.
4. TigerBeetle's [two-phase transfer model](https://docs.tigerbeetle.com/coding/two-phase-transfers/) separates reservation from posting/voiding and preserves balance constraints. Use this as a conceptual comparison only. We are not adopting its database or assuming its automatic expiry semantics apply to uncertain external payouts.

## Current source evidence—not fresh runtime proof

| Area | Existing behavior | What remains to prove |
|---|---|---|
| `server/postgresStore.js`, `acceptBetTransaction()` | Same-key advisory lock; accepted lookup; inserts bet; available-to-held posting; audit insertion within transaction | Atomic rollback at each write boundary, interaction with new 1.4 operation records, and races against withdrawals |
| `server/ledger/ledgerService.js` | Locks wallet; locks user ledger accounts in ID order; rejects negative resulting user balances; writes ledger and wallet projection | Full lock graph across callers, rollback on a late failure, bounded contention and rebuild agreement |
| `server/paymentSimulator.js` | Withdrawal reservation and final release/consumption use existing ledger transitions | Concurrent route composition with bets, terminal replay, pending state and distinct owners |
| `test/concurrency.postgres.test.js` | Existing same-key burst and overspending burst cases, plus quote-creation race | Repeat baseline, expand to mixed operations, deterministic interleavings and obligation reconciliation |

Existing tests were read, not run in this research task. Source inspection is not proof that all routes satisfy these guarantees. Settlement corrections have known unfinished work; correction/withdrawal concurrency stays blocked until the authoritative correction path exists.

## 1.5.1 Atomic acceptance and failure injection

The accepted decision, immutable ticket, financial transaction, available debit, held credit and required audit evidence must commit together. Coordinate with task 1.4 so operation acceptance cannot survive a rolled-back ticket or vice versa.

Add tests in a new task-owned file, provisionally `test/stakeHolds.postgres.test.js`; do not edit the other AI's tests or protected implementation. Use dedicated test connection wrappers for failure injection, never a public fault endpoint. Force failures after ticket insertion, during posting, and at audit persistence. Query after rollback using a separate connection: no accepted ticket, stake posting or hold may remain. A durable rejected decision, if retained by 1.4, must match the actual rollback.

## 1.5.2 Funds and obligation accounting

All calculations use integer minor units. For a 100 ETB opening balance:

| Action | Available | Held | Explanation |
|---|---:|---:|---|
| Start | 100.00 | 0.00 | No obligations |
| Accept 60 ETB bet | 40.00 | 60.00 | Transfer, not destruction of funds |
| Reserve 30 ETB withdrawal | 10.00 | 90.00 | Two separate obligations share held bucket |
| Verified withdrawal failure | 40.00 | 60.00 | Only withdrawal's 30 ETB released |
| Bet void | 100.00 | 0.00 | Remaining 60 ETB returned |

This is a golden scenario, not a newly imposed provider rule. Check transaction identities and postings as well as totals. Two incorrect transactions can cancel numerically and still leave a corrupt history.

At quiescence, user held funds must equal unresolved held obligations by identity: open accepted bet stakes plus held/submitted withdrawals, plus any explicitly supported other hold category. Document included states and prevent overlap/double counting. `pendingOut` may overlap held and must not be subtracted twice. Pending deposits are not spendable.

## 1.5.3 Race matrix

Use separate PostgreSQL connections, unique run/user/key IDs and controlled barriers where needed. Merely launching promises or sleeping does not prove a critical interleaving. Assert the set of valid serial outcomes rather than assuming which request wins.

| ID | Initial state / competing operations | Required result |
|---|---|---|
| HC01 | Available 100; two distinct 60 ETB bets | Exactly one acceptance, available 40, held 60; loser has no ticket/hold |
| HC02 | Available 100; 60 ETB bet versus 60 ETB withdrawal | Exactly one reservation/acceptance, available 40, held 60; no external send for unfunded withdrawal |
| HC03 | Available 100; same 60 ETB bet request repeated 30 times | One ticket and one economic stake transfer; stable accepted response/recovery |
| HC04 | Available 100; distinct 40 ETB bet plus 60 ETB withdrawal | Both succeed, available 0, held 100; obligations attributable separately |
| HC05 | Reserve withdrawal 60; attempt bet 60 against remaining 40 | Bet rejected without stake or ticket |
| HC06 | Withdrawal remains pending/times out; repeat status/retry | Held amount unchanged, no blind release or second payout |
| HC07 | Definitive withdrawal failure delivered twice concurrently | One 60 ETB release, second is duplicate; no excess credit |
| HC08 | Verified withdrawal success delivered twice concurrently | One consumption, no refund; held decreases once |
| HC09 | Two owners use same operation keys concurrently | Independent wallets/decisions; no cross-owner lock or data correctness assumption |
| HC10 | Failure injected after an acceptance write | Entire attempted financial acceptance rolls back |
| HC11 | Lock holder blocks acceptance past configured timeout | Bounded failure/recovery with no partial effect; no infinite retry |
| HC12 | Withdrawal competes with result correction | Valid serialized outcome or parked correction obligation; blocked until task 1.7 correction support exists |

For HC12 do not use JSON replay to claim PostgreSQL correction support. A debit correction shortfall must not be silently dropped or partially applied as though complete.

## 1.5.4 Locking and retry review

Create a lock-order inventory for operation key/record, ticket, financial transaction, wallet, ledger accounts and shared system accounts. Record actual order per call path before proposing changes. Include inserts, uniqueness checks and foreign-key references. Pick one compatible ordering only after tracing the whole graph; do not mechanically move a wallet lock ahead of every other lock.

Set test-local lock/statement timeouts and a bounded overall test deadline; report their chosen values as test settings, not established production SLOs. Capture SQLSTATE, lock wait and retry counts. Deliberately exercise deadlock/serialization failures. If retries are needed, bound them (proposed maximum three total transaction attempts with jitter, subject to measurement), reuse the operation key, and restart only a completely rolled-back database-only unit. Do not retry uniqueness conflicts indiscriminately. An uncertain commit requires operation lookup, not an assumption that rollback happened.

Never put Chapa/BetConstruct HTTP side effects inside an automatic database retry loop. No provider network calls while holding wallet locks. Future external work needs its own durable dispatch/recovery design under the agreed supplier contract.

## 1.5.5 Evidence and signoff

Use a new isolated database ending `_test`; verify both configured URL database and `SELECT current_database()` before migrations or fixtures. Never point this harness at `rovva_dev`, truncate a shared database or reuse another AI's active scratch database. No real payment credentials/calls required.

Every case must record run/case ID, source/worktree state, database name, connection/interleaving setup, expected/actual responses, operation/ticket/transaction references, available/held/pending amounts, financial transaction and posting counts, matched obligations, `verifyLedger()` result and cache-versus-ledger rebuild equality. Count financial transactions separately from double-entry legs. Verify after all operations finish; use a consistent read snapshot if reading while writes continue.

First establish deterministic cases, then repeat contention cases with recorded repetition and concurrency counts. Throughput and latency are measurements, not invented launch targets. A green HTTP response or zero final balance is insufficient. Skipped, blocked and failed cases remain distinct from passed cases.

## Build order and ownership

1. Read the completed 1.4 backend contract when available; inventory lock order and baseline tests now.
2. Add the new task-owned PostgreSQL acceptance/failure-injection harness and independent verification reads.
3. Implement HC01–HC10 using existing routes, stores and the existing internal payout test adapter; identify any provider-adapter checks separately.
4. Add HC11 contention/retry checks, measure waits, and hand precise reproductions to the protected backend owner if fixes are needed.
5. Keep HC12 explicitly blocked until correction support is available; run before overall Phase 1 signoff.
6. Update the acceptance report with actual outputs. No wallet rebuild or production provider connection is justified merely to make a test pass.

Timing depends on PostgreSQL availability and the parallel 1.4 work. Planning and test preparation can proceed now; full signoff cannot honestly be promised until transaction-race tests run. This task has changed documentation only.
