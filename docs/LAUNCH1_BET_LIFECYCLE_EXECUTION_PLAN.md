# Phase 1 work plan: verify and complete Rovva's existing bet lifecycle

**Scope update, 19 October 2026:** [Product scope and supplier boundaries](PRODUCT_SCOPE_AND_SUPPLIER_BOUNDARIES.md) governs new work. The task sequence, selected-supplier wording and next-task marker below are historical; preserve implementation and test evidence separately.

Prepared 18 October 2026. Status: **task 1.1 audit complete; task 1.2 contract specification complete; task 1.3 next**. Application fixes under this plan have not started. See the [route map, coverage and gap report](acceptance/LAUNCH1_BET_LIFECYCLE_REPORT.md) and [version 1 contracts and protected-owner handoff](LAUNCH1_BET_CONTRACTS_V1.md). This is numbered delivery Phase 1 / LAUNCH-1, not the older identity-isolation Phase 1.

Parent: [numbered specification, 1.1–1.10](ROVVA_NUMBERED_DELIVERY_SPECIFICATION.md#1-verify-and-complete-the-existing-bet-lifecycle--launch-1). Strategy: [launch master plan](BETCONSTRUCT_ROVVA_LAUNCH_MASTER_PLAN.md). Prior evidence: [internal execution log](INTERNAL_BUILD_EXECUTION_PLAN.md).

## A. Outcome, boundary and decisions

The outcome is one proven internal lifecycle: select a supported market → quote and consent → accepted ticket plus reserved stake → controlled result → settled/voided/corrected account state → recoverable history. Reuse the existing application, providers and PostgreSQL ledger. Build only missing controls, contracts or corrections that a reproduction justifies.

The controls are being prepared for a future managed BetConstruct integration. BetConstruct will supply the contracted prices, acceptance decisions and authoritative results; Rovva must preserve and reconcile those decisions under the signed wallet model. During this phase, explicitly labelled fixtures substitute for those decisions. No real provider connection or production grading engine is part of this work.

Internally complete means the supported local cases pass through actual account/bet routes and PostgreSQL, with a ledger rebuild and durable records. It does not mean BetConstruct-certified or ready for live money. Unknown supplier acknowledgment/cancellation/wallet semantics remain documented contract questions. No new API calls are invented from another vendor's documentation.

Scope: simple single bets with full win, full loss and full void; corrected versions of those outcomes; authentication, quote, reservation, retry, recovery and financial history behavior. Test amount calculations independently of sport. Start with an explicit small fixture set; do not infer every football, tennis, handicap or totals rule is supported. Existing cash-out is audited for isolation and side effects but remains an optional separate certification scope. Accumulators, partial outcomes, dead heats, bonuses and bet builder remain deferred unless deliberately added to the supported matrix.

Decisions to record before code changes:

1. Rovva's current internal accounting uses available/held and a local house counterparty. Future single-wallet versus transfer-wallet accounting is still awaiting BetConstruct confirmation; only one path may debit the stake.
2. Transport uncertainty and definitive rejection are different states. A new operation key must not be generated merely because a response was lost.
3. A repeated creation/settlement has stable identity and terms. Current wallet/ticket status is obtained separately or explicitly labelled as current alongside a stable receipt.
4. Test fixtures may issue results; normal customers may not. A privileged integration/test actor must load ticket ownership from the stored ticket, not accept a callback-supplied owner.
5. Corrections preserve prior results and use a versioned event identity. A shortage after money was spent opens an explicit reviewed discrepancy; this phase does not approve customer debt collection or silently change the nonnegative-balance policy.
6. Do not change application code, run money scenarios or migrate databases during this planning-only update. Execution starts with 1.1 when work resumes.

## B. Research findings and how they change our plan

Reviewed primary sources on 18 October 2026. These describe particular products; copied timing values, HTTP codes and retention periods would not be BetConstruct requirements.

| Reference | Finding supported by the source | Consequence for Rovva |
|---|---|---|
| [R1: AWS, safe retries](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/) | Client request identity distinguishes a repeat from a new intent, including delayed requests. | Keep the operation key and original payload durable through response loss and refresh; changing stake/quote is a new intent only after the previous one is resolved. |
| [R2: GR8 Tech wallet transaction contract](https://sport-docs.gr8.tech/wallet/seamless-wallet/perform-transaction/overview) | Duplicate handling includes previous declines as well as successful transactions. | Add a case where a declined attempt is retried after the balance changes; define its stable outcome. Do not assume the current accepted-bet table records rejected intents. |
| [R3: GR8 Tech retry/rollback](https://sport-docs.gr8.tech/wallet/seamless-wallet/perform-transaction/rollback-and-retry-logic) | Placement, rollback and settlement have distinct response/retry behavior. | Separate placement rollback from settled-bet correction. Record one retry owner and a definitive/unknown distinction per operation; obtain actual BetConstruct behavior later. |
| [R4: GR8 Tech correction handling](https://sport-docs.gr8.tech/wallet/seamless-wallet/requests-flow/settlement-corrections) | A correction can encounter already-spent funds and create disagreement between sportsbook and wallet. | Test the shortage explicitly and retain the full outstanding correction with an escalation path; silently dropping/clamping it is unacceptable. |
| [R5: Sportradar ticket acceptance](https://docs.sportradar.com/transaction30api/api-description/ticket-acceptance-flow) | A managed trading protocol can include responses, acknowledgements and cancellation steps. | Do not equate a successful HTTP send or an odds-feed update with final ticket acceptance. Keep an internal boundary that can map the eventual supplier contract. |
| [R6: Sportradar alternative accepted odds](https://docs.sportradar.com/mts/transaction-3.0-api/mts-related-transaction-examples/mts-features-examples/bet-with-enabled-alternative-odds) | Its ticket example distinguishes requested prices and actual accepted odds. | Preserve customer consent and accepted terms separately; do not overwrite accepted odds when the live market changes. No automatic worse-price consent is inferred. |
| [R7: Sportradar recovery](https://docs.sportradar.com/uof/error-handling/recovery-using-api) | Recovery can redeliver events and restore current prices without every historical price observation. | Recover financial events by identity/version and distinguish a restored current market from a complete chart archive. |
| [R8: PostgreSQL 14 isolation](https://www.postgresql.org/docs/14/transaction-iso.html), [locks](https://www.postgresql.org/docs/14/explicit-locking.html) | Conflicts, isolation and locks affect correctness; transaction retries must discard aborted results. | Audit the whole route's lock ordering and test actual contention. A database retry must not also repeat an external send. |
| [R9: OWASP object authorization](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/) | Possessing a record ID does not grant access to it. | Scope ticket/operation recovery and all reads/writes to the principal or a narrowly privileged actor. |
| [R10: Monzo payment safety](https://monzo.com/blog/2022/02/08/processing-payments-safely-at-scale) | Describes internal consistency checks and reconciliation as complementary controls. | Compare the expected economic outcome to ticket/settlement/ledger records; balanced accounting alone cannot prove the correct winner or amount was applied. |

Research limits: no current BetConstruct account-specific acceptance, cancellation, wallet or resettlement specification was obtained. Supplier sandbox timing, acknowledgment protocol and idempotency retention remain questions. A comparable provider's feed may require client-side grading; that does not change the decision to purchase managed BetConstruct sportsbook services.

## C. Current system observations: evidence versus hypotheses

These observations came from reading code and test definitions in this update. No new runtime test results are claimed. Existing test names establish that coverage exists, not that the tests passed today.

| ID | Observed implementation | Implication / planned reproduction | Task |
|---|---|---|---|
| OBS-01 | `server/index.js` handles quotes, checks stored quote/request consistency, validates the provider quote and commits through `acceptBetTransaction`. It deliberately does not execute a real supplier wager. | Preserve this local atomic flow. Prove a ticket/stake rollback together if persistence fails. A missing real provider ticket ID is expected in the current local mode. | 1.1, 1.4, 1.5 |
| OBS-02 | `acceptBetTransaction` locks the user/idempotency key, compares durable fingerprints and posts available → held in a database transaction. | Reuse it. Extend route-level races and response-loss cases rather than replacing the ledger. | 1.4, 1.5 |
| OBS-03 | The placement fingerprint includes `quoteId` and displayed terms. Client placement paths request a quote before submitting. | A retry that obtains a new quote can conflict with an already-accepted operation using the original quote. Reproduce response loss then retry; query/replay the original attempt first. | 1.3, 1.4 |
| OBS-04 | `placeCurrentBet()` clears `state.betIdempotencyKey` in its error catch. `persistTicket()` saves selection/stake but not this attempt identity. Another placement handler retains the key on errors. | Phone retry/refresh can become a new intent after an ambiguous response. Reproduce with a committed bet and dropped response; unify attempt ownership if confirmed. | 1.4, 1.9 |
| OBS-05 | `requestBetQuote()` currently updates the selection and continues at a fresh quote, with a toast when the price differs. | Review the consent policy against the final review screen. Require explicit acceptance of changed terms unless the user has deliberately selected a permitted policy; record displayed/requested/accepted terms. | 1.3 |
| OBS-06 | `settleBetTransaction` finds any original non-`corrected` settlement and throws before later settlement processing. `correctSettlement()` exists in the domain; replay applies corrections directly to its JSON state. | PostgreSQL correction is not established by the domain helper or replay test. Prepare a reproduction and owner-reviewed correction contract; do not claim it works end to end. | 1.6, 1.7 |
| OBS-07 | Normal settlement is owner-scoped via `store.bet(id,userId)` and requires a settlement operator outside replay. | This protects customer access, but does not establish a general provider/staff path for settling another owner's ticket. Specify a trusted settlement actor and stored-owner lookup without weakening customer routes. | 1.2, 1.6, 1.9 |
| OBS-08 | Quotes are stored in PostgreSQL and also in providers' in-memory maps; `validateBetQuote()` uses the provider map. | After restart an old unaccepted quote may be unavailable even if its row remains. Treat that as re-quote-required without a debit; accepted ticket recovery must not depend on the old map. | 1.3, 1.9 |
| OBS-09 | Ordinary repeated settlement currently throws; no provider result-version/event-ID contract is established in this route. Bet states include terminal `corrected`, but repeat correction progression is not established. | Design exactly-once monetary effect using event identity plus ordered versions. Distinguish an identical duplicate, a conflicting same-version payload and a newer correction. | 1.6, 1.7 |
| OBS-10 | The API rounds decimal stake input to minor units and domain return multiplication uses `Math.round`. | Define accepted precision, safe bounds and rounding; test boundaries before choosing whether a compatibility/version change is needed. Supplier-calculated returns later remain authoritative under the agreed rules. | 1.2, 1.6 |
| OBS-11 | Existing PostgreSQL tests cover route placement races and ledger primitives; replay tests cover correction and restart in JSON. | Compose full PostgreSQL route/settlement/restart evidence. Do not upgrade a primitive test or JSON restart into proof of the complete lifecycle. | 1.1, 1.9, 1.10 |
| OBS-12 | Quote validation occurs before the account/bet database commit, and settlement acquires domain/ledger locks along its path. | Audit time-of-check/commit rules and full lock order. Races are hypotheses until reproduced; do not refactor shared locks based only on a diagram. | 1.3, 1.5, 1.8 |

Useful existing tests: `test/betIdempotency.test.js`, `test/concurrency.postgres.test.js`, `test/ledger.postgres.test.js`, `test/historicalReplay.test.js`, `test/simulatedSportsbookProvider.test.js`, privacy/identity tests. Protected-owner files remain read-only for this agent until reassigned.

## D. Scope of execution, fixtures and evidence

Use a newly named isolated database such as `rovva_lifecycle_<run>_test`; the actual launcher must verify both the URL's target and `current_database()` before any setup. Prefer fresh runs to databases used by synthetic crowd generators. Do not reset, migrate or query `rovva_dev` as a shortcut. Do not start paid sports/payment feeds. Keep simulation crowds disabled for lifecycle acceptance.

Run a dedicated test backend on a dedicated port with explicit test principals and controlled clocks/fixtures; identify and stop only that child process during recovery tests. Use real PostgreSQL transactions throughout. Separate in-process handler tests from real socket/process tests. Reuse existing provider interfaces; add small test-local hooks only for a named fault such as response loss or delayed validation.

Proposed artifacts created during execution, not asserted to exist now:

- `docs/acceptance/LAUNCH1_BET_LIFECYCLE_REPORT.md`: route map, scenario results and signoff.
- A backend test file such as `test/betLifecycle.postgres.test.js` for real route/store composition; do not edit owner-restricted ledger/identity tests.
- A dedicated process/recovery harness if existing tools cannot drop responses and restart a child predictably.
- A reviewed API/schema delta document for any operation, correction or audit fields the protected backend owner must add.

Each scenario record needs case ID, run ID, date, source revision/worktree state, fixture/rule version, source kind, user/operation/ticket/event references, expected versus actual states and minor-unit amounts, posting count, verifier/rebuild output, result and evidence path. Redact credentials and unnecessary personal data. Use status `not run`, `pass`, `fail`, `blocked` or `deferred`; do not silently count skips as passes.

## E. The execution sequence: 1.1–1.10

Execute one numbered task at a time. Each starts by confirming existing behavior, then implements an evidenced gap if authorized files permit, verifies the affected behavior, and records the exit evidence before proceeding. Cross-task tests are added only as their dependencies exist.

### 1.1 Map existing routes, stores and coverage

- **1.1.1:** Trace desktop/phone placement, quote creation, request fingerprint, durable bet/stake transaction, settlement, correction, status reads and UI history. Record every store, clock and actor boundary.
- **1.1.2:** Label each mode: PostgreSQL local execution, JSON historical replay, optional external odds display and future BetConstruct execution. An odds feed is not a ticket venue.
- **1.1.3:** Classify existing tests by primitive/unit, handler, PostgreSQL route, socket/process and actual supplier. Identify which scenario below each proves.
- **1.1.4:** Create the first evidence/gap register, with observed facts separated from untested hypotheses and proposed behavior. Confirm protected file owners.
- **Exit:** One reviewable route/store map and a scenario-to-test matrix. No new sportsbook engine or schema is needed to complete this mapping.

### 1.2 Freeze operation, ticket, actor and amount contracts

- **1.2.1:** Specify normalized operation fields: account owner, operation ID/key, source/environment, payload fingerprint, quote/market/selection identity, stake minor units, currency, displayed consent, timestamps and state. Keep requested and accepted terms distinct.
- **1.2.2:** Specify accepted ticket fields and versioned rule/source evidence. Existing internal tickets may have no external ticket ID; never fabricate a BetConstruct ID.
- **1.2.3:** Define precision/bounds and a shared rounding policy with golden examples. Reject invalid/overprecision input or deliberately version its compatibility behavior. Define gross return and profit separately.
- **1.2.4:** Define user versus trusted result actor, stored-ticket owner lookup, 401/403/404 behavior and the correction authority boundary. Test injectors are restricted to the dedicated test backend.
- **1.2.5:** Draft minimal API/schema gaps for owner review: operation-key recovery and stored declines if missing; settlement event/version/parent links; rule snapshot. Proposed names are Rovva contracts, not guessed BetConstruct endpoints. Avoid a new table if existing records support the required invariant.
- **Exit:** Written examples for accepted/rejected/unknown/duplicate/corrected operations and an agreed owner for every necessary data change.

### 1.3 Make quote, freshness and consent behavior predictable

Implementation update, 18 October: the frontend exact-price gate now stops silent changed-price submission in both placement paths. See [task 1.3 evidence and remaining acceptance](acceptance/LAUNCH1_QUOTE_CONSENT_REPORT.md). Frontend tests 42/42 and targeted backend fixture checks 15/15 pass; full PostgreSQL/browser Q01–Q06 remain pending. Task 1.3 is not fully signed off.

- **1.3.1:** Verify issuance, matching identity, expiry boundaries and the accepted-terms snapshot. Treat quote IDs as distinct from placement IDs.
- **1.3.2:** Reproduce price movement before confirmation and after confirmation. Default to review/reoffer when terms change; any accept-better/all-changes option needs explicit supported policy and recorded consent.
- **1.3.3:** Reproduce rapid quote changes without repeated silent submission or a lost stake. After a definite expiry/rejection, a reviewed reoffer may create a new attempt; after network ambiguity, recover the old attempt first.
- **1.3.4:** Define the validation/commit boundary for local tests and suspension. Later supplier acceptance is authoritative under its contract. Test a suspension between initial display and submission, not only an already-suspended page.
- **Exit:** Cases Q01–Q06 pass with no unwanted debit or silent term changes. Refreshing the UI never rewrites an accepted ticket.

### 1.4 Complete retry identity and recovery

Implementation update, 18 October: account/API-scoped client persistence, exact-body retry, accepted-ticket recovery and a shared placement path are implemented. See [retry recovery evidence and protected-owner gap](acceptance/LAUNCH1_RETRY_RECOVERY_REPORT.md). Frontend 45/45 and focused backend 15/15 fixture checks pass. Durable declined-operation lookup and real PostgreSQL/process/browser acceptance remain pending; 1.4 is not fully signed off.

- **1.4.1:** Reproduce committed-then-response-lost behavior in both placement handlers. Confirm whether key clearing/new quoting can create a duplicate or an unrecoverable conflict.
- **1.4.2:** Keep an owner-scoped pending attempt and its exact original payload across retries/refresh. Clear it only on definitive resolution or a deliberate new intent. Never reuse another account's pending attempt.
- **1.4.3:** Use existing account bets/key data for recovery where adequate; propose a narrow account-scoped operation lookup where necessary. Replay a confirmed accepted attempt without requiring a still-live quote.
- **1.4.4:** Define stable declined-operation behavior before later funding or market changes. A changed quote/stake/selection with the same key is a conflict, not a second operation. Define duplicate-response metadata separately from current wallet state.
- **Exit:** Cases I01–I06 prove one economic effect, stable recovery and no key replacement caused by uncertainty. Durable backend operation changes require the protected owner's implementation/review.

### 1.5 Prove stake holds and concurrency

Execution update, 19 October: real PostgreSQL task-owned tests now exist; [results and duplicate-response race reproduction/follow-up](acceptance/LAUNCH1_HOLDS_CONCURRENCY_REPORT.md). An earlier run failed HC03; after the parallel owner's operation-decision changes, three seven-group runs passed, including a deterministic regression. Generic lock-timeout error behavior and remaining acceptance cases are open. Task 1.5 is not signed off.

Research expansion, 19 October: [stake holds and concurrency plan](LAUNCH1_HOLDS_CONCURRENCY_PLAN.md) maps existing implementations, primary-source guidance, HC01–HC12 cases, lock/retry review, evidence requirements and protected-owner boundaries. This is specification only; no fresh PostgreSQL results or 1.5 signoff.

- **1.5.1:** Verify accepted ticket, available debit, held credit and audit record commit atomically. Roll back the whole attempted acceptance on a forced persistence failure.
- **1.5.2:** Verify insufficient funds and definitive rejection cause no accepted ticket or stranded hold. The current local atomic flow does not need a pre-send reservation; provisional supplier holds await the signed wallet model.
- **1.5.3:** Race distinct operations: two bets, bet/withdrawal, duplicate bet requests and withdrawal/result correction. Verify final amounts against valid serial outcomes, not a single assumed race winner.
- **1.5.4:** Trace lock order through the entire store/application path. Apply bounded retries only to safe database-only transactions; do not wrap external sends in an automatic transaction retry.
- **Exit:** Cases H01–H05 pass, including rebuild equality, no overspend, no orphan rows/holds and no unbounded deadlock/retry behavior.

### 1.6 Prove basic result processing and history

Execution update, 19 October: [PostgreSQL settlement evidence and implementation follow-up](acceptance/LAUNCH1_SETTLEMENT_REPORT.md). Durable original receipts and duplicate/conflict handling are implemented after Dahilon transferred file-edit responsibility. Combined PostgreSQL regressions: 46 passed; separate holds: 7 passed; frontend: 49 passed/build passed. Includes actual settlement process restart. Browser verification and supplier/correction boundaries remain open; earlier failures are retained in the report.

Research expansion, 19 October: [original settlement and history plan](LAUNCH1_SETTLEMENT_PLAN.md) details current code, source authority, duplicate/conflicting results, golden money cases, customer history, ownership and PostgreSQL acceptance. Research/design only; not new runtime evidence.

- **1.6.1:** Build on the existing settlement application/store path with a trusted test result actor; normal accounts remain unable to choose a result. If a generic cross-user result path is required, specify stored-owner resolution for the backend owner.
- **1.6.2:** Exercise win, loss and void with the exact same accepted terms. Release the original held stake once; preserve both financial legs and the customer-visible outcome even for zero-credit losses.
- **1.6.3:** Give result delivery a stable identity/fingerprint. Repeat the identical result safely; reject or review conflicting data under the same identity. Preserve original result evidence.
- **1.6.4:** Verify gross return, net profit, ledger sequence and available/held values. Ensure user history doesn't infer that every ledger row is a successful payout.
- **Exit:** Cases S01–S04 pass through PostgreSQL and the public account reads, with one original outcome and no duplicate credit.

### 1.7 Add the missing durable correction behavior

- **1.7.1:** Reproduce OBS-06 by settling a PostgreSQL ticket, then attempting a correction through the intended store/application boundary. Keep replay-only evidence distinct.
- **1.7.2:** Draft a versioned correction contract with result-event identity, original/latest version, exact cumulative target and integer delta. Preserve original accepted odds/stake and settlement records. The ledger/storage owner must implement necessary schema/service changes.
- **1.7.3:** Test duplicate, out-of-order and conflicting versions, including a second legitimate correction. A terminal display label `corrected` must not prevent representing an approved later version; introduce a reviewed outcome/version projection if needed.
- **1.7.4:** Test a negative adjustment when enough available funds exist and when money has been withdrawn/reserved. Preserve the full obligation; if posting is not permitted, create a review item and defined restrictions without a partial/clamped debit or false success.
- **1.7.5:** Specify support evidence and eventual resolution ownership. Full staff approval UI belongs to later Phase 3, but Phase 1 must have a durable discrepancy and safe blocked state.
- **Exit:** Cases C01–C06 pass or the milestone remains explicitly blocked on the protected owner/policy. JSON-only corrections cannot satisfy this exit.

### 1.8 Prove feed and market failure behavior

- **1.8.1:** Use existing provider/test interfaces to simulate suspended/unavailable/closed markets, stale data and removal of a selected outcome. Define thresholds as local fixture configuration until BetConstruct supplies its protocol.
- **1.8.2:** Verify the backend rejects an invalid market despite an enabled stale UI button, then verify the client retains a reviewable pick/stake where appropriate.
- **1.8.3:** Recover current market state without reopening settled/closed outcomes accidentally. Duplicates and older snapshots cannot replace a newer accepted version.
- **1.8.4:** Keep match-clock end, last quote and official settlement distinct. An archive ending at 89 minutes must not invent a result; a fixture with a controlled final result must finish and settle predictably.
- **Exit:** Cases M01–M04 pass; unsupported/unsettled sources stay visibly unavailable or pending, with ownership and a recovery path.

### 1.9 Prove actual restart, recovery and privacy

- **1.9.1:** Start a dedicated child server and exercise real socket requests. Terminate only that known process at named failure points; preserve its isolated database.
- **1.9.2:** Recover committed response-lost tickets by original attempt identity after restart. A pre-commit interrupted attempt must leave no economic effect; a stale unaccepted in-memory quote must require re-quote without spending money.
- **1.9.3:** Restart with accepted unsettled stakes, settlement in progress and pending correction review. Recover the current state without a new ticket or repeat debit/credit. A service-object recreation is not sufficient evidence.
- **1.9.4:** Verify anonymous/wrong-owner reads, same-key requests by separate users, two sessions for one user and an unauthorized settlement actor. Verify actual frontend reload does not drop the pending identity or show cached records from another account.
- **Exit:** Cases R01–R05 pass with ledger verification and per-wallet rebuild, and privacy cases A01–A03 pass. Preserve logs of exact crash points and commits.

### 1.10 Complete the acceptance report and handoff

- **1.10.1:** Collect per-case evidence with exact expected/actual amounts, references and artifact paths. Report skips/deferred/provider-dependent cases explicitly.
- **1.10.2:** Resolve critical financial, authorization, correction and recovery defects before the internal milestone is signed off. Record medium/low issues with owner and scope.
- **1.10.3:** Run affected regression checks, frontend tests/build if frontend changed, then one complete isolated PostgreSQL backend run after integration changes. Do not repeat broad suites without a new change or unresolved concern.
- **1.10.4:** Update the master specification and execution log with actual results. Handoff the remaining customer projection work to Phase 2 and supplier-specific questions to Phase 7.
- **Exit:** Supported local behavior is proven and vendor-dependent behavior remains honestly unverified. If a required correction/backend change is blocked by ownership, do not mark the phase complete.

## F. Acceptance matrix to execute later

Each case is initially **not run under this plan**. Existing evidence may be referenced only after checking which exact path and revision it covers. Every money case requires posting counts, `verifyLedger()` and relevant wallet rebuild evidence. Multiple valid final states in a race are acceptable only if they correspond to a valid ordered execution and conserve obligations.

| Case | Scenario | Required result |
|---|---|---|
| Q01 | Valid supported selection/quote | Exact matching ticket terms or definitive rejection; no invented market identity |
| Q02 | Expiry just before/at/after boundary | Defined boundary; expired attempt cannot debit |
| Q03 | Displayed selection/odds differ from quote | Explicit review/rejection; no unconsented acceptance |
| Q04 | Price changes repeatedly while user confirms | No endless silent retry; stake/pick retained; explicit policy |
| Q05 | Quote survives row persistence but process map is lost | Unaccepted quote re-quoted safely; accepted ticket recovered independently |
| Q06 | Amount/line/period/market corruption or overprecision | Validated/rejected according to written contract before movement |
| I01 | Same accepted attempt repeated sequentially | Same ticket identity/accepted terms; one stake movement |
| I02 | Same accepted attempt sent concurrently | One ticket; each response resolves to that operation |
| I03 | Same key with changed stake/quote/selection | Conflict with zero additional movement |
| I04 | Commit succeeds; response is dropped; user retries | Original attempt recovered; no replacement key/ticket |
| I05 | Browser reload/account switch during unknown result | User-scoped recovery; no stale cross-account attempt |
| I06 | Declined attempt retried after funding/market change | Stable recorded original decision under contract; new intent requires a new key |
| H01 | Accepted 100 ETB stake from 1,000 ETB | Available 900, held 100; atomic ticket/audit/legs |
| H02 | Insufficient balance or forced DB error | No accepted ticket, stray financial movement or orphan hold |
| H03 | Two distinct unaffordable-together bets | Affordable subset only; total obligations preserved |
| H04 | Bet and withdrawal contend for same funds | One valid ordered outcome; no double-spend |
| H05 | Settlement/withdrawal/correction contention | No deadlock leak, duplicate posting or inconsistent state |
| S01 | Full win at decimal 2.50 for a 100 ETB stake | Available 1,150, held 0 from independent 1,000 baseline |
| S02 | Full loss | Available 900, held 0; explicit lost ticket despite zero payout |
| S03 | Full void/cancellation under approved rule | Available 1,000, held 0; one returned stake |
| S04 | Duplicate/conflicting original result event | Identical replay safe; same identity/different payload rejected or reviewed |
| C01 | Win corrected to loss with sufficient funds | Delta -250 ETB; available 900; stake not charged twice |
| C02 | Loss corrected to win | Delta +250 ETB; available 1,150; original loss retained |
| C03 | Duplicate or older correction version | No repeated or stale monetary effect |
| C04 | Two different payloads for one version | Review/conflict with no unauthorized second movement |
| C05 | Another legitimate correction after first correction | Ordered outcome/version and full audit remain usable |
| C06 | Win → withdraw 1,100 → correct to loss | Mathematical target is -200 ETB; preserve discrepancy and safe reviewed state if negative posting is prohibited |
| M01 | Suspension/selection removal between display and place | Backend refuses regardless of stale client button |
| M02 | Feed outage/staleness then reconnect | Affected availability closes/recovers under written policy |
| M03 | Replayed/older snapshot or settlement after recovery | Newer state preserved; identity/version handles duplicates |
| M04 | Last historical tick precedes final result | No guessed winner; controlled final-result fixture proves finish when source exists |
| R01 | Process stops before acceptance transaction commits | No half-ticket/hold; recover or safely start a definitively new attempt |
| R02 | Acceptance commits before response/process loss | One persisted ticket/stake after restart and retry |
| R03 | Restart with open accepted stakes | Held balance, account history and status reads recover |
| R04 | Stop around settlement commit/result response | Exactly one outcome effect and recoverable receipt |
| R05 | Restart while correction awaits review | Review evidence/obligation survives; no silent resolution |
| A01 | Anonymous or wrong-owner ticket/operation access | Correct auth/not-found boundary; no private records or money access |
| A02 | Different users reuse same operation key | Independent operations without collision or leakage |
| A03 | Customer tries result/correction; authorized actor uses wrong supplied owner | Customer forbidden; trusted path derives/checks actual stored owner |

The arithmetic examples assume no fees, tax, bonus or other operations and use independent reset-free fixture accounts. In C06, a no-negative ledger must not silently reduce the 250 ETB correction to the remaining 50 ETB: record the unapplied adjustment and shortfall for review. Real liability/debt rules require the supplier, finance and legal policy before live activation.

## G. Invariants and proposed contract deltas

For all supported operations: integer money within safe bounds; one immutable accepted contract per ticket; at most one economic effect per event identity; balanced append-only postings; available/held cannot drift from rebuild; held obligations correspond to accepted open tickets/payouts; source owner equals affected owner; current status does not overwrite historical consent/evidence. Do not count pending-out twice when it overlaps held. Same-key replay must resolve accepted outcomes even after quote expiry/restart.

Potential backend-owner handoff, to finalize after 1.1/1.2 rather than implement now:

| Contract need | Existing starting point | Minimal decision needed |
|---|---|---|
| Owner-scoped recovery by operation key, including declined/unknown attempts | `GET /api/bets`, accepted bet key/fingerprint | Reuse sufficient existing reads or add an explicit operation lookup plus durable outcome record; define retention and privacy |
| Accepted rule/source/currency snapshot | Quotes/bets/audit metadata | Which values need first-class fields versus immutable versioned snapshot; preserve compatibility |
| Settlement identity, original event and subsequent versions | `settlements`, domain correction helper | Unique event scope, version ordering, parent linkage, payload fingerprint and stable duplicate response |
| Privileged result actor | Owner-scoped manual settle route plus operator check | Secure stored-owner lookup and role/service capability; never let customer request choose result/owner |
| Durable correction shortage/review | `reconciliation_items`, financial transaction states | How ticket, obligation, review and later approved posting link without erasing history or overstating applied correction |

Do not implement vendor send/retry/acknowledgment logic until BetConstruct supplies its contract. Local response-loss cases test Rovva's committed operations today. Supplier-specific retries, final placement authority and cancellation semantics belong to the final integration milestone.

## H. File ownership, sequencing and stop conditions

This agent can prepare docs, new permitted route/application/frontend work and new unowned lifecycle tests after execution starts. The other agent's restrictions still cover `server/ledger/**`, `server/postgresStore.js`, `server/store.js`, `db/migrations/**`, `test/ledger*.test.js` and `test/identityBoundary.test.js`. Do not bypass ownership by issuing equivalent direct SQL mutations from a new module. Give the owner a reproduction and exact contract change; proceed with independent cases meanwhile.

Recommended order is 1.1 → 1.2 → 1.3 → 1.4 → 1.5 → 1.6 → 1.7 → 1.8 → 1.9 → 1.10. Research and field/schema requests may be prepared in 1.2 so the backend owner can work while permitted client/test work proceeds. Do not defer discovery of the correction gap until every earlier task is implemented; its observation is already recorded here.

First work session output: route map, known coverage, exact reproductions to run, field/owner requests and safe fixture/environment definition. Timebox mapping and stop expanding research once those artifacts make implementation concrete. Total effort is estimated after 1.1; correction schema, actor authorization and actual process recovery may dominate the work. No honest fixed completion date is supported yet.

Stop the affected case and retain evidence for any unauthorized money movement, cross-user access, unexplained ledger difference, lost committed operation or duplicated external action. A protected-owner dependency blocks that subtask and Phase 1 signoff if required; it does not justify marking unrun cases as passes or rebuilding the ledger elsewhere.

## I. Ready to start

Planning is complete for 1.1–1.10. Task 1.1's route map, mode/coverage inventory and prioritized gap register are recorded in the [acceptance report](acceptance/LAUNCH1_BET_LIFECYCLE_REPORT.md). Its targeted baseline passed 41/41 in JSON/stub/provider checks; the full PostgreSQL scenarios remain unrun under this plan. Task 1.2's [contract specification](LAUNCH1_BET_CONTRACTS_V1.md) defines operation recovery, accepted terms, money rules and trusted correction authority, with exact protected-owner requests. Those backend changes are not implemented. Next: **1.3, quote freshness and explicit customer consent**, followed by 1.4 durable retry recovery.
