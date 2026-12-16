// Build settings; absent when this module runs outside Vite (the unit tests run under Node).
const env: Partial<ImportMetaEnv> = (import.meta as { env?: ImportMetaEnv }).env ?? {};

/** True in the sandbox (test mode) build: test data, simulated providers, no real money. */
export const IS_SANDBOX = env.VITE_SANDBOX === 'true';

/** Where test mode lives; empty on a live build that doesn't offer it yet. */
export const SANDBOX_DASHBOARD_URL = (env.VITE_SANDBOX_DASHBOARD_URL || '').replace(/\/+$/, '');

/** The live dashboard, where members sign in and manage their team and security. */
export const LIVE_DASHBOARD_URL = (env.VITE_LIVE_DASHBOARD_URL || 'https://partner.bitspenda.app').replace(/\/+$/, '');

/** The sandbox page that takes a sign-in pass from live. The pass rides in the URL fragment,
 *  which browsers never send to a server, so it stays out of logs and referrers. */
export function sandboxHandoffURL(pass: string): string {
  return `${SANDBOX_DASHBOARD_URL}/sandbox-handoff#pass=${encodeURIComponent(pass)}`;
}

/** Reads the pass from a handoff URL fragment. */
export function passFromHash(hash: string): string | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const pass = params.get('pass');
  return pass && pass.length <= 4096 ? pass : null;
}
