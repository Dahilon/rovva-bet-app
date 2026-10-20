# Task 1.6: original result processing and customer history

Prepared 19 October 2026. Status: research/design, not implementation or runtime signoff. Follows Dahilon's acceptance of 1.4/1.5 for progression; outstanding evidence gaps remain in their reports. Parent: [lifecycle plan](LAUNCH1_BET_LIFECYCLE_EXECUTION_PLAN.md).

## Purpose and supplier boundary

Take an authoritative result for a supported accepted ticket, consume its held stake exactly once, credit the correct gross return/refund, and make account history agree with the ledger. Do not infer a result from a replay clock ending, final score alone, missing odds or an unavailable feed.

Rovva's local fixtures supply explicit trusted results for internal tests. Later BetConstruct supplies the agreed ticket/market result and payout semantics through its actual API contract. Do not turn Rovva into an independent production grading engine or assume a generic odds feed is a managed-ticket settlement service. Even the division between ticket grading and wallet posting must be confirmed against the selected supplier wallet model. Chapa is unrelated to grading an accepted ticket and remains a later payment integration.

## Research

- [Sportradar UOF settlement](https://docs.sportradar.com/uof/data-and-features/messages/event/bet-settlement) distinguishes outcomes, partial voids and result certainty. Settlement for one market does not establish completion of every market in a match. Consequence: normalize ticket/market/selection/period/line identities, require the configured authority/finality, and park unsupported grading rather than guess it. UOF's client-side grading responsibility must NOT be assumed to describe BetConstruct's managed execution product.
- [UOF settlement rollback](https://docs.sportradar.com/uof/data-and-features/messages/event/rollback-bet-settlements) documents reversal of previously issued settlement evidence. Consequence: retain source evidence and references now so task 1.7 can append corrections. A first final result is not permission to erase prior evidence when it changes later.
- [UOF recovery](https://docs.sportradar.com/uof/error-handling/recovery-using-api) documents source-specific recovery. Consequence: delivery may be recovered/repeated, so deduplication must be durable. Actual BetConstruct replay windows, ordering and acknowledgements remain unknown until its technical contract is supplied.
- [PostgreSQL transaction tutorial](https://www.postgresql.org/docs/18/tutorial-transactions.html) explains all-or-nothing changes. Consequence: result decision, ticket update, financial legs and required audit/inbox state must share the appropriate transaction. This is a database principle, not a recommendation to upgrade PostgreSQL for this task.

## Observed existing implementation

`src/domain/settlements.js` already calculates full win/loss/void from stored accepted amounts. `src/application/settleBet.js` constructs the returned credit entry. `server/postgresStore.js` locks the ticket, writes a settlement, transitions the stake from held and posts any return within a transaction. A loss has zero credit and therefore no separate positive customer payout row. The settlement table has a unique original-result index.

Current limitations observed from source:

1. Repeated settlement throws rather than replaying the original result receipt. This prevents some double effects but is not a complete idempotent delivery contract.
2. There is no established caller-supplied result identity/fingerprint/version contract in the settle route; a generated settlement ID per invocation is not sufficient deduplication.
3. `/api/bets/:id/settle` looks up the ticket using the caller's owner ID before checking operator authorization. It is not a general trusted cross-customer result ingress. Do not weaken customer ownership checks to solve this.
4. JSON replay/domain correction helpers are not PostgreSQL correction evidence. Corrections remain task 1.7.

## 1.6.1 Authority and result contract

Choose an internal normalized result envelope with source/environment, stable sourceResultId, fingerprint version/hash, ticket or exact market/selection reference, result version, finality, outcome, reason, source time, received time and actor/evidence reference. These are proposed Rovva fields, not BetConstruct API names. For fixture tests use the existing test injection/configuration pattern; do not expose an unauthenticated HTTP result injector.

Resolve affected user from the stored ticket, not a body userId. Customers cannot submit outcomes. Test 401 anonymous, 403 authenticated-but-forbidden, and 404 private ticket lookup. Trusted service/operator mutation needs an explicit capability and stored-owner path; it must not grant ordinary customer routes cross-owner access. Missing/mismatched identity, unknown source or unsupported market means no financial movement and a diagnosable blocked/review state.

## 1.6.2 Supported payouts and golden cases

Initial scope: single tickets with a full win, full loss or full void under their frozen rule version. Exclude half wins/losses, Asian quarter lines, dead heats, each-way, accumulators, cash-out and changed-result corrections until independently supported. Real unsupported outcomes must not silently fall back to a full win/loss. A cancelled match is not automatically a void without the applicable rule.

Independent baseline for each example: available 1,000 ETB, accept stake 100 ETB at decimal 2.50, leaving available 900 and held 100.

| Outcome | Gross returned | Net betting P/L | Final available | Final held |
|---|---:|---:|---:|---:|
| Win | 250 | +150 | 1,150 | 0 |
| Loss | 0 | -100 | 900 | 0 |
| Full void | 100 | 0 | 1,000 | 0 |

Use stored accepted stake/return, never current odds. The 250 win return already includes the 100 stake; do not return the stake again. Keep integer minor units. Consume the specific original stake obligation once, not an arbitrary amount from the pooled held bucket.

## 1.6.3 Duplicate and conflicting evidence

Same source/environment/result identity and identical canonical content: return original applied decision, zero new economic effects. Same identity with different content: conflict/review, zero new effects. Different identity proposing a second original result for an already settled ticket: compare accepted semantics, do not pay again; route changed evidence into the correction/review boundary. Preserve both received evidence and applied decision. Arrival timestamps alone do not establish authoritative ordering.

Serialize competing original results for a ticket, record the decision and money postings atomically, and send success acknowledgement only after commit. If the response is lost, recover the original decision. Unknown database commit outcome must not trigger a blind new payout. Use append-only evidence plus supported duplicate counters/events, never rewrite accepted stake/odds or prior financial entries.

## 1.6.4 Customer history and receipt

Show final won/lost/void status, accepted odds/stake, gross return, net P/L, settlement time, ticket/reference and plain reason where available. Loss is visible via ticket/result history despite no positive credit. Do not fabricate a zero-value ledger leg just to render a loss. Mark a replayed acknowledgement as a duplicate receipt, not another payout.

A delayed/unconfirmed result shows awaiting settlement and retains its obligation; an outage does not become a loss or void. Pending deposits, payouts and unrelated ticket holds remain unaffected. Frontend polling/reload reads server state rather than deciding outcomes locally. Returned wallet balances are current snapshots, not necessarily immutable historical balances from the settlement moment.

## Implementation sequence and ownership

1. Build a separate PostgreSQL test file using the existing handler/store, controlled accepted terms and trusted fixture actor. First prove existing win/loss/void and customer denials; capture failures honestly.
2. Agree minimal result receipt/deduplication fields and a safe trusted ingress with backend owner. Store/schema changes belong to that owner; reuse suitable existing transaction/evidence tables rather than automatically creating a second inbox.
3. Implement durable original-result idempotency and receipt lookup/response, preserving the accepted snapshot and existing ledger path. Do not bypass the protected store with direct SQL in a route.
4. Wire frontend receipt/history fields only after the backend response contract is agreed. Reuse My Bets/activity UI, not another wallet page.
5. Run full acceptance below. Defer correction application to 1.7, but keep source/version links compatible now.

## PostgreSQL acceptance matrix

- S01/S02/S03: independent golden win/loss/void, exact current wallet and rebuilt balances, specific hold consumed and ticket/result/audit persisted.
- S04: identical result sequentially and concurrently; conflicting same-identity payload; competing original results. One committed original financial effect.
- Change market odds after acceptance before settlement: accepted return remains unchanged.
- Other open bet and withdrawal holds remain intact.
- Reject anonymous/customer/cross-owner attempts and malformed result identities without financial movement.
- Provisional/unsupported/mismatched market results do not settle or release funds.
- Inject failure after ticket update, hold transition and return posting: entire attempted application rolls back.
- Discard committed response, restart a real backend process and replay: original receipt, no second payment.
- Read `/api/bets`, wallet and ledger plus frontend history after reload; no invented winning status for loss/refund/technical hold release.

Record actual scratch database, run ID, references, received/applied identities, posting/transaction counts, available/held balances, obligation reconciliation, verifier and rebuild results. Use a new `_test` database isolated from both development and the other AI's scratch work; validate name before writes. Do not count JSON/stub checks or skips as PostgreSQL evidence.

## Completion

Done when supported original results and duplicate/conflict behavior pass through the real PostgreSQL path, customer views agree and unauthorized requests move no funds. This document contains no new runtime evidence. User progression signoff for prior tasks does not make untested correction, browser or supplier behavior verified.
