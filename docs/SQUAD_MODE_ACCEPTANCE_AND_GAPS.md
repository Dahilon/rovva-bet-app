# Squad Mode acceptance and remaining gaps

This document records what is covered by automated tests and what still needs a
real two-account, PostgreSQL-backed acceptance pass. Squad Mode is a Rovva-owned
customer feature; it must remain separate from sportsbook acceptance, settlement,
wallet balances, and supplier authority.

## Update: 2026-11-19

- The web client now loads squads, membership, invites, chat, and shared positions
  from authenticated backend routes. Creating, joining, editing, deleting, and
  managing members waits for the backend response and reloads server state.
- Invite links use backend codes. A code can be listed by its owner or admin,
  revoked, and reloaded. Account switching clears squad state and pending messages.
- Browser-only generated groups, synthetic member records, and local success
  paths were removed from the active Squad journey. Friends, follows, reactions,
  and campaigns are unavailable until backed by server records.
- A two-development-account browser flow passed on desktop and a 390px mobile web
  viewport: private access was denied before join, invite join survived reload,
  chat crossed accounts, a name edit reached the member, and non-admin invite
  listing was forbidden. Sign-out cleared private squad state in the owner tab.
  This used the isolated JSON demo backend, not real OAuth or PostgreSQL.
- A dedicated `_test` PostgreSQL test passed after migration and store restart:
  private access, invites, membership, chat, settings, and revocation persisted.
  It did not restart the HTTP process or exercise real customer authentication.
- The production build, all 56 frontend tests, and 11 focused Squad/profile/chat
  backend tests passed. The full backend suite and browser accessibility pass
  were not rerun for this change.

## Confirmed by the current automated suite

- A user can create and list squads.
- Private squads deny non-members access.
- Invite codes allow a second account to join.
- Owner/admin permissions are enforced for member management.
- Members can post and read squad chat.
- Chat pagination uses a cursor and returns only newer messages.
- Shared positions respect the squad sharing mode.
- Language selection is applied to returned messages.
- Simulated users can participate without making their activity appear to be a
  real customer.
- Focused backend Squad/profile/chat tests pass: 11/11; PostgreSQL Squad test:
  1/1; frontend suite: 56/56.

## Required acceptance flow before calling Squad Mode complete

1. Account A creates a private squad in PostgreSQL.
2. Account A creates an invite and opens the invite URL.
3. Account B, in a separate browser profile, joins using the invite.
4. Both accounts independently reload and see the same membership state.
5. Both accounts exchange chat messages and observe cursor-based updates.
6. Account A shares a position; Account B can view its provenance and cannot
   submit Account A's stake or silently reuse its quote.
7. Account A revokes or removes Account B; Account B loses access immediately
   after the next authorized read.
8. A restricted or anonymous account cannot read or post to the private squad.
9. A reported message reaches the staff moderation queue without changing any
   wallet, bet, ledger, payment, settlement, or supplier record.
10. Restarting the backend preserves squads, memberships, invites, chat, and
    shared positions.

## Gaps to build or verify

### Cross-device and durable state

- Add backend records before enabling friends, follows, reactions, campaigns,
  and cross-device read markers. The current UI must not claim those actions saved.
- Add explicit loading, retry, empty, and authorization states to the squad UI.
- Verify behavior with two real account principals, not two tabs sharing one
  development identity.

### Realtime updates

- Add a documented polling or SSE strategy for squad chat and membership changes.
- Preserve cursor ordering, deduplicate messages, and back off while hidden or
  offline.
- Do not display a sent-message state as delivered until the backend confirms it.

### Invite lifecycle

- Add expiry, single-use or bounded-use policy, revocation, and regeneration.
- Do not reveal private squad details before the invite is authorized.
- Record invite creation, join, revoke, and failed attempts in an audit trail.

### Safety and moderation

- Add report, block, mute, and spam/rate-limit controls for squad chat.
- Add staff review and action history with server-side authorization.
- Define retention, deletion, appeal, and escalation rules before public launch.
- Prevent social prompts from targeting restricted or vulnerable accounts.

### PostgreSQL and recovery evidence

- Run the acceptance flow against a fresh database whose name ends in `_test`.
- Run it after a backend restart and verify that the ledger and betting records
  remain unchanged by social actions.
- Add automated tests for revoked invites, removed members, moderation actions,
  cross-account isolation, and restart recovery.

## Completion rule

Squad Mode is not launch-ready until the required acceptance flow passes on
PostgreSQL with two distinct accounts, the remaining safety controls are present,
and the UI no longer treats local browser state as the source of truth for durable
social records.
