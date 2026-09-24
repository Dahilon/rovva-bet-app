# ROVVA web prototype

This is an original sportsbook-first interface prototype for ROVVA. It is intentionally not an exchange: there are no order books, shares, wallets, crypto, live settlement, deposits, or real-money wagering.

The match cards use synthetic data so the product experience can be tested before licensing, approved payment rails, identity checks, and licensed sports-data contracts are selected.

## Run locally

```bash
npm install
npm run dev
```

Then open the local URL shown by Vite. Build a production bundle with `npm run build`.

## Research boundary

Polymarket's public SDKs and APIs are useful references for market discovery, real-time UI patterns, and event-data schemas, but they are built around Polymarket's exchange/DeFi model. They do not provide ROVVA with sportsbook odds, liquidity, settlement, payment rails, KYC, Ethiopian licensing, or compliance reporting. ROVVA should use its own product logic and later integrate licensed sports data and approved local providers.
