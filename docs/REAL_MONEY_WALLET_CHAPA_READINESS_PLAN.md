# Real-money wallet and Chapa readiness plan

**Scope update, 19 October 2026:** [Product scope and supplier boundaries](PRODUCT_SCOPE_AND_SUPPLIER_BOUNDARIES.md) supersedes production wallet ownership and supplier-selection assumptions below. The dated assessment and implementation evidence remain historical.

> Coordination update — 2026-10-18: use [BetConstruct / Rovva launch master plan](BETCONSTRUCT_ROVVA_LAUNCH_MASTER_PLAN.md) for the selected supplier, current work sequence and researched ELS reporting preparation. The assessment below is historical; Phase 1 identity and Phase 2 ledger work have advanced since it was written. See the Phase 2 implementation brief rather than rebuilding those components.

Status: planning only. Rovva remains fake-money and test-mode-only. This document is the current implementation baseline as of 2026-10-15; older roadmap documents are historical context, not proof of current readiness.

## Executive assessment

Rovva currently has a credible product prototype and a useful fake-money test harness, but it is not yet a production sportsbook or a production wallet. The UI is materially ahead of the operational and financial system underneath it. That is acceptable for this stage, provided we stop treating a convincing screen as evidence that the underlying money, odds, identity, and settlement systems are safe.

### What is working now

- A frontend and backend can run together locally in historical replay mode.
- The backend has real domain concepts for events, markets, selections, quotes, bets, wallets, ledger entries, settlements, chat, audit events, and odds snapshots.
- Bet placement and settlement are protected by idempotency/transaction logic in the backend path, and the fake-money replay can exercise pre-match/live-like states.
- The Chapa adapter is intentionally test-only. It keeps secrets on the server, creates hosted checkout sessions, verifies provider results before crediting, handles signed webhook input, and reserves fake-wallet funds for a test withdrawal.
- The frontend exposes useful pending/error states and can show wallet, bet, history, positions, replay, and payment surfaces.

### What is not proven or production-ready

1. **Identity isolation is incomplete.** Supabase/auth integration and protected-route logic exist, but the backend still has development paths and a final `demo-user` fallback. The PostgreSQL store also has methods whose default argument is `demo-user`. That is unacceptable for real accounts: a missing or malformed identity must fail closed, never select a shared demo wallet.
2. **The wallet model is not yet a complete money ledger.** The base wallet is primarily a balance plus append-only entries. Production needs explicit available/held/pending balances or an equivalent reservation ledger, immutable transaction IDs, balance invariants, corrections, and reconciliation states. Chapa's current test intent table has only a small state set (`initializing`, `pending`, `success`, `failed`) and is not enough for production reversals, refunds, returns, cancellations, manual review, or ambiguous provider responses.
3. **Provider reconciliation is not an operations system yet.** A signed webhook and a status check are necessary but not sufficient. Refund/reversal currently surfaces a reconciliation requirement; it does not yet provide a durable exception queue, controlled compensating ledger entry, operator workflow, and daily provider-to-ledger reconciliation.
4. **Odds and match state are separate dependencies.** The odds feed may be quota-limited or stale, while replay data is synthetic/recorded. A sportsbook needs a feed-health contract, quote timestamps, sequence/version, source, market suspension, result authority, and stale-price behavior. A graph changing in the UI is not proof that the price is current or executable.
5. **Settlement authority is not yet a production result service.** Demo/manual/replay settlement proves application mechanics, not the right to settle a real market. A real result source, postponed/abandoned match rules, void/refund rules, correction policy, and operator approval path are required.
6. **Risk is not yet a licensed sportsbook trading/risk service.** Current exposure, stake, and demo controls are useful test scaffolding. They are not automated liability management, accepted-price guarantees, trader controls, suspicious-activity controls, or provider execution/settlement responsibility.
7. **KYC/AML, age, responsible-play, sanctions, source-of-funds, customer-fund segregation, tax, complaints, and audit retention are not launch-complete.** Chapa Test Mode does not satisfy any of these obligations, and a Chapa merchant account is not sportsbook approval.
8. **Real-money operation is intentionally disabled.** `REAL_MONEY_ENABLED` is false. That is correct. Do not change it until the gates in this document are passed in writing.

