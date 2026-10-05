# Rovva Product Skeleton Status and Next Steps

**Status date:** 26 September 2026
**Purpose:** Living reference for what the Rovva prototype currently accomplishes, what is only simulated, what remains missing, and the order in which the product should be completed.

This document should be updated whenever a meaningful screen, state, or end-to-end flow is completed. It is not a claim that Rovva is a licensed or production-ready sportsbook.

---

## 1. Product direction

Rovva is currently an Ethiopia-first, fake-money sports prediction and sportsbook simulator. The intended product combines:

- Fast sportsbook discovery and fixed-odds execution
- Clear market and probability presentation
- Live match tracking
- Social prediction features such as creators and squads
- Production-shaped financial, risk, settlement, and audit systems underneath the interface

The immediate objective is not to build every sport or a real-money product. It is to complete one believable football betting lifecycle with synthetic ETB before connecting real providers or adding advanced market structures.

The canonical product sequence is:

`Home → Match → Selection → Stake → Confirm → Receipt → My Bets → Settlement → Wallet`

The product skeleton is not complete until that entire sequence can be demonstrated with fake data, including failure and edge states.

---

## 2. Current completion estimate

These percentages are directional estimates used for planning, not measured engineering metrics.

| Area | Estimated completion | Meaning |
| --- | ---: | --- |
| Core match-betting interface | 85% | Discovery, match inspection and the full local fake-money betting lifecycle are represented. |
| Full UI/UX skeleton | 55% | The customer happy path and a professional local wallet history now work; edge states, mobile depth, social and operational screens remain. |
| Backend sportsbook simulator | 0–5% | There is no complete quote, ledger, bet, risk, settlement or reconciliation engine. |
| Production-ready sportsbook | Under 15% | Licensing, real data, security, payments, compliance and production operations remain outside the current prototype. |

The strongest current work is the **core customer betting path**. The largest immediate gap is now **state coverage**: changed odds, suspended markets, rejection, insufficient balance, correction and other failure or exception paths.

---

## 3. Status definitions

- **Implemented:** The screen or interaction exists and can be used meaningfully in the prototype.
- **Simulated/partial:** The interface exists, but the underlying data, account action or business operation is fake, local or incomplete.
- **Not started:** The product capability is not yet represented by a complete screen and flow.

---

## 4. What has been accomplished

### Global product shell — Implemented

- Desktop header and navigation
- Home, Live, Sports and Football navigation
- Search entry point
- Language selector and partial English/Amharic support
- Login and signup entry points
- Unified login/signup modal with Google, Apple and phone-number choices
- Modal dismissal by close control, backdrop or Escape without losing the current page
- Persistent local demo session with a 1,000 ETB starting balance
- Simulated `+251` phone-number and verification-code flow
- Authenticated header with sportsbook-specific Open bets and Balance values, demo Deposit action, notifications and profile avatar
- Unified profile menu with My Bets, Wallet, odds format, theme, help, responsible play, legal links and logout; the redundant logged-in hamburger/X control has been removed
- Ethiopia-specific deposit-method modal covering telebirr, M-PESA, CBE Birr, local bank transfer and debit card, with all payment execution disabled in demo mode
- Protected Wallet, My Bets and Profile routes with signed-out gates
- Responsive layout foundations
- Mobile bottom navigation with Home, Search and Portfolio destinations; Portfolio opens the authenticated My Bets/account area and Search opens the mobile search panel
- Footer, support and responsible-gaming destinations
- Offline-status messaging
- Clear demo/synthetic-data labeling

### Homepage discovery — Implemented

- Large featured-match carousel
- Automatic featured-match rotation approximately every five seconds
- Manual previous/next controls and pagination indicators
- Probability-history graph in featured matches
- Graph hover/scrubbing behavior
- Popular and live match shelves
- Football Hub promotional section
- Popular sports sidebar
- Trending matches sidebar
- Reusable compact market cards
- Selection buttons that can begin a bet-slip interaction

### Sports and live discovery — Implemented

- Sports and Live page structures
- Football match cards for scheduled and live events
- Competition and match metadata
- Scores and live-minute presentation
- Fixed-odds match-result selections
- Consistent card hierarchy and three-dimensional button styling
- Sidebar/filter foundations

