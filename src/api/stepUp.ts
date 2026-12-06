import { apiClient } from './client';
import { prepareCredentialRequestOptions, serializeAssertionResponse } from '@/lib/webauthn';

/** A one-use confirmation for one money or security action, valid for a few minutes. */
export interface StepUpTokenResponse {
  step_up_token: string;
  expires_in: number;
  header: string;
}

/** Exchanges a 6-digit authenticator code for a step-up token. */
export async function stepUpWithTotp(code: string): Promise<StepUpTokenResponse> {
  const response = await apiClient.post<StepUpTokenResponse>('/tenant/mfa/step-up', { totp_code: code });
  return response.data;
}

/** Asks the browser for a passkey assertion against a fresh step-up challenge and exchanges it for a token. */
export async function stepUpWithPasskey(): Promise<StepUpTokenResponse> {
  const challenge = await apiClient.get<{ options: unknown; session_data?: string }>('/tenant/mfa/step-up/passkey-challenge');
  const rawOptions = challenge.data.options as Record<string, unknown>;
  const serverOptions = ('publicKey' in rawOptions && rawOptions.publicKey ? rawOptions.publicKey : rawOptions) as Record<string, unknown>;
  if (!('challenge' in serverOptions)) throw new Error('Invalid options format from server');
  const credential = await navigator.credentials.get({
    publicKey: prepareCredentialRequestOptions(serverOptions as unknown as PublicKeyCredentialRequestOptions),
  });
  if (!credential || !(credential instanceof PublicKeyCredential)) throw new Error('Passkey confirmation failed');
  const response = await apiClient.post<StepUpTokenResponse>('/tenant/mfa/step-up', {
    passkey_assertion: serializeAssertionResponse(credential),
  });
  return response.data;
}