### The product decision

Keep the existing UI/UX and keep Chapa Hosted Checkout as the initial payment rail for test work. It is the safest current boundary because payment-method authorization stays with Chapa and private credentials stay server-side. Consider Inline.js later only if it improves the experience without weakening provider ownership of authorization. Do not build direct Telebirr/CBE credential collection into Rovva. Do not present test checkout as a sportsbook-ready payment product.

### Evidence we need before calling the system ready

The following evidence, not screenshots, determines readiness:

- Two real authenticated test users can never read or mutate each other's wallet, bets, history, payment intents, limits, or withdrawals.
- Every accepted bet has one immutable quote, event/market/selection identity, acceptance timestamp, source, and settlement outcome.
- Every deposit/withdrawal has one internal transaction, provider reference, idempotency key, state history, and a reconciled ledger result.
- Restarting the backend during any pending payment, bet, or settlement does not lose state or double-credit funds.
- PostgreSQL concurrency tests show no negative available balance, double settlement, duplicate credit, or duplicate payout.
- A stale, suspended, changed, mismatched, unavailable, or corrected quote produces a clear and safe result.
- Daily reconciliation produces zero unexplained balance differences in the test environment.
- Legal counsel, the sportsbook provider, and the payment provider separately approve the intended product and money flow.

## The important boundary

Chapa Test Mode proves that our server can create a hosted payment session and reconcile a provider result. It does not authorize Rovva to accept gambling deposits, hold customer funds, or pay winnings. Chapa describes hosted checkout as initialize → checkout → redirect/webhook → server-side verification; redirects and browser callbacks are not proof of payment. The provider's high-risk-business requirements and Chapa's approval must be confirmed in writing before live use.

## What the current local build does

- Uses Chapa v2 hosted checkout from the backend.
- Keeps the private and encryption keys off the browser.
- Stores an internal merchant reference and provider reference.
- Verifies a deposit server-side before crediting the fake ETB wallet.
- Uses signed webhook handling and idempotent processing in the test adapter.
- Reserves fake-wallet funds before a test withdrawal and releases the reserve after a verified failure.
- Labels the entire path as test-only and rejects live credentials.

## What must be true before real money

### 1. Legal and commercial approval

Obtain current Ethiopian legal advice and written confirmation of the lawful operating model, license/application status, permitted betting products, customer-fund rules, tax/reporting duties, age rules, responsible-play requirements, and data-retention obligations. Ask Chapa whether it will underwrite a sportsbook/gambling merchant, which merchant category it will use, whether deposits and gambling winnings withdrawals are supported, who bears chargebacks/refunds, and whether a separate approved PSP or bank account is required. A Chapa account or test key is not approval.

### 2. Real identity and account scoping

Replace the development bypass with production authentication. Every wallet, ledger entry, bet, deposit, withdrawal, limit, KYC case, and support action must be scoped to an immutable internal user ID. Test with two users in separate browser sessions and prove that no balance, ticket, history, or payment reference crosses accounts.

### 3. Ledger and wallet controls

Keep integer minor-unit money and an append-only ledger. Add explicit transaction states: `created`, `pending`, `succeeded`, `failed`, `cancelled`, `reversed`, `refunded`, `held`, and `released`. Every external payment must have a unique internal transaction ID, provider reference, merchant reference, currency, expected amount, received amount, user ID, timestamps, and reconciliation status.

Never credit on a redirect, frontend callback, or unverified webhook. Verify the provider result, match amount/currency/merchant/user correlation, then post exactly one ledger credit. Never delete a ledger row to correct an error; post a compensating adjustment with an operator, reason, and audit event.

