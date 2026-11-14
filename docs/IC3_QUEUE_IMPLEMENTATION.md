# IC3 queue implementation

Implemented October 26, 2026: secure queue API and staff interface (research-plan slices 3.1–3.2).

## Use and boundaries

Open `/staff/reconciliation` on the frontend while signed in as configured support, finance or auditor staff. Roles use existing backend `ROVVA_PAYMENT_STAFF_ROLES`; no new privilege or resolver grant is created. The page is separate from customer betting/polling. A link connects it to `/staff/payments`.

This is a local test-record queue, not evidence of bank reconciliation, ELS approval or successful Chapa delivery. No supplier connection, ledger implementation, payout retry, bulk close or money-adjustment button was added. No new package or migration was needed. Existing Node crypto, PostgreSQL driver, Vite and Operations components are reused. Modern Treasury/Formance/OWASP informed the design; no third-party engine code was copied or represented as audited.

## API

`GET /api/operator/reconciliation/queue` requires an account principal and an explicit payment staff role. JSON replay returns 503 rather than simulating a financial queue. Every response, including authorization failure, is no-store.

Filters: `status=open|resolved|dismissed` (default open), existing reconciliation `kind`, `provider=chapa`, `assignee=me|unassigned|configured-staff-id`, `direction=deposit|withdrawal`, `minAgeHours=0..87600`, `limit=1..100` (default 25), `cursor`. Empty optional filters mean all; empty status is invalid. Unknown, repeated and invalid filter values return 400.

Returns a bounded case projection: reason/status, provider, assignment/version, timestamps, transaction link, financial state, amount/currency when known and a safe investigation reference only if its payment link is unique. Raw detail, customer identities and notes are excluded. Missing/ambiguous links remain visible as cases without an invented deep link.

Reads and access audit share a repeatable-read transaction with a five-second statement timeout. Audit failure returns no result. Parameterized queries and fixed ordering (`opened_at,id`) are used; join aggregation avoids duplicate case rows. Query bounds are not a substitute for production load testing or rate limits.

HMAC-signed cursors bind normalized filters, actor and role. They retain the initial read cutoff and exact database timestamp precision. Signing uses an ephemeral process key: restart or another backend process invalidates the cursor, and the UI asks staff to refresh. Multi-instance shared cursor-key management is deliberately not implemented. A cutoff does not freeze assignment/status membership between pages; refresh begins a new search.

## Interface

Filters for open/closed, all/mine/unassigned, reason, provider, direction and minimum age. Explicit apply/refresh, clear filters, next/previous pages and filtered URL state. No invented priority/SLA labels or totals from a partial page. Cards use a three-column desktop layout and single-column mobile layout. They show recorded age/time, ownership, known amount and financial state.

Abort and generation checks discard stale responses; sign-out, account change and page exit clear evidence. Direct investigation links trigger an authorized reference lookup after session initialization. Empty results explain that zero matching cases do not establish reconciled funds. Failed fetches never render as a successful empty queue.

## Verified

- Unit HTTP/filter tests: anonymous 401, customer 403, staff reads allowed, private caching headers, malformed/repeated/oversized filters rejected.
- Isolated PostgreSQL queue tests: all 126 orphan cases reachable across pages, tied/microsecond timestamps preserved without missing/duplicated cases, cursor tampering/filter/account mismatch rejected, private details excluded, direction filtering, audit-failure rejection, linked and deliberately ambiguous intent joins, unchanged wallet/holds and ledger verifier success.
- Combined PostgreSQL queue/case suite: 9 passed, zero failed/skipped. Database explicitly ends `_test`; `rovva_dev` was not queried or migrated.
- Frontend: 53 tests passed and production build passed. Final default backend regression run: 186 passed, 70 skipped, zero failed. Database tests also ran separately with explicit credentials as above; default skips are not reported as passes.
- Headless Chrome against temporary loopback servers and real PostgreSQL fixtures: queue loads, next/previous page navigation, Mine/Resolved filters and correct investigation deep link. At 390×844 no horizontal overflow; mobile filter screenshot inspected. Existing case-close browser checks also passed in the same run. Temporary servers shut down afterward.
- Old fixture setup using the legacy 100-item list stopped locating fresh cases once the queue fixture exceeded 100 rows; case tests/browser setup now locate their own case through its exact payment investigation. The old endpoint was not silently repurposed.

## Still outstanding

Full-scope counts/summary (3.3), durable monitoring (3.4), independent processor/bank ingestion and reconciliation, rate limiting/load targets/query-plan evaluation at representative production scale, production staff provisioning/MFA, multi-instance cursor keys and exhaustive accessibility/browser failure testing. No separate browser test of sign-out/account switching or service-down was completed for the new queue. Production tenant scope requires the supplier/operator contract; current staff roles are cross-customer. Do not claim these items are complete.

Chapa and BetConstruct integrations remain last. Previously exposed Chapa test credentials still need rotation before provider testing.
