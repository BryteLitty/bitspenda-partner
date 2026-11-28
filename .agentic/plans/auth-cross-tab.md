# Plan: Cross-tab token sync and logout race

- Status: done (2026-11-28). Review follow-ups: added a test variant with storage events blocked in tab B, so the `refreshAccessToken` adoption path is tested on its own. Adoption also skips refresh tokens this tab has already spent.
- Second review (2026-11-28), findings #1, #3, #4 and the auth part of #7 fixed: see "Review round 2" below.
- Request: Fix two auth bugs from the earlier ae review: (1) a stale tab signs out every tab after another tab rotates the refresh token; (2) a refresh that lands after sign-out revives the session.
- Contract: none (single change set, all tasks owned by `main`)

## Context

- `src/stores/authStore.ts`: zustand store, tokens mirrored to `localStorage` (`tenant_access_token`, `tenant_refresh_token`). No cross-tab sync.
- `src/api/client.ts`: per-tab single-flight `refreshAccessToken()`; a 400/401/403 from `/tenant/auth/refresh` calls `endSession()` → `logout()`, which clears `localStorage` for every tab.
- `src/components/shared/Layout.tsx` `handleLogout`: calls `authApi.logout`, then `logout()`. An in-flight refresh can resolve afterwards and call `setTokens`.
- E2E: Playwright against `e2e/mock-api/` (local only), existing `e2e/auth-refresh.spec.ts`.

## Approach

