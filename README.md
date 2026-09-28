# Rovva web prototype

This is an original sportsbook-first interface prototype for Rovva. It is intentionally not an exchange: there are no order books, shares, wallets, crypto, live settlement, deposits, or real-money wagering.

The match cards use synthetic data so the product experience can be tested before licensing, approved payment rails, identity checks, and licensed sports-data contracts are selected.

## Run locally

```bash
npm install
npm run dev
```

Then open the local URL shown by Vite. Build a production bundle with `npm run build`.

Run the automated domain and API tests with:

```bash
npm test
```

The backend is maintained in the separate `rovva-bet-backend` repository. It owns PostgreSQL, migrations, transactions, API routes, provider adapters, and backend tests. The frontend will be switched to that API in the next integration phase.

## Research boundary

Polymarket's public SDKs and APIs are useful references for market discovery, real-time UI patterns, and event-data schemas, but they are built around Polymarket's exchange/DeFi model. They do not provide Rovva with sportsbook odds, liquidity, settlement, payment rails, KYC, Ethiopian licensing, or compliance reporting. Rovva should use its own product logic and later integrate licensed sports data and approved local providers.
