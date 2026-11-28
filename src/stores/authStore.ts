import { create } from 'zustand';
import type { TenantAdmin } from '@/types/auth';

export const ACCESS_TOKEN_KEY = 'tenant_access_token';
export const REFRESH_TOKEN_KEY = 'tenant_refresh_token';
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

  setTokens: (accessToken: string, refreshToken: string) => void;
  setAdmin: (admin: TenantAdmin) => void;
  logout: () => void;
  initialize: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  isAuthenticated: false,
  isInitialized: false,
  admin: null,
  accessToken: null,
  refreshToken: null,

  setTokens: (accessToken, refreshToken) => {
    safeSetItem(ACCESS_TOKEN_KEY, accessToken);
    safeSetItem(REFRESH_TOKEN_KEY, refreshToken);
    set({ accessToken, refreshToken, isAuthenticated: true });
  },

  setAdmin: (admin) => set({ admin }),

  logout: () => {
    safeRemoveItem(ACCESS_TOKEN_KEY);
    safeRemoveItem(REFRESH_TOKEN_KEY);
    clearSessionScopedData();
    set({ isAuthenticated: false, admin: null, accessToken: null, refreshToken: null });
  },

  initialize: () => {
    const accessToken = safeGetItem(ACCESS_TOKEN_KEY);
    const refreshToken = safeGetItem(REFRESH_TOKEN_KEY);
    if (accessToken && refreshToken) {
      set({ accessToken, refreshToken, isAuthenticated: true, isInitialized: true });
    } else {
      set({ isInitialized: true });
    }
  },
}));
