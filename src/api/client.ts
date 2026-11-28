import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '@/stores/authStore';
import { API_URL } from './config';

export { API_URL };

export const apiClient = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// The store is the single source of truth for tokens; it mirrors them to localStorage.
apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

type RetriableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

// One refresh at a time: every 401 that arrives while a refresh is running waits for
// the same promise, so a rotated refresh token is only spent once.
let refreshInFlight: Promise<string> | null = null;

class SessionExpiredError extends Error {}

async function refreshAccessToken(): Promise<string> {
  const { refreshToken, setTokens } = useAuthStore.getState();
  if (!refreshToken) throw new SessionExpiredError('No refresh token');
  try {
    const response = await axios.post(`${API_URL}/tenant/auth/refresh`, { refresh_token: refreshToken });
    const { access_token, refresh_token } = response.data;
    setTokens(access_token, refresh_token);
    return access_token;
  } catch (err) {
    // Only a rejected refresh token ends the session. Network errors and 5xx keep it,
    // so a brief outage doesn't sign the user out.
    const status = (err as AxiosError).response?.status;
    if (status === 400 || status === 401 || status === 403) throw new SessionExpiredError('Refresh rejected');
    throw err;
  }
}

function endSession() {
  useAuthStore.getState().logout();
  if (window.location.pathname !== '/login') window.location.assign('/login');
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as RetriableConfig | undefined;
    const isAuthCall = original?.url?.startsWith('/tenant/auth/');

    if (error.response?.status !== 401 || !original || original._retry || isAuthCall) {
      return Promise.reject(error);
    }
    original._retry = true;

    try {
      refreshInFlight ??= refreshAccessToken().finally(() => {
        refreshInFlight = null;
      });
      const accessToken = await refreshInFlight;
      original.headers.Authorization = `Bearer ${accessToken}`;
      return apiClient(original);
    } catch (refreshError) {
      if (refreshError instanceof SessionExpiredError) endSession();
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