### Match page — Implemented

- Compact match heading and status hierarchy
- Scheduled and live match variants
- 1X2 match-result selections
- Decimal odds and implied probability display
- Price/probability history chart
- Time-range controls
- Interactive chart hover and historical-value inspection
- Bet-slip selection from match-result rows
- Sticky desktop bet slip

### Bet slip and fake-money lifecycle — Implemented locally

- Selected event and outcome summary
- Match-result alternatives
- Decimal odds using the `x` multiplier convention
- Stake amount and quick-add controls
- Potential-return calculation
- Login-to-place-bet call to action
- Preservation of selection and stake through the login flow
- Pre-submission review with selection, accepted odds, stake, return and remaining balance
- Confirmed-bet receipt with a persistent demo bet ID and timestamp
- Persistent My Bets records with Open, Live and Settled tabs
- Portfolio-style My Bets dashboard with account controls, open stake, potential return, available balance and returned-value summaries
- Sportsbook-specific Open Bets, Live and History views using accepted odds, stake, potential/actual return, status, timestamps and persistent bet IDs
- Responsive desktop table and mobile bet-history cards, including purposeful empty states
- Win, loss and void settlement simulation
- Fake-wallet stake debits, winning credits and void reversals
- Persistent transaction history linked to the bet ID
- Dedicated `/demo/states` Betting State Lab with controlled odds-change, suspension, closure, expiry, balance, stake-limit, rejection, duplicate, pending, invalid-selection, schedule, cancellation, review and correction states
- Automatic minimum-stake, maximum-stake and insufficient-balance validation before bet review

### Wallet history and receipts — Implemented locally

- One chronological ETB ledger covering demo deposits, withdrawals, stakes, winnings and refunds
- Reconciled opening balance, closing balance and current available balance
- Wallet summary for open bets, pending withdrawals, net deposits and betting profit/loss
- Filters for deposits, withdrawals, bets, winnings and refunds
- Direction, signed amount, status, timestamp and running balance on every history row
- Detailed transaction receipts with Rovva ID, provider reference, masked source/destination, gross amount, fee, net movement and linked bet
- Processing timeline with initiated, authorized and completed timestamps
- Downloadable demo account statement and individual text receipt
- Mobile wallet and receipt layouts verified at a 390-pixel viewport
- Explicit demo labeling so synthetic history cannot be confused with a bank or payment-provider record

### Visual system — Implemented

- Dark sportsbook visual language
- Shared surfaces, spacing and typography foundations
- Reusable match cards and selection buttons
- Active, hover and selected button states
- Reduced decorative branding in match cards and navigation
- More compact event layouts and graph heights

---

## 5. What is only simulated or incomplete

The following features may look functional but do not yet have the business systems required to make them real:

- Google and Apple currently create a local demo session rather than using real OAuth, while the phone flow uses a visible simulated verification code rather than SMS.
- Confirmed bets are persistent local demo records, not server-authoritative or truly immutable bet contracts.
- Odds, scores, events and chart history are synthetic.
- Live events are visual simulations rather than provider-driven state.
- Bet, wallet and transaction persistence use browser storage rather than an authoritative account ledger.
- Wallet receipts and statement downloads are generated from local synthetic records. They are not tax documents, bank receipts or provider-confirmed records.
- Settlement is manually simulated in My Bets rather than driven by a verified result provider.
- Market suspension, stale prices, odds movement and quote expiry are not enforced.
- Sports outside football are present mainly as navigation concepts; they do not have equal product depth.
- Support and responsible-gaming pages establish structure but are not connected to real account controls.
- Mobile behavior has responsive foundations but does not yet provide a fully tested native-style bottom-sheet betting flow.

---

## 6. Screens and flows still required

### Core betting lifecycle — Implemented locally

- Review/confirm bet screen — implemented
- Bet accepted receipt — implemented
- My Bets page with Open, Live and Settled tabs — implemented
- Open, won, lost and void states — implemented
- Odds-changed acceptance screen — implemented in the demo State Lab; lifecycle trigger still simulated
- Bet rejected state with a specific reason — implemented in the demo State Lab; lifecycle trigger still simulated
- Duplicate-submission protection state — implemented in the demo State Lab; lifecycle trigger still simulated
- Under-review and corrected settlement states — implemented in the demo State Lab; provider-driven trigger still simulated
- Live bet-progress view linked back to the match — still required
- Detailed settlement explanation — still required

