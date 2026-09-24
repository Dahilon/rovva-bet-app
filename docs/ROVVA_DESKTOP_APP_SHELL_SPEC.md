# Rovva Desktop App Shell Specification

Status: implementation brief  
Last inspected: 2026-09-24  
Reference viewport: 1440 × 1000 desktop  
Reference product: public, logged-out Polymarket US home page

## 1. Purpose

This document defines the next Rovva frontend milestone: a complete, functional desktop web application shell for a fake-money, fixed-odds sportsbook simulator.

Polymarket is used only as a public interaction and layout reference. Rovva must remain an original product. Do not copy proprietary source code, copyrighted imagery, brand assets, market text, user comments, or exchange-specific behavior.

Rovva is not an exchange in this phase. It must not expose shares, order books, trading, crypto wallets, deposits, withdrawals, or real-money wagering. The correct translation is:

| Reference concept | Rovva equivalent |
| --- | --- |
| Market probability | Decimal sportsbook odds |
| Buy / Sell | Add selection / Remove selection |
| Build a Combo | Build a ticket |
| Portfolio / Cash | My bets / Demo balance after sign-in |
| Market shares | Bet selections |
| Trading ticket | Bet slip |
| Prediction-market categories | Sports, leagues, live, Ethiopia |
| Exchange chart and comments | Match center, score timeline, form and contextual stats |

The objective is not visual imitation. The objective is to reproduce the useful information architecture, density, sticky behavior, horizontal shelf mechanics, responsive discipline, and interaction completeness in Rovva's own design system.

## 2. What was directly observed

The following facts were verified on the live desktop page at 1440 × 1000. Measurements are browser-computed values, not guesses.

### 2.1 Shell geometry

- The viewport was 1440px wide.
- The outer centered shell was 1293px wide, with 24px internal horizontal padding.
- The usable inner runway was 1245px wide.
- The large desktop home grid used two columns: 847px main content and 358px right rail.
- The gap between those columns was 40px.
- The page background continued uninterrupted behind the shell and footer.
- Horizontal overflow was clipped at the page level, preventing accidental full-page sideways scrolling.

These values imply a desktop shell token close to:

```css
--shell-max: 1293px;
--shell-padding-desktop: 24px;
--home-rail-width: 358px;
--home-grid-gap: 40px;
```

Do not hard-code a single viewport. Use `minmax(0, 1fr)` for the main column and switch the rail off below the desktop breakpoint.

### 2.2 Header

- The header is a two-row sticky navigation surface.
- Total measured height was 106px:
  - top utility row: about 58px;
  - category row: about 48px.
- It uses `position: sticky; top: 0` with a high stacking layer.
- While scrolled, the header background was approximately 80% opaque and used a 24px backdrop blur.
- The first row aligned to the same centered 1293px shell as the page body.
- The logo sat at the left, search followed it, and authentication/menu controls sat at the far right.
- The search control measured 400 × 40px on desktop with a 12px radius.
- The category row was horizontally scrollable rather than wrapping.
- The active category used a thin underline and brighter text.
- Logged-out controls were `Log In`, a prominent `Sign Up` button, and a circular hamburger menu.
- Opening the hamburger displayed a compact anchored menu, not a full-screen overlay.
- The menu contained nested rows for odds format and theme, followed by help/legal/product links.

Rovva adaptation:

- Row 1: Rovva logo, search, language selector, Log in, Sign up, settings menu.
- Row 2: Home, Football, Live, Ethiopia, Popular, How it works.
- Settings: odds format, theme, language, Help, Responsible play, Terms, Privacy.
- English and Amharic switching must update visible interface strings and persist locally.
- Decimal must be the default odds format. Percent and exchange “price” formats are not default sportsbook concepts.

### 2.3 Main content and shelves

- The page was not a full-width dashboard. It used a centered editorial runway with dark gutters.
- The left column was a vertical stack of independent market shelves.
- The measured vertical gap between major home sections was 32px.
- Each shelf had:
  - a compact heading row;
  - optional link/chevron on the heading;
  - backward and forward controls aligned at the right;
  - one horizontal non-wrapping card track.
