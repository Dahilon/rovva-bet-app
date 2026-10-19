# LAUNCH-1 bet lifecycle: route map, coverage and gap register

Date: 18 October 2026. Task **1.1.1–1.1.4 complete**: source trace, mode classification, test inventory and prioritized gap/owner register. Subsequent update: task 1.2's [contract specification](../LAUNCH1_BET_CONTRACTS_V1.md) is complete as design/owner handoff, not implementation. Phase 1 is still in progress; financial acceptance is not signed off. Next: **1.3, quote freshness and explicit customer consent**. The test evidence below remains the task 1.1 baseline; no new application tests were run for the documentation-only task 1.2.

Plan: [Phase 1 execution specification](../LAUNCH1_BET_LIFECYCLE_EXECUTION_PLAN.md). Parent: [numbered delivery specification](../ROVVA_NUMBERED_DELIVERY_SPECIFICATION.md).

## Evidence boundary

This report reflects code inspection and the 41 targeted checks recorded below. Both repositories had uncommitted changes when inspected; there is no new commit or clean-tree release claim. Application code, database records, protected-owner files and service configuration were not changed during task 1.1. No PostgreSQL database was connected for this task. Earlier PostgreSQL/payment results in the execution log remain dated separate evidence.

Repository base revisions: frontend `a0818e4`, backend `be9faff`, each with the pre-existing dirty worktree and untracked simulator/planning files. These hashes identify the base commits, not an immutable snapshot of all tested worktree content. Markdown link and whitespace checks also passed for this report/update.

Code line references are navigation hints for the inspected worktree and can shift after edits. The file/function names are the durable references.

## 1.1.1 Route-to-ledger map