1. **Cross-tab adoption.** `refreshAccessToken` re-reads `localStorage` first. If the stored refresh token is set and differs from the in-memory one, another tab already rotated: adopt the stored pair (in memory only) and retry the request with it, without calling `/tenant/auth/refresh`. If storage holds no refresh token (another tab signed out), the session is over. The same check runs again when a refresh is rejected, so two tabs refreshing at once don't sign each other out.
2. **`storage` listener** in the auth store: when the token keys change in another tab, adopt the new pair in memory; when they are removed, end the session in this tab too (in memory, plus this tab's session-scoped data). `ProtectedRoute` then redirects to `/login`.
3. **Session epoch.** The store gets `sessionEpoch`, incremented by every `logout()` (local or from another tab). `refreshAccessToken` records the epoch when it starts and drops the response if the epoch moved, so a late refresh can't call `setTokens` after sign-out. `handleLogout` needs no change.

## Acceptance criteria

- AC1: Two pages in one browser context share tokens; tab A refreshes and rotates the refresh token; tab B then makes a call with its stale access token. Tab B stays signed in, `/tenant/auth/refresh` is called exactly once, and `localStorage` still holds tab A's new refresh token. (e2e `auth-cross-tab.spec.ts`)
- AC2: Signing out in tab A signs tab B out (redirect to `/login`) without a reload. (e2e)
- AC3: Signing out while a refresh is in flight leaves the user signed out after the refresh response lands: no tokens in `localStorage`, still on `/login`. (e2e)
- AC4: AC1 and AC3 tests fail with their fix reverted, and pass again when restored.
- AC5: `e2e/auth-refresh.spec.ts` still passes; `npx --no-install tsc -b`, `npm run lint`, `npm test`, `npm run build` pass.

## Tasks

- T1 (main): session epoch + `storage` listener — `src/stores/authStore.ts`
- T2 (main): stored-token adoption and epoch check in `refreshAccessToken` — `src/api/client.ts`
- T3 (main): e2e tests — `e2e/auth-cross-tab.spec.ts`
- T4 (main): revert-and-fail proof for each fix, then full verify.

## Review round 2

Finding #1 (medium, security): a tab adopted any stored pair, even another admin's.

- **Session id.** `signIn()` (login, MFA, passkey, accept-invite) writes a random `tenant_session_id` *before* the tokens and clears `admin`. `setTokens()` (rotation) keeps it. `logout()` removes it.
- **Adoption only within the same session.** `checkStoredSession()` in `client.ts` runs before a refresh, when it lands, and after a rejection. It adopts a stored pair only if the stored session id matches this tab's. If storage holds no refresh token or another session id, it throws `SessionReplacedError`. The tab then signs out *in memory only* (`endTabSession()`: clears `admin`, the tokens, `payout_draft`, and bumps the epoch) and never touches storage, which belongs to the other session. There is no full reload, because a reload would pick up the other session's tokens. `ProtectedRoute` redirects to `/login`.
- **Listener decides from the event.** It signs out on `key === null`, on `REFRESH_TOKEN_KEY` with `newValue === null`, on a `SESSION_ID_KEY` change, or when the stored id differs. It adopts rotated tokens only within the same session id. A signed-out tab doesn't join a session another tab starts.
- **Found while testing:** a 401 that arrived after `endTabSession()` reached `refreshAccessToken()` with no refresh token. That threw `SessionExpiredError`, so `logout()` wiped the *other* admin's stored tokens. It now throws `SessionEndedError`, which leaves storage alone.
- **Found while testing:** localStorage changes reach other tabs asynchronously. A refresh that lands just as another tab signs out can write its pair after the removal, which revives the session in storage. When the listener then handles the sign-out and finds this tab's own pair (same session id, same refresh token) in storage, it does a full `logout()` and revokes the pair. For the ids to match, `setTokens()` writes the session id again before the pair. An unchanged id fires no storage event. (Independent review: without that write, the cleanup never matched.)
- **From the independent review:** a rejected refresh that finds only its own token in storage waits `REJECTED_REFRESH_RECHECK_MS` (300 ms) and checks again before `logout()`. If another tab won the rotation, its pair may not have reached this tab yet, and signing out would clear that pair for every tab.
- **From the independent review:** `signIn()` bumps the epoch and clears `payout_draft`, because `/invite/:token` can be accepted while signed in. Each request records the epoch it was sent in, and a 401 from an earlier epoch is never replayed or refreshed. Without this, an old refresh or a late 401 could carry over into the new session.

Finding #3: `refreshInFlight` now records the epoch it started in. A 401 from a later session starts its own refresh and doesn't wait on the old one.

Finding #4: when a refresh response is dropped (the epoch moved, or another tab signed out or replaced the session), the client sends a best-effort `POST /tenant/auth/logout` with the dropped refresh token, authorised by the dropped access token.

New acceptance criteria (e2e `auth-cross-tab.spec.ts`; each one was shown to fail with its fix reverted):

- AC6: Tab A signs out, then signs in as a different fictional admin (`MOCK_SECOND_CREDENTIALS`, "Grace Example"). Tab B ends on `/login` with no "Ada Tester" text and no `payout_draft`, and storage still holds the second admin's tokens. Runs with storage events delivered, held (late) and blocked (frozen tab).
- AC7: A sign-out in another tab clears this tab's `payout_draft`.
- AC8: A 401 that lands after the refresh finished is retried with the current token, and there is no second refresh.
- AC9: A rejected refresh adopts the same-session pair another tab stored in the meantime.
- AC10: A sign-out in another tab while this tab's refresh is pending leaves storage empty and revokes the late pair (storage events delivered and blocked).
- AC11: A new session's 401 doesn't wait on the previous session's pending refresh.
- AC12: A previous session's refresh that lands after re-sign-in doesn't overwrite the new tokens, and is revoked.
- AC3 additionally asserts that the late pair is revoked (#4).
- AC13: A refresh write that lands after another tab's sign-out (tab B's storage view is held still in the test) is undone everywhere and revoked once the sign-out reaches B.
- AC14: A refresh rejected because another tab just rotated adopts that tab's pair once it shows up, and doesn't sign everyone out.
- AC15: Accepting an invite while signed in: the old session's pending refresh doesn't overwrite the new tokens, and it is revoked.
- AC16: A 401 from the old session that arrives after the new sign-in is not replayed with the new token.

Mock API: `e2e/mock-api/fixtures.mjs` gained a second fictional admin and token pair. `server.mjs` returns the profile by bearer token and the refresh pair by refresh token.

Known limits: a tab whose `localStorage` writes fail while reads still work (quota full) will see "no stored session" on its next 401 and sign itself out. Sessions stored before this change have no id, which matches any other id-less session, so a legacy tab can still adopt a legacy pair until the next sign-in.

## Out of scope

- Truly simultaneous refreshes in two tabs with a server that revokes the whole token family on reuse (would need Web Locks / BroadcastChannel coordination).
