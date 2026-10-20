# Rovva product scope and supplier boundaries

Decision record: 19 October 2026. This is the current source of truth for new product scope and supplier assumptions. Earlier plans and implementation reports remain evidence of what was proposed or built; they do not settle today's supplier or production architecture.

## Product direction

- Rovva owns its brand, responsive customer web experience, account journey, bet presentation, history and customer support experience. A native app is a future product decision, not a present deliverable.
- Rovva intends to buy managed sportsbook capabilities for pricing, markets, bet decisions, trading/risk and results under a negotiated contract. BetConstruct is a candidate in active discussion, not a selected or integrated supplier.
- Decide player-account infrastructure, wallet authority, stake debit, custody, payment processing, payout liability, settlement reconciliation and operational support through technical and commercial discovery. A custom frontend does not require Rovva to operate every financial component.
- The current PostgreSQL ledger, local tickets, replay, payment simulator and Chapa Test Mode paths support fake-money development and testing. Their existence is not a production ownership decision or supplier certification. JSON replay is not evidence of PostgreSQL financial correctness.
- Maintenance, security, ownership checks, accessible UX and narrow defect fixes continue. Pause expansion of a production wallet, settlement/correction engine, trading or cash-out pricing, speculative supplier adapter and regulator connector until responsibilities and protocols are confirmed. Preserve working code and historical evidence.
- Real money and live sportsbook execution remain disabled until legal, supplier, payment, security and operational gates are independently met.

## Two separate readiness tracks

Product status means **designed**, **implemented** or **browser-tested**. Integration status means **mocked**, **connected locally**, **supplier-integrated** or **supplier-validated**. An implementation may have tests without a browser pass. “Connected locally” means the customer web app calls Rovva's local authenticated API and, where enabled, its isolated PostgreSQL test database or local replay service. It never means Chapa or a sportsbook supplier has accepted the operation.

| Capability | Product | Integration | Evidence and limit |
|---|---|---|---|
| Custom responsive customer web and market views | Implemented | Connected locally | Vite frontend reads local Rovva event/market API; the full current journey has no recorded browser sign-off. |
| Demo account, My Bets and wallet history | Implemented | Connected locally | Frontend uses authenticated Rovva account/bet/ledger routes; PostgreSQL supports the financial test path, while JSON replay has a different store. Local routes and unit tests do not prove cross-device or production identity. |
| Quote consent and local bet-attempt recovery | Implemented | Connected locally | Frontend calls local quote, bet and operation routes. Targeted module/handler tests exist; browser and supplier behavior require separate proof. |
| Replay and synthetic activity | Implemented | Mocked | Historical fixtures/local simulator; clearly synthetic and unavailable as real execution evidence. |
| Chapa deposit/payout interface | Implemented | Connected locally | Rovva's local backend can call Chapa Test Mode, and checkout initialization was observed earlier. Merchant-country/currency hosted checkout and end-to-end provider verification remain unproven. The internal payment simulator is a separate local test double. |
| Managed sportsbook feed, bet execution and settlement | Designed | Mocked | Supplier selection, exact API contract, sandbox, acceptance and wallet model are unresolved. Current local sportsbook decisions are fake money. |
| Production wallet/account operating model | Designed | Mocked | Existing development ledger is not a decision that Rovva must own production custody or wallet authority. |
| Regulator-facing reporting interface | Designed | Mocked | No confirmed Ethiopian Lottery Service protocol or certification. Preserve adaptable records; do not invent an endpoint. |

Promote a row only with dated evidence. Record browser viewport, account, backend mode and result for product browser testing; record supplier sandbox reference and written acceptance for supplier validation. A mocked pass never promotes the supplier status.

## Immediate bounded work

1. Close the local customer bet-attempt recovery loop for accepted, definitively rejected and definitively cancelled decisions. Preserve unknown outcomes, the original key and owner scope.
2. Verify acceptance, price consent, expiry, interruption, repeat clicks and My Bets on isolated fake-money routes, then browser-check desktop/mobile when access exists.
3. Fix a small set of observed customer usability issues, especially honest account loading and status messages.
4. Request supplier technical specifications and sandbox details now; actual supplier integration and payment live activation depend on decisions below.

## Decisions required before integration design

Supplier selection and custom frontend rights; player account/session owner; wallet topology and source of truth; stake debit/hold/rollback authority; customer funds custody and payout liability; trading/risk service scope; accepted odds and ticket status contract; corrections and reconciliation; intended-market coverage and licensed data rights; back-office access; sandbox/certification; pricing, prefunding and support. Use [supplier technical discovery checklist](SUPPLIER_TECHNICAL_DISCOVERY_CHECKLIST.md) to close these with written evidence.

## Superseded assumptions in older plans

- [BetConstruct launch master plan](BETCONSTRUCT_ROVVA_LAUNCH_MASTER_PLAN.md): “selected BetConstruct” and purchased managed trading are proposals, not decisions. Its task IDs and acceptance reports remain historical planning/evidence. Do not automatically resume 1.7.
- [Numbered delivery specification](ROVVA_NUMBERED_DELIVERY_SPECIFICATION.md): the fixed 1→8 build sequence, Rovva-authoritative single-wallet preference and assigned financial responsibilities are proposals. Product work and supplier discovery proceed in parallel; production account/wallet scope waits for written supplier contracts.
- [Internal build execution plan](INTERNAL_BUILD_EXECUTION_PLAN.md): the local PostgreSQL financial test architecture is a useful harness, not proof Rovva must build an entire production finance/back-office platform.
- [Earlier build/own/buy and wallet plans](BUILD_OWN_BUY_LAUNCH_PLAN.md), [wallet readiness](REAL_MONEY_WALLET_CHAPA_READINESS_PLAN.md): preserve their dated research and tests; apply this boundary to new work.
