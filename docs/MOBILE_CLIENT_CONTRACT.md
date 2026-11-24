# Rovva mobile client contract

This document defines the boundary shared by the web, Android, and iOS clients. Mobile clients must use the same authenticated backend records as the web client; they must not create separate wallet, bet, support, or notification state.

## Client rules

1. Every private request carries the authenticated session token. Development identity headers are local-only and must never be enabled in production.
2. The server resolves the account owner. Clients never send an arbitrary user ID to choose whose records are returned.
3. Financial and betting responses are authoritative only when returned by the backend. A loading, cached, pending, or notification state is not proof of settlement.
4. Unknown outcomes retain their idempotency key and must offer recovery, not a replacement transaction.
5. Support and notification actions are account-scoped and cannot mutate bets, wallets, payments, ledgers, or settlements.

## Shared feature endpoints

| Area | Read | Write |
| --- | --- | --- |
| Account | `GET /api/auth/me` | authentication provider flow |
| Sports | `GET /api/events`, `/api/events/:id`, `/api/events/:id/markets` | quote and bet endpoints remain server-controlled |
| Betting | `GET /api/bets`, `GET /api/bet-operations/:key` | `POST /api/quotes`, `POST /api/bets`, recovery/cancel routes |
| Wallet | `GET /api/wallet`, `GET /api/wallet/ledger` | provider-specific deposit/withdrawal routes only |
| Support | `GET /api/support/requests`, `GET /api/support/requests/:id` | create request and append customer message |
| Notifications | `GET /api/notifications` | `POST /api/notifications/:id/read` |

## Mobile navigation contract

The first mobile shell should expose Home, Live, Sports, Bet slip, My Bets, Wallet, Help, Support requests, and Notifications. These are views over the shared API, not separate business systems.

## States every client must support

- loading
- empty
- offline/unreachable
- authenticated but unauthorized
- pending
- succeeded
- failed
- needs review
- stale quote or changed price
- account switched while a request was in flight

Native Android and iOS implementation can follow this contract later. The current web client remains the reference implementation until the mobile shells are created.
