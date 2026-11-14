# IC-1: payment investigation research and implementation

25 October 2026. Local test evidence only. Read with `PRODUCT_SCOPE_AND_SUPPLIER_BOUNDARIES.md`, `ROVVA_INTERNAL_CONTROL_PLANE_BUILD_PLAN.md` and the IC-0 source audit.

## Problem and scope

Support needs to explain a missing deposit or held withdrawal using existing records. Joining raw database tables by hand is slow and can confuse a payment request, authenticated notification, internal financial posting and independent settlement. This release adds exact-reference lookup and a read-only investigation page. It reuses the existing financial state machine and ledger. Supplier acceptance, bank settlement, case assignment, money corrections and ELS submissions remain separate capabilities.

## Primary research and design decisions

| Source inspected | What the source establishes | Rovva implementation decision |
|---|---|---|
| [Hyperswitch Control Center repository](https://github.com/juspay/hyperswitch-control-center) and [operations documentation](https://docs.hyperswitch.io/integration-guide/account-management/analytics-and-operations.md) | An open source operations console groups payment, refund and dispute management across processors. | Dedicated staff page with a payment overview, financial movements, review cases and timeline. Reuse the existing app's dark colors and typography while avoiding customer market polling in staff tools. Repository README and documentation reviewed; no claim of a complete internal code audit. |
| [Kill Bill PaymentApi source](https://github.com/killbill/killbill-api/blob/master/src/main/java/org/killbill/billing/payment/api/PaymentApi.java) and [payment API documentation](https://apidocs.killbill.io/payment) | Payment-specific audit-history APIs include tenant context and an audit level. | Fetch exact linked payment evidence through an authorized server query. Preserve record identities and state history; do not reconstruct financial truth from a screenshot or customer selection. |
| [Stripe webhook documentation](https://docs.stripe.com/webhooks) | Delivery can be duplicated and out of order; signature verification and delivery history matter. | Show receipt and processing as separate observations. Sort by stored timestamp with a stable identifier tie-break, without treating timestamp order as proof of causality across tables. Preserve existing idempotent payment processing. |
| [OWASP logging guidance](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html) | Record attributable actor, action and outcome; treat external data as untrusted and exclude secrets/unnecessary sensitive data. | Persist each authorized successful, missing or ambiguous lookup with actor, staff role and a digest of the search reference. Return no raw provider payloads, phone numbers, bank details or free-form case notes. Escape all rendered evidence. |

These are transferable engineering patterns, not proof that Rovva has the scale, certifications or controls of those projects. No third-party implementation code was copied or package installed.

## Implemented flow

1. Open `/staff/payments` in the existing frontend. The entry loads a separate staff module, so customer feeds and betting polling are not started there.
2. Use the existing Supabase session, or an already configured local development session. This page cannot assign staff privileges.
3. Server configuration `ROVVA_PAYMENT_STAFF_ROLES` maps exact principal IDs to `support`, `finance` or `auditor`. All three roles have read-only payment investigation access. Support receives a pseudonymous account reference. Finance/auditor receive the internal account ID. No role receives raw PII, provider response bodies or money-changing controls. Existing `ROVVA_OPERATOR_IDS` is not an implicit grant to this new tool.
4. `GET /api/operator/payments/investigation?reference=<exact-reference>` requires one reference and staff authorization. Anonymous is 401; authenticated customers are 403; unknown references are 404; ambiguous references are 409; invalid reference is 400. Production development and all simulation principals cannot become staff.
5. PostgreSQL joins the payment intent, linked financial transaction, state events, ledger legs, linked webhook inbox and reconciliation items in a repeatable-read transaction. Each collection is bounded to 200 rows; truncation is explicit. A five-second statement timeout bounds query execution.
6. Access audit is committed before the successful response. An audit failure fails the request. Successful, missing and ambiguous searches are audited; unauthorized/invalid searches are rejected before evidence retrieval and do not create a payment-view audit in this version.
7. The response names its test environment and missing evidence. The financial state is displayed separately from the legacy intent status. Ledger lines show account kind, signed amount and sequence; there is no claim of external reconciliation.
8. UI shows Addis Ababa timestamps, two decimal ETB amounts, source labels, record IDs, review cases, and filters. New searches clear prior evidence. Account changes, sign-out and page exit clear the current result; results are never saved in browser storage. API responses use `Cache-Control: no-store`; the service worker bypasses staff navigation and API requests.

## Code map

- `rovva-bet-backend/server/security/paymentStaff.js`: server-owned staff membership.
- `rovva-bet-backend/server/paymentInvestigation.js`: bounded consistent read, safe response and access audit.
- `rovva-bet-backend/server/postgresStore.js`: store integration. JSON store returns 503 because it has no financial evidence ledger.
- `rovva-bet-backend/server/index.js`, `server/security/routePolicy.js`: explicit authorized route and no-store response handling.
- `db/migrations/016_payment_investigation_indexes.sql`: lookup/join indexes only; applied to the dedicated test database during validation.
- `RovvaBetApp/src/staff/`: page, presentation and responsive styling.
- `RovvaBetApp/src/entry.js`: staff/customer entry selection.

## Local configuration

Set the following on the backend, using the actual authorized account ID, then restart that backend:

```dotenv
ROVVA_PAYMENT_STAFF_ROLES={"your-authenticated-user-id":"support"}
```

Use a PostgreSQL test backend and the frontend API URL pointing to that backend. Sign in on Rovva, then navigate to `/staff/payments`. Paste a reference from a test payment. The page deliberately offers no role editor, fake privileged login, automatic wallet correction or provider retry action. Do not enable Chapa Live.

## Verification and limits

**Later update on 25 October:** normalized verification evidence is now retained and linked to financial state events. The earlier lack-of-snapshots findings below describe the initial IC-1 release. Read [Payment verification evidence review](PAYMENT_VERIFICATION_EVIDENCE_REVIEW.md) for the implemented format, append-only protections, tests and remaining raw-response/bank-evidence limits.

Automated coverage includes fail-closed membership, anonymous/customer denial, production development/simulation denial, malformed configuration, read-only HTTP behavior, cache headers, role projections, linked database history, webhook evidence, access audits, missing references, no financial changes, HTML escaping, fixed decimal amounts and empty/filter states. See the test report recorded at completion for exact counts.

The database test uses `rovva_payment_20261025_test`; migration 016 was applied only there. `rovva_dev` is not migrated. Provider responses are fixtures. No real Chapa, bank, sportsbook or ELS evidence is asserted.

Recorded results on 25 October:

- Final payment evidence, access, ledger and reconciliation selection: **20 passed, 0 failed, 0 skipped**, including real PostgreSQL reads, persisted access audits, ambiguous references, role masking and audit-write failure.
- Frontend: **51 passed**, production build passed.
- Full default backend run before the final extra audit-failure test: **176 passed, 0 failed, 61 skipped** because those database-specific environments were unset. The final added test passed in the targeted 20-test run. This is not a claim that every PostgreSQL suite ran.
- Headless Chrome: desktop **1440×1000** and mobile **390×844**, frontend on a temporary loopback Vite server, real PostgreSQL test data, and an injected fixture staff authenticator on a temporary loopback backend. Exact lookup, review rendering, filter, no horizontal mobile overflow and sign-out result clearing passed, with no browser exceptions. Screenshots were inspected. This does not validate deployed Supabase staff provisioning/MFA or actual provider authentication. Temporary servers were stopped after the check.
- Both repositories passed `git diff --check`. Existing unrelated changes were preserved; no commit or push was made.

Before deployed staff use: establish staff identity/MFA and provisioning, access retention/review, tamper-resistant audit retention, request rate limiting, hosting access-log redaction for query references, and documented data retention. The existing `audit_events` table is not an independently immutable security archive. Current lookup is cross-customer only for explicitly assigned staff; there are no brand/tenant or assigned-case scopes. Add those before introducing multiple operators/brands or outsourced support.

The view does not retain independent provider verification snapshots. A webhook signature demonstrates authenticated delivery, not bank settlement. Pseudonymous support references are not anonymized data. A date sort is not a causal ordering guarantee. Collections over 200 rows are visibly incomplete and need pagination in a later iteration. The UI offers no export; backend free-form notes and payloads remain excluded.

## Next work

1. Add immutable case comments, assignment and escalation with separate view/resolve/approve permissions.
2. Define the minimum redacted provider-verification snapshot and retention contract, then persist it alongside the state transition.
3. Reconcile independently supplied processor/bank records against internal records with file hashes, cutoff and reproducible run IDs.
4. Replace fixture sources with approved provider contracts and actual ELS reporting requirements when available.
