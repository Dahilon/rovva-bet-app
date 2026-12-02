# Rovva web prototype

Phone signup is available at `/phone-signup`; phone/password sign-in is at `/phone-login`. Both use the configured Supabase project and the existing backend account. Local `supabase/config.toml` enables phone signup and SMS confirmation. To complete signup, configure an SMS provider that delivers to Ethiopian numbers in the hosted Supabase project (or local Auth stack), enable phone confirmation, and use the same project in the web, native, and backend environments. No SMS provider credentials are stored in this repository.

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

Start the sibling demo backend with `npm run dev` in `../rovva-bet-backend`, then start this website:

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5175/`. This command starts only Vite and points it at the isolated demo backend on port 8790. For the older combined PostgreSQL/Supabase stack, use `npm run dev:full`. Build a production bundle with `npm run build`.

Run the automated domain and API tests with:

```bash
npm test
```

The backend is maintained in the sibling `rovva-bet-backend` directory. It owns PostgreSQL, migrations, transactions, API routes, provider adapters, and backend tests. Start its isolated demo separately with `npm run dev` in that directory.

For complete project setup, database lifecycle, service verification, and the Docker-free fallback, see the repository-level [`README.md`](../README.md).

## Research boundary

Polymarket's public SDKs and APIs are useful references for market discovery, real-time UI patterns, and event-data schemas, but they are built around Polymarket's exchange/DeFi model. They do not provide Rovva with sportsbook odds, liquidity, settlement, payment rails, KYC, Ethiopian licensing, or compliance reporting. Rovva should use its own product logic and later integrate licensed sports data and approved local providers.