| Stage | Entry and source | Authority, persistence and output |
|---|---|---|
| Customer account | `server/security/routePolicy.js`; `resolveRequestPrincipal()` in `server/security/requestPrincipal.js`; principal resolution in `server/index.js` | Account routes require a verified principal or explicitly enabled local synthetic identity. Stores require user IDs. Authenticated/development user setup can create the fake-funded wallet; opening funds must not be counted as a deposit. |
| Shared immediate placement entry | `RovvaBetApp/src/main.js:4338`, `placeCurrentBet()`; phone and desktop `data-review-bet` controls reach it | Client maintains selected terms, stake and `betIdempotencyKey`; calls quote then placement. Error catch currently clears the key. The current review action calls placement directly rather than opening a review modal. This is client state, not proof of backend rejection. |
| Additional confirmation handler | `src/main.js:4815`, `data-confirm-bet` handler | A second submission implementation also requests a quote and submits the operation key. Its catch does not clear the key. Its present user-facing reachability needs checking in 1.3; do not assume the two handlers represent two deliberately supported flows. |
| Selection/stake persistence | `src/main.js:406`, `persistTicket()` | Saves selection and stake to localStorage; does not save the pending operation identity or original complete submitted payload. Account-specific recovery must be defined in 1.2/1.4. |
| Quote request | `src/main.js:1002`, `requestBetQuote()` → `src/api/client.js`, `createQuote()` → `POST /api/quotes`, `server/index.js:517` | Provider supplies a quote. Handler loads the event, persists quote/market/selection through `store.addQuote()` and writes quote audit. The helper can update the displayed selection to a fresh price and continue. |
| Request normalization | `POST /api/bets`, `server/index.js:529`; `canonicalBetRequest()`, `betRequestFingerprint()` and `duplicateMatchesRequest()` | Key comes from header/body and must agree. Snapshot includes event/outcome/quote/market/selection, minor-unit stake and displayed terms. Changing quote ID changes the fingerprint. Existing accepted keys are checked before expiry/new validation. |
| Quote validation | Stored `store.quote()` plus `provider.getEvent()` and `validateBetQuote()` | Verifies stored quote identity, expiry outside replay, displayed label/odds and current provider availability. Actual provider validation depends on the configured mode. This occurs before the bet database transaction. |
| Local bet construction | `src/application/placeBet.js`; `src/domain/bets.js` | Builds accepted local demo terms and a proposed stake ledger entry. The route deliberately avoids calling provider `placeBet()` to create a second/provider-side wager. No real BetConstruct ticket exists in this mode. |
| Acceptance commit | `server/postgresStore.js:344`, `acceptBetTransaction()` | `BEGIN`; user/key advisory lock; durable duplicate/fingerprint check; insert ticket; `postImmediate(... HELD)`; audit; `COMMIT`. Failure rolls back these changes together. Returned ticket ID plus available balance describe committed local acceptance. |
| Actual money mutation | `server/ledger/ledgerService.js`, `openTransaction()`, `transition()`, `postImmediate()`, `postLegs()` | Ledger primitives lock/update accounts, post balanced available → held legs and maintain sequence/balance state. Database constraints reinforce invariants. The UI must not treat its proposed balance calculation as the financial commit. |
| Placement response | `server/index.js:570` onward; `publicBet()` | New ticket returns 201; accepted duplicate returns 200 with duplicate metadata and a current wallet read. `publicBet()` exposes the operation key but strips the internal fingerprint. No dedicated declined/unknown operation lookup was identified in this route set. |
| Result authority | `POST /api/bets/:id/settle`, `server/index.js:609` | Loads the bet under caller owner scope, then requires an operator outside replay. Replay validates against its fixture. A general provider/staff cross-owner result-ingestion contract is not implemented by this owner-scoped manual route. |
| Settlement calculation | `src/application/settleBet.js`; `src/domain/settlements.js`, `settleBet()` | Computes the supported final credit and constructs a result. Domain prevents ordinary repeat settlement. Full win uses accepted potential return; loss pays zero; void/cancel returns stake. |
| PostgreSQL settlement commit | `server/postgresStore.js:380`, `settleBetTransaction()` | Locks bet row, checks no prior original settlement, updates ticket/inserts settlement; transitions the held stake to house; posts any return through the ledger; audits and commits. Zero-credit losses still need an explicit ticket/result record. |
| PostgreSQL correction boundary | Same method; `correctSettlement()` in domain | Method rejects once an original settlement row exists, before correction-specific leg logic. The domain helper alone does not establish a usable durable correction workflow. No dedicated authenticated/versioned correction route was identified. |
| Replay correction | `server/historicalReplay.js:259`, replay action `correct` | Directly updates JSON backing wallet/settlements/ledger and checkpoints. This path must not count as a PostgreSQL correction test. |
| Customer reads | `GET /api/bets`, `GET /api/bets/:id`, `GET /api/wallet`, `GET /api/wallet/ledger` | Reads are principal-scoped. Wallet distinguishes available/held/pending; user ledger shows available-account movements, not every internal leg. `GET /api/bets` exposes accepted operation keys for potential recovery, but does not represent declined/unknown intents. |
| Account refresh/display | `src/main.js:513`, `mapBackendBet()`; `loadBackendAccount()`; `refreshPositions()` | Re-fetches bets, wallet and user ledger. Maps backend ticket states to UI states. Financial history must keep source state and posted effect distinct. A locally cached display is not settlement authority. |

The monetary trace for a simple accepted bet is:

```text
POST /api/quotes -> provider quote -> persisted quote
POST /api/bets -> validate -> construct proposed ticket
    -> acceptBetTransaction [ticket + available debit + held credit + audit]
    -> committed response
trusted controlled result -> settleBetApplication
    -> settleBetTransaction [result + held release + optional return + audit]
    -> scoped wallet/bet/history reads
```

Settlement replay/correction and quote generation must remain labelled by their actual store/mode. No browser score or graph can establish a real result.

### Lock boundaries observed

Acceptance acquires a user/key advisory lock, checks/locks any existing bet, and reaches wallet/account locking through ledger calls. Settlement begins by locking the bet, then reaches wallet/financial-transaction locks. Ledger-level tests exercise their own wallet-first setup. That is not a complete proof that all route-level bet/withdrawal/settlement/correction combinations are deadlock-free. Map the combined order and reproduce H05 before changing protected lock code.

## 1.1.2 Mode and authority inventory