- At 1440px, a standard market card measured 350 × 198px.
- The card used 16px padding and a 20px radius.
- The track exposed two full cards and part of a third card.
- The partial third card was intentionally clipped and faded before it reached the sidebar.
- The entire page never became horizontally scrollable; only the shelf track scrolled.
- The backward button was disabled at the beginning of a shelf.
- The final shelf state must disable the forward button.

Rovva should implement shelf scrolling with CSS overflow plus scroll snapping. Buttons should scroll one card plus one gap. A right-edge gradient mask should communicate that more cards are available without obscuring controls.

### 2.4 Standard card anatomy

The observed standard card was dense, not oversized. It contained:

1. Event title.
2. Date/time and league metadata.
3. Two leading outcomes visible by default.
4. Team/participant icon.
5. Outcome name.
6. A short team-color indicator.
7. A secondary price/multiplier value.
8. A large interactive value pill.
9. A compact footer with market count or status.
10. A full-card accessible link overlay, while value controls remained independently interactive.

Rovva's card should instead show:

1. Competition and start time.
2. Event title.
3. Home and away teams, with draw when appropriate.
4. Decimal odds buttons with clear selected states.
5. Live score/minute when live.
6. Number of additional markets.
7. A full-card link to the event detail page.
8. Keyboard focus rings for the card link and each odds button.

Do not show a percentage as the primary action. The primary action is a decimal price such as `2.10`.

### 2.5 Featured module

- A larger featured module appeared before the standard shelves.
- It combined title, outcomes, contextual activity, and a visual data area.
- It had its own previous/next controls and pagination dots.
- The module did not use the bright promotional blue reserved for the app-download card in the rail.

Rovva adaptation:

- Use a neutral dark featured match card.
- Keep one selected match at a time.
- Include league/time, match title, three-way odds, current score/status, and a lightweight match trend or pre-match insight area.
- Use the blue gradient only for the `Rovva on mobile` promotional rail card.
- Do not simulate an exchange chart. A sportsbook can show score events, odds movement, form, or match statistics when real licensed data exists.

### 2.6 Right rail and the “slower scroll” behavior

The rail did not use an independent scrollbar and did not require a JavaScript scroll-speed multiplier.

The measured implementation behavior was:

- Rail width: 358px.
- Visible rail content height in the inspected state: approximately 1,161px including wrapper padding.
- Parent column height matched the full main content stack.
- The wrapper used `position: sticky`.
- When the rail was taller than the viewport, its computed sticky top became negative (observed: `-161px`).
- Conceptually, the top offset followed:

```css
top: min(
  calc(var(--header-height) + var(--rail-gap)),
  calc(100dvh - var(--rail-height))
);
```

This is the important mechanism. A short rail sticks beneath the header. A tall rail receives a negative top offset, so it appears to move more slowly than the main column and its bottom remains discoverable before the page footer. The rail stays inside its parent grid row, so it naturally stops when that row ends.

Rovva implementation requirements:

- Use CSS sticky positioning, not a wheel-event listener.
- Measure the rail height with `ResizeObserver` and expose it as `--rail-height` only if the CSS cannot derive it reliably.
- Place the sticky wrapper inside a rail column whose height is determined by the main content.
- Do not use `position: fixed`.
- Do not give the rail its own visible scrollbar on desktop home.
- Keep the `Build a ticket` action first.
- Include, in order: Build a ticket, mobile promotion, popular leagues, trending matches, demo-environment notice.
- Do not duplicate the Build a ticket or popular-leagues modules.
- Hide the rail below the large-desktop breakpoint; expose the bet slip as a drawer or bottom sheet there.

### 2.7 Footer

- The footer remained inside the same centered shell.
- Measured outer shell: 1293px, with 24px horizontal padding.
- Desktop top padding was 64px and bottom padding was 56px.
- The footer used a large four-part information layout:
  - logo/tagline and app badges;
  - markets links;
  - support links;
  - company links.
- A divider separated the main footer from legal and social rows.
- Legal text wrapped in a compact block and did not float in the sidebar.
- The sticky right rail ended before/at the footer instead of covering it.

Rovva's footer must clearly state that the current environment uses synthetic data and fake money and is not accepting wagers.

## 3. What is inferred rather than confirmed

These are reasoned implementation recommendations based on the observed result:

