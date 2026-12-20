/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  readonly VITE_TURNSTILE_SITE_KEY?: string;
  /** "true" only in the sandbox (test mode) build. */
  readonly VITE_SANDBOX?: string;
  /** Live build: the sandbox engine (https). Set, the in-app Test mode switch appears. */
  readonly VITE_SANDBOX_API_URL?: string;
  /** Sandbox build: the live dashboard's address, for "Back to live" and signing in. */
  readonly VITE_LIVE_DASHBOARD_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
