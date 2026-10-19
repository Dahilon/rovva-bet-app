# LAUNCH-1: internal bet contracts, version 1

Date: 18 October 2026. Task **1.2.1–1.2.5 complete as specification and owner handoff**. Status: internal design selected for subsequent implementation; not a claim that these fields/endpoints already exist. Parent: [Phase 1 execution plan](LAUNCH1_BET_LIFECYCLE_EXECUTION_PLAN.md). Baseline: [route/coverage/gap report](acceptance/LAUNCH1_BET_LIFECYCLE_REPORT.md).

This specifies Rovva's local single-bet behavior. BetConstruct wallet ownership, placement acknowledgements, cancellation windows, result identifiers and rounding remain external contract decisions. Future adapters must map those actual semantics; the definitions here do not invent a BetConstruct API. Existing identity/ledger implementations are reused. Storage/migration changes remain with the protected backend owner.

## 1.2.1 Operation identity, state and recovery

### Identity and canonical input

An operation represents one deliberate customer submission. Its key is scoped to authenticated owner, environment, operation kind and execution source. Use an opaque random identifier, provisionally 8–120 ASCII letters/digits/hyphen/underscore/colon; validate once at the boundary. Existing accepted legacy identifiers stay readable. A changed stake/selection/quote/consent is a new intent, not a transport retry.

| Field | Owner and meaning | Current compatibility |
|---|---|---|
| `operationKey` | Client-generated attempt identity, reused across response loss/reload | Existing `Idempotency-Key` / body `idempotencyKey`; preserve matching-header/body check |
| `userId` | Resolved server principal; persisted as `user_id` | Never accepted as authoritative from client request body |
| `environment`, `executionSource` | Server configuration, e.g. test plus internal fixture | Neither caller-selectable nor a path to real wagering |
| `requestFingerprint` | Server hash of canonical immutable submission | Existing fingerprint includes quote ID and displayed terms; don't change the algorithm invisibly for legacy requests |
| `eventId`, `marketId`, `selectionId`, `outcome` | Canonical market identity; include sport-specific period/line through the quote/snapshot | Names/translations are labels, not identifiers; current API remains usable |
| `quoteId`, `stakeMinor`, `currency` | Submitted quote, integer amount and server-supported currency | Current wire `stake` is decimal ETB; normalize/validate into minor units before fingerprint/posting |
| `consent` | Exact terms the customer confirmed and policy/version that allowed them | Existing displayed odds/selection are compatibility inputs, not an implicit all-price-changes permission |
| `state`, `reasonCode`, `betId` | Current operation decision and stable accepted-ticket reference | Existing accepted bets support part of this; declined/unknown operations need the owner decision below |
| `createdAt`, `updatedAt`, `resolvedAt` | Server timestamps, UTC | A timestamp alone does not establish event ordering or deduplication |

Use a versioned canonicalization definition. Preserve absent/null distinctions intentionally, decimal odds as canonical exact values, and integer minor-unit stake. Hash only supported fields with stable ordering. The server derives canonical accepted market/period/line from its quote, validates any client copies, and records the resolved contract. Do not silently treat an unsupported market/line as a match-result fallback.

### Operation states

| State | Meaning | Client action |
|---|---|---|
| `processing` | Server durably registered an operation whose decision is not final, if that record exists | Wait/status recovery; retain original key/body |
| `accepted` | Ticket and required stake movement committed | Show original accepted terms and ticket ID |
| `rejected` | Definitive decision with reason; no accepted ticket for the operation | Show reason; a reviewed new intent may use a new key |
| `needs_review` | Conflicting evidence or recoverable discrepancy requires investigation | Retain identity; don't submit a replacement |
| `unknown` | Client does not yet know the outcome, or adapter has an uncertain external result | Recover or retry the same original request under the supported contract |
| `not_seen` | Status lookup cannot currently find a durable record | Not proof of rejection: an original request may still be in flight |

`unknown` on the browser is not necessarily a persisted server state. In today's local atomic commit, the server may only have an accepted ticket or no committed operation. Do not create unnecessary remote-send state machinery to represent a local transaction. Durable declined records, however, are needed if the contract promises stable replay of a completed rejection after funding/price changes.

### Exact retry rules