| Mode | Selector / composition | Store and result authority | Acceptance value |
|---|---|---|---|
| Local PostgreSQL, simulated sports display | Default store; `createDefaultSportsbookProvider()` builds mock fallback/simulated wrapper | PostgreSQL ledger; local route acceptance; privileged controlled result | Correct target for internal financial acceptance, using isolated fixtures/identities |
| Optional external odds display | `ROVVA_ODDS_MODE=external` plus configured upstream key | Odds provider supplies market display/validation; route still commits a local demo ticket | Does not prove supplier execution/settlement; disabled for deterministic phase tests |
| Historical replay | Explicit replay, or `ROVVA_DATA_MODE=historical` without an injected provider/store | Replay's JSON backing and imported/controlled result | Useful quote/UI scenarios; not double-entry PostgreSQL proof |
| JSON development store | `ROVVA_DB_MODE=json` or injected `createDevelopmentStore()` | JSON/in-memory balance/held and domain records | Fast handler logic checks; classify separately from real database transactions |
| Internal payment simulator | Explicit payment simulator/test launcher | Existing PostgreSQL ledger and synthetic payment outcome | Helps payment/bet contention fixtures; separate from sportsbook/result authority |
| Synthetic crowd runner | `ROVVA_SIMULATION=1` starts simulation alongside server | Depends on configured store; generates independent synthetic activity | Disable during isolated lifecycle acceptance; not a substitute for controlled account assertions |
| Future BetConstruct | No current production integration identified | Contract/sandbox must define wallet, acceptance and result authority | Deferred vendor-specific gate; do not invent ticket IDs, callbacks or retry semantics |

## 1.1.3 Existing test coverage and targeted results

Command run from `rovva-bet-backend`, without loading backend `.env`:

```sh
node --test --test-concurrency=1 test/betIdempotency.test.js test/historicalReplay.test.js test/simulatedSportsbookProvider.test.js test/accountPrivacy.test.js test/identityBoundary.test.js test/cashOut.test.js
```

Result: **41 tests, 41 passed, 0 failed, 0 skipped**, approximately 0.82 seconds. Expected mocked feed-error logs appeared during outage/auth-error scenarios; they did not represent actual upstream requests or test failures.

| Test file | Checked tests | Actual level / limits |
|---|---:|---|
| `betIdempotency.test.js` | 5 pass | In-process handler with JSON store/mock sports provider. Its PostgreSQL audit serialization test uses a stub query implementation, not a real database. |
| `historicalReplay.test.js` | 10 pass | Controlled archive and JSON replay; handler invoked through fake request/response objects. Restart means replay object/checkpoint reconstruction, not killing a server process. |
| `simulatedSportsbookProvider.test.js` | 10 pass | Provider logic with injected upstream fixtures and development-store state. Cache/quote/market recovery evidence, not full financial persistence. |
| `accountPrivacy.test.js` | 3 pass | In-process handler with recording/stub stores; not a PostgreSQL/socket isolation run. |
| `identityBoundary.test.js` | 9 pass | Existing principal/route/store boundary checks. Owner-restricted file was read/run, not edited. |
| `cashOut.test.js` | 4 pass | Domain and JSON handler cash-out checks, including price-change rejection. Optional feature evidence, not provider certification. |

Additional tests read, not executed in this task:

- `concurrency.postgres.test.js`: three actual-PostgreSQL in-process route tests for first quotes, same-key placement contention and overspend prevention. No real TCP server/process restart in this file.
- `ledger.postgres.test.js`: fourteen PostgreSQL primitive/invariant checks, including held stake/win, repeated transitions, concurrent stakes, settlement/withdrawal and random sequences. Handwritten ledger composition differs from the full production route/store path.
- No dedicated PostgreSQL route-to-correction plus process-crash recovery suite was identified in the inspected inventory. Existing account tests and earlier full-suite reports must not be cited as evidence of such a suite.

### Scenario-to-evidence matrix

All 39 complete acceptance cases remain **not run as full PostgreSQL scenarios under this Phase 1 report**. The table records related existing evidence and the missing composition; a related pass is not a full-case pass.