### 4. Deposit flow

1. Authenticated user opens Rovva's deposit UI and selects an amount.
2. Backend validates account status, currency, min/max limits, velocity limits, and idempotency key.
3. Backend creates a pending internal deposit transaction.
4. Backend initializes Chapa hosted checkout or an approved inline session.
5. Frontend opens the provider checkout. Chapa owns payment authorization.
6. Return URL is only a UX signal; webhook and/or server polling obtains the provider reference.
7. Backend verifies the provider transaction and compares amount, currency, merchant reference, and user correlation.
8. Backend posts one wallet credit and marks the transaction succeeded.
9. A reconciliation worker retries pending transactions and raises exceptions for unknown, duplicate, reversed, or amount-mismatched results.

### 5. Withdrawal flow

1. User passes identity, age, AML, account ownership, and responsible-play checks.
2. Backend checks available balance, locked stake, pending withdrawals, limits, velocity, and any cooling-off or source-of-funds rule.
3. Backend creates a withdrawal request and places the amount on hold; it must not silently debit final cash balance twice.
4. Operator/risk rules approve, reject, or queue the request.
5. Backend submits the payout with an idempotency key and provider reference.
6. Webhook/status verification determines success, pending, failure, cancellation, or ambiguous state.
7. Success consumes the hold; failure releases it; ambiguous transport failure remains pending until reconciled.
8. Every transition is visible to the user and exportable for support/regulatory review.

Do not implement automatic “instant withdrawal” until Chapa confirms the exact payout product, supported destinations, limits, settlement timing, fees, OTP/approval behavior, reversal behavior, and sportsbook eligibility.

## Chapa product decision

Hosted checkout is the correct first integration for a secure test and likely the safest production baseline. It gives Chapa control of payment-method authorization and avoids Rovva handling wallet credentials. Chapa also documents Inline.js/Popup options for a more in-page experience, but those remain provider-owned UI and still require server-side initialization, verification, and webhooks. Direct charge gives more UI control but requires separate integrations for each payment method and increases security, operational, and support burden. Do not collect Telebirr/CBE Birr credentials or OTPs in Rovva.

The next product decision is not “make checkout look like Stripe.” It is: hosted or inline UI, which payment methods Chapa approves for Rovva, who owns payout execution, and whether Chapa or another approved provider is the lawful customer-money rail.

## Required backend components

- Production authentication and session verification.
- User-scoped wallets and ledger rows with database transactions and row locks.
- Deposit and withdrawal state machines.
- Idempotency for every create, webhook, verify, retry, and payout request.
- Raw signed-webhook capture, signature verification, replay protection, and event deduplication.
- Provider adapter with no provider-specific code in frontend components.
- Reconciliation worker for pending and ambiguous provider states.
- Daily provider-to-ledger reconciliation and exception queue.
- Risk limits: deposit, withdrawal, stake, loss, velocity, device/account linkage, and exposure.
- KYC/AML/sanctions/account-ownership gates before real withdrawals.
- Operator audit log, permissions, manual review, adjustments, and exports.
- Monitoring for webhook delay, verification failures, balance breaks, duplicate references, and payout backlog.
- Secrets manager, separate test/live credentials, key rotation, restricted access, and redacted logs.

## Required frontend behavior

Keep Rovva's existing wallet UI. Add clear states rather than provider jargon:

- `Deposit started` with provider handoff and an explicit pending state.
- `Payment processing` while verification is incomplete.
- `Deposit credited` only after backend confirmation.
- `Deposit failed` with retry guidance and no wallet credit.
- `Withdrawal requested`, `Under review`, `Processing`, `Paid`, `Failed`, `Returned`, and `Cancelled`.
- Wallet balance shows available, held, and pending amounts separately.
- Transaction receipts show accepted amount, fee, provider status, reference, and timestamps.
- Never display a successful deposit merely because the user returned from Chapa.

