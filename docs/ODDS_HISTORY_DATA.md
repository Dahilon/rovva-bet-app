# Odds history data contract

Rovva renders event probability history with
[`lightweight-charts`](https://github.com/tradingview/lightweight-charts). The
chart library renders data; it is not a data source.

An event may provide verified history using this shape:

```js
{
  historySource: "Provider name and feed identifier",
  probabilityHistory: [
    { time: 1790272800, home: 46.2, draw: 29.1, away: 24.7 },
    { time: 1790276400, home: 47.0, draw: 28.5, away: 24.5 }
  ]
}
```

- `time` is a UTC Unix timestamp in seconds.
- `home`, `draw`, and `away` are normalized implied probabilities in percent.
- Points must be ordered oldest to newest.
- `historySource` must identify the licensed or otherwise authorized provider.

During frontend development, events without provider history use a deterministic
synthetic series so the interactive chart and its `1D`, `1W`, `1M`, and `All`
ranges can be evaluated. The page labels this series “Demo price history” and
states that it is not provider or live-market data.

Production must disable that fallback and only pass timestamped provider data.
Current demo odds remain separate from verified historical provider data.