| Case IDs | Related existing coverage | Remaining required evidence |
|---|---|---|
| Q01 | JSON quote/placement and replay handler pass; PostgreSQL placement definitions present | Controlled PostgreSQL ticket-term and ledger assertions |
| Q02 | Replay quote-expiry check passes | Exact clock boundary in PostgreSQL route path |
| Q03 | Replay displayed selection/price mismatch passes | Same validation plus account/DB no-movement assertions |
| Q04 | Price-change recovery logic inspected | User-consent behavior under repeated price changes, both UI submission paths |
| Q05 | Provider cache/replay object reconstruction checks pass | Real process restart with stored unaccepted quote and accepted attempt |
| Q06 | Changed-stake key conflict check passes | Precision/limits, canonical market/line/period and corrupted-input matrix |
| I01 | Accepted identical request JSON replay passes | Same result on PostgreSQL after expiry/status changes |
| I02 | PostgreSQL same-key race test definition present | Execute isolated DB route race with posting/verifier evidence |
| I03 | JSON changed-stake conflict passes | Changed quote/selection/terms, concurrent conflict and DB evidence |
| I04 | No complete lost-response test identified | Actual commit followed by dropped response and safe retry |
| I05 | Principal isolation tests pass; client attempt persistence inspected | Reload/account switch with pending original attempt |
| I06 | Insufficient-funds rejection test passes | Original decline identity replay after funding/market change |
| H01 | PostgreSQL held-stake primitive test definition present | Actual route ticket/audit/legs atomicity |
| H02 | JSON insufficient-funds rejection passes | Injected PostgreSQL failure/rollback and no orphan records |
| H03 | PostgreSQL overspend route test definition present | Fresh isolated execution and rebuild/holds assertions |
| H04 | Ledger-level concurrency coverage definition present | Actual bet route and payout reservation contest |
| H05 | Ledger-level settlement/withdrawal test definition present | Full store/route lock order and correction contention |
| S01 | Replay win passes; PostgreSQL primitive win definition present | Full trusted-result route/store win and public history |
| S02 | Replay loss passes | PostgreSQL zero-credit settlement and customer outcome |
| S03 | Replay cancellation/refund passes | PostgreSQL void/cancel rule and once-only return |
| S04 | Current repeat-settlement rejection inspected | Stable event identity, safe duplicate and conflicting payload outcome |
| C01 | JSON replay win-to-loss correction passes | Durable PostgreSQL correction, delta -250 ETB with sufficient funds |
| C02 | Domain correction helper exists | Durable loss-to-win +250 ETB path |
| C03 | JSON replay duplicate correction passes | Versioned PostgreSQL duplicate/stale correction protection |
| C04 | No durable same-version payload contract identified | Conflict/review record with no unauthorized movement |
| C05 | Domain `corrected` is terminal; replay has separate handling | Multiple approved corrections with durable ordered outcomes |
| C06 | Replay rejects insufficient correction balance | Durable unapplied obligation/review and restart evidence |
| M01 | Provider/replay unavailable-market checks pass | Suspension/removal between display, validation and commit in route path |
| M02 | Provider outage/stale/cache recovery checks pass | PostgreSQL-backed local UI/route availability policy |
| M03 | Replay snapshot/observation checks pass | Versioned result events and old snapshot recovery |
| M04 | Replay full-time and unavailable result behavior covered | Explicit incomplete-archive fixture and full DB settlement distinction |
| R01 | Transaction code inspected | Actual child-process stop before commit; no ticket/hold remains |
| R02 | Accepted duplicate logic covered in JSON | Actual post-commit response loss/restart and original attempt lookup |
| R03 | Replay/provider objects can restore test state | Actual server restart with PostgreSQL accepted stake/history |
| R04 | Atomic PostgreSQL settlement path inspected | Process stop around real settlement commit and response |
| R05 | No durable correction-review path established | Pending review/obligation survives actual process restart |
| A01 | Anonymous/wrong-principal boundary tests pass | Account operation/ticket/ledger reads on real DB/socket path |
| A02 | Two-user JSON boundary checks pass; ledger same-key primitive test exists | Complete bet-route key isolation across two PostgreSQL users |
| A03 | Operator check and owner-scoped settle route inspected | Unauthorized actor and future trusted stored-owner result tests |

## 1.1.4 Prioritized gap register and owners