## Test sequence before any live switch

1. Run the local recorded replay and Chapa Test Mode with fake ETB only.
2. Test success, cancellation, failure, timeout, duplicate click, refresh during checkout, return without webhook, duplicate webhook, forged signature, mismatched amount, mismatched currency, unknown reference, reversal, and provider outage.
3. Test two authenticated users concurrently.
4. Test withdrawal success, pending, failure, duplicate retry, insufficient balance, payout timeout, and account mismatch.
5. Restart the backend during every pending state and prove recovery from durable records.
6. Run ledger reconciliation after every scenario; expected unresolved balance breaks: zero.
7. Run concurrency tests against PostgreSQL, not only the in-memory replay store.
8. Verify logs contain no private key, phone number, account number, OTP, or full webhook payload containing sensitive data.
9. Conduct a security review and provider sandbox sign-off.
10. Only after legal, provider, KYC/AML, banking, operational, and reconciliation sign-offs should live credentials be introduced.

## Phased implementation plan

The phases below are deliberately ordered around failure risk. Payment polish and sportsbook breadth come after identity, accounting, quote integrity, and settlement are trustworthy.

### Phase 0 — Establish one source of truth

**Time:** today to 2 days.

**Goal:** stop confusing demo capability with production capability.

**Implementation:**

- Keep three explicit modes: `historical_replay`, `provider_test`, and `production`.
- Make the mode visible in the UI and API health response; never label replay or test prices as live.
- Create a short environment matrix documenting database, auth, feed, payment provider, webhook URL, and whether money is real for each mode.
- Add a feed-health object to every market response: source, observed-at, quote-updated-at, match-state-updated-at, stale-after, suspended, and reason.
- Add an automated “demo data reset” command that clears only synthetic data and cannot touch production resources.

**Exit criteria:** a tester can identify the source and freshness of every displayed event, quote, wallet balance, and payment; no screen implies real wagering.

### Phase 1 — Close the identity and tenancy boundary

**Time:** 3–7 days.

**Implementation:**

- Remove the final `demo-user` fallback from all production account routes and PostgreSQL store methods. Missing identity becomes `401`; mismatched identity becomes `403`.
- Require a verified backend session/token for wallet, bets, ledger, positions, history, deposits, withdrawals, chat posting, and account export.
- Keep local skip-login only behind an explicit development flag and a synthetic-user namespace.
- Add database constraints and tests that every financial row references the intended user and cannot be queried by another user.
- Test two browser sessions, expired tokens, logout/login, refresh, concurrent requests, and direct API access without the frontend.
- Persist account identity across refresh in production-shaped auth; document that local dev reset may intentionally clear it.

**Exit criteria:** two-user isolation test passes against PostgreSQL; no account endpoint can return shared seeded data when auth is absent; logout removes access immediately.

#### Phase 1 implementation brief: exact scope

**Objective:** preserve the current frictionless fake-money demo while making the identity model match the production shape. A fake user must be a distinct account principal, not a globally shared wallet disguised as a user. Sportsbook events, markets, and public odds remain readable without login; bets, wallet, ledger, history, withdrawals, and private squad actions belong to one principal.

**Current code landmarks:**

- Backend request identity and route policy: `rovva-bet-backend/server/index.js` (`developmentUserFrom`, `protectedRoute`, `personalAccountRoute`, `req.userId`).
- Supabase token verification: `rovva-bet-backend/server/auth.js`.
- PostgreSQL account reads/writes: `rovva-bet-backend/server/postgresStore.js` (`user`, `wallet`, `bets`, `bet`, `ledger`, and squad methods currently default some `userId` parameters to `demo-user`).
- Local browser identity and skip-login: `RovvaBetApp/src/api/client.js` and `RovvaBetApp/src/main.js` (`rovva-dev-user`, `X-Rovva-Dev-User`, `skipAuthForDevelopment`).
- Database account relationships: `rovva-bet-backend/db/schema.sql` and migrations. Financial records already carry `user_id` directly or link through the user's wallet; retain that model and tighten constraints.
- Existing protection tests: `rovva-bet-backend/test/accountPrivacy.test.js`, plus wallet, bet, Chapa, squad, and PostgreSQL store tests.