1. Same key plus same canonical input: recover the same accepted/rejected decision. A response can include a labelled current wallet view, but cannot replace the original accepted terms.
2. Same key plus different canonical input: `409` with code `idempotency_conflict`, with no additional financial effect.
3. A network error, unreadable response or timeout: retain original key and complete request. Do not clear it, fetch a fresh quote and silently place another operation.
4. A refreshed quote changes the original fingerprint. Recover the old attempt first; only after a definitive rejection or deliberate reviewed transition create a new intent/key for the new quote.
5. An accepted duplicate remains recoverable even after its quote expires or the provider's in-memory registry is lost. Duplicate lookup precedes fresh quote validation.
6. A repeated definitive decline returns its original decision. Later funding does not turn the same declined operation into a fresh wager. Validation errors before registration may be corrected only under an explicitly defined boundary; changing a registered payload requires a new key.
7. Recovery checks the resolved owner. Switching accounts never reuses, displays or transmits another owner's attempt.

### Browser attempt record

Persist one pending attempt in user-scoped session storage before sending: schema version, owner ID, operation key, exact original submitted request, creation time, client state and any known ticket ID. No auth token or credential is stored in it. On reload, recover before allowing another submission for that attempt. Clear on accepted/rejected resolution or explicitly acknowledged abandonment after definitive nonacceptance. Browser storage is a recovery aid; server data remains authoritative.

The current shared placement helper and additional confirmation handler must use the same attempt lifecycle if both remain reachable. Any refactor must preserve the current slip UI and explain a reoffer rather than creating an endless fresh-price retry loop.

### Recovery API decision

First reuse `GET /api/bets` accepted-key lookup where sufficient. The proposed durable account endpoint is **`GET /api/bet-operations/:operationKey`**, requiring an authenticated owner and explicit route classification. This is a Rovva proposal, not an existing route or a supplier endpoint. A protected-owner decision is required for durable nonaccepted operations.

Example accepted recovery, amounts in minor units:

```json
{
  "operationKey": "op-example-001",
  "state": "accepted",
  "terminal": true,
  "betId": "ticket-example-001",
  "accepted": { "stakeMinor": 10000, "currency": "ETB", "oddsDecimal": "2.5000" },
  "reasonCode": null
}
```

Absent lookup is `not_seen`, `terminal:false`; it reveals no other owner's records. Do not present absence as definitive failure. Safe retry uses the same original key/body; the acceptance transaction's key lock/durable duplicate guard resolves an in-flight race. If the original quote is definitely rejected after that check, the response establishes a new-quote-required outcome.

## 1.2.2 Immutable ticket and consent snapshot

Accepted terms must never be reconstructed from today's prices or labels. Existing `bets` typed fields are retained; a reviewed versioned snapshot can carry fields that have no first-class storage yet.

| Snapshot content | Required rule |
|---|---|
| `schemaVersion`, `ruleVersion` | Initial internal rule proposed as `ETB_SINGLE_FULL_V1`; future provider rule mapping is explicit |
| `userId`, operation key, ticket ID | Owner and intent linkage are stable and server-verified |
| Source/environment and quote reference | Distinguish local fixtures, historical replay and eventual supplier execution |
| Sport/event/market/selection, period, line | Stable canonical identifiers plus labels as accepted; no team-name-only matching |
| Requested and accepted stake/odds | Preserve both; current simple-bet contract rejects/reoffers changed terms by default |
| `currency`, potential gross return and rounding version | Integer money, deterministic calculation, no silent provider rounding |
| Consent policy/version, displayed terms, confirmation time | Demonstrates why acceptance was permitted |
| Provider player/ticket/transaction references | Nullable until an actual supplier relationship exists; no invented BetConstruct identifiers |
| Accepted timestamp and financial transaction link | Receipt can be traced to the committed stake posting |

Default consent is **exact reviewed odds**. If the quote differs at submission, present a reoffer and require review. An optional future “accept better odds” policy requires explicit choice and supported supplier semantics; automatic worse-price acceptance is not enabled by this contract. Request/accepted terms are preserved even if a better-price policy is later supported.

A ticket's current outcome/status/version is a projection over immutable accepted terms and result records. `corrected` is an annotation/history concept; it must not erase the current effective result or prevent a later legitimate result version.

## 1.2.3 Money, scope, rounding and examples

### Amount rules selected for internal execution