Priority is triage for investigation, not a claim of demonstrated loss. P1 means resolve/prove before internal lifecycle signoff; P2 means a required contract/boundary check before the relevant acceptance cases can pass. No P0 unauthorized financial movement was observed in this task; this is not evidence that none exists.

| ID / priority | Evidence / likely gap | Focused reproduction or decision | Owner / next task |
|---|---|---|---|
| GAP-01 / P1 | Shared immediate handler (including phone) clears the attempt key after any thrown error; pending identity is not saved by `persistTicket()` | Commit a bet, suppress response, retry/refresh and compare accepted operation IDs and stake counts | Frontend + route integration; 1.2 contract then 1.4 reproduction/fix |
| GAP-02 / P1 | Accepted fingerprint contains quote ID; placement paths request fresh quotes for submissions | Accept quote A, lose response, retry same intent using quote B. Verify original attempt recovery precedes any new quote submission | Route/frontend; recovery fields/API may need backend owner; 1.2/1.4 |
| GAP-03 / P1 | PostgreSQL store rejects any later settlement once original result exists; replay has separate JSON correction mutation | Settle an actual PostgreSQL ticket, then submit intended correction and retain error/no-change evidence | Protected store/ledger/migration owner; contract request in 1.2, reproduction/implementation 1.7 |
| GAP-04 / P1 | Customer helper can continue after refreshing a changed price; explicit consent policy not established here | Move odds adversely between display and confirmation and observe exact submitted/accepted terms | Frontend/product consent decision; 1.3 |
| GAP-05 / P1 | Ordinary duplicates are rejected; durable result event/version/parent fields and trusted cross-owner ingress are not established | Define identical event replay, conflict, newer version and stored-owner actor behavior; test customer denial | Backend integration + protected owner; 1.2, 1.6–1.7 |
| GAP-06 / P1 | Existing restart evidence is JSON/provider-object reconstruction | Dedicated socket/server kill-before/after-commit harness and PostgreSQL state reads | Unowned lifecycle tests/harness; 1.9 |
| GAP-07 / P2 | Rejected attempts are audited but not represented by an accepted ticket | Decide stable declined-operation replay versus deliberate new intent; determine if existing reads suffice or operation records are required | Contract design + protected owner; 1.2/1.4 |
| GAP-08 / P2 | Stake normalization rounds; accepted rule/source/version/precision contract incomplete | Specify bounds, two-decimal validation/compatibility and payout rounding golden cases | Domain/finance with schema owner where needed; 1.2/1.6 |
| GAP-09 / P2 | Quote provider registry is in memory; validation happens before commit | Restart with unaccepted quote; suspend during validation/commit window; distinguish safe rejection from lost accepted operation | Provider/route + concurrency review; 1.3/1.8/1.9 |
| GAP-10 / P2 | Primitive lock tests do not establish every application lock order | Trace bet-row → wallet → financial transaction paths; run actual settlement/payout/correction races | Protected owner review and unowned route harness; 1.5 |

### Ownership and implementation constraints

- Read/run but do not edit: `server/ledger/**`, `server/postgresStore.js`, `server/store.js`, `db/migrations/**`, `test/ledger*.test.js`, `test/identityBoundary.test.js` until explicitly reassigned.
- Preserve concurrent edits to Chapa adapter/tests and existing frontend work. New test-harness/route/frontend fixes must stay within their agreed ownership.
- Do not issue equivalent direct SQL financial mutations from a new module to bypass protected ledger/store ownership.
- If a necessary protected change is unavailable, mark its acceptance case blocked and continue independent work. Do not sign off Phase 1 with required correction/recovery cases unproven.

## Task 1.1 exit and next work

1.1.1 route/store/actor trace: **complete**.

1.1.2 database/provider-mode classification: **complete**.

1.1.3 coverage inventory and targeted non-PostgreSQL baseline: **complete**, 41/41; no new full PostgreSQL acceptance claimed.

1.1.4 prioritized gap/owner register: **complete**.

Next task **1.2** defines precise operation identity and recovery, immutable accepted terms, amount/rounding rules, result actor and versioned correction contract. Its output is an API/example/field decision packet, not premature BetConstruct endpoints or a replacement ledger. After that, reproduce and implement permitted gaps in the specified 1.3–1.9 order.
