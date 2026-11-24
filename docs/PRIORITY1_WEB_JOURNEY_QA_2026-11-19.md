# Priority 1 customer web journey QA

**Date:** 19 November 2026  
**Environment:** `npm run dev:sports-demo`, isolated temporary JSON store, local development identity, fake ETB; no PostgreSQL, Chapa, or sportsbook supplier.

## Browser result

Headless Chromium exercised the same journey independently at 320 × 740, 390 × 740, and 1366 × 900. All three runs passed:

1. Anonymous My Bets asks for sign-in; the development-only skip-login creates a local test account with ETB 1,000.00.
2. Football shows a selectable outcome. A 10 ETB demo single creates one accepted ticket, shows ETB 990.00 available, and opens its detail route.
3. Direct ticket reload preserves the ticket. My Bets lists it as open, and wallet activity shows the stake record.
4. Profile name edits save and survive reload. Help opens; a technical support request appears in My support requests.
5. Casino and Squad routes render. The checked routes showed no document-level horizontal overflow or uncaught page errors.

The phone and desktop screenshots were inspected. The phone My Bets page originally showed its title and balance metrics twice because a later desktop CSS rule overrode the mobile hide rule. The ticket also displayed internal values such as `home` and `MATCH_RESULT`. Those presentation defects were corrected, then the complete browser journey passed again at all three widths. The frontend unit suite passed 56/56 and the production build passed.

## Limits and follow-up

- This verifies the listed fake-money paths at two Chromium widths. It does not verify physical Android/iPhone devices, screen-reader or keyboard behavior, poor-network recovery, OAuth sign-in, PostgreSQL persistence, or external payment/supplier behavior.
- Static mock fixtures retain dates from September/October 2026 while some sample labels say “Today” or “Tomorrow.” This is a demo-data defect: the labels can disagree with the dated event card and ticket. Refresh or clearly label sample schedules before using the demo to evaluate event timing; never treat these fixtures as live sports data.
- The full backend suite still has three reproducible simulated Squad reply failures and 70 skipped tests without PostgreSQL test configuration. Those are tracked separately from this browser journey.
