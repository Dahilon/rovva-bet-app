# Rovva authentication setup

Rovva now uses Supabase Auth for Google and Apple sign-in. Phone authentication is intentionally disabled for this phase.

Google and Apple provider credentials, custom website-domain configuration, and production OAuth callback URLs are intentionally deferred until the product has a real domain and we begin launch preparation. Local development can continue without activating those providers.

> **Production region reminder:** this development project is in `us-east-1` because the founder is currently building from the United States. Before production launch, evaluate an Africa-based Supabase/AWS deployment and migrate or recreate the project in the closest available African region. Do not treat the current US region as the final data-residency or latency decision.

## Local configuration

1. Copy `.env.example` to `.env`.
2. Start the local Supabase stack from this directory:

   ```bash
   npx supabase start
   ```

3. Run `npx supabase status` and copy the local API URL and anon key into `.env` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Add the Google and Apple OAuth credentials to the four `SUPABASE_AUTH_EXTERNAL_*` variables in `.env`.
5. Start the web app with `npm run dev`.

The local OAuth callback is:

```text
http://127.0.0.1:54321/auth/v1/callback
```

Google and Apple must allow that callback URL. The app callback after authentication is:

```text
http://127.0.0.1:5175
```

## Provider setup

Google requires a Web OAuth client in Google Cloud. Add `http://127.0.0.1:5175` as an authorized JavaScript origin and the Supabase callback above as an authorized redirect URI.

Apple requires an Apple Services ID, a Sign in with Apple key, a Team ID, and a generated client secret. This is a later launch task because Rovva does not have a production website domain yet. Apple web client secrets must be rotated every six months, so the `.p8` key must remain in a secure password manager and never enter git.

## Deferred launch checklist

- Register Rovva's production domain.
- Replace the temporary localhost callback URLs with the production domain.
- Create and configure the real Google OAuth application.
- Create and configure the real Apple Services ID and signing key.
- Choose the final production data region and document the residency decision.

## Important boundary

The Supabase session token is attached to Rovva API requests, and the Node backend currently validates bearer tokens with the Supabase Auth user endpoint. This is the development integration; production still needs a security review of token validation, account authorization, and database access policies.

## Session persistence and multi-user testing follow-up

The Supabase client is configured with `persistSession` and `autoRefreshToken`, but a real Supabase account still needs an end-to-end browser test across refresh, browser restart, token refresh, and sign-out before we rely on that behavior. The signup-page **Skip** action is a local development shortcut: it uses the shared seeded `demo-user`, is not a real identity, and intentionally signs out on page reload. It cannot validate separate users or account isolation. Before any real-user pilot, create two distinct Supabase test users and verify that each can only read its own wallet, bets, and ledger after sign-in, refresh, and sign-out.
