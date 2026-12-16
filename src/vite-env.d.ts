/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  /** "true" only in the sandbox (test mode) build. */
  readonly VITE_SANDBOX?: string;
  /** Live build: the sandbox dashboard's address. Unset, the Test mode switch is hidden. */
  readonly VITE_SANDBOX_DASHBOARD_URL?: string;
  /** Sandbox build: the live dashboard's address, for "Back to live" and signing in. */
  readonly VITE_LIVE_DASHBOARD_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
