import axios from 'axios';
import * as authApi from '@/api/auth';
import * as kybApi from '@/api/kyb';
import * as sandboxApi from '@/api/sandbox';
import { SANDBOX_API_URL, TEST_MODE_AVAILABLE, TEST_REASON_KEY, setTestMode } from '@/lib/sandbox';
import { clearTestSession, storeTestSession, useAuthStore } from '@/stores/authStore';

/** Live: signs this member in to the sandbox with a one-use pass, then reloads in test mode.
 *  The pass is the only thing sent to the sandbox engine; the live sign-in never is. */
export async function enterTestMode(): Promise<void> {
  const { pass } = await sandboxApi.getSandboxPass();
  const { data } = await axios.post<{ access_token?: unknown; refresh_token?: unknown }>(
    `${SANDBOX_API_URL}/tenant/auth/sandbox-handoff`,
    { pass },
  );
  if (typeof data?.access_token !== 'string' || typeof data?.refresh_token !== 'string') {
    throw new Error("Test mode didn't open. Try again.");
  }
  storeTestSession(data.access_token, data.refresh_token);
  setTestMode(true);
}

/** Right after a live sign-in: a business that isn't verified yet can't use live, so it lands in
 *  test mode, and the Test mode bar says why. Verified businesses, or any failure, land on live. */
export async function landAfterSignIn(goLive: () => void): Promise<void> {
  if (!TEST_MODE_AVAILABLE) return goLive();
  try {
    const kyb = await kybApi.getKYBStatus();
    if (kyb.can_transact) return goLive();
    try {
      localStorage.setItem(TEST_REASON_KEY, 'unverified');
    } catch {
      // Only the bar's wording depends on it.
    }
    await enterTestMode();
  } catch {
    // Live still works (and shows the verification notice): never block sign-in on test mode.
    goLive();
  }
}

/** Test mode: ends the test sign-in and goes back to live, still signed in there,
 *  onto `path` (the dashboard by default). */
export async function leaveTestMode(path?: string): Promise<void> {
  const token = useAuthStore.getState().refreshToken;
  try {
    if (token) await authApi.logout(token);
  } catch {
    // The test sign-in ends here regardless; the server token expires on its own.
  }
  // Not the store's logout: that marks this tab signed out at once, and the route guard shows the
  // sign-in page until the reload lands on live.
  clearTestSession();
  setTestMode(false, path);
}
