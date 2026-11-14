# IC2: Safe investigation resolution

Implemented October 26, 2026. This supersedes the legacy HTTP operator close path.

## Contract

- Staff must have the `finance` role in `ROVVA_PAYMENT_STAFF_ROLES` and a separate explicit server-side grant in comma-separated `ROVVA_CASE_RESOLVER_IDS`. No grants are enabled by default. Operator membership alone is insufficient.
- `POST /api/operator/reconciliation/:id/resolve` requires an `Idempotency-Key` and JSON `{resolution, note, expectedVersion, evidenceReferences}`.
- Resolution is `resolved` or `dismissed`; explanation is 1–2000 characters. Supporting references are 1–10 permanent investigation note IDs from this exact case. Notes can cite provider, bank or ledger record references, but their existence does not establish independent settlement.
- Stale versions, closed cases and changed payloads under an existing key return 409. Identical retries return the original action ID without a second write. Previous note/assignment fingerprint formats are preserved.
- Under one PostgreSQL transaction and case row lock: append action, append resolution/evidence links, close case, advance version and append audit. Any failure rolls back all five. Audit metadata excludes note contents.
- Resolution and action records reject update, delete and truncate. The staff view shows the decision, author, explanation and supporting note references; closed cases have no editing controls.

## Financial boundary

Closing a case never calls Chapa, writes ledger postings, releases held funds or changes financial transaction state. It does not certify payout success. The existing account withdrawal block may lift when its last open reconciliation case closes; this is an operational consequence, not a money movement. Legacy low-level store resolution helpers remain for trusted fixtures/internal code, not HTTP clients.

The JSON replay store is not evidence of working financial controls. Apply migration `019_case_resolutions.sql` only through the normal reviewed PostgreSQL migration process. It was tested on isolated `rovva_cases_20261026_test`, not on `rovva_dev`.

## Verification

Real PostgreSQL case suite: 7 passed. Includes permission denial, missing/invalid evidence, stale version, audit failure rollback, concurrent competing decisions, identical retry, changed-payload conflict, new store connection recovery, unchanged ledger and ledger verifier success. Frontend rendering tests cover permission gating, required evidence and escaped closed-case history.

Regression run: backend default suite 184 passed, 0 failed, 68 skipped (including PostgreSQL-only tests without their explicit environment variables). The separately configured case PostgreSQL suite passed all 7 without skips. Frontend 52 passed; production build passed.

### Browser follow-up, October 26

Headless Chrome against temporary local frontend/backend servers and the isolated PostgreSQL test database passed:

- Support and auditor roles: resolution control absent and direct POST rejected with 403.
- Finance with explicit grant: explanation, decision and supporting notes required by form validation.
- Dropped HTTP response after resolution committed: explicit retry reused the action key and left exactly one resolution action.
- Competing close after the first commit: rejected as closed. Simultaneous decisions are covered separately by the PostgreSQL race test.
- Full page reload and repeat lookup: the closed decision and supporting history remained; editing controls disappeared.
- At 390×844: no horizontal document overflow. Screenshot inspected for the mobile page header and search layout; this is not exhaustive visual/accessibility certification.
- All numeric wallet fields except the expected open-case count were unchanged; open-case count fell to zero. Ledger verifier returned `ok: true`.

The temporary harness initially failed because it submitted into the old document during reload; synchronizing on the new document fixed the harness. A second assertion incorrectly treated the open-case count as a money amount; it now checks that count separately. Neither required a product-code change.

Not verified: actual process termination during close, real Chapa sandbox delivery, independent bank settlement, production deployment, or a dedicated rapid double-click scenario. Lost-response same-key retry is verified, but should not be described as a separate double-click test. New-connection recovery is not a crash test. Chapa and BetConstruct integrations remain later work; rotate previously exposed test credentials before further provider testing.
