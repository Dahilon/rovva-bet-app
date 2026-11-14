# Payment verification evidence: research, review and implementation

25 October 2026. Scope: existing fake-money Chapa interface, evidence retention and the staff investigation timeline. Supplier integration and live activation remain later work under `PRODUCT_SCOPE_AND_SUPPLIER_BOUNDARIES.md`.

## Status checkpoint — 26 October 2026

**Implementation follow-up:** [IC-2 case ownership and permanent notes](IC2_CASE_OWNERSHIP_AND_NOTES.md) is now implemented and tested. The pending sequence below records the plan that led to it; current behavior, test evidence and remaining resolution/escalation gaps are in the IC-2 report. Chapa sandbox verification remains open.

**Actual Chapa sandbox delivery remains UNVERIFIED.** The passing checks used simulated provider responses with real local PostgreSQL. They do not establish successful hosted checkout, real Chapa webhook delivery, sandbox payout completion, merchant-country/currency configuration, or compatibility with this merchant's actual v2 responses. No provider sign-off or live-money readiness is claimed. Keep this item open until approved sandbox references, redacted verification responses, wallet/ledger comparisons and duplicate/restart results are recorded. Earlier checkout initialization or customer creation alone does not close it.

**Next authorized planning step: case ownership and append-only investigation notes.** This is the next internal development slice; implementation is pending. Build on existing reconciliation items and the staff payment timeline:

1. Review the current review-state projection before adding case actions. A payment under financial review must not be presented as finally successful just because its legacy intent status says success.
2. Add case assignment to explicitly authorized staff, recording who assigned it, to whom and when. Assignment must not grant the assignee extra permissions.
3. Add append-only case notes with author and timestamp. Corrections are new entries linked to the earlier note; original notes cannot be silently edited or deleted.
4. Display the assignment and note history alongside the existing payment evidence. Staff can follow the investigation without database access.
5. Enforce separate permissions for viewing, commenting, assigning and resolving. Read-only auditors cannot change a case; customer and simulation principals cannot use staff actions.
6. Audit each action and make retries safe. Concurrent assignment changes must not silently overwrite one another; duplicate submissions must not create duplicate notes.
7. Test persistence/restart, wrong-role requests, stale updates and account isolation on an isolated `_test` database, then check desktop/mobile interactions.

Exit evidence: an authorized investigator can receive a test case, add a note and see durable action history after restart. Unauthorized actions fail, retries are safe, and balances/holds remain unchanged. Closing a case is an operational decision, not proof that a payment settled or an instruction to move money. Review and strengthen the existing resolution route before exposing any new resolution UI.

After this slice: independent processor/bank reconciliation, followed by operational alerts and reporting preparation. Actual payment, sportsbook and official ELS connections remain later integrations under their confirmed contracts.

## Research method and findings

Reviewed the current route branches, Chapa adapter normalization, PostgreSQL completion transaction, JSON fixture store, staff read model and payment tests. Compared those responsibilities with primary payment-platform documentation and source:

