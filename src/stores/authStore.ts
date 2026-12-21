import { create } from 'zustand';
import type { TenantAdmin } from '@/types/auth';
import { IN_APP_TEST_MODE } from '@/lib/sandbox';

// Test mode keeps its own sign-in under its own keys: a live token is never sent to the
// sandbox engine, and a test token never to live.
const LIVE_PREFIX = 'tenant_';
const TEST_PREFIX = 'tenant_test_';
const PREFIX = IN_APP_TEST_MODE ? TEST_PREFIX : LIVE_PREFIX;
export const ACCESS_TOKEN_KEY = `${PREFIX}access_token`;
export const REFRESH_TOKEN_KEY = `${PREFIX}refresh_token`;
export const SESSION_ID_KEY = `${PREFIX}session_id`;
const TEST_KEYS = [`${TEST_PREFIX}session_id`, `${TEST_PREFIX}access_token`, `${TEST_PREFIX}refresh_token`];
// Per-session data that must not outlive a sign-out (it can hold recipient bank details).
const SESSION_SCOPED_KEYS = ['payout_draft'];

function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage may be full or unavailable in private browsing
  }
}

function safeRemoveItem(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore errors
  }
}

function clearSessionScopedData(): void {
  try {
    for (const key of SESSION_SCOPED_KEYS) sessionStorage.removeItem(key);
  } catch {
    // Ignore errors
  }
}

interface AuthState {
  isAuthenticated: boolean;
  isInitialized: boolean;
  admin: TenantAdmin | null;
  accessToken: string | null;
  refreshToken: string | null;
  // Random id written at sign-in next to the tokens. A rotated pair keeps the id, so another
  // tab can tell "my session was rotated" from "someone else signed in". Null for sessions
  // stored before ids existed.
  sessionId: string | null;
  // Bumped by every sign-out (here or in another tab). A token refresh that started in an
  // earlier epoch must not write its result back, or it would revive a signed-out session.
  sessionEpoch: number;

  /** A new sign-in: starts a new session id. */
  signIn: (accessToken: string, refreshToken: string) => void;
  /** A rotated pair for the current session. */
  setTokens: (accessToken: string, refreshToken: string) => void;
  setAdmin: (admin: TenantAdmin) => void;
  /** Signs out everywhere: clears the shared tokens. */
  logout: () => void;
  /** Signs out this tab only (another tab signed out or started a different session). */
  endTabSession: () => void;
  initialize: () => void;
}

export interface StoredSession {
  accessToken: string | null;
  refreshToken: string | null;
  sessionId: string | null;
}

export function readStoredTokens(): StoredSession {
  return { accessToken: safeGetItem(ACCESS_TOKEN_KEY), refreshToken: safeGetItem(REFRESH_TOKEN_KEY), sessionId: safeGetItem(SESSION_ID_KEY) };
}

