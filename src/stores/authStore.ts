import { create } from 'zustand';
import type { TenantAdmin } from '@/types/auth';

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
    localStorage.setItem('tenant_access_token', accessToken);
    localStorage.setItem('tenant_refresh_token', refreshToken);
    set({ accessToken, refreshToken, isAuthenticated: true });
  },

  setAdmin: (admin) => set({ admin }),

  logout: () => {
    localStorage.removeItem('tenant_access_token');
    localStorage.removeItem('tenant_refresh_token');
    set({ isAuthenticated: false, admin: null, accessToken: null, refreshToken: null });
  },

  initialize: () => {
    const accessToken = localStorage.getItem('tenant_access_token');
    const refreshToken = localStorage.getItem('tenant_refresh_token');
    if (accessToken && refreshToken) {
      set({ accessToken, refreshToken, isAuthenticated: true, isInitialized: true });
    } else {
      set({ isInitialized: true });
    }
  },
}));
