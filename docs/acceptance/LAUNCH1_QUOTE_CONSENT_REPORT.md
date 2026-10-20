# Task 1.3: quote consent implementation evidence

Date: 18 October 2026. Status: frontend guard implemented; full Q01–Q06 PostgreSQL/browser acceptance not signed off. Chapa and BetConstruct remain later integrations.

## Research and decision

[Sportradar's official alternative-odds documentation](https://docs.sportradar.com/mts/features/alternative-odds) distinguishes exact-price, any-price and higher-price acceptance policies. This supports making consent explicit, not silently substituting prices. It is comparative guidance, not evidence of BetConstruct's contract. Rovva currently selects exact-price consent for its internal single-bet flow. Actual supplier acceptance remains authoritative later.

## Changes

- `src/domain/quoteConsent.js` rejects invalid/expired quotes, supplied identity mismatches and explicit unavailable/closed/suspended states. Both higher and lower changed odds require another confirmation.
- The shared `requestBetQuote()` in `src/main.js`, used by the immediate desktop/mobile path and the review-confirm path, checks the reviewed odds before allowing a placement request. A changed price updates the slip and throws before submission; the customer must press Buy again. No automatic retry is sent.
- Changes to account, stake, selection reference or odds while awaiting the quote stop that attempt. Backend validation still governs any suspension/expiry occurring after this client check.
- No protected backend, schema, ledger, payment or supplier integration changes.

## Checks actually run

| Check | Result | Limits |
|---|---|---|
| Frontend `npm test` | 42 passed, zero failed/skipped | Includes new exact/changed-price and invalid/expired/identity/suspension guard tests; not browser interaction tests |
| Frontend `npm run build` | Passed | Compilation, not runtime acceptance |
| Backend betIdempotency + simulatedSportsbookProvider tests | 15 passed, zero failed/skipped | Existing JSON/stub/provider checks, not PostgreSQL |
| `git diff --check` | Passed | Worktree whitespace check |

## Remaining before Phase 1 signoff

Run both UI paths against the dedicated PostgreSQL test backend, including rapid price movement, in-flight edits, expiry and suspension at acceptance, and verify no unwanted stake posting. The helper tests alone do not prove those compositions. Durable response-loss/reload recovery is task 1.4 and is not fixed by this price guard; retain the operation-contract handoff. No additional sportsbook simulator is required.
