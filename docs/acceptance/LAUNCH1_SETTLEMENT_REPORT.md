# Task 1.6 execution report

Date: 19 October 2026. Status: original-result receipt/idempotency implemented and PostgreSQL verified; browser review and later correction/provider integration remain outside this signoff. Test file: `rovva-bet-backend/test/originalSettlement.postgres.test.js`. Earlier failing evidence is retained below.

## Implementation follow-up after file assignment was transferred

Dahilon authorized this agent to edit the backend/store/schema files for the remaining Phase 1 work; the other AI will review afterward. Existing dirty work was preserved. No commit, stash or reset.

Added `server/settlementDelivery.js`, migration `015_original_settlement_receipts.sql`, and `docs/ORIGINAL_SETTLEMENT_API.md`. Updated `server/index.js`, `server/postgresStore.js` and `server/store.js` to use a versioned server-scoped original-result identity and SHA-256 canonical fingerprint. One immutable receipt per ticket, committed together with settlement/status, specific held-stake consumption, return and required audit. Identical retries return the original receipt; conflicting evidence returns 409, never another payout. Owner-scoped ticket locking serializes concurrent original results. The route also recovers an identical receipt if another request committed between its first lookup and application validation.

Existing no-ID callers use a documented legacy per-ticket result ID; old final settlements are not given fabricated evidence or silently re-settled. Caller-controlled source/environment do not grant authority. Nonfinal, partial and unsupported-version inputs are refused. The original stake must have exactly one matching held financial obligation. Cross-customer production result ingress is not exposed; existing customer ownership/operator rules remain intact.

Updated frontend returned-amount/status helpers so cancelled settled tickets appear as refunds with the returned stake, alongside win/loss/void. Existing account/receipt UI is reused. Browser rendering was not inspected in this task.

### Final validation

- PostgreSQL original settlement file: 12 cases in the combined final run, covering win/loss/void/cancelled, permissions, identical replay, 20 concurrent duplicate deliveries, conflicting originals, preservation of another open hold, malformed/provisional/partial input, audit-write and receipt-write rollback, immutable receipt trigger, and response discard followed by actual SIGKILL/restart of a separate local fixture backend.
- Combined original settlement + bet operations + concurrency + ledger + reconciliation PostgreSQL run: **46 passed, zero failed/skipped**, on `rovva_task16_20261019_test`. The earlier 45-case run passed before adding the cancelled case. A subsequent repetition initially failed only because reconciliation reused provider reference `p` from the previous run; the test now uses a UUID provider reference. The concurrency fixture's previously reported timestamp/random user collision was also replaced with `sim:<uuid>`.
- Separate hold/concurrency PostgreSQL regression: **7 passed, zero failed/skipped**, on `rovva_task15_20261019_test` after migration 015. Generic lock timeout still returns 500; the hold test passes bounded rollback, not improved error semantics.
- Full backend run without environment/database loading: **233 tests, 174 passed, zero failed, 59 skipped**. Database skips are not PostgreSQL evidence.
- Frontend: **49 passed**, build passed; whitespace checks passed.

All applied migration/database writes were confined to the named scratch databases. No `rovva_dev` connection or table mutation occurred in this task. Both scratch databases remain in place. No Chapa/external sportsbook calls.

### Remaining boundaries

No browser/end-to-end visual verification, cross-user production supplier callback, half/dead-heat/accumulator grading, external acknowledgement contract or correction/reversal application is claimed. Those need their own acceptance; task 1.7 must append corrective evidence without rewriting migration 015's immutable original receipt. Existing 1.4 frontend terminal-decision adoption and older generic timeout gaps remain on their prior reports; this task does not retroactively close them.

## Environment and actual execution

Created `rovva_task16_20261019_test` through an explicit `/postgres` administrative connection; no connection to `rovva_dev`. Validated URL and actual database identity before migrations. Applied existing migrations 001–014; no migration/store/ledger files edited. Scratch database remains for inspection. Uses actual PostgreSQL, HTTP request handler/application/store and controlled mock quotes at decimal 2.50. Trusted actor is injected server-side only in the test; no public authority bypass was added.

Run by loading `.env` credentials without printing them, explicitly overriding DATABASE_URL and ROVVA_TASK16_DATABASE_URL to the named scratch database, then `node --test --test-concurrency=1 test/originalSettlement.postgres.test.js`.

Initial five-case suite: 4 pass, 1 fail. Expanded six-case suite run twice: **5 pass, 1 fail, zero skips** each time. Last duration 0.68 seconds. No browser, external provider or real process restart tested here.

| Case | Result | Available / held ETB |
|---|---|---|
| 100 ETB full win at accepted 2.50 | Pass; gross return 250; one settlement, stake consumed, ledger/rebuild agree | 1,150 / 0 |
| Full loss | Pass; explicit lost ticket, zero return transaction, stake consumed | 900 / 0 |
| Full void | Pass; return 100 once, ledger/rebuild agree | 1,000 / 0 |
| Anonymous/customer/cross-owner attempt | Pass; 401/403/404, no settlement | 900 / 100 |
| Identical winning result replay | FAIL; second call 422, expected original successful receipt | 1,150 / 0; one settlement and ledger verifies |
| Audit write failure after settlement posting | Pass; ticket stays accepted; settlement/return transaction/hold consumption rolled back | 900 / 100 |

Golden tests modify the fixture's current market display after acceptance and confirm accepted odds stay 2.50. Account reads exercise GET bets/wallet/ledger; no UI rendering claims. Funding baseline is 1,000 fake ETB per isolated fixture account.

## Protected-owner implementation handoff

Reproduction: accept one ticket, POST `/api/bets/:id/settle` with `{ result: 'won', sourceResultId: '<stable fixture ID>', resultVersion: 1 }` as a trusted fixture actor, then submit the identical body. First returns 200; second returns 422 `Bet has already been settled. Use correction for an explicit correction.` SourceResultId/resultVersion are currently not consumed by the route, so this is a proposed contract reproduction, not evidence those fields already work.

The existing final-result uniqueness guard protects against a second original payout, but no durable source-identity/fingerprint/receipt replay contract exists. Do not fix with an in-memory cache, a duplicate blind credit, returning the current ticket for every claimed result, or route-local SQL bypassing the store.

Required owner change: choose durable result evidence identity scoped by source/environment and appropriate ticket/market scope; persist a versioned canonical fingerprint and applied settlement reference; replay identical evidence; conflict/review different content under the same identity; serialize competing originals by ticket; commit identity decision, ticket status, exact original stake transition, return and required audit atomically. A different source ID for an already final ticket must not pay again or silently reinterpret changed results as an identical duplicate. Corrections remain task 1.7. Define server-authorized stored-owner ingress separately from customer-owned routes.

Frontend handoff needed: stable settlement receipt/source reference, outcome, gross return minor units, net profit/loss, settled time, reason, duplicate flag and any needs-review state. Read existing accepted fields, not current odds. Do not fabricate zero-value credit legs to display losses.

Remaining: durable duplicate/conflict implementation, concurrent result races, unrelated hold preservation, malformed/provisional result handling, actual process restart/recovery, further failure boundaries and browser history acceptance. This turn added tests and documentation, not a production settlement schema or new sportsbook grading engine.
