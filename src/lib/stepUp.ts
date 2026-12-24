import { create } from 'zustand';
import { IS_SANDBOX } from './sandbox.ts';

/*
 * Second-factor confirmation ("step-up") for money and security actions.
 *
 * The API refuses the routes below unless the request carries a one-use token in the
 * X-Step-Up-Token header, issued by POST /tenant/mfa/step-up for an authenticator code or a
 * passkey. The API client asks for a token just before sending one of these requests, through
 * the shared "Confirm it's you" dialog (StepUpDialog), so no screen has to handle it itself.
 * One token covers one request: every action and every retry gets a new one.
 */

export const STEP_UP_HEADER = 'X-Step-Up-Token';

const PROTECTED: { method: string; path: RegExp; action: string }[] = [
  { method: 'post', path: /^\/tenant\/payouts\/[^/]+\/initialize$/, action: 'Send this payout' },
  { method: 'post', path: /^\/tenant\/payouts\/[^/]+\/pay-from-balance$/, action: 'Send this payout from your balance' },
  { method: 'post', path: /^\/tenant\/wallet\/payments\/invoice$/, action: 'Pay this Lightning invoice' },
  { method: 'post', path: /^\/tenant\/wallet\/freeze$/, action: 'Freeze all your wallets' },
  { method: 'post', path: /^\/tenant\/team\/invites$/, action: 'Invite this team member' },
  { method: 'patch', path: /^\/tenant\/team\/members\/[^/]+$/, action: 'Change this team member\'s role' },
  { method: 'delete', path: /^\/tenant\/team\/members\/[^/]+$/, action: 'Remove this team member' },
  { method: 'post', path: /^\/tenant\/wallet\/payments\/ln-address$/, action: 'Send to this Lightning address' },
  { method: 'post', path: /^\/tenant\/wallet\/stablecoin-withdrawals$/, action: 'Send this withdrawal' },
  { method: 'post', path: /^\/tenant\/wallet\/swaps$/, action: 'Make this swap' },
  { method: 'put', path: /^\/tenant\/checkout\/settings$/, action: 'Save your checkout settlement settings' },
  { method: 'put', path: /^\/tenant\/checkout\/lightning-address$/, action: 'Change your Lightning address' },
  { method: 'delete', path: /^\/tenant\/checkout\/lightning-address$/, action: 'Turn off your Lightning address' },
  { method: 'put', path: /^\/tenant\/checkout\/external-lightning-address$/, action: 'Change your external wallet' },
  { method: 'delete', path: /^\/tenant\/checkout\/external-lightning-address$/, action: 'Remove your external wallet' },
  { method: 'put', path: /^\/tenant\/settings\/webhook$/, action: 'Change your webhook URL' },
  { method: 'post', path: /^\/tenant\/settings\/webhook\/roll-secret$/, action: 'Roll your webhook signing secret' },
  { method: 'post', path: /^\/tenant\/webhooks\/endpoints$/, action: 'Add a webhook endpoint' },
  { method: 'patch', path: /^\/tenant\/webhooks\/endpoints\/[^/]+$/, action: 'Change this webhook endpoint' },
  { method: 'post', path: /^\/tenant\/webhooks\/endpoints\/[^/]+\/secret$/, action: "Regenerate this webhook endpoint's secret" },
  { method: 'delete', path: /^\/tenant\/webhooks\/endpoints\/[^/]+$/, action: 'Remove this webhook endpoint' },
  { method: 'post', path: /^\/tenant\/mfa\/totp\/disable$/, action: 'Turn off two-factor authentication' },
  { method: 'delete', path: /^\/tenant\/api-keys\/[^/]+$/, action: 'Revoke this API key' },
  { method: 'patch', path: /^\/tenant\/api-keys\/[^/]+\/security$/, action: "Change this API key's security" },
  { method: 'post', path: /^\/tenant\/api-keys\/[^/]+\/signing-secret$/, action: "Regenerate this API key's client secret" },
  { method: 'post', path: /^\/tenant\/api-keys\/[^/]+\/rotate$/, action: 'Rotate this API key' },
];

/** The action a request performs, if the API wants it confirmed; null otherwise. */
export function stepUpActionFor(method: string | undefined, url: string | undefined): string | null {
  // The sandbox asks for no second factor: its members have none there, and nothing moves real money.
  if (IS_SANDBOX || !method || !url) return null;
  const path = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  const m = method.toLowerCase();
  return PROTECTED.find((p) => p.method === m && p.path.test(path))?.action ?? null;
}

/** The API's answer when a protected request came without a token. */
export function isStepUpRequiredMessage(message: unknown): boolean {
  return typeof message === 'string' && /^confirm this action with your authenticator code or passkey/i.test(message);
}

/** The admin closed the confirm dialog: the request was never sent. */
export class StepUpCancelledError extends Error {
  constructor() {
    super('Not confirmed, so nothing was sent.');
    this.name = 'StepUpCancelledError';
  }
}

export function isStepUpCancelled(error: unknown): boolean {
  return error instanceof StepUpCancelledError;
}

interface StepUpRequest {
  id: number;
  action: string;
  resolve: (token: string) => void;
  reject: (error: Error) => void;
}

interface StepUpState {
  request: StepUpRequest | null;
}

export const useStepUpStore = create<StepUpState>(() => ({ request: null }));

let nextId = 1;
// One dialog at a time: a second protected request waits for the first to be confirmed or cancelled.
let queue: Promise<unknown> = Promise.resolve();

/** Opens the confirm dialog and resolves with a fresh step-up token, or rejects with StepUpCancelledError. */
export function requestStepUpToken(action: string): Promise<string> {
  const run = () =>
    new Promise<string>((resolve, reject) => {
      const id = nextId++;
      const settle = () => {
        if (useStepUpStore.getState().request?.id === id) useStepUpStore.setState({ request: null });
      };
      useStepUpStore.setState({
        request: {
          id,
          action,
          resolve: (token) => { settle(); resolve(token); },
          reject: (error) => { settle(); reject(error); },
        },
      });
    });
  const result = queue.then(run, run);
  queue = result.catch(() => undefined);
  return result;
}

/** Cancels an open confirm dialog (e.g. on sign-out). */
export function cancelStepUp() {
  useStepUpStore.getState().request?.reject(new StepUpCancelledError());
}