**A. Define one identity contract**

- Use `userId` as Rovva's immutable internal principal ID everywhere financial ownership is checked. Provider auth subject remains an identity attribute (`authProvider` + `authSubject`) and should not be repeated as a different ownership key in bets or wallet rows.
- Add one backend helper such as `resolveRequestPrincipal(req)` that returns a tagged principal `{ userId, kind: 'authenticated' | 'development' | 'simulation' }` or throws. Do not let route handlers invent user IDs or fall back to a default.
- Classify routes explicitly as `public`, `account`, `development-only`, `simulation-internal`, or `provider-webhook`. Do not infer authorization from a broad path prefix alone. Webhooks use provider signature + stored transaction lookup; they do not impersonate a customer.
- For every `account` route, missing or invalid identity returns `401`. A valid user trying to access another user's resource gets `404` for private-resource lookup (avoid confirming another account's object exists) or `403` for a clearly forbidden operation.

**B. Keep skip-login useful, but make fake identities isolated**

- Replace the fixed browser value `demo-user` with a generated local development account ID, for example `dev:<uuid>`. Keep it in `sessionStorage` so the same tab/session can refresh and retain its fake wallet, while a separate browser session receives a different identity.
- The backend accepts this only when `NODE_ENV !== 'production'`, `ROVVA_DEV_AUTH=1`, and request origin is local. Validate the ID format and namespace; never accept arbitrary user IDs as an authentication substitute.
- Make the UI label explicit: “Development account · fake ETB”. A developer-only “reset this fake account” action may reset only that account's synthetic data.
- Keep simulation actors separate (`sim:<run-id>:<actor-id>` or an equivalent namespace) and write-proof them so the internet cannot claim a simulation identity. Simulation crowd accounts must never resolve to the real developer or authenticated user.
- Do not let anonymous historical replay silently share a wallet. Anonymous users can inspect public replay markets; to place fake bets they use the isolated development account. If a public scripted scenario needs an account, it receives a scenario-scoped synthetic principal.

**C. Make account routes fail closed**

- Remove `|| 'demo-user'` from `req.userId`. Resolve the principal before entering account handlers; if a protected route has no accepted principal, stop with `401`.
- Remove implicit `demo-user` defaults from PostgreSQL store methods. Require `userId` as a non-empty argument and throw on omission. This catches future route bugs at the store boundary too.
- Audit every read and mutation: `wallet`, `ledger`, bets and bet detail, positions/history, Chapa intents/status, withdrawal creation/status, private squad membership, and user-specific exports. Every query must include the resolved `userId` or join through a row owned by it.
- Preserve public event/market/odds endpoints and public squad pages where product rules allow. Public visibility must never make a wallet, private message, or account history public.
- Treat Chapa callback/webhook references as untrusted until signature/status verification. Resolve the intent by its unique merchant reference, then take `userId` from that durable intent row—not from callback parameters.

**D. Enforce tenancy in PostgreSQL**

- Require a unique wallet key for `(user_id, currency)` (or the existing intended one-wallet-per-user constraint), and ensure all wallet-ledger and bet relationships preserve ownership.
- Make bet idempotency unique per user, not global: use a unique `(user_id, idempotency_key)` constraint. Current schema has a globally unique bet idempotency key; change only with a migration that safely handles existing demo rows.
- Where practical, add composite ownership constraints/FKs, such as `(wallet_id, user_id)` references, so a ledger row cannot link a user's bet to another user's wallet. Validate existing records before applying constraints.
- Evaluate PostgreSQL Row-Level Security as defense in depth after application scoping is correct. Do not treat RLS as a substitute for route authorization, and do not enable it until migrations, pooled connection identity, webhook jobs, and simulation jobs have a tested policy.
- Keep public market tables separate from customer-owned tables. Provider feeds update shared event/market/quote data; they must never write a customer's wallet or account identity.

