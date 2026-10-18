# Rovva wallet payments: Chapa integration and sportsbook boundary

**Prepared:** 13 October 2026  
**Status:** Implementation plan; no Chapa integration or real-money payment is enabled by this document.  
**Scope:** Mobile-first web UI, Rovva backend wallet/payment records, Chapa hosted checkout and transfers, and the later sportsbook trading/settlement boundary.

## Decision and hard gates

Use Chapa's hosted checkout for deposits and its transfer API for payouts only if Chapa confirms in writing that it will support Rovva's exact business model and money flow. Chapa's published merchant terms list quasi-cash/stored-value activity as prohibited, while also describing pre-approval requirements for some merchant/submerchant categories. The public material does not clearly resolve eligibility for a licensed sportsbook wallet. Obtain a written answer from Chapa before sending betting-related live funds through the service. A normal merchant account, test key, or successful sandbox transaction is not evidence of approval.

The second independent gate is lawful authorization in Ethiopia. Keep all present activity fake-money only. Do not accept, custody, withdraw, or wager real customer funds until local counsel and the regulator establish the lawful route and Chapa and any sportsbook supplier approve the use case.

The product should own the customer wallet ledger and payment state. Chapa is a payment rail, not Rovva's wallet, sportsbook, odds feed, trading/risk engine, or settlement authority. A sportsbook provider may separately own odds, bet acceptance, and event settlement. Keep these systems linked by durable references and reconciled records.

## Current project position

- The current wallet screens, ETB display, payment-method selection, and transaction history are useful UI scaffolding. They do not constitute a Chapa integration.
- The current app has a separate backend, authenticated wallet endpoints, fake-money bet ledger, and PostgreSQL persistence paths. Their production readiness and database-backed test status still need a deliberate verification pass.
- The frontend must never call Chapa with a secret key or decide that a deposit succeeded from a return URL, browser state, or webhook body.
- The minimum safe integration is a thin server-side payment module plus durable payment records and wallet ledger postings. It does not require microservices.

## Chapa API facts confirmed in official documentation

### Deposit / pay-in

Hosted checkout initialization:

```text
POST https://api.chapa.co/v1/transaction/initialize
Authorization: Bearer <secret-key>
Content-Type: application/json
```

Documented fields include:

| Field | Use |
|---|---|
| `amount` | Amount to charge; send a decimal string derived server-side from integer minor units. |
| `currency` | `ETB` or `USD` per the accept-payment documentation. Rovva wallet initially uses ETB. |
| `tx_ref` | Merchant-generated unique reference; create and persist before calling Chapa. |
| `callback_url` | Server callback that receives the payment return and initiates verification. |
| `return_url` | Customer redirect destination; presentation only, never proof of payment. |
| `email`, `first_name`, `last_name`, `phone_number` | Customer details; phone is described as required for risky businesses and, when sent, expected in local 09/07 10-digit format in the docs. Confirm exact validation with Chapa. |
| `customization` | Optional title/description/logo fields for checkout. |
| `meta` | Optional receipt metadata/invoices; do not put secrets or unnecessary personal data here. |

