# Low-data, low-power performance plan (Ethiopia)

Status date: 6 October 2026. Companion to [CURRENT_STATE_AND_RECOVERY_PLAN.md](CURRENT_STATE_AND_RECOVERY_PLAN.md).

## Goal

Rovva stays visually rich but must be fast and cheap on 3G (2G as graceful degradation), on 2 GB Android phones, and on metered data. Features are delivered in layers so nobody pays for what they are not using.

## Market facts used (third-party, unverified by us)

- About 97.6% of Ethiopian mobile connections are 3G/4G/5G; 2G remains in rural and mountainous areas ([Developing Telecoms](https://developingtelecoms.com/telecom-technology/telecom-devices-platforms/19211-ethio-telecom-launches-cloud-smartphones-to-close-4g-usage-gap.html), [allaboutETHIO](https://allaboutethio.com/ttelecom3.html)).
- Common device profile: 360 px wide screen, assume 2 GB RAM, Android 11+ ([Bloom](https://www.bloom.et/blog/designing-for-15-percent-smartphone-penetration)).
- Ethio Telecom lists 1 GB at ETB 82; Safaricom Ethiopia raised data prices 20–82% in December 2025 ([Capital Ethiopia](https://capitalethiopia.com/2025/12/28/safaricom-ethiopia-faces-backlash-over-sharp-data-price-hike/)).
- Competitors in Africa compete on app size and data-free access (Betway "Data Free", Easybet ~4 MB, Gbets ~8 MB, SportyBet <30 MB) ([Goal](https://www.goal.com/en-za/betting/best-betting-apps/blt3635ce8f27e17d2d), [Pulse Sports](https://www.pulsesports.ng/story/best-low-data-betting-app-in-nigeria-top-lightweight-apps-for-slow-networks-2026011310481268532)). Kenyan operators lean on native apps and zero-rated Opera Mini browsing.
- Recommended budgets: first screen under 150 KB (Bloom); JS 80–150 KB gzipped and ~200 KB total transfer ([Code Ink](https://codeinktechnologies.com/companynews/low-bandwidth-ui-design-2g-3g-african-markets), [Infrequently Noted](https://infrequently.org/2024/01/performance-inequality-gap-2024/)).

## Budgets

| Metric | Baseline (6 Oct) | Target |
|---|---|---|
| First-load JS (gzip) | 59 kB (was 200 kB) | ≤ 60 kB, hold |
| First screen transfer | ~150 kB + data | ≤ 150 kB |
| Match page, first visit | not measured | ≤ 300 kB |
| Repeat visit | not measured | ≤ 30 kB |
| 10-minute live-odds session | not measured | ≤ 1 MB |
| Time to interactive, Fast 3G, mid-range Android | not measured | ≤ 5 s |

## Phases

**0. Measure first.** Repeatable benchmark (headless Chrome, Fast/Slow 3G, 4× CPU) reporting bytes, requests, time to interactive, long tasks. Size budgets that fail the build. Record a baseline.

**1. Done (6 Oct).** Brotli/gzip API responses; lazy chart library; lazy Supabase SDK; offline app-shell service worker (never caches odds/wallet/API data).

**2. Data diet.** Split list from detail (cards get teams, status, score, three odds, ~20-point sparkline; full history/markets/events load on the match page). Downsample history by chart range. Polling policy: pause when hidden, slow on 2G/Save-Data, back off when unchanged. ETag/304, later a delta update stream. Trim unused fields.

**3. Code and CSS diet.** Split `main.js` by route; keep replay/demo tooling out of production. Split CSS into critical plus per-route. Reduce render cost: `content-visibility`, pause off-screen animation/carousel, review backdrop-filter and animation rules.

**4. Adaptive Lite mode.** Detect Save-Data, effective connection type, low device memory; plus a manual toggle. Lite drops the bet reel, blur and chart animation, uses sparklines and initials. Standard mode unchanged.

**5. Network resilience** (with P2 of the recovery plan). Show "pending" for slow requests; idempotent retries; never queue bets offline silently.

**6. Reach (later).** Server-rendered basic page for Opera Mini/old browsers; web manifest; SMS/USSD for key actions. Chat-app entry points are an unresearched hypothesis.

**7. Real validation.** Real 2 GB Android on a real Ethio Telecom 3G connection, MB per session, with the real data feed.

## Order and open decisions

Phase 0 → 2 → 3 → 4; 5–7 after a supplier and real data exist. Decide: Lite mode automatic, manual, or both (recommended: both); whether the server-rendered fallback is needed before launch.