**E. Create explicit test profiles and test evidence**

- Keep unit tests with deterministic IDs such as `test:user-a`; keep runtime development IDs random and session-scoped. Never use a single `demo-user` fixture to model multiple customers.
- Add tests for: unauthenticated access to every financial route (401); authenticated user A cannot fetch/update user B's bet, wallet, ledger, or Chapa intent; same idempotency key from A and B does not collide; forged dev header is rejected in production and when dev auth is off; invalid/expired Supabase token fails closed; local skip-login remains usable in dev; two local browser sessions get separate fake wallets; webhook uses intent ownership rather than submitted user ID.
- Run the same isolation suite against PostgreSQL migrations and store methods, not only mocked handlers. Check existing seed/reset scripts so reset does not merge accounts or delete real user data.
- Add a test-only diagnostic endpoint or structured startup log that reports mode and auth mode, never token contents or secrets. Example: `{ dataMode: 'historical', authMode: 'development', payments: 'test' }`.

**Recommended naming so future sportsbook integration is easy to locate:**

- Backend identity boundary: `server/security/requestPrincipal.js` and `server/security/routePolicy.js`.
- Keep auth-provider mechanics under `server/auth.js`; it verifies identity but does not decide business ownership.
- Keep sportsbook integration under `src/providers/sportsbook/` (provider adapters) and `src/application/betting/` (acceptance/risk use cases). Those modules receive a resolved `userId`; they never parse auth headers.
- Keep wallet/account use cases under `src/application/wallet/` and durable records under `server/postgresStore.js` until extraction is justified. The provider adapter must call a wallet use case, never update balances directly.
- Name user-owned database fields `user_id`; name provider identity fields `auth_provider` and `auth_subject`; name synthetic identities by namespace (`dev:` and `sim:`). Avoid vague fields such as `owner`, `account`, or `customer` when their meaning differs.

**How deep Phase 1 should go:** finish all ownership checks and isolated fake accounts, but do not build full KYC, multi-tenant administration, PostgreSQL RLS, or real-money sessions in this phase. Those need distinct policies and operational review. Phase 1 establishes a correct principal boundary so later odds, bet, wallet, and sportsbook-provider code can rely on it without knowing whether the principal is authenticated or a local fake user.

**Definition of done:** an anonymous visitor can browse markets but cannot read or mutate personal financial data; a local developer can skip login and bet with fake ETB; two separate local sessions have separate user IDs, wallets, bet history, and payment intents; authenticated users are scoped by verified Supabase identity; provider callbacks can affect only the internally stored intent owner; and PostgreSQL rejects ambiguous ownership or duplicate per-user operations.

### Phase 2 — Build the production-shaped ledger and wallet state machine

**Detailed brief:** see [PHASE2_LEDGER_WALLET_STATE_MACHINE.md](PHASE2_LEDGER_WALLET_STATE_MACHINE.md) (current-code findings, double-entry model, state graph, module layout, sub-phases 2A–2G, tests, and five decisions needed before starting). The bullets below are the summary.

**Time:** 5–10 days.

**Implementation:**

- Model available, held, pending, and settled amounts through explicit balances or reservation entries; never infer them from UI state.
- Add immutable `financial_transactions`/state-history records for deposits, withdrawals, bets, returns, refunds, corrections, and fees.
- Add a unique transaction key and provider correlation key to every external-money operation.
- Define allowed state transitions and reject illegal transitions at the database/application boundary.
- Add balance invariants: no negative available funds, no double release, no credit without verified source, and every balance change has one ledger entry.
- Replace the narrow Chapa intent states with production-capable states including `created`, `pending`, `submitted`, `succeeded`, `failed`, `cancelled`, `expired`, `reversed`, `refunded`, `held`, `released`, and `reconciliation_required`.
- Add correction entries instead of updating/deleting historical money rows.

