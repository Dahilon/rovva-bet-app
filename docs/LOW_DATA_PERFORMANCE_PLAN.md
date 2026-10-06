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
| First-load JS (gzip) | 82 kB (was 200 kB; the chart 58 kB and auth SDK 59 kB now load lazily) | ≤ 60 kB |
| First screen transfer | ~150 kB + data | ≤ 150 kB |
| Match page, first visit | not measured | ≤ 300 kB |
| Repeat visit | not measured | ≤ 30 kB |
| 10-minute live-odds session | not measured | ≤ 1 MB |
| Time to interactive, Fast 3G, mid-range Android | not measured | ≤ 5 s |

## Phases

**0. Measure first (done 6 Oct).** `npm run budget` checks first-load size after a build; `npm run perf [fast3g|slow3g]` runs the throttled browser benchmark (needs `npm run build` and a running backend).  Repeatable benchmark (headless Chrome, Fast/Slow 3G, 4× CPU) reporting bytes, requests, time to interactive, long tasks. Size budgets that fail the build. Record a baseline.

**1. Done (6 Oct).** First-load JS 200 → ~82 kB gzip. Brotli/gzip API responses; lazy chart library; lazy Supabase SDK; offline app-shell service worker (never caches odds/wallet/API data).

**2. Data diet (first pass done 6 Oct).** Done: list/detail split (`/api/events?view=list`), history rounded to 2 decimals and downsampled for the list, ETag/304 on public event data, small cached WebP team logos (`?w=128`). Polling policy (`src/domain/pollPolicy.js`): no polling while hidden or offline; 15 s on 3G, 30 s on 2G or Save-Data; backs off up to 3x (max 60 s) only when nothing is live and no match is open. Still open: delta update stream, trimming remaining unused fields. Original scope:  Split list from detail (cards get teams, status, score, three odds, ~20-point sparkline; full history/markets/events load on the match page). Downsample history by chart range. Polling policy: pause when hidden, slow on 2G/Save-Data, back off when unchanged. ETag/304, later a delta update stream. Trim unused fields.

**3. Code and CSS diet.** Split `main.js` by route; keep replay/demo tooling out of production. Split CSS into critical plus per-route. Reduce render cost: `content-visibility`, pause off-screen animation/carousel, review backdrop-filter and animation rules.

**4. Adaptive Lite mode.** Detect Save-Data, effective connection type, low device memory; plus a manual toggle. Lite drops the bet reel, blur and chart animation, uses sparklines and initials. Standard mode unchanged.

**5. Network resilience** (with P2 of the recovery plan). Show "pending" for slow requests; idempotent retries; never queue bets offline silently.

**6. Reach (later).** Server-rendered basic page for Opera Mini/old browsers; web manifest; SMS/USSD for key actions. Chat-app entry points are an unresearched hypothesis.

**7. Real validation.** Real 2 GB Android on a real Ethio Telecom 3G connection, MB per session, with the real data feed.

## Order and open decisions

Phase 0 → 2 → 3 → 4; 5–7 after a supplier and real data exist. Decide: Lite mode automatic, manual, or both (recommended: both); whether the server-rendered fallback is needed before launch.

## Baseline (6 Oct 2026, Fast 3G, 4x CPU, 412 px viewport, local replay backend)

| Visit | Ready | Transferred | Requests |
|---|---|---|---|
| Home, first | 2.3 s | ~600 kB | 19 |
| Home, repeat | 0.1 s | ~226 kB | 19 |
| Match + graph, first | 5.0 s | ~640 kB | 21 |
| Match + graph, repeat | 1.6 s | ~226 kB | 20 |

Transfer is measured for ~8 s after the page is ready. What it showed:

1. **Polling dominates.** `/api/events` was fetched 4-5 times in that window at ~44 kB each, so even a repeat visit costs ~220 kB, roughly 1 MB or more per minute at this rate. Static assets are nearly free on repeat visits. This is the top Phase 2 target (list/detail split, polling policy, ETag/304, delta updates).
2. **One team logo is 128 kB** (`/api/team-assets/...`). Logos need resizing/WebP and sensible cache headers.
3. **Caveat:** the backend that was running during the benchmark started before API compression was added, so those `/api/events` sizes are uncompressed. Restart the backend and re-run to see the compressed figure before judging the data size. Replay mode also polls faster (about every 1 s) than the normal 10 s.
4. First visit on this profile is bound by the 280 kB entry bundle and the lazy chunks (chart 58 kB, auth SDK 59 kB), plus ~2 s of CPU at 4x slowdown.

## After Phase 2 first pass (6 Oct 2026, same benchmark, compressed backend)

| Visit | Ready | Transferred (before → after) | Requests |
|---|---|---|---|
| Home, first | 2.5 s | 600 → **260 kB** | 20 |
| Home, repeat | 0.1 s | 226 → **7 kB** | 20 |
| Match + graph, first | 4.7 s | 640 → **271 kB** | 26 |
| Match + graph, repeat | 1.5 s | 226 → **19 kB** | 26 |

The "before" run used a backend started before API compression, so the improvement combines compression, the slim list, ETag and logo thumbnails. Per-item: events list 12.8 kB → 1.9 kB brotli (the full single-match detail is 7 kB); a team logo 130 kB → 7 kB. What still dominates a first visit is the 84 kB app bundle plus the chart (58 kB) and auth (58 kB) chunks, so Phase 3 (route splitting, CSS) is next. Request count is still 20-26 per visit.