/** The stored session, or null when storage can't be read (then nothing can be learned from it). */
export function readStoredSession(): StoredSession | null {
  try {
    localStorage.getItem(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
  return readStoredTokens();
}

/** Stores the test-mode sign-in from live, before switching into test mode. */
export function storeTestSession(accessToken: string, refreshToken: string): void {
  const [sessionIdKey, accessKey, refreshKey] = TEST_KEYS;
  safeSetItem(sessionIdKey, newSessionId());
  safeSetItem(accessKey, accessToken);
  safeSetItem(refreshKey, refreshToken);
}

/** Removes test mode's sign-in from storage only. The tab's state is left alone, so nothing
 *  re-renders as signed out (and flashes the sign-in page) before the page reloads into live. */
export function clearTestSession(): void {
  for (const key of TEST_KEYS) safeRemoveItem(key);
}

function newSessionId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const signedOutState = { isAuthenticated: false, admin: null, accessToken: null, refreshToken: null, sessionId: null };

export const useAuthStore = create<AuthState>((set) => ({
  isAuthenticated: false,
  isInitialized: false,
  admin: null,
  accessToken: null,
  refreshToken: null,
  sessionId: null,
  sessionEpoch: 0,

  signIn: (accessToken, refreshToken) => {
    const sessionId = newSessionId();
    // The id goes first, so a tab reading storage mid-write never pairs the new tokens with
    // the old id.
    safeSetItem(SESSION_ID_KEY, sessionId);
    safeSetItem(ACCESS_TOKEN_KEY, accessToken);
    safeSetItem(REFRESH_TOKEN_KEY, refreshToken);
    // A different admin may be signing in (e.g. accepting an invite while signed in): drop the
    // previous profile and draft, and start a new epoch so nothing in flight from the previous
    // session (a refresh, a request to replay) can carry over.
    clearSessionScopedData();
    set((s) => ({ accessToken, refreshToken, sessionId, admin: null, isAuthenticated: true, sessionEpoch: s.sessionEpoch + 1 }));
  },

  setTokens: (accessToken, refreshToken) => {
    // The id goes with the pair, first. Unchanged, it fires no storage event; but if another
    // tab signed out meanwhile (removing it), the pair is still recognisably ours, so that
    // tab's sign-out can be applied to it (see syncFromOtherTab).
    const { sessionId } = useAuthStore.getState();
    if (sessionId) safeSetItem(SESSION_ID_KEY, sessionId);
    safeSetItem(ACCESS_TOKEN_KEY, accessToken);
    safeSetItem(REFRESH_TOKEN_KEY, refreshToken);
    set({ accessToken, refreshToken, isAuthenticated: true });
  },

  setAdmin: (admin) => set({ admin }),

  logout: () => {
    safeRemoveItem(ACCESS_TOKEN_KEY);
    safeRemoveItem(REFRESH_TOKEN_KEY);
    safeRemoveItem(SESSION_ID_KEY);
    // Signing out of live ends test mode's sign-in too: it was made from the live one.
    if (!IN_APP_TEST_MODE) for (const key of TEST_KEYS) safeRemoveItem(key);
    clearSessionScopedData();
    set((s) => ({ ...signedOutState, sessionEpoch: s.sessionEpoch + 1 }));
  },

  endTabSession: () => {
    clearSessionScopedData();
    set((s) => ({ ...signedOutState, sessionEpoch: s.sessionEpoch + 1 }));
  },

  initialize: () => {
    const { accessToken, refreshToken, sessionId } = readStoredTokens();
    if (accessToken && refreshToken) {
      set({ accessToken, refreshToken, sessionId, isAuthenticated: true, isInitialized: true });
    } else {
      set({ isInitialized: true });
    }
  },
}));

// Revokes a pair on the server (set by the API client; the store can't import it, the client
// imports the store).
let revokeHandler: (accessToken: string | null, refreshToken: string) => void = () => {};
export function setRevokeHandler(handler: typeof revokeHandler): void {
  revokeHandler = handler;
}

// Keep every tab on the same session. localStorage is shared, but each tab holds its own
// in-memory copy: adopt tokens another tab rotated for this session, and sign this tab out
// when another tab signs out or a different session is stored.
// (The storage event never fires in the tab that made the change.)
function syncFromOtherTab(event: StorageEvent): void {
  if (event.key !== null && event.key !== ACCESS_TOKEN_KEY && event.key !== REFRESH_TOKEN_KEY && event.key !== SESSION_ID_KEY) return;
  const state = useAuthStore.getState();
  // A signed-out tab doesn't join a session another tab starts; it signs in (or reloads) itself.
  if (!state.refreshToken) return;
  // Decide from the event itself: events can be handled late, after storage moved on again.
  const signedOutElsewhere =
    event.key === null || // localStorage.clear()
    (event.key === REFRESH_TOKEN_KEY && event.newValue === null) ||
    (event.key === SESSION_ID_KEY && event.newValue !== state.sessionId);
  const stored = readStoredTokens();
  if (signedOutElsewhere && stored.refreshToken && stored.refreshToken === state.refreshToken && stored.sessionId === state.sessionId) {
    // Storage holds our own pair after the other tab's sign-out: a refresh here finished just as
    // that tab signed out, and our write landed after its removal, reviving the session in
    // storage. Undo it everywhere and revoke the pair.
    revokeHandler(state.accessToken, stored.refreshToken);
    state.logout();
    return;
  }
  if (signedOutElsewhere || stored.sessionId !== state.sessionId) {
    state.endTabSession();
    return;
  }
  if (stored.accessToken && stored.refreshToken && (stored.accessToken !== state.accessToken || stored.refreshToken !== state.refreshToken)) {
    useAuthStore.setState({ accessToken: stored.accessToken, refreshToken: stored.refreshToken, isAuthenticated: true });
  }
}

if (typeof window !== 'undefined') window.addEventListener('storage', syncFromOtherTab);