Successful initialization returns `data.checkout_url`; redirect the user to this hosted URL. Chapa says the callback can receive `trx_ref`, `ref_id`, and a status, and separately supports asynchronous webhooks. Verify the transaction server-side before crediting. [Accept Payment](https://developer.chapa.co/integrations/accept-payments) [Verify Payment](https://developer.chapa.co/integrations/verify-payments)

Verify endpoint:

```text
GET https://api.chapa.co/v1/transaction/verify/{tx_ref}
Authorization: Bearer <secret-key>
```

### Deposit webhook

Configure a public HTTPS endpoint in the Chapa dashboard. The documentation describes transaction events such as `charge.success`, `charge.failed/cancelled`, refund and reversal events. Verify `chapa-signature` and/or `x-chapa-signature` against the configured webhook secret using the raw request body as specified by Chapa; use a timing-safe comparison. Re-query the verify endpoint before any wallet credit. Persist event ID/reference and make processing idempotent. Chapa documents retries every 10 minutes, up to 10 attempts over 72 hours if it does not receive HTTP 200. [Webhooks](https://developer.chapa.co/integrations/webhooks)

### Payout / withdrawal

Transfer initiation:

```text
POST https://api.chapa.co/v1/transfers
Authorization: Bearer <secret-key>
Content-Type: application/json
```

Required fields documented: `account_number`, `amount`, and `bank_code`. Optional fields include `account_name`, `currency` (defaults to ETB; docs list ETB/USD but the responses page says transfer API currently supports ETB only), and merchant-unique `reference`. In test mode, `status` can simulate `success`, `failed`, or `pending`. Never send that test-only control from a production client.

Verify transfer:

```text
GET https://api.chapa.co/v1/transfers/verify/{reference}
Authorization: Bearer <secret-key>
```

Payouts are asynchronous: request → OTP or server approval → approval status → queue → transfer response. Chapa can send `payout.success` and `payout.failed/cancelled` events. Confirm account ownership/name and bank code before initiating. A transfer request requires sufficient merchant available balance. The current docs' responses page reports transfers Monday–Saturday, 08:30–16:30; verify timezone, holidays, and current operating windows with Chapa before displaying an ETA. [Transfers](https://developer.chapa.co/transfer/transfers) [Verify Transfers](https://developer.chapa.co/transfer/verify-transfers) [Webhooks](https://developer.chapa.co/integrations/webhooks)

### Method limits and fees

Chapa's payment-method table currently lists method-specific minima/maxima. Examples include Telebirr pay-in/payout 1–75,000 ETB; CBE Birr pay-in 1–150,000 and payout 1–300,000 ETB; and bank transfer limits that vary by bank. Treat these as indicative documentation, not a Rovva promise: fetch/confirm current supported methods, merchant-specific caps, account eligibility, and fees with Chapa. [Payment Methods](https://developer.chapa.co/payment-methods)

Chapa's public pricing page currently advertises 2% domestic and 1% international per successful transaction, with caveats about change and custom volume terms. The checkout/verification response also returns `charge`. Do not hard-code or promise a fee in Rovva until Chapa confirms the commercial schedule, who bears the fee, refund treatment, and any transfer fee for Rovva's merchant account. Show the verified amount, fee, and net amount in the receipt. [Chapa Pricing](https://chapa.co/pricing) [Responses](https://developer.chapa.co/integrations/responses)

## Product architecture

```text
Rovva mobile/web UI
  ├─ POST /api/wallet/deposits ──> Rovva payment service ──> Chapa initialize
  ├─ GET  /api/wallet/payments/:id <── authoritative Rovva status
  └─ POST /api/wallet/withdrawals ─> wallet hold + payout review ─> Chapa transfer

Chapa callback/webhook ──> signature check ──> provider verification ──> idempotent state transition
                                                        │
                                                        └─> wallet journal posting

Sportsbook provider (later) ──> bet acceptance/results
                                  │
                                  └─> separate bet ledger entries; never a Chapa payment callback
```

Use one modular backend with isolated `payments/chapa`, `wallet`, and `sportsbook` modules. Keep secrets in server environment/secret manager. Do not bundle secret keys in Vite variables, mobile binaries, browser storage, source maps, URLs, logs, analytics, or error reports. A Chapa public key may be used only where its documented client integration requires it; the recommended hosted-checkout path can keep all Chapa API calls server-side.

## What can be built in the frontend now

This work can be completed without secrets or provider calls:

- Mobile-first deposit and withdrawal request screens, amount entry, ETB formatting, method selection and form validation.
- Clear states: `not available`, `ready`, `submitting`, `redirecting`, `pending`, `succeeded`, `failed`, `cancelled`, `reversed`, `under review`.
- Deposit result screen that says “Payment is being confirmed” until Rovva backend reports verified success.
- Withdrawal receipt/history with “requested”, “processing”, “paid”, “failed”, and “returned to balance” states.
- Confirmation/review screens showing requested amount, estimated fees only when configured, and amount expected to reach the wallet/account.
- Method availability and limits supplied by Rovva API/config rather than hard-coded assumptions.
- Accessibility, slow network, offline, double tap, back-navigation, refresh, and app-resume behavior.
- Fake-money-only preview mode with unmistakable labeling; no fake entry should appear as an actual Chapa payment.

Frontend must not: mark wallet funds spendable on redirect; compute authoritative available balance; choose `tx_ref`; set user identity/meta; call verify/transfer endpoints with secrets; approve a payout; or accept bank details as verified solely because the form passed client validation.

## Backend and persistence to build before connecting Chapa

### Data records

Create provider-neutral records with at least:

- `payment_intent`: internal ID, user ID, direction (`deposit`/`withdrawal`), currency, requested amount in integer minor units, state, idempotency key/fingerprint, created/updated times.
- `provider_attempt`: provider name, operation, unique merchant reference, provider reference, request/response status codes, safe error category, attempt count, timestamps. Never persist authorization headers or full sensitive payloads.
- `payment_event`: provider event/reference, signature-verified flag, raw-body hash or appropriately protected payload, receive time, processing state, dedupe key.
- `wallet_reservation`: withdrawal amount held, reference, state, expiry/review metadata.
- `ledger_entry`: immutable signed movement with user/wallet, currency, minor units, balance-after projection, linked internal payment/bet ID, unique idempotency key and audit correlation.
- `audit_event`: actor, action, reason, entity, timestamp, correlation ID, before/after state, operator identity where applicable.

Store only the minimum beneficiary data needed for payout; encrypt sensitive account details at rest, mask them in UI/logs, restrict access, and define deletion/retention after legal review. Provider metadata should contain an opaque Rovva payment ID rather than sensitive identity data.

### API surface owned by Rovva

```text
POST /api/wallet/deposits
GET  /api/wallet/payments/:paymentId
GET  /api/wallet/ledger
POST /api/wallet/withdrawals
GET  /api/wallet/withdrawals/:withdrawalId
POST /api/webhooks/chapa
POST /api/internal/payments/reconcile   (operator/job only)
```

All account routes require authenticated server-verified identity and user ownership. Enforce CSRF protection for cookie sessions, request size/rate limits, input validation, idempotency keys, structured redacted logs, and per-user authorization. Webhook routes use signature validation plus provider verification; do not use browser session auth for webhooks.

### Deposit state machine

`created → initializing → checkout_ready → pending → succeeded | failed | cancelled | expired → reversed/refunded`

- Create internal row and unique `tx_ref` before calling Chapa.
- On Chapa timeout, retain `initialization_unknown`; do not create a new reference blindly. Reconcile by the original reference or safely retry according to Chapa idempotency/reference behavior.
- Credit only after verify response matches expected `tx_ref`, user mapping, currency, and amount. Compare exact minor units; handle documented charge/net fields separately.
- In one database transaction: mark deposit verified and create one ledger credit with a unique payment reference. Duplicate callback/webhook/worker attempts return the original result without a second credit.
- If webhook arrives before callback, process normally. If callback arrives before webhook, process normally. Out-of-order failed then success or reversed events must follow an explicit allowed transition and be re-verified.
- A user closing checkout or returning to the app is not proof of failure. Keep pending and poll Rovva status with backoff; provide “Still checking” and support reference.
- If provider says success but amount/currency/ref/user mismatch, quarantine for review; do not credit.
- If a verified payment is later reversed/refunded, post a compensating journal entry and apply a responsible policy for already-spent funds; never delete the original credit.

### Withdrawal state machine

`requested → eligibility_review → funds_held → submitted → approval_pending/processing → paid | failed | rejected → hold_released`

- Atomically validate available balance and place a hold before submitting a payout. Prevent concurrent requests from reserving the same funds.
- Require step-up authentication and, until risk policy is established, manual operator approval. Apply cooling-off, identity/name match, velocity, daily caps, account-change review and fraud checks only as policy is approved.
- Persist request/reference before calling Chapa. On timeout, mark `submission_unknown`, keep funds held and verify/query before any retry. A timeout is not a confirmed failure.
- Mark paid only from a verified successful transfer. Release the hold once after verified failure/rejection. Keep held on pending/unknown.
- Use maker-checker controls for operator approval, immutable reason codes, restricted roles, and an audit trail. Never let the browser call Chapa transfer directly.
- Keep `Chapa merchant available balance` separate from player wallet liabilities. Reconcile both daily; a payout can fail from insufficient merchant balance even if the customer's wallet has funds.

## Edge cases and required outcomes

| Case | Required Rovva behavior |
|---|---|
| Duplicate submit/double tap | Same idempotency response; one intent/reference; no duplicate provider call or ledger posting. |
| Chapa initialize 400/401/404 | Show a safe actionable error; store provider category; do not expose provider response/key. Check required fields, wrong mode key, currency, API disabled, account eligibility. |
| Network timeout after initialize/transfer | Mark ambiguous; reconcile the same reference; no blind second transaction. |
| User abandons hosted checkout | Keep pending until verified terminal state or expiry policy; do not infer cancelled from navigation. |
| Callback says success but verify is pending/not found | Do not credit; retry status check with backoff. |
| Wrong amount, currency, `tx_ref`, mode, or account association | Quarantine, no wallet credit/payout completion, alert operations. |
| Duplicate/out-of-order webhooks | Signature verify, dedupe, state-transition validation, verify current provider status; exactly-once ledger effect. |
| Invalid signature or malformed body | Reject; no side effect; security event with redacted metadata. Preserve exact raw bytes for signature validation. |
| Chapa retries because endpoint did not return 200 | Handler durably accepts/dedupes, responds quickly after durable enqueue; monitor retry queue/dead letters. |
| Payment pending/USSD OTP timeout or wrong OTP | Remain pending then terminal fail only after verified provider state; allow user to retry as a new intent when safe. |
| Charge/fee differs from estimate | Show provider-confirmed gross, charge and net; ledger only the agreed wallet credit amount. |
| Refund/reversal/chargeback | Append compensating movement; freeze/escalate account as policy allows; never erase audit history. |
| Payout destination invalid/name mismatch | Reject before provider request when possible; keep user funds available or release hold; explain correction path. |
| Payout pending/outside transfer hours | Show pending and no instant promise; retain hold until verified terminal state. |
| Chapa merchant balance low | Keep payout pending/rejected according to provider response; do not consume player balance; alert treasury/operator. |
| Transfer API disabled or restricted bank | Fail safely and surface a supportable reason; do not silently switch destination. |
| Concurrent withdrawals and bet placement | One atomic available-balance calculation across all wallet reservations and bet debits. |
| App refresh, logout, multi-device | Server status remains source of truth; no local-only transaction success. |
| Provider outage or rate limit | Circuit/backoff, preserve pending records, no transaction duplication, operator alert. |
| Unsupported account/jurisdiction/business category | Disable real payment rails and escalate to compliance/provider; do not route around restrictions. |

## Integration phases and exit tests

### Phase 0 — Provider and legal eligibility (before live payment code)

Ask Chapa for written answers covering sports betting/prediction product eligibility; wallet balance as stored value; deposit then withdrawal to player; licensing prerequisites; merchant category/underwriting; submerchant/payment-facilitator classification; allowed ETB methods; transfer permissions; fees and who pays them; refund/chargeback responsibility; settlement timing; support/SLA; test-to-live criteria; and whether sports betting funds are allowed under their current terms. Separately confirm Ethiopia's authorization path with counsel/regulator. **Exit:** documented approvals and clear permitted flow. If Chapa declines, continue frontend fake-money work and evaluate a provider whose written policy permits the use case.

### Phase 1 — Frontend-only payment UX (now)

Refine screens/states using mock API responses. Do not display real Chapa availability or call Chapa. **Exit:** mobile UI handles pending, failed, cancelled, retry, back navigation, refresh, offline and receipts; clear demo labeling.

### Phase 2 — Rovva wallet/payment foundations

Add durable payment intents, provider attempts/events, holds, idempotency, ledger postings, authorization, audit, admin reconciliation and migration tests. Implement a fake payment adapter to exercise the same contracts. **Exit:** duplicate/out-of-order callbacks and crash/restart tests reconcile with zero unexplained balance differences.

### Phase 3 — Chapa sandbox adapter

Only after merchant access and permission to test this use case, configure server-side test keys, initialize hosted ETB checkout, callback/webhook verification, status checks, and test-mode transfer behavior. Store no secret in frontend. Use provider test phone numbers/cards from current docs. **Exit:** test deposits credit once, failed/pending paths remain correct, withdrawals hold/release correctly, signatures/retries work, and records reconcile.

### Phase 4 — Sportsbook integration seam (supplier sandbox)

Keep payments and betting separate. A licensed sportsbook/managed trading provider returns quote/accept/reject/ticket state; authoritative sports data returns event/results; Rovva records accepted ticket and customer-facing wallet movements. Deposit success can increase cash available, but only the sportsbook acceptance contract can accept a wager. Settlement comes from the agreed authoritative result/trading provider; Chapa is not a bet settlement source.

Required mapping: `Rovva user ↔ Rovva wallet ↔ deposit/payout reference ↔ sportsbook customer/ticket reference`, with no provider being allowed to change another subsystem's ledger. Reconcile deposits, available/reserved funds, accepted stakes, payouts, withdrawals, provider balance and fees.

### Phase 5 — Production readiness and launch gate

Complete independent security review, restore drills, load/concurrency tests, incident procedures, privacy/retention review, KYC/AML/age/eligibility policies, responsible-gambling controls, finance reconciliation, operational staffing, supplier contracts, local legal approvals, Chapa live merchant approval and payment-method certification. Enable live transactions only after signed approvals and deployment-specific controls; test keys and live keys must never be mixed.

## Provider questions to send Chapa

1. Do you onboard or process funds for a licensed sportsbook/prediction operator serving users in Ethiopia?
2. Are customer wallet deposits followed by later wagering and withdrawals considered prohibited stored-value/quasi-cash activity under your terms?
3. What exact Ethiopian license/approval documents and business category do you require before sandbox or live processing?
4. Are we permitted to pay winnings and customer withdrawal requests through `/v1/transfers`, or only merchant/vendor payouts?
5. Which mobile money and bank methods are enabled for our merchant account for pay-in and payout, and what are the per-transaction/daily limits?
6. Provide the full fee schedule for pay-ins, payouts, refunds, reversals and chargebacks, including fee bearer and settlement timing.
7. What are current transfer hours, weekends/holidays, SLA, pending-state behavior, webhook retry policy, idempotency guarantees, and status-query retention?
8. How do we validate beneficiary ownership/name? Which banks/wallets require OTP, server approval, or other extra approval?
9. Are IP allowlisting, webhook signing, payout approval URL and role separation available on our account?
10. Does Chapa offer a transaction sandbox with realistic pending/failure/reversal cases and a separate payout sandbox?
11. What data protection, retention, cross-border processing, dispute and audit obligations apply to Rovva?

## Current implementation order for Rovva

1. Get written Chapa eligibility and Ethiopian legal answers before presenting Chapa as the intended live rail.
2. Keep real deposit and withdrawal buttons disabled; refine the mobile payment state UX with mock responses.
3. Implement the provider-neutral persistent payment records, wallet holds, ledger idempotency, webhook inbox and reconciliation in the existing backend.
4. Run PostgreSQL concurrency/restart tests for deposits, withdrawals, bets, and settlement together.
5. Add Chapa test adapter after sandbox access and policy approval.
6. Integrate sportsbook supplier acceptance and result adapters independently.
7. Complete production operational/legal gates; then request/enable Chapa live credentials and deploy controlled pilot.

## Official sources

- [Chapa developer docs](https://developer.chapa.co/)
- [Accept Payment](https://developer.chapa.co/integrations/accept-payments)
- [Verify Payment](https://developer.chapa.co/integrations/verify-payments)
- [Webhooks](https://developer.chapa.co/integrations/webhooks)
- [Transfers](https://developer.chapa.co/transfer/transfers)
- [Verify Transfers](https://developer.chapa.co/transfer/verify-transfers)
- [Payment methods and limits](https://developer.chapa.co/payment-methods)
- [Test and live mode/API keys](https://developer.chapa.co/integrations/test-mode-vs-live-mode)
- [API response/error cases](https://developer.chapa.co/integrations/responses)
- [Chapa pricing](https://chapa.co/pricing)
- [Chapa merchant terms](https://chapa.co/terms)

Public docs and marketing pages can change. Reconfirm current endpoints, permissions, commercial terms, and merchant eligibility with Chapa before implementation or launch.
