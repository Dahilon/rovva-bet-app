# Rovva web prototype

This is an original sportsbook-first interface prototype for Rovva. It is intentionally not an exchange: there are no order books, shares, wallets, crypto, live settlement, deposits, or real-money wagering.

Match data depends on backend mode: synthetic fixtures, the existing odds feed,
or recorded sportsbook history. Execution remains fake-money-only.

## Recorded sports replay (2026-10-02)

Stop previous local app servers, then run `npm run dev:replay` here to start both
frontend and historical backend without Docker or Supabase. Open
`http://127.0.0.1:5173/demo/states`, select a fixture, start a new run, and open its
match page. Use Skip Login to test bets with a separate fake-money wallet.

The local archive currently contains 12 playable fixtures from 13 imports.
Charts use recorded odds, not generated movement. OddsPapi remains replaceable.
See [implementation and verification](../rovva-bet-backend/docs/HISTORICAL_REPLAY_IMPLEMENTATION.md)
and [milestone log](docs/IMPLEMENTATION_TIMELINE.md). Logos still require a successful
`npm run assets:import` in the backend; unavailable badges fall back to initials.

## Run locally

```bash
npm install
npm run dev
```

Wait for the runner to print **Rovva is ready**, then open `http://127.0.0.1:5173/`. It pins the frontend to port 5173, points it explicitly at the API on port 8787, checks API health, and restarts a failed backend without taking Vite down. Build a production bundle with `npm run build`.

Run the automated domain and API tests with:

```bash
npm test
```

The backend is maintained in the sibling `rovva-bet-backend` directory. It owns PostgreSQL, migrations, transactions, API routes, provider adapters, and backend tests. `npm run dev` starts it automatically; use `npm run dev:frontend` for frontend-only work.

For complete project setup, database lifecycle, service verification, and the Docker-free fallback, see the repository-level [`README.md`](../README.md).

## Research boundary

Polymarket's public SDKs and APIs are useful references for market discovery, real-time UI patterns, and event-data schemas, but they are built around Polymarket's exchange/DeFi model. They do not provide Rovva with sportsbook odds, liquidity, settlement, payment rails, KYC, Ethiopian licensing, or compliance reporting. Rovva should use its own product logic and later integrate licensed sports data and approved local providers.
