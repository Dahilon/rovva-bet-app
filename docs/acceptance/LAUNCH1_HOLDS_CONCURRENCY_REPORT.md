# Task 1.5 PostgreSQL evidence

Date: 19 October 2026. Status: partial execution; NOT signed off. New owned file: `rovva-bet-backend/test/stakeHolds.postgres.test.js`. No protected implementation/migration files edited.

## Follow-up: duplicate race regression now passes

The parallel owner's current backend work now persists tagged preflight rejections under the operation lock and returns the winning terminal decision. A late insufficient-balance refusal therefore returns the original accepted ticket if that acceptance already committed. This turn preserved that implementation rather than rewriting the protected store or duplicating the fix.

Added a deterministic HC03 regression: pause one identical request at its wallet read after it observed no operation and captured the old bet list; let the other request accept; release the delayed request into the now-insufficient balance. Require HTTP 200 duplicate with the identical ticket, available 40 ETB, held 60 ETB, one stake financial transaction, two stake legs, matched obligations, verified ledger and matching rebuild. The original burst test is retained.

Verification against `rovva_task15_20261019_test`: preliminary six-group suite passed; then **three complete seven-group runs passed, 21/21 test executions, zero failed/skipped**, including the deterministic interleaving each time. These are repeat executions, not 21 distinct scenarios. Latest run duration 3.83 seconds. HC03 is no longer reproducing under these tests; the earlier failure evidence below is retained historically.

HC11 still returns generic HTTP 500 after approximately three seconds (last run 3015ms). It passes only bounded-failure/rollback assertions, not improved error semantics or automatic retry behavior. HC12, additional failure boundaries, full lock-order review, frontend terminal-decision handoff and overall 1.4/1.5 signoff remain open. No production application files were edited in this verification turn.

## Environment

Docker available, version 29.8.2. Created separate database `rovva_task15_20261019_test`; left in place for inspection. `rovva_dev` was not accessed or modified. Test setup checks the explicit URL name and `current_database()` before migration. Applied migrations 001–014 from the existing worktree, including the parallel owner's newly present 014; this is not a review/signoff of their work.

Uses real PostgreSQL, actual bet request handler/store, mock quote provider and existing internal payment simulator. Withdrawal calls exercise the simulator service, not the public Chapa routes. No external payment or sportsbook calls. Opening balance is reduced through a completed fake withdrawal, never a direct balance overwrite. Each scenario has fresh UUID accounts. Test connection settings: lock timeout 3000ms, statement timeout 10000ms. Not production SLOs.

## Actual runs

Run command: load backend `.env` without printing it, replace database pathname with `/rovva_task15_20261019_test`, then spawn `node --test --test-concurrency=1 test/stakeHolds.postgres.test.js` with both DATABASE_URL and ROVVA_TASK15_DATABASE_URL set explicitly to that scratch URL.

- Initial suite: 5 test groups passed, zero failed/skipped.
- Expanded suite with transaction/leg counts and bounded lock test: **5 passed, 1 failed, zero skipped**; 3.84 seconds. Failure was HC03 duplicate response consistency, not a reason to relax expectations.

## Case results from expanded run

| Cases | Actual | Available / held ETB | Verification |
|---|---|---|---|
| HC01 two distinct 60 ETB bets against 100 | One accepted | 40 / 60 | Ledger/rebuild/obligation and posting counts pass |
| HC03 12 identical concurrent 60 ETB requests | FAIL: one 201, nine 200, two 422 insufficient balance | Not asserted in failed run because response assertion stopped the group; harness now checks financial invariants before response assertion | Initial run passed; intermittent response race reproduced in expanded run |
| HC02 bet 60 vs withdrawal 60 against 100 | Withdrawal won this run; only one obligation | 40 / 60 | Passed |
| HC04 bet 40 plus withdrawal 60 | Both succeeded | 0 / 100 | Passed |
| HC05–06 pending/timeout withdrawal 60 then bet 60 | Bet not accepted; hold retained | 40 / 60 | Passed |
| HC07 eight concurrent failure resolutions | Hold released once | 100 / 0 | Passed |
| HC08 eight concurrent success resolutions | Hold consumed once | 40 / 0 | Passed |
| HC09 two owners, same key, 60 ETB each | Both independent tickets accepted | Each 40 / 60 | Passed |
| HC10 forced acceptance audit INSERT failure | No accepted ticket, no stake financial transaction/legs | 100 / 0 | Passed |
| HC11 explicit wallet lock held by separate connection | API 500 after 3030ms; no partial acceptance | 100 / 0 | Bounded wait and rollback passed; error/retry semantics need review |
| HC12 withdrawal vs correction | Not run | — | Blocked on authoritative correction implementation |

Verification includes available/held values, ticket counts, stake financial transaction/leg counts, unresolved-obligation sum, `store.verifyLedger().ok` and ledger rebuild agreement. Initial run lacked explicit stake transaction/leg count checks. Concurrent launch alone is not proof of every critical interleaving; HC11 deliberately holds a conflicting database lock. More controlled interleavings, repeat runs and early-posting failures remain necessary.

## Protected-owner bug handoff

Reproduction: on PostgreSQL create a user with 100 ETB available, issue one valid 60 ETB quote, send 12 identical POST /api/bets calls with the same key concurrently. Observe a ticket accepted but some requests return 422 `Insufficient demo balance.` instead of the accepted receipt. The worktree currently prevalidates balance outside the final serialized acceptance boundary; trace the newly added 1.4 operation handling before deciding the fix. This source observation is a suspected cause, not a proven full root-cause analysis. Resolve same-key accepted decisions before any stale preflight rejection can escape, and serialize rejection against acceptance. Preserve the test's all-duplicates-recover requirement.

Second finding: a 3-second wallet lock timeout produces generic HTTP 500. Financial rollback passed; decide a stable recoverable machine code and safe operation-status behavior with task 1.4. Do not automatically retry an uncertain commit or external send.

Full 1.5 signoff still requires the duplicate race fix/retest, more failure injection and lock-order/retry review, repeated controlled concurrency, and HC12 once corrections exist. Browser/process-restart evidence belongs to the separate recovery acceptance work and was not claimed here.