**Exit criteria:** property/concurrency tests pass; replaying the same callback, webhook, retry, or payout response is harmless; a full ledger rebuild reproduces the stored balance exactly.

### Phase 3 — Make quote acceptance and bet lifecycle authoritative

**Time:** 7–14 days.

**Implementation:**

- Give every quote a source, provider event/market ID, selection ID, version/sequence, observed time, expiry/stale deadline, and normalized odds.
- At bet acceptance, lock and store the accepted quote—not the currently displayed quote. Return a structured result: accepted, price changed, suspended, stale, market closed, insufficient funds, or already submitted.
- Make frontend retries reuse the same idempotency key; never create a second bet on a timeout.
- Enforce one-at-a-time singles in the current product as intended; defer accumulators, opposing selections, and cash-out until the risk/settlement model is separately specified.
- Add explicit pending/accepted/rejected/voided/settled/cashed-out states and show the relevant reason in the UI.
- Add a quote-change preview and a short acceptance window only if the provider contract supports it; do not silently accept a worse price.

**Exit criteria:** a price change cannot create a phantom bet or a duplicate bet; a stale/suspended quote is rejected predictably; accepted odds never mutate in history; settlement is idempotent.

### Phase 4 — Add sportsbook feed, match-state, and settlement services

**Time:** 7–14 days after Phase 3; provider-dependent.

**Implementation:**

- Use separate adapters for event catalogue, odds, live match state, and final results. Do not assume one odds API supplies all four reliably.
- Normalize provider IDs into internal event/market/selection IDs and retain the raw provider payload for audit with sensitive data removed.
- Add polling/webhook scheduling, backoff, quota accounting, stale detection, suspension, provider outage handling, and provider clock normalization.
- Select a written result authority and implement postponed, abandoned, interrupted, corrected, and no-result rules per sport/market.
- Add a settlement queue that waits for authoritative result data, applies the market rules, and requires manual review for ambiguous cases.
- Store odds snapshots as history, but label synthetic replay versus observed provider data.

**Exit criteria:** a recorded match can run from pre-match through final whistle and settle wins, losses, voids, and postponements; a provider outage pauses acceptance without corrupting existing bets; historical charts show actual snapshot timestamps rather than fabricated interpolation.

### Phase 5 — Harden Chapa Test Mode and payment reconciliation

**Time:** 5–10 days; can run in parallel with Phases 3–4.

**Implementation:**

- Keep the current Rovva wallet UI, but show available/held/pending balances and transaction status separately.
- Implement the full test matrix: success, cancellation, timeout, return without webhook, duplicate webhook, forged signature, mismatched amount/currency/reference, unknown reference, provider reversal/refund, duplicate withdrawal, insufficient balance, payout pending, payout failure, and backend restart.
- Add a durable webhook inbox with signature result, event hash, first-seen time, processing result, and replay protection.
- Add a reconciliation worker and operator-visible exception queue. Unknown or ambiguous provider responses must remain pending/reconciliation-required, never auto-credit.
- Require HTTPS for deployed callbacks; use a temporary tunnel only for local manual tests.
- Confirm Chapa's supported payout product, payout destinations, limits, fees, timing, OTP/approval behavior, reversal semantics, and sportsbook eligibility in writing.

**Exit criteria:** every test scenario ends in a deterministic internal state; the provider test dashboard and Rovva ledger reconcile; no secret or sensitive payment payload appears in logs.

### Phase 6 — Risk, compliance, and operations

**Time:** 2–4 weeks, largely external and policy-dependent.

**Implementation:**