### Wallet and account

- Fake ETB wallet balance — implemented
- Categorized transaction history and filters — implemented locally
- Detailed deposit, withdrawal and bet receipts — implemented locally
- Downloadable statement and receipts — implemented locally
- Stake debit and winning-return credit — implemented
- Void transaction presentation — implemented
- Insufficient-balance state — implemented for bet placement; dedicated wallet state still required
- Pending transaction presentation — supported by the ledger; initiation and processing flow still required
- Real deposit and withdrawal initiation, provider callbacks and reconciliation
- Authoritative append-only server ledger and idempotent transaction processing
- Statement date-range filters and production document formats
- Profile and account settings
- Notification preferences
- KYC-required placeholder state for future regulated operation

### Market and system states

- **Implemented in the UI skeleton:** controlled demo state lab and recovery modals for the major customer-facing sportsbook exceptions
- **Still simulated:** no provider-driven state changes, server-side quote locks or authoritative settlement engine

- Loading and skeleton states
- Empty states
- Offline and reconnecting states
- Stale-price warning
- Market suspended
- Event postponed, cancelled or abandoned
- Quote expired
- Odds changed
- Maximum stake exceeded
- Bet rejected
- Result under review
- Settlement corrected

### Social product

- Creator discovery
- Creator profiles with measurable prediction history
- Follow creator
- Squad discovery and squad page
- Join/leave squad
- Community prediction distribution
- Squad activity feed
- Leaderboards
- Shareable pick and result links
- Friend landing experience from a shared pick

### Access and performance

- Standard mode
- Lite/low-data mode
- Reduced imagery and motion
- Cached fixture lists
- Text-first fallback for weak connections
- Complete mobile and tablet QA
- Accessible keyboard and screen-reader behavior

### Internal operations

- Admin/trading dashboard
- Fixture and market controls
- Price freshness and provider status
- Liability and exposure views
- Market suspend/resume controls
- Settlement review
- Reconciliation and P&L views
- Audit-event inspection

---

## 7. Recommended implementation order

### Phase 0 — Minimal authentication skeleton

**Current status:** Complete for the UI skeleton. Google, Apple and phone choices create the same persistent local demo user; the authenticated header, 1,000 ETB balance, account menu, logout and protected account routes are implemented. Real OAuth, SMS and production identity remain intentionally deferred.

Build only enough authentication behavior to give the upcoming betting, wallet and social flows a stable user identity:

1. Create functional login and signup screens.
2. Provide one fake demo account with a starting balance of 1,000 ETB.
3. Persist the demo session locally across page refreshes.
4. Show clear logged-in and logged-out header states.
5. Add logout.
6. Protect betting, Wallet, My Bets, following and squad actions.
7. After login or signup, return the user to the exact action they were attempting with their selection and stake preserved.

Do not build production authentication yet. Email verification, password recovery, Google/Apple login, KYC, fraud controls and a production identity backend should remain deferred until the fake-money product lifecycle is coherent.

**Exit criterion:** A logged-out user can select St. George, enter a 100 ETB stake, choose “Log in to place bet,” sign into the demo account and return to the unchanged bet slip ready to confirm.

### Phase A — Complete the fake customer lifecycle

**Current status:** Complete for the local UI skeleton. The verified path creates a persistent receipt, debits the fake wallet, displays the bet in My Bets, supports win/loss/void settlement and posts the corresponding wallet transaction. These records remain browser-local and are not a production ledger.

Build one synthetic football 1X2 bet all the way through:

1. Select an outcome.
2. Enter 100 ETB.
3. Review the exact odds and potential return.
4. Confirm the fake bet.
5. Receive an immutable-looking receipt with a bet ID and timestamp.
6. See the bet in My Bets.
7. Move it into a live state.
8. Simulate win, loss and void settlement.
9. Show the corresponding Wallet transaction.

**Exit criterion:** The complete flow works without pretending that a real-money transaction occurred.

### Phase B — Add state coverage

**Current status:** The customer-facing exception layer is now represented by a My Bets State Lab with 18 controlled states, recovery actions and automatic stake/balance validation. The remaining work is to connect these states to a more realistic simulated quote/settlement engine and add loading, reconnecting and provider-status screens.