- Currency: ETB only, 100 minor units per ETB. Proposed new normalized fields use safe integers; reject nonfinite, negative, out-of-range and overprecision values. A legacy wire decimal `stake` may remain while being strictly validated before conversion.
- Current internal demo stake policy is 1,000–50,000 minor units (ETB 10–500), matching existing domain limits. It is test/product configuration, not an Ethiopian legal limit or a BetConstruct rule. Reconcile frontend/backend config instead of duplicating constants.
- Explicitly reject more than two fractional stake digits. Examples: `100`, `100.5`, `100.50` normalize to 10000, 10050, 10050. `100.005`, exponent notation on a decimal-string input, NaN and infinity are invalid. Numeric legacy input must pass the documented precision check; do not silently round it into another stake.
- Current bet storage uses four decimal places for odds. Canonical internal odds must be greater than 1, positive, within supported configured/schema bounds, and preserve up to four fractional digits exactly. If a source needs higher precision, review the storage contract before accepting rather than silently rounding.
- Proposed return rule: exact decimal multiplication of stake minor units and accepted odds, then round once to nearest minor unit, ties upward for these nonnegative gross returns. Use reviewed decimal/scaled-integer arithmetic or prove the helper on boundary cases; do not infer exact arithmetic from JavaScript Number multiplication.
- Full win: gross return as snapshotted; loss: 0; void: original stake. Profit = gross return minus stake, separately labelled. Fees/tax/bonuses are excluded from this internal fixture rule; they require explicit later accounting and legal/contract definitions.
- Corrections compute the difference between integer cumulative target return and integer already-applied return. Do not re-round a negative delta or charge the original stake again. Reject/park any arithmetic outside the supported integer range.

### Golden arithmetic cases

Each basic fixture starts independently at available 100000 minor units, held 0, with no other obligations.

| Operation | Available minor units | Held minor units | Result |
|---|---:|---:|---|
| Accept stake 10000 at 2.5000 | 90000 | 10000 | Stake reserved once |
| Full win | 115000 | 0 | Gross return 25000, net profit 15000 |
| Full loss | 90000 | 0 | Gross return 0, net loss 10000 |
| Full void | 100000 | 0 | Original stake 10000 returned |
| Win corrected to loss, funds still available | 90000 | 0 | Correction -25000, original stake not repeated |
| Loss corrected to win | 115000 | 0 | Correction +25000 |

Rounding boundaries: stake 1001 at 1.5000 produces 1501.5 minor units → gross return 1502; stake 1000 at 1.2345 produces 1234.5 → 1235. Replaying any result must not round/post again. These are internal expected values; actual supplier returns must be reconciled against its confirmed rules during integration.

Spent-funds example: win leaves 115000; paid withdrawal of 110000 leaves 5000. A correction to loss requires -25000 and mathematically yields -20000. Under the current nonnegative wallet policy, **do not post a partial -5000, silently discard -20000, or claim full correction applied**. Preserve the unapplied adjustment of -25000, identify the shortfall of 20000, open a review and apply reviewed restrictions. This contract does not authorize debt collection or a new negative-balance account model.

## 1.2.4 Result actor, versions and monetary application

### Actor authorization

The customer may read their own operation/ticket and request placement. They cannot declare a win, loss, void or correction. A trusted result actor is either an explicitly injected test capability in a dedicated test server, an authenticated future supplier integration, or an authorized settlement service/operator capability. Caller-submitted `userId` is never authoritative.

The result handler loads the persisted ticket by its mapped identifier under the actor's permitted scope, derives its stored owner, checks source/environment and then posts through the existing ledger service. Existing owner-scoped manual settlement remains protected; do not loosen it merely to make fixtures pass. A generic cross-owner result path requires explicit authorization and audit design. No new public test-control endpoint is required by this contract.

### Result envelope and decisions

Proposed normalized fields: source/environment, event ID, payload fingerprint, ticket ID, authoritative result version, original/parent result reference, effective outcome, cumulative gross return minor units, reason, source/received times, actor and evidence reference.

| Incoming event | Required decision |
|---|---|
| New original supported outcome | Apply once, release held stake once, retain source evidence |
| Same event identity and fingerprint | Return stable already-processed/applied-or-review result; no movement |
| Same event identity with changed payload | Conflict/needs-review; preserve original evidence |
| Older result version | Record stale observation where useful; do not undo newer applied state |
| Next valid correction | Compute target minus applied cumulative return; append immutable correction/posting |
| Missing predecessor or incomparable source version | Needs-review/recovery until authoritative ordering is established |
| Insufficient available funds for correction | Persist unapplied obligation/review, no partial debit or false applied response |

Suggested unique scope is `(environment, executionSource, resultEventId)` with an additional per-ticket version/identity rule. Arrival timestamp is not authoritative ordering. If BetConstruct has no monotonic numeric version, its adapter must map the documented linkage/ordering semantics rather than inventing a sequence from delivery order.