- Define age/identity verification, KYC tiers, sanctions/PEP screening, AML transaction monitoring, source-of-funds rules, account ownership, self-exclusion, cooling-off, deposit/loss/stake limits, and underage controls.
- Add risk controls for per-user, event, market, selection, sport, provider, and global liability; include manual trading suspension.
- Add operator roles, four-eyes approval for adjustments/payout overrides, support views, immutable audit logs, exports, retention/deletion rules, and incident runbooks.
- Add metrics and alerts for quote freshness, suspended markets, webhook lag, pending payouts, reconciliation breaks, duplicate requests, negative-balance attempts, feed quota, settlement backlog, and auth failures.
- Complete threat modeling, secret rotation, dependency scanning, rate limits, CORS/CSRF review, secure headers, backups, restore drills, and penetration testing.

**Exit criteria:** an operator can explain and reproduce every balance and settlement; high-risk actions are permissioned and audited; controls are tested with deliberately suspicious scenarios.

### Phase 7 — Provider and legal launch gate

**Time:** external dependency; begin in parallel, do not code around it.

**Required written approvals:**

- Ethiopian legal counsel and regulator-approved operating model, licence status, permitted products, tax, customer-fund, age, responsible-play, AML, data, and reporting requirements.
- Sportsbook/trading provider contract covering event/odds rights, live data, quote acceptance, risk/liability, execution, settlement, result corrections, SLAs, markets, territories, and commercial limits.
- Chapa or another approved PSP confirmation that the merchant/product category may accept deposits and pay sportsbook winnings, with payout and chargeback responsibility defined.
- Banking/customer-fund arrangements and operational ownership for safeguarded funds.

**Exit criteria:** written approvals exist, live credentials are issued to a secret manager, production endpoints are separate from test, and a controlled canary is approved. If any provider declines the category, keep the adapter interface and select a compliant alternative; never bypass the restriction.

### Phase 8 — Controlled launch and post-launch controls

**Implementation:**

- Launch with restricted geography, markets, stakes, users, and payment limits.
- Enable real money only through a feature flag guarded by environment, provider approval, operator authorization, and database configuration.
- Run a small canary, reconcile every transaction, monitor payout latency and feed health, and keep an immediate kill switch that suspends acceptance without losing settled records.
- Expand markets and limits only after measured evidence: zero unexplained ledger breaks, acceptable quote freshness, stable settlement, successful withdrawals, support response, and no unresolved high-risk compliance incidents.

**Exit criteria:** real-money operation is boring and explainable. If the system cannot answer “why did this user’s balance change?” from durable records, it is not ready to scale.

## Work that should not happen yet

- Do not switch Chapa from Test to Live.
- Do not store real customer funds or real KYC documents in the current demo environment.
- Do not advertise synthetic replay or quota-limited provider odds as live data.
- Do not add accumulators, opposite-outcome bundles, cash-out, or automated liability trading before their accounting and settlement rules are specified.
- Do not collect Telebirr/CBE credentials, OTPs, or bank credentials in Rovva.
- Do not use a frontend redirect as proof of payment or a displayed quote as proof of acceptance.

## Current next move

Do not switch Chapa to Live and do not accept real funds. First complete the multi-user production identity boundary and the durable deposit/withdrawal transaction model on PostgreSQL, then run the failure matrix above against Test Mode. In parallel, request written confirmation from Chapa about sportsbook eligibility and payouts. If Chapa will not support the category, keep the adapter provider-neutral and evaluate an approved alternative; do not work around the restriction.

Sources: [Chapa v2 Accept Payments](https://docs.chapa.global/docs/v2/integrations/accept-payment), [Chapa v2 Verify Payments](https://docs.chapa.global/docs/v2/integrations/verify-payment), [Chapa v2 Inline.js](https://docs.chapa.global/docs/v2/integrations/inline-js), [Chapa Direct Charge](https://developer.chapa.co/charge/initiate-payments), and [Chapa Security Guide](https://docs.chapa.global/docs/v2/security/security-guide).
