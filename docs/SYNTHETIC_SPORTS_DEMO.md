# Synthetic Sports Demo

## Purpose

The mock sportsbook provider includes one invented head-to-head fixture for every non-football competition listed in the customer sports catalogue. This lets us inspect navigation, competition filters, event cards, two-outcome markets, event details, and the demo bet flow before a sports supplier is connected.

The current mock dataset has 69 fixtures across 15 sport groups. Every record has `synthetic: true` and an odds-source label stating that its schedule and prices are not real. Matchups and prices are illustrative; they must not be represented as current events, supplier coverage, or a prediction.

Some sports normally need markets beyond a two-player head-to-head. The current demo intentionally uses a simple two-outcome winner market to exercise the existing interface. It does not model sport-specific rules, outright markets, scoring, live state, official results, settlement, or supplier acceptance.

## Run the isolated demo

From `RovvaBetApp`:

```sh
npm run dev:sports-demo
```

Open `http://127.0.0.1:5175/sports`. The backend runs on port `8790`. The launcher uses the mock sportsbook provider and a newly named temporary JSON store. It does not run PostgreSQL migrations, access `rovva_dev`, call Chapa, or call an external odds API. Press Ctrl+C in the terminal to stop both services.

Ports can be changed with `ROVVA_SPORTS_DEMO_FRONTEND_PORT` and `ROVVA_SPORTS_DEMO_API_PORT`.

## Supplier integration boundary

Synthetic events belong to the mock provider only. When supplier data is integrated, production events should come from that provider's adapter and retain its IDs, timestamps, market state, and price provenance. Map provider competitions to Rovva's canonical competition IDs; resolve logos separately from event availability. Do not use these fixtures as supplier fallbacks or merge them into a live supplier response.
