import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { readStoredSession, setRevokeHandler, useAuthStore } from '@/stores/authStore';
import { API_URL } from './config';
import { STEP_UP_HEADER, isStepUpRequiredMessage, requestStepUpToken, stepUpActionFor } from '@/lib/stepUp';

export { API_URL };

export const apiClient = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// `_epoch`: the session epoch the request was sent in. A 401 from an earlier session (signed
// out, or a new sign-in since) is never replayed with the current session's token.
// `_stepUpRetried`: this request was already sent again with a fresh step-up token once.
type RetriableConfig = InternalAxiosRequestConfig & { _retry?: boolean; _epoch?: number; _stepUpRetried?: boolean };

// The store is the single source of truth for tokens; it mirrors them to localStorage.
apiClient.interceptors.request.use((config: RetriableConfig) => {
  const { accessToken: token, sessionEpoch } = useAuthStore.getState();
  config._epoch ??= sessionEpoch;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Money and security actions need a second factor: ask for it just before sending. A request
// that already carries a token (a replay after a token refresh) keeps it.
apiClient.interceptors.request.use(async (config: RetriableConfig) => {
  const action = stepUpActionFor(config.method, config.url);
  if (action && !config.headers.get(STEP_UP_HEADER)) {
    config.headers.set(STEP_UP_HEADER, await requestStepUpToken(action));
  }
  return config;
});

// One refresh at a time per session: every 401 that arrives while a refresh is running waits
// for the same promise, so a rotated refresh token is only spent once. A refresh started
// before a sign-out is never shared with the next session.
let refreshInFlight: { promise: Promise<string>; epoch: number } | null = null;

// How long a rejected refresh waits for another tab's rotation to show up in storage.
const REJECTED_REFRESH_RECHECK_MS = 300;

class SessionExpiredError extends Error {}
// The user signed out while the refresh was running; its result must be dropped.
class SessionEndedError extends Error {}
// Another tab signed out, or a different session (possibly another admin) is now stored.
// This tab signs out in memory only: the stored session belongs to someone else.
class SessionReplacedError extends Error {}

// Another tab shares localStorage and may already have rotated the refresh token. If the
// stored pair is newer than ours and belongs to the same session, adopt it instead of
// spending our stale token, which the server would reject (and our logout would then clear
// the other tab's tokens too). Refresh tokens this tab already spent are never adopted back
// (e.g. if writing the new pair to storage failed, storage still holds the older one).
const spentRefreshTokens = new Set<string>();

type StoredCheck = { kind: 'adopt'; accessToken: string } | { kind: 'replaced' } | { kind: 'ours' };

function checkStoredSession(ownRefreshToken: string): StoredCheck {
  const stored = readStoredSession();
  if (!stored) return { kind: 'ours' }; // storage unreadable: nothing to compare against
  const { sessionId } = useAuthStore.getState();
  if (!stored.refreshToken || stored.sessionId !== sessionId) return { kind: 'replaced' };
  if (!stored.accessToken || stored.refreshToken === ownRefreshToken || spentRefreshTokens.has(stored.refreshToken)) return { kind: 'ours' };
  useAuthStore.setState({ accessToken: stored.accessToken, refreshToken: stored.refreshToken, isAuthenticated: true });
  return { kind: 'adopt', accessToken: stored.accessToken };
}

// The server issued a pair this tab can no longer use (signed out meanwhile). It is still
// valid server-side, so revoke it; best effort, the token expires on its own otherwise.
function revokeDroppedPair(accessToken: string | null | undefined, refreshToken: string | null | undefined) {
  if (!refreshToken) return;
  axios
    .post(`${API_URL}/tenant/auth/logout`, { refresh_token: refreshToken }, accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined)
    .catch(() => {});
}
setRevokeHandler(revokeDroppedPair);

async function refreshAccessToken(): Promise<string> {
  const { refreshToken, sessionEpoch } = useAuthStore.getState();
  // This tab is already signed out (e.g. a 401 that landed after endTabSession). The stored
  // session, if any, belongs to another tab: leave it alone.
  if (!refreshToken) throw new SessionEndedError('Not signed in');
  const before = checkStoredSession(refreshToken);
  if (before.kind === 'adopt') return before.accessToken;
  if (before.kind === 'replaced') throw new SessionReplacedError('Session ended in another tab');

  const isCurrentSession = () => useAuthStore.getState().sessionEpoch === sessionEpoch;
  try {
    const response = await axios.post(`${API_URL}/tenant/auth/refresh`, { refresh_token: refreshToken });
    spentRefreshTokens.add(refreshToken);
    const { access_token, refresh_token } = response.data ?? {};
    if (!isCurrentSession()) {
      revokeDroppedPair(access_token, refresh_token);
      throw new SessionEndedError('Signed out during refresh');
    }
    // Another tab may have signed out, or signed in as someone else, while this was in flight
    // (and this tab never heard, e.g. it was frozen). Writing our pair would overwrite theirs.
    if (checkStoredSession(refreshToken).kind === 'replaced') {
      revokeDroppedPair(access_token, refresh_token);
      throw new SessionReplacedError('Session ended in another tab');
    }
    useAuthStore.getState().setTokens(access_token, refresh_token);
    return access_token;
  } catch (err) {
    if (err instanceof SessionEndedError || err instanceof SessionReplacedError) throw err;
    if (!isCurrentSession()) throw new SessionEndedError('Signed out during refresh');
    // Only a rejected refresh token ends the session. Network errors and 5xx keep it,
    // so a brief outage doesn't sign the user out.
    const status = (err as AxiosError).response?.status;
    if (status === 400 || status === 401 || status === 403) {
      // Another tab may have rotated the token, or ended the session, while our request was out.
      // Its write reaches this tab asynchronously, so look again shortly before concluding the
      // session is over: signing out here clears storage for every tab, including the pair the
      // other tab just got.
      for (const wait of [0, REJECTED_REFRESH_RECHECK_MS]) {
        if (wait) await new Promise((r) => setTimeout(r, wait));
        if (!isCurrentSession()) throw new SessionEndedError('Signed out during refresh');
        const after = checkStoredSession(refreshToken);
        if (after.kind === 'adopt') return after.accessToken;
        if (after.kind === 'replaced') throw new SessionReplacedError('Session ended in another tab');
      }
      throw new SessionExpiredError('Refresh rejected');
    }
    throw err;
  }
}

function endSession() {
  useAuthStore.getState().logout();
  if (window.location.pathname !== '/login') window.location.assign('/login');
}

// No full reload here: it would pick the other session's tokens up from storage.
// ProtectedRoute sends the signed-out tab to /login.
function endTabSession() {
  useAuthStore.getState().endTabSession();
}

function sharedRefresh(): Promise<string> {
  const { sessionEpoch } = useAuthStore.getState();
  if (!refreshInFlight || refreshInFlight.epoch !== sessionEpoch) {
    const entry = {
      epoch: sessionEpoch,
      promise: refreshAccessToken().finally(() => {
        if (refreshInFlight === entry) refreshInFlight = null;
      }),
    };
    refreshInFlight = entry;
  }
  return refreshInFlight.promise;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as RetriableConfig | undefined;
    const isAuthCall = original?.url?.startsWith('/tenant/auth/');

    // The API wants this action confirmed and the request had no usable token: confirm once
    // more and send it again with a fresh one.
    const message = (error.response?.data as { error?: { message?: unknown } } | undefined)?.error?.message;
    if (error.response?.status === 403 && original && !original._stepUpRetried && isStepUpRequiredMessage(message)) {
      original._stepUpRetried = true;
      original.headers.set(STEP_UP_HEADER, await requestStepUpToken(stepUpActionFor(original.method, original.url) ?? 'Confirm this action'));
      return apiClient(original);
    }

    if (error.response?.status !== 401 || !original || original._retry || isAuthCall) {
      return Promise.reject(error);
    }
    original._retry = true;
    if (original._epoch !== useAuthStore.getState().sessionEpoch) return Promise.reject(error);

    // The tokens changed while this request was out (a refresh here or in another tab
    // finished): retry with the current token rather than rotating again.
    const current = useAuthStore.getState().accessToken;
    if (current && original.headers.Authorization !== `Bearer ${current}`) return apiClient(original);

    try {
      const accessToken = await sharedRefresh();
      original.headers.Authorization = `Bearer ${accessToken}`;
      return apiClient(original);
    } catch (refreshError) {
      if (refreshError instanceof SessionExpiredError) endSession();
      else if (refreshError instanceof SessionReplacedError) endTabSession();
      return Promise.reject(error);
    }
  },
);

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    // Backend returns { "error": { "code": "...", "message": "..." } }
    const backendMessage = error.response?.data?.error?.message;
    if (backendMessage) {
      return backendMessage;
    }
    if (!error.response) {
      return "Can't reach the server. Check your connection and try again.";
    }
    return error.response?.data?.message || error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'An unexpected error occurred. Please try again.';
}