- The card track likely uses scroll snapping or equivalent controlled translation.
- The fade is best reproduced with an overlay gradient or mask at the main-column boundary.
- A `ResizeObserver` is the safest way to keep the sticky rail calculation correct as content or language changes its height.
- Route-aware navigation should replace the prototype's hash-only sections.
- The final Rovva design should use shared tokens and reusable primitives instead of page-specific CSS.

Validate these in Rovva's own implementation; they are not claims about Polymarket's private architecture.

## 4. Rovva desktop information architecture

### Public routes

```text
/
/football
/live
/ethiopia
/popular
/how-it-works
/search?q=
/competition/:competitionSlug
/event/:eventId
/login
/signup
/responsible-play
/help
/terms
/privacy
```

### Signed-in routes for the simulator

```text
/my-bets
/my-bets/:betId
/profile
/settings
```

Do not expose deposit, withdrawal, or real-money routes during the simulation phase.

### Home composition

```text
AppShell
├── PublicHeader
│   ├── UtilityRow
│   └── CategoryNav
├── MainShell
│   └── HomeGrid
│       ├── MainFeed
│       │   ├── FeaturedMatchCarousel
│       │   ├── LiveNowShelf
│       │   ├── EthiopiaPremierLeagueShelf
│       │   ├── PremierLeagueShelf
│       │   ├── CAFFootballShelf
│       │   ├── EuropeanFootballShelf
│       │   ├── WeekendFixturesShelf
│       │   └── SpecialsShelf
│       └── HomeRightRail
│           ├── BuildTicketButton
│           ├── MobilePromoCard
│           ├── PopularLeagues
│           ├── TrendingMatches
│           └── DemoNotice
└── PublicFooter
```

## 5. Component contract

### `AppShell`

- Own the page background, sticky header, shell width tokens, and footer.
- Render route content through an outlet.
- Prevent page-level horizontal overflow.
- Preserve a skip-to-content target.

### `PublicHeader`

- Remain sticky at the top.
- Change to the blurred 80–90% opaque surface only after the page begins scrolling.
- Keep both rows aligned to the shell.
- Search must route to `/search` and support keyboard submission.
- Logo and Home must route to `/`.
- Log in and Sign up must open real routes or accessible dialogs.
- Settings menu must close on Escape, outside click, route change, or focus loss.

### `CategoryNav`

- Use route-derived active state.
- Support horizontal keyboard and touch scrolling.
- Never wrap to two lines.
- Keep focus indicators visible.

### `MarketShelf`

Props:

```ts
type MarketShelfProps = {
  id: string;
  title: string;
  subtitle?: string;
  href?: string;
  events: EventSummary[];
  variant?: 'standard' | 'live' | 'hub';
};
```

Behavior:

- Track is non-wrapping and horizontally scrollable.
- Mouse wheel remains vertical unless the pointer is actively using horizontal input.
- Arrow controls move by one card plus gap.
- Update disabled states from actual scroll position.
- Preserve native touch scrolling.
- Use `scroll-snap-type: x mandatory` and cards with `scroll-snap-align: start`.
- Respect `prefers-reduced-motion`.

### `EventCard`

- Card body routes to event detail.
- Odds buttons add or update a selection in the demo bet slip.
- Do not trigger the card navigation when an odds button is used.
- Selection is visible, keyboard operable, and announced to assistive technology.
- Width should be responsive but converge on 350px at the 1440 desktop reference size.
- Height should converge on 198–210px for standard pre-match cards.
- Use approximately 16px padding and 18–20px radius.

### `HomeRightRail`

- Implement the sticky constraint described in section 2.6.
- Never overlay the footer.
- Never duplicate rail modules.
- Width is 358px at wide desktop and about 320px at the first supported desktop rail breakpoint.
- Test with English and Amharic because Amharic wrapping changes rail height.

### `BetSlip`

- Initially empty and labeled `Build a ticket`.
- Opens when the user selects odds.
- Shows event, market, selection, accepted demo odds, and demo stake.
- Uses fake money only.
- No payment controls.
- Confirming a demo bet creates an immutable local receipt with a clear simulation label.

### `PublicFooter`

- Use real internal routes where available.
- Do not include dead links merely to make the page look complete.
- Include `Simulation only`, `Responsible play`, Help, Terms, Privacy, and roadmap/version information.

## 6. Design tokens for the next pass

Retain Rovva's current visual identity while normalizing it into tokens:

