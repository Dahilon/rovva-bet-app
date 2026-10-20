# Supplier technical discovery checklist

Prepared 19 October 2026. Candidate: BetConstruct; no selection, signed API contract or sandbox access established. Ask for written answers and a technical sandbox before choosing the production architecture. This checklist is local preparation, not an outbound request.

## Evidence already available

- The supplied **Full API 2026** commercial PDF advertises a €19,900 setup fee, a €2,000 minimum monthly fee from month 7, and sportsbook GGR tiers of 10% / 9% / 8%. It is a commercial offer, not an API specification or a signed quote.
- The supplied **Turnkey-Africa 2026** PDF quotes €15,000 single-wallet and €18,000 multi-wallet setup and the same stated month-7 minimum. This is a distinct package with different extras. Do not combine it with the API quote.
- The sales conversation reports a €5,250 discounted sportsbook-only API setup, a first-three-month promotion, no API minimum starting month 7, and optional trading/risk services. Those statements differ from the PDFs and require a dated written sportsbook-only quotation specifying the discount basis, exclusions, currency, tax, validity and what starts after the promotion.
- Neither supplied PDF contains endpoint schemas, wallet callback semantics, sandbox credentials, intended-market entitlement or a certification checklist. The sales messages do not resolve them.

## Questions to close with the supplier

| Area | Request concrete evidence |
|---|---|
| Full custom frontend | Written right to use only Rovva web/mobile UI; API feature coverage versus widgets/embedded pages; branding and data rights; rate limits and client/backend connection rules. |
| Player accounts | Who creates and authenticates players, maps stable IDs, handles sessions, age/KYC/self-exclusion, restrictions and account recovery? What must Rovva operate? |
| Wallet and money | Supported single/transfer/seamless wallet options; balance authority; exact stake hold/debit/credit/rollback actor; callback signing, ordering, idempotency and timeout semantics; currency/rounding; custody, deposits and payout liability. |
| Bet acceptance and recovery | Requested versus accepted odds; key/reference lifetime; pending, reject, partial, alternate price and cancellation semantics; status lookup after lost response; duplicates after restart and who owns retry. Request example payloads. |
| Catalogue and pricing | Sports, leagues and market coverage for the intended country; stable event/market/selection IDs; live/prematch feed or polling protocol; suspension, reconnection, freshness and chart-history/data-retention rights. |
| Results and corrections | Finality, void, abandonment, postponement, dead heat, partial result, cash-out, versioned correction and out-of-order event behavior; authoritative ticket result and reconciliation report. |
| Back office | Which staff tools are included for customer support, limits, bets, disputes, ledger exports, fraud, reporting and audit? API/export rights and role controls. |
| Managed trading | Included versus optional service; operating hours, exposure limits, manual escalation, price/limit override, incident response, liability and service levels. |
| Market approval and sandbox | Written availability for Ethiopia and the planned legal/operator structure; sports-only scope; sandbox credentials, sample fixtures, fault cases, certification steps and production approval gates. |
| Commercial and operations | Binding sports-only setup quote, monthly minimum interaction with GGR share, definition of GGR, promotion dates, mandatory extras, taxes, support/SLA, prefunding, reserves, invoice terms, exit/portability and data retention. |

Decision rule: do not pick Rovva's production wallet/account or debit architecture from comparative vendor docs or a sales summary. Require the selected supplier's versioned protocol and a tested responsibility map first.