**Exit criterion:** Every major state can be deliberately opened and reviewed without waiting for a real external event, and the same states can be reached naturally from the simulated bet lifecycle.

### Phase C — Complete account and mobile foundations

- Refine the fake authentication/session behavior established in Phase 0
- Add Profile, Wallet and notification settings
- Convert the mobile slip into an appropriate bottom-sheet experience
- Test common desktop, tablet and mobile sizes
- Add accessibility coverage

**Exit criterion:** One account can complete and inspect the fake lifecycle on desktop and mobile.

### Phase D — Add the internal operations skeleton

Create the trader/admin views needed to understand fixtures, prices, market state, exposure, settlement and audit history.

**Exit criterion:** The operator side can explain why a market is open, why a price was offered and how a bet was settled.

### Phase E — Add the social differentiation

Build creator profiles, squads, community predictions, leaderboards and sharing only after the core lifecycle is coherent.

**Exit criterion:** A shared prediction can bring a friend to the exact match and selection, and public performance is based on settled simulated results.

### Phase F — Connect one real vertical slice

Connect one real football fixture to:

`fixture → odds history → customer quote → fake bet → liability → result → settlement → wallet → P&L`

**Exit criterion:** The same match can be replayed deterministically and produces the same financial outcome.

---

## 8. Definition of a complete UI/UX skeleton

The skeleton is complete when all of the following can be demonstrated with controlled fake data:

- A user discovers a match from Home, Live, Sports, search or a shared link.
- Logged-out users can authenticate and return to the exact protected action they attempted.
- Logged-in identity and demo balance persist across refreshes.
- The user understands event status, selections, odds and potential return.
- The user selects an outcome and enters a stake.
- The interface handles unchanged odds, changed odds, suspension and rejection.
- A confirmed bet creates a persistent receipt.
- The bet appears in My Bets and progresses through pre-match, live and final states.
- Win, loss, void and correction paths are represented.
- Every financial effect appears in the fake Wallet history.
- The experience works on desktop and mobile.
- Loading, offline, empty and error states are inspectable.
- An operator can inspect and control the same event through an admin/trading skeleton.
- Social discovery and sharing connect to real simulated prediction records rather than decorative content.

Until these conditions are met, the prototype should be described as a **strong pre-bet UI prototype**, not a completed sportsbook skeleton.

---

## 9. Product decisions to preserve

- Keep the consumer experience fixed-odds and simple.
- Do not expose an order book in the normal customer interface.
- Treat probability as supporting information; decimal odds and payout remain primary betting information.
- Clearly label synthetic, delayed and demo data.
- Do not silently replace accepted odds.
- Do not introduce real-money deposits, withdrawals or wagering during the simulator phase.
- Build only a minimal local demo session before the betting lifecycle; defer production authentication and KYC.
- Do not expand into many shallow sports before one football lifecycle is complete.
- Keep financial records, accepted bet receipts and settlement records conceptually append-only.
- Design provider data as replaceable input rather than the product's canonical identity system.
- Prioritize lifecycle correctness over additional homepage decoration.

---

## 10. Immediate next milestone

The next milestone is connecting the new exception UI to a deterministic simulated quote and settlement lifecycle:

> From one match, deliberately trigger unchanged odds, changed odds, quote expiry, market suspension, insufficient balance, rejected submission, duplicate submission, void settlement and corrected settlement, with a clear recovery action for every state.

The State Lab now tests whether the product remains understandable when conditions are imperfect. The next implementation priority is the mobile bet-slip/bottom-sheet experience and cross-device accessibility QA, followed by natural exception triggers in the simulator.

---

## 11. Related project references

- [Sportsbook Simulation Build Roadmap](SPORTSBOOK_SIMULATION_BUILD_ROADMAP.md)
- [Desktop App Shell Specification](ROVVA_DESKTOP_APP_SHELL_SPEC.md)
- [Odds History Data Notes](ODDS_HISTORY_DATA.md)
- [Rovva System Roadmap](ROVVA_SYSTEM_ROADMAP.md) — the ordered plan covering both the frontend and the `rovva-bet-backend` repo now that real backend work has started