```css
:root {
  --surface-page: #0a0e13;
  --surface-card: #1d1f27;
  --surface-raised: #232630;
  --border-subtle: #383a41;
  --accent: #3566f6;
  --text-primary: #f5f7fb;
  --text-secondary: #a7adba;
  --text-tertiary: #747c8d;
  --positive: #18c978;
  --negative: #ef5361;
  --radius-card: 20px;
  --radius-control: 12px;
  --shell-max: 1293px;
  --shell-pad: 24px;
  --header-height: 106px;
  --home-rail: 358px;
  --home-gap: 40px;
  --section-gap: 32px;
}
```

Typography:

- Primary Latin family: Inter.
- Amharic fallback: Noto Sans Ethiopic.
- Use sentence case: `Rovva`, not `ROVVA`, except small uppercase metadata labels.
- Titles should be compact and strong, not oversized landing-page headings.

## 7. Responsive breakpoints

Desktop-first does not mean desktop-only.

### ≥ 1280px

- 358px right rail.
- 40px grid gap.
- About 847px main content at a 1440 viewport.
- Two complete 350px cards plus a partial third card.

### 1152–1279px

- 320px right rail.
- 24–32px grid gap.
- Cards may reduce slightly but retain useful density.

### 768–1151px

- Remove the persistent right rail.
- Main feed uses full shell width.
- Bet slip becomes a drawer.
- Keep the two-row header but simplify utility controls.

### < 768px

- Separate mobile design pass.
- Do not shrink the desktop shell until it resembles a phone page.
- Use a purpose-built mobile header and bottom bet-slip affordance.

## 8. Interaction state checklist

Every visual element in the shell must have a real state or be removed.

- Header logo navigates home.
- Search accepts input, submits, clears, and shows an empty state.
- Category tabs route and show active state.
- Language selector changes all shell labels and persists.
- Log in and Sign up routes/dialogs open and close correctly.
- Settings menu opens, nests, closes, and returns focus.
- Odds format persists; decimal remains the default.
- Theme selection persists if theme switching is retained.
- Shelf arrows scroll and disable correctly.
- Card body opens an event.
- Odds button adds a bet-slip selection.
- Re-selecting the same market replaces the old outcome rather than duplicating it.
- Live cards show simulation labels and never imply a real feed.
- `View all` routes to the correct competition or filter.
- Rail remains visible without covering the footer.
- Footer links are either functional or intentionally marked unavailable.
- Browser Back and Forward preserve route and visible state.
- Loading, error, empty, offline, and stale-price states exist.

## 9. Data boundary for this shell

Use a typed repository/API boundary even while data is synthetic:

```ts
type EventSummary = {
  id: string;
  slug: string;
  competition: { id: string; name: string; country?: string };
  startsAt: string;
  status: 'scheduled' | 'live' | 'finished' | 'suspended';
  clock?: { minute: number; added?: number };
  participants: Participant[];
  score?: { home: number; away: number };
  markets: MarketSummary[];
  isSynthetic: true;
  updatedAt: string;
};

type MarketSummary = {
  id: string;
  type: 'match_result' | 'double_chance' | 'total_goals' | 'both_score';
  status: 'open' | 'suspended' | 'settled';
  outcomes: Array<{
    id: string;
    label: string;
    decimalOdds: string;
  }>;
};
```

Keep UI components ignorant of whether the repository is backed by fixtures, a mock server, or a future licensed feed.

## 10. Implementation order

Do not continue polishing isolated cards before the shell works.

1. Introduce design tokens and shell primitives without changing product meaning.
2. Add a real client-side router and route table.
3. Build the sticky two-row public header.
4. Implement translated navigation and settings state.
5. Implement the desktop home grid and constrained sticky rail.
6. Convert repeated markup into `MarketShelf` and `EventCard` components.
7. Add working horizontal shelf controls and fade treatment.
8. Add event-detail and search skeleton routes.
9. Add the demo bet-slip state machine.
10. Build the complete footer.
11. Add loading, empty, error, offline, and stale-data states.
12. Test keyboard, reduced motion, English, and Amharic.
13. Run visual regression checks at 1440, 1280, 1024, 768, and 390px.

The shell is complete only when navigation and selection behavior work. A visually accurate static page is not a completed application shell.