| Source | Observed pattern | Application to Rovva |
|---|---|---|
| [Kill Bill PaymentApi source](https://github.com/killbill/killbill-api/blob/master/src/main/java/org/killbill/billing/payment/api/PaymentApi.java), [transaction audit-history API](https://apidocs.killbill.io/payment-transaction) | Transaction-specific audit history is retrievable with object identity and contextual access. | Link retained verification to the owned intent/financial transaction, then reference its digest from the committed financial state event. No copied payment engine or SDK is introduced. |
| [Stripe event object](https://docs.stripe.com/api/events/object), [webhook handling](https://docs.stripe.com/webhooks) | Events have defined versions; webhook receipt, retries, duplicate handling and retrieval of provider objects are distinct responsibilities. | Version the normalized evidence format, retain source and route channel, keep duplicate delivery protection, and distinguish provider verification observations from local financial posting. |
| [Chapa organization CLI](https://github.com/Chapa-Et/chapa-cli), [Chapa-Et Laravel package](https://github.com/Chapa-Et/chapa-laravel) | Verification is a separate server operation from checkout initiation. | Preserve server-side verification. These repositories show older v1 interfaces, not proof of the current v2 sandbox contract; their endpoints and public-key examples were not copied into Rovva's v2 adapter. The attempted `developer.chapa.co/docs/verify-payments/` page was inaccessible during this review. Current v2 merchant behavior remains a separate provider-validation requirement. |
| [OWASP logging guidance](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html) | Record attributable actions and exclude unnecessary sensitive data and secrets. | Store an explicit allowlist rather than entire provider payloads, error messages, phone numbers, account numbers or credentials. |

These references inform engineering decisions. They do not certify the implementation, establish Ethiopian requirements or prove that a Chapa response occurred.

## Gaps found and changes

1. **Missing verification history.** All five verification branches previously used the response and discarded it: deposit callback, deposit status, payment/payout webhook, immediate withdrawal verification and withdrawal status. They now record a redacted observation before applying the outcome. Payout creation responses and unavailable-provider observations are retained separately with an explicit observation type.
2. **Webhook fallback to callback data.** A successful payout verification that omitted amount/currency could fall back to the webhook body. Those fallbacks are removed. Success needs valid amount and currency from the verification response. A missing/invalid amount opens review and moves no money.
3. **Fractional-cent acceptance.** Rounding alone could accept a provider amount such as 10.001 for a 10.00 intent. Successful verification now rejects invalid precision and unsafe numeric amounts. Missing values are null; they are never changed to zero or copied from the request.
4. **Premature payout hold release.** `incomplete` and `reversed` payout statuses were normalized to failure. They now remain pending, retaining the hold until an approved later outcome/review establishes what happened. This is a conservative local rule, not a claim of final Chapa semantics.
5. **Unlinked financial decisions.** Provider-driven financial state events now receive the stored normalized evidence digest in their existing `provider_event_hash` field. The PostgreSQL completion transaction verifies the digest belongs to the financial transaction, and commits the event link alongside state/ledger changes. The field can also contain older webhook hashes, so a hash without a corresponding verification row must not be treated as a retained provider snapshot.
6. **Unnecessary mismatch payload fields.** Callback/status review details now retain a digest and stable issue codes instead of arbitrary returned reference/amount strings. Reference/mode conflicts are classified as manual review rather than incorrectly described as amount mismatches.

## Stored contract and provenance

Migration `017_payment_verification_evidence.sql` adds `payment_verifications`: ID, intent ID, financial transaction ID, SHA-256 evidence hash, normalized JSON snapshot and database observation timestamp.

Snapshot fields are allowlisted: schema version, adapter version, provider, configured test environment, source, observation type, route channel, normalized status, amount in minor units or null, currency or null, provider-reported mode or unknown, safe returned references or null, and validation issue codes. An injected Chapa adapter is labelled `fixture`; only the default server-side Chapa adapter is labelled `chapa_test_api`. A production request cannot choose this label. A test environment label describes server configuration, not proof that the provider explicitly supplied mode=test.

Sources are captured before financial completion. A saved observation without a later state change is valid evidence that a response was observed, not proof it was applied. Completion links are written atomically with financial state changes. Observations themselves are committed first, so a crash or validation failure cannot erase an already captured response. If persistence fails, deposit credit is blocked; a submitted withdrawal remains held and retry-safe pending verification.

Identical normalized observations for the same transaction/channel/source share a row under a unique transaction/hash constraint. Different status, amount, currency, reference, source or channel creates a distinct observation. The stored timestamp is the **first retained observation**, not an exact count or latest timestamp of identical repeat polls. Duplicate webhook delivery is still recognized before another verification call. There is no new provider payout or bet retry operation.

SQL triggers reject UPDATE, DELETE and TRUNCATE on this table. This is application/database-role integrity, not protection against an administrator disabling triggers or rewriting the database. SHA-256 covers the normalized allowlisted snapshot; it is not a provider signature, raw HTTP response digest, independent timestamp or bank statement. No historic response is reconstructed or backfilled.

## Staff UI

The existing `/staff/payments` timeline now has a Verification filter. It shows observation type, fixture/API source, returned status, returned amount/currency, provider mode, route channel, safe references, validation issues and the evidence digest. Financial state events show their linked digest. A missing provider amount renders “Amount not supplied”; a USD mismatch remains USD rather than being presented as ETB. Earlier payments without captured evidence retain an explicit missing-history warning.

Staff access, read auditing, account masking, no-store responses and financial read-only behavior remain in place. Evidence is never returned through customer wallet or public event APIs.

## Validation

- Focused adapter, route, redaction and store parity tests: **28 passed** before the small mismatch-detail refactor; the affected route/evidence selection was rerun afterward: **18 passed**.
- Dedicated PostgreSQL/payment/access/ledger/reconciliation selection: **22 passed, 0 failed, 0 skipped**, with migration 017 applied only to `rovva_payment_20261025_test`. This includes immutable rows, concurrent equal observations, cross-account rejection, financial-event linkage, persisted mismatches and balanced ledger checks.
- Full default backend suite: **182 passed, 0 failed, 61 skipped** because unrelated database-specific environments were unset. The later mismatch-detail refactor was covered by the focused rerun and browser check.
- Frontend: **51 passed**, production build passed. Render tests check missing amounts, currency labels and HTML escaping.
- Chrome on temporary loopback servers, real PostgreSQL test records and an injected staff fixture authenticator: lookup, Verification filter, visible returned ETB 6.00 versus requested ETB 5.00, explicit fixture labelling, review filtering, sign-out clearing and no horizontal overflow at 390px passed. Desktop 1440×1000 and mobile 390×844 screenshots inspected. This does not validate deployed staff login or Chapa delivery.

No changes were migrated into `rovva_dev`. No real funds, provider credentials or external messages were used. Existing unrelated edits were preserved.

## Remaining work and falsification checks

- Run actual approved Chapa Test cases later with rotated credentials; compare sandbox references and response contracts. A fixture pass cannot establish sandbox compatibility.
- The adapter normalizes provider statuses. Exact raw status strings and full wire responses are not retained. Confirm final failure/reversal semantics with the provider before allowing live withdrawal release. Payout reversals delivered through the existing reversal webhook still open review; a verification normalized to pending preserves funds but does not itself assign a case owner or escalation.
- Some legacy store-level fixture calls omit verification digests. They remain explicitly missing evidence; the new HTTP verification paths supply a digest. No production financial policy is established by these fixture helpers.
- Review-state projection needs a separate pass: existing intent status can disagree with the financial transaction's review state. Staff must use the financial state and open case; no independent provider settlement should be inferred from intent success.
- Define retention, independently protected audit checkpoints, deployed database roles, staff provisioning/MFA and reconciliation inputs before launch. Append-only triggers must not be described as immutable against a database administrator.
- In a future bank/processor comparison, a balanced ledger with unmatched external evidence must still produce a reconciliation break. Neither a verification snapshot nor a matching digest proves merchant cash settlement.

Next bounded implementation: case ownership and append-only investigation notes, with separate permissions for viewing, assigning and resolving. Independent processor/bank reconciliation follows. Provider and ELS integration continue to depend on actual contracts.
