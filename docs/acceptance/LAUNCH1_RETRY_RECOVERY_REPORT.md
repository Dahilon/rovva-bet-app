# Task 1.4: pending bet retry/reload recovery

Date: 18 October 2026. Status: client recovery implemented and fixture integration checked; full PostgreSQL/process/browser acceptance and durable declined-operation support remain pending.

## Implemented

- One shared placement path for immediate desktop/mobile and review confirmation. Removed duplicated confirmation implementation, including its out-of-scope receipt variable.
- Before placement, save an immutable JSON request, original selection, owner, version and timestamp to sessionStorage, scoped by API base and account. No bearer token or payment credentials are stored. Storage failure prevents submission.
- Pending state survives same-tab refresh. It is deliberately not cross-device or durable after tab storage is cleared. A different account cannot reuse this account's attempt.
- On retry, use authenticated `/api/bets` to find the original idempotency key. If accepted, fetch current wallet and return the original ticket. If absent, retry the identical original body/key/quote; no fresh quote or replacement intent is generated. Absence alone is not treated as rejection.
- The request helper bounds HTTP fetches to 15 seconds. Transport, 5xx, authentication and conflict failures preserve the pending attempt. Current local 400/422 validation failures clear it; future supplier semantics must explicitly revisit this classification.
- Pending banner provides **Check pending bet**, even when no selection or spendable balance remains. New submissions resolve the previous operation first. Accepted account refresh/polling removes the original slip selection and clears the pending record after persistence.
- Late account-load/placement responses do not populate a different signed-in account. Recovered settled tickets retain their mapped status instead of becoming open again.

## Evidence

- Frontend: 45 tests passed, zero failures/skips; production build passed.
- Backend focused retry/identity suite: 15 tests passed, zero failures/skips.
- New `test/betAttemptRecovery.test.js` composes the client recovery module with the actual request handler, JSON store and mock provider. It discards an accepted response, recreates the handler/provider (losing the original quote map), restores the client record and recovers one ticket/one stake entry. Exact-body server replay also resolves before consulting that missing quote.
- This is not PostgreSQL, a killed/restarted process, or a browser end-to-end test. No production/development database or protected store/ledger/schema files were modified.

## Protected-owner gap: definitive declined operations

Follow-up implementation, 18 October: added authenticated `GET /api/bet-operations/:operationKey` and wired client recovery to it. It reads only the principal's existing tickets: accepted returns `state: accepted`, `terminal: true` and the ticket; absence returns `state: not_seen`, `terminal: false`, indistinguishably for another owner's key. Keys use the v1 8–120 character contract. This does not add durable rejection storage or claim that absence is a terminal decision. Latest frontend checks: 46 passed; targeted backend checks: 16 passed. Fixture response-loss recovery now exercises this endpoint.

Required protected store contract: `resolveBetOperation({ userId, operationKey, requestFingerprint, ... })` (final method name belongs to owner) must serialize competing same-key decisions with acceptance, return the original immutable accepted/rejected decision for identical retries, and reject changed fingerprints. An owner-scoped `betOperation(userId, operationKey)` must return persisted state, terminal flag, stable reason code and accepted ticket reference. Recording a rejection must be mutually exclusive with a later/concurrent acceptance under that key. Integrate this within existing PostgreSQL acceptance/ledger transaction boundaries, not a separate best-effort audit write. Add migration and transaction-race tests in the protected owner's files. The current route can switch from ticket projection only once these guarantees exist.

Reproduction: save an attempt, let its quote expire before acceptance, then retry. The API may return 409; an accepted-key lookup finds nothing. Current absence plus HTTP conflict cannot provide a durable terminal decision if earlier requests were ambiguous/in flight. The client keeps the attempt and blocks a replacement rather than risking duplicate exposure. Customer recovery for this case still requires backend work.

Required handoff (OWN-01/OWN-02 in [contracts](../LAUNCH1_BET_CONTRACTS_V1.md)): authenticated owner-scoped operation lookup with immutable fingerprint and terminal accepted/rejected decision, including durable declined attempts and stable machine reason codes. A definitive rejection must exclude a concurrent later acceptance under the same operation. Do not clear pending operations merely because a quote has expired or the ticket list is currently empty. A future external supplier timeout must be recovered through that supplier's documented status contract before any resubmission.

## Remaining acceptance

### Frontend review fixes, 19 October 2026

- Ordinary Buy/review confirmation now refuses to act on an existing pending attempt and directs the customer to the explicit **Check pending bet** action. It neither submits the old selection nor replaces the current slip.
- Explicit recovery is passed as a separate action. If the pending record disappeared before the click, it stops instead of buying whatever is currently selected. Recovery preserves the current entered stake.
- `recoverAcceptedAttempt()` now guards the shared mutation boundary against active submission and owner changes. This covers account-load as well as polling callers, rather than relying only on polling's guard.
- Added regression checks for ordinary Buy versus explicit recovery, recovery after the record is cleared, and an account-refresh response completing during submission. Frontend suite: 48 passed, zero failed/skipped; build passed. These are module-level regressions, not browser/PostgreSQL acceptance.
- Backend/store/schema files were not changed in this follow-up. The terminal-decision gap and its protected-owner handoff remain open; no unsafe local Cancel/discard action was introduced.

Run real PostgreSQL transaction/response-loss tests, actual process restart, two-account browser switching while a request is in flight, mobile banner interaction, storage corruption/unavailability and network interruption. Complete the protected-owner terminal-decision gap before signing off task 1.4. Chapa and BetConstruct remain later integrations; no external execution adapter was added.