## 11. Acceptance criteria

At 1440 × 1000:

- The centered outer shell is approximately 1290px wide.
- The inner home grid is approximately 847px + 40px + 358px.
- Header remains 106px tall, sticky, blurred, and readable during scroll.
- Header and body align on the same left/right runway.
- Standard cards are approximately 350 × 198–210px.
- A shelf shows two full cards and a partial third with a deliberate fade.
- The page itself has no horizontal scrollbar.
- The right rail appears to move more slowly through CSS sticky constraints.
- The bottom of the rail is reachable before the footer and never covers it.
- Footer occupies the full centered shell, not the right rail.

Functionally:

- All primary header controls work.
- All home shelf arrows work.
- All card bodies navigate.
- All odds buttons update the demo bet slip.
- English/Amharic switching changes shell text without reload.
- Decimal odds are the default.
- No real-money or exchange behavior is present.
- Synthetic data is labeled wherever a user could mistake it for live data.
- `npm run build` succeeds without warnings introduced by the shell work.

## 12. Prompt for an AI coding agent

Copy the following prompt into a coding task after the agent has read this document and the simulation roadmap:

```text
You are implementing the next Rovva frontend milestone in this repository.

First read, completely:
- docs/SPORTSBOOK_SIMULATION_BUILD_ROADMAP.md
- docs/ROVVA_DESKTOP_APP_SHELL_SPEC.md
- README.md

Goal:
Turn the existing static prototype into a functional desktop-first public sportsbook simulation shell. Preserve Rovva's original brand and fixed-odds sportsbook semantics. Do not copy Polymarket source code, copyrighted assets, market copy, comments, or exchange behavior.

Hard product constraints:
- Fake money and synthetic data only.
- No deposits, withdrawals, custody, crypto wallets, shares, order books, or real wagering.
- Decimal odds are the default.
- English and Amharic must both work and persist.
- Rovva is sentence case.

Build in this order:
1. Audit the current code and preserve unrelated user changes.
2. Extract shared design tokens and reusable shell primitives.
3. Add a real router and the route skeleton specified in the app-shell document.
4. Implement the 106px two-row sticky public header with a blurred, approximately 80–90% opaque scrolled state.
5. Implement the centered desktop shell and the responsive two-column home grid.
6. Implement the tall constrained sticky right rail using CSS sticky positioning and a dynamic rail-height CSS variable when necessary. Do not use a custom wheel handler, fixed positioning, or an independent visible scrollbar.
7. Convert every repeated home row into a reusable MarketShelf with working arrow controls, scroll snapping, disabled states, and a partial-card edge fade.
8. Convert cards into accessible EventCard components. Card body navigates; odds buttons update the demo bet slip without navigating.
9. Implement one non-duplicated right rail: Build a ticket, mobile promo, popular leagues, trending matches, demo notice.
10. Implement the complete footer and legal simulation notice.
11. Add loading, error, empty, offline, suspended-market, and stale-odds states.
12. Verify keyboard navigation, focus states, reduced motion, English, and Amharic.

Desktop target at 1440 × 1000:
- outer shell approximately 1293px with 24px horizontal padding;
- home columns approximately 847px and 358px with a 40px gap;
- standard cards approximately 350 × 198–210px, 16px padding, 20px radius;
- two full cards plus part of a third per shelf;
- header and footer aligned to the same shell;
- no page-level horizontal overflow.

Do not spend time making new decorative sections until navigation, routes, shelf scrolling, language switching, odds selection, bet-slip state, footer behavior, and the constrained sticky rail work.

Verification:
- Run the production build.
- Test at 1440, 1280, 1024, 768, and 390px.
- Inspect the page at the top, middle, and footer.
- Verify that the rail never overlaps the footer.
- Verify that browser Back/Forward works.
- Report changed files, tests performed, remaining gaps, and any assumption you made.
```

## 13. Decision rule for the next frontend work

The correct next step is not “finish the visuals first” or “wire everything first.” Build vertical slices through the shell:

1. Make one navigation path real.
2. Make one shelf real.
3. Make one event card navigate.
4. Make one odds selection update the demo ticket.
5. Then replicate the proven components across the remaining synthetic sections.

That prevents Rovva from becoming a polished screenshot with no application underneath it.
