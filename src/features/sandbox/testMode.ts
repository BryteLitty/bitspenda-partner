import axios from 'axios';
import * as authApi from '@/api/auth';
import * as sandboxApi from '@/api/sandbox';
import { SANDBOX_API_URL, setTestMode } from '@/lib/sandbox';
import { storeTestSession, useAuthStore } from '@/stores/authStore';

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

/** Test mode: ends the test sign-in and goes back to live, still signed in there. */
export async function leaveTestMode(): Promise<void> {
  const token = useAuthStore.getState().refreshToken;
  try {
    if (token) await authApi.logout(token);
  } catch {
    // The test sign-in ends here regardless; the server token expires on its own.
  }
  useAuthStore.getState().logout();
  setTestMode(false);
}
