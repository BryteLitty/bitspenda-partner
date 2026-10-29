import { create } from 'zustand';
import type { TenantAdmin } from '@/types/auth';

// Safe localStorage helpers (handle private browsing, quota exceeded, etc.)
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
    safeSetItem('tenant_access_token', accessToken);
    safeSetItem('tenant_refresh_token', refreshToken);
    set({ accessToken, refreshToken, isAuthenticated: true });
  },

  setAdmin: (admin) => set({ admin }),

  logout: () => {
    safeRemoveItem('tenant_access_token');
    safeRemoveItem('tenant_refresh_token');
    set({ isAuthenticated: false, admin: null, accessToken: null, refreshToken: null });
  },

  initialize: () => {
    const accessToken = safeGetItem('tenant_access_token');
    const refreshToken = safeGetItem('tenant_refresh_token');
    if (accessToken && refreshToken) {
      set({ accessToken, refreshToken, isAuthenticated: true, isInitialized: true });
    } else {
      set({ isInitialized: true });
    }
  },
}));