Keep `latestObservedResult` distinct from `latestAppliedResult` when a correction is parked. The customer/account projection shows `needs_review` and the actual applied financial state. A review-case close without a financial posting does not mark an unapplied correction as applied. Another legitimate correction is possible after one correction; the current terminal `corrected` domain label needs the owner's reviewed projection/transition decision.

Example outcome response to a parked correction:

```json
{
  "resultEventId": "result-example-v2",
  "betId": "ticket-example-001",
  "state": "needs_review",
  "applied": false,
  "reasonCode": "correction_funds_unavailable",
  "requestedDeltaMinor": -25000,
  "shortfallMinor": 20000,
  "reconciliationItemId": "review-example-001"
}
```

Repeated delivery returns the same review identity. It does not create a second obligation. Later approved resolution uses its own traceable idempotent financial posting; full staff approval UI belongs to Phase 3.

## 1.2.5 Existing API compatibility and exact owner handoff

### Wire compatibility selected

Retain current `POST /api/quotes`, `POST /api/bets`, `GET /api/bets`, `GET /api/bets/:id` and wallet reads. Preserve new-ticket 201 and accepted-duplicate 200. Add stable machine-readable codes without forcing the frontend to parse English messages. Authentication 401, forbidden capability 403, private missing/wrong-owner resource 404, changed registered payload 409; validation may retain the current documented 400/422 distinction until deliberately versioned. Quote reoffer/expiry should have specific codes such as `price_changed`, `quote_expired` and `market_unavailable`.

A business-rejected operation and a transport/server failure are different even if legacy handlers historically used generic 422. Do not label a temporary database outage a definitive bet rejection. Current wallet in a duplicate response may reflect newer transactions; label it as current, and do not replay it as a historical receipt balance. The accepted ticket snapshot remains stable.

### Required backend-owner decisions

These are exact responsibilities to review/implement in protected files. No migration or financial store change is made by this document.

| Request | Existing location | Needed change / acceptance |
|---|---|---|
| OWN-01 Durable operation decision | Accepted key/fingerprint in `bets`; route audit for declines | Decide minimal durable operation representation for accepted/declined/processing/review. Scoped unique key and canonical request/version. Same-key registered decline remains a decline after funding. Reuse existing accepted data rather than duplicating financial truth. |
| OWN-02 Operation lookup | Accepted list/ID reads | Provide owner-scoped recovery by operation key, with state/terminal/reason/ticket and accepted terms; absent is not_seen, not definitive nonacceptance. Add method only if existing reads cannot fulfill it robustly. |
| OWN-03 Accepted snapshot | Existing typed `bets` and quotes | Persist immutable currency, source/environment, rule/rounding version, canonical identity, requested/accepted terms and consent. A versioned snapshot column is a proposal; owner chooses reviewed compatibility/migration. |
| OWN-04 Result event persistence | `settlements` and existing audit/financial transactions | Enforce event identity/fingerprint, original/parent references and ordered per-ticket results. Retain both observed/applied versions and applied posting links. Identical duplicate is harmless; conflicting same identity is reviewed. |
| OWN-05 Correction posting | `settleBetTransaction`, domain transitions and ledger primitives | Keep ordinary duplicate guard while enabling authorized versioned corrections after original settlement. Post integer delta once; original held stake remains released. Support later corrections without editing old history. |
| OWN-06 Correction review | Existing reconciliation/items/financial state | Persist full unapplied delta, shortfall and event/ticket linkage; stable review identity; no partial/clamped debit. Define account restrictions and resolution linkage. |
| OWN-07 Stored-owner result mutation | Manual settlement route/store ownership assumptions | Trusted ingestion loads ticket owner from storage and checks source/capability. Normal customer result requests remain forbidden. Test seam cannot leak into production. |

No new financial table or direct SQL posting module should bypass `server/ledger/**`. Do not implement equivalent hidden schema changes in application startup to avoid migration ownership. If an owner is unavailable, mark dependent cases blocked; independent quote/client work can proceed under this specification.

### Subsequent work acceptance

1.3 implements/verifies exact-price consent and quote failure behavior using existing providers. 1.4 implements durable attempt recovery with the agreed owner API support. 1.5–1.6 prove atomic holds and basic settlement; 1.7 requires OWN-04–OWN-07 and sufficient funds/review cases. 1.9 proves actual process failure/recovery. Each task records a reproduction before claiming a fix.

Task 1.2 exit is the contract/examples and handoff above, not runtime acceptance. No application code, tests or databases were changed in completing this design task. Remaining vendor wallet/result semantics and financial/legal policy decisions are still explicit dependencies.
