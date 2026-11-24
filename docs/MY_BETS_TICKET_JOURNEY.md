# My Bets ticket journey

## Scope

Rovva's current sportsbook is a fake-money prototype. A backend ticket and its wallet entries are the customer record. An event score or changed market price is not an accepted bet, a settlement, or an executable cash-out offer. Supplier execution, official results, licensed trading, and real-money payments remain future integrations.

## Customer flow implemented

1. **Review and submit:** The slip checks the current quote and obtains price-change consent before submitting a saved, account-scoped attempt with its original idempotency key. A lost response is recovered from the backend operation record before another submission.
2. **Acceptance:** A successful submission opens `/my-bets/:id`. The ticket shows its selection, accepted decimal odds, stake, potential return, event, timestamps, and recorded identifiers. The accepted terms do not change with the live market.
3. **Progress:** `/my-bets` groups backend tickets into Open, Live, Settled, and Needs attention. An event becoming final moves an unsettled ticket to “Awaiting result,” not to Won or Lost. Under review and pending decisions are named explicitly. Direct links to a ticket retain the same account-scoped view after reload.
4. **Settlement:** Won, Lost, Voided, Cancelled, Cashed out, and Corrected tickets appear in Settled. Gross return is distinguished from stake and from available balance. Corrections direct the customer to the wallet trail because a correction may be a separate delta.
5. **Cash out:** The optional demo action requests a short-lived backend offer. The customer sees and confirms its exact amount. Acceptance uses the backend quote ID; if the response is lost, the client reloads the authoritative ticket, wallet, and ledger before reporting success or uncertainty. A market's implied price is never displayed as a cash-out offer.
6. **Wallet trail:** Stake debits, winnings, cash-out credits, refunds, deposits, and withdrawals have separate wallet activity filters. A ticket links to its recorded wallet transaction IDs.
7. **Desktop and mobile:** Both use the same ticket cards and detail route. Desktop and mobile have sorting and settled-result filters. Header and bottom navigation show open-ticket count instead of adding open stakes to spendable cash.

## State and authority rules

| Source | Can determine | Cannot determine |
| --- | --- | --- |
| Ticket record | Accepted terms, ticket state, final decision, returned amount | Current market price |
| Event feed | Schedule, score, live or final event progress | Ticket settlement or wallet credit |
| Cash-out offer | Amount and expiry offered for one demo ticket | A standing asset value or guaranteed cash out |
| Wallet ledger | Posted debits and credits | Whether an event won unless linked to a final ticket |

`ticketView()` is presentation logic. It never mutates a ticket or wallet. Backend state remains the authority for settlement. The shared event result is read only from the event record; one customer's settled ticket cannot establish a result for everyone. Unknown statuses are shown as needing attention instead of guessed into Open or Lost.

## Verification and remaining gates

- Frontend test suite and production build pass; backend cash-out tests pass, including an expired/changed quote rejection and a single recorded credit.
- Local frontend and mock backend return HTTP 200 and a healthy fake-money provider, respectively.
- On 19 November 2026, an isolated headless Chromium run completed the fake-money customer journey at 320 px, 390 px, and 1366 px: local development sign-in, football selection, 10 ETB ticket acceptance, 990 ETB remaining balance, ticket reload, My Bets list, wallet stake entry, saved profile edit, support request, Casino, and Squad page. All three widths had no document-level horizontal overflow or page errors. This is browser evidence for those routes only, not a physical-device, accessibility, supplier, or production-authentication pass. See [priority 1 web QA](PRIORITY1_WEB_JOURNEY_QA_2026-11-19.md).
- Live, multi-device, PostgreSQL, and real supplier/payment behavior are not established by the fake-money checks.
- Before supplier integration, agree on the supplier's ticket identifier, acceptance and rejection codes, status events, correction and void semantics, cash-out availability and idempotency, settlement provenance, and wallet ownership. Keep one supplier ticket mapped to one Rovva customer ticket and reconcile every posted money movement. No real-money route should be enabled from this demo implementation.
