// Build settings. Each one is read by its full name: Vite swaps `import.meta.env.VITE_X` for
// that one value, but a bare `import.meta.env` becomes the whole object, every VITE_* variable
// (Vercel's commit author, repo and deployment ids included) shipped in the public bundle.
// Outside Vite (the unit tests run under Node) there is no `import.meta.env`, so reading it throws.
function buildSetting(read: () => string | undefined): string | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

const env = {
  VITE_SANDBOX: buildSetting(() => import.meta.env.VITE_SANDBOX),
  VITE_SANDBOX_API_URL: buildSetting(() => import.meta.env.VITE_SANDBOX_API_URL),
  VITE_LIVE_DASHBOARD_URL: buildSetting(() => import.meta.env.VITE_LIVE_DASHBOARD_URL),
};

/** True in the separate sandbox build (being retired for the in-app switch below). */
export const IS_SANDBOX_BUILD = env.VITE_SANDBOX === 'true';

/** The sandbox engine. Set on a live build, it turns on the in-app Test mode switch. */
export const SANDBOX_API_URL = (env.VITE_SANDBOX_API_URL || '').replace(/\/+$/, '');

/** Live builds with a sandbox engine offer Test mode inside the same dashboard. */
export const TEST_MODE_AVAILABLE = !IS_SANDBOX_BUILD && SANDBOX_API_URL.startsWith('https://');

// The mode this browser is in, shared by its tabs. Read once at page load: switching reloads
// the page, so the API address and the stored sign-in always match the mode.
export const MODE_STORAGE_KEY = 'bitspenda_dashboard_mode';

function storedMode(): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(MODE_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Test mode inside the live dashboard: the sandbox engine, test data, no real money. */
export const IN_APP_TEST_MODE = TEST_MODE_AVAILABLE && storedMode() === 'test';

/** True whenever this page shows the sandbox: test data, simulated providers, no real money. */
export const IS_SANDBOX = IS_SANDBOX_BUILD || IN_APP_TEST_MODE;

/** Remembers that this browser was put in test mode because the business isn't verified,
 *  so the Test mode bar can say why. Cleared on leaving test mode. */
export const TEST_REASON_KEY = 'bitspenda_test_mode_reason';

/** True when test mode was opened because the business isn't verified yet. */
export const IN_TEST_MODE_UNVERIFIED = (() => {
  try {
    return IN_APP_TEST_MODE && localStorage.getItem(TEST_REASON_KEY) === 'unverified';
  } catch {
    return false;
  }
})();

/** Switches this browser between live and test mode and reloads onto `path` (the dashboard by default). */
export function setTestMode(on: boolean, path = '/dashboard'): void {
  try {
    if (on) localStorage.setItem(MODE_STORAGE_KEY, 'test');
    else {
      localStorage.removeItem(MODE_STORAGE_KEY);
      localStorage.removeItem(TEST_REASON_KEY);
    }
  } catch {
    // Storage unavailable: the page stays in the mode it loaded in.
  }
  window.location.assign(path.startsWith('/') && !path.startsWith('//') ? path : '/dashboard');
}

// Another tab switched mode: follow it, so no tab keeps showing the other mode's data.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === MODE_STORAGE_KEY || event.key === null) {
      const nowTest = TEST_MODE_AVAILABLE && storedMode() === 'test';
      if (nowTest !== IN_APP_TEST_MODE) window.location.reload();
    }
  });
}


/** The live dashboard, where members sign in and manage their team and security. */
export const LIVE_DASHBOARD_URL = (env.VITE_LIVE_DASHBOARD_URL || 'https://partner.bitspenda.app').replace(/\/+$/, '');

/** Reads the pass from a handoff URL fragment. */
export function passFromHash(hash: string): string | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const pass = params.get('pass');
  return pass && pass.length <= 4096 ? pass : null;
}
