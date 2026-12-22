import { apiClient } from './client';
import type {
  LoginRequest,
  LoginResponse,
  MFAVerifyRequest,
  MFAVerifyResponse,
  RefreshResponse,
  ChangePasswordRequest,
  TenantAdmin,
  Session,
  AcceptInviteRequest,
  AcceptInviteResponse,
} from '@/types/auth';
import {
  prepareCredentialCreationOptions,
  prepareCredentialRequestOptions,
  serializeAttestationResponse,
  serializeAssertionResponse,
} from '@/lib/webauthn';

/** Header carrying the Cloudflare Turnstile token on sign-in requests. */
const turnstileHeaders = (token?: string) => (token ? { headers: { 'X-Turnstile-Token': token } } : undefined);

export async function login(data: LoginRequest, turnstileToken?: string): Promise<LoginResponse> {
  const response = await apiClient.post<LoginResponse>('/tenant/auth/login', data, turnstileHeaders(turnstileToken));
  return response.data;
}

export async function verifyMFA(data: MFAVerifyRequest): Promise<MFAVerifyResponse> {
  const response = await apiClient.post<MFAVerifyResponse>('/tenant/auth/mfa/verify', data);
  return response.data;
}

export async function refreshTokens(refreshToken: string): Promise<RefreshResponse> {
  const response = await apiClient.post<RefreshResponse>('/tenant/auth/refresh', {
    refresh_token: refreshToken,
  });
  return response.data;
}

export async function logout(refreshToken: string): Promise<void> {
  await apiClient.post('/tenant/auth/logout', { refresh_token: refreshToken });
}

export async function getProfile(): Promise<TenantAdmin> {
  const response = await apiClient.get<TenantAdmin>('/tenant/profile');
  return response.data;
}

export async function changePassword(data: ChangePasswordRequest): Promise<void> {
  await apiClient.post('/tenant/profile/change-password', data);
}

export async function listSessions(): Promise<{ sessions: Session[] }> {
  const response = await apiClient.get<{ sessions: Session[] }>('/tenant/sessions');
  return response.data;
}

export async function revokeSession(sessionId: string): Promise<void> {
  await apiClient.delete(`/tenant/sessions/${sessionId}`);
}

export async function revokeAllSessions(): Promise<void> {
  await apiClient.delete('/tenant/sessions');
}

export async function acceptInvite(token: string, data: AcceptInviteRequest): Promise<AcceptInviteResponse> {
  const response = await apiClient.post<AcceptInviteResponse>(`/tenant/invite/${token}`, data);
  return response.data;
}

// Passkey authentication
export interface PasskeyVerifyResponse {
  access_token: string;
  refresh_token: string;
}

export async function passkeyChallenge(email: string): Promise<{
  options: PublicKeyCredentialRequestOptions;
  session_data: string;
}> {
  const response = await apiClient.post<{ options: unknown; session_data: string }>(
    '/tenant/auth/passkey/challenge',
    { email }
  );

  const rawOptions = response.data.options as Record<string, unknown>;
  let serverOptions: Record<string, unknown>;

  if ('publicKey' in rawOptions && rawOptions.publicKey) {
    serverOptions = rawOptions.publicKey as Record<string, unknown>;
  } else if ('challenge' in rawOptions) {
    serverOptions = rawOptions;
  } else {
    throw new Error('Invalid options format from server');
  }

  return {
    options: prepareCredentialRequestOptions(serverOptions as unknown as PublicKeyCredentialRequestOptions),
    session_data: response.data.session_data,
  };
}

export async function passkeyVerify(
  email: string,
  credential: PublicKeyCredential
): Promise<PasskeyVerifyResponse> {
  const assertion = serializeAssertionResponse(credential);
  const response = await apiClient.post<PasskeyVerifyResponse>('/tenant/auth/passkey/verify', {
    email,
    assertion,
  });
  return response.data;
}

// MFA management
export interface MFAStatusResponse {
  totp_enabled: boolean;
  passkey_enabled: boolean;
}

export interface TOTPSetupResponse {
  secret: string;
  qr_code_url: string;
  backup_codes: string[];
}

export async function getMFAStatus(): Promise<MFAStatusResponse> {
  const response = await apiClient.get<MFAStatusResponse>('/tenant/mfa/status');
  return response.data;
}

export async function setupTOTP(): Promise<TOTPSetupResponse> {
  const response = await apiClient.post<TOTPSetupResponse>('/tenant/mfa/totp/setup');
  return response.data;
}

export async function verifyTOTPSetup(code: string, confirmation?: Confirmation): Promise<void> {
  await apiClient.post('/tenant/mfa/totp/verify', { code, ...confirmation });
}

export async function disableTOTP(password: string): Promise<void> {
  await apiClient.post('/tenant/mfa/totp/disable', { password });
}

// Passkey management
export interface PasskeyItem {
  id: string;
  name: string;
  created_at: string;
  last_used_at?: string;
}

export async function listPasskeys(): Promise<{ passkeys: PasskeyItem[] }> {
  const response = await apiClient.get<{ passkeys: PasskeyItem[] }>('/tenant/passkeys');
  return response.data;
}

/**
 * Proof that a change to the admin's sign-in methods (adding or removing a passkey, turning on
 * two-factor) is theirs: a passkey assertion when the account has a passkey, otherwise the password.
 */
export interface Confirmation {
  password?: string;
  /** With the password, when the account has an authenticator app and no passkey. */
  totp_code?: string;
  passkey_assertion?: object;
}

/** Asks the browser for a passkey assertion against a fresh challenge, for a Confirmation. */
export async function confirmWithPasskey(): Promise<Confirmation> {
  const response = await apiClient.get<{ options: unknown }>('/tenant/passkeys/action-challenge');
  const rawOptions = response.data.options as Record<string, unknown>;
  const serverOptions = ('publicKey' in rawOptions && rawOptions.publicKey ? rawOptions.publicKey : rawOptions) as Record<string, unknown>;
  if (!('challenge' in serverOptions)) throw new Error('Invalid options format from server');
  const credential = await navigator.credentials.get({
    publicKey: prepareCredentialRequestOptions(serverOptions as unknown as PublicKeyCredentialRequestOptions),
  });
  if (!credential || !(credential instanceof PublicKeyCredential)) throw new Error('Passkey confirmation failed');
  return { passkey_assertion: serializeAssertionResponse(credential) };
}

export async function registerPasskeyStart(confirmation?: Confirmation): Promise<{
  options: PublicKeyCredentialCreationOptions;
  session_data: string;
}> {
  const response = await apiClient.post<{ options: unknown; session_data: string }>(
    '/tenant/passkeys/register/start',
    confirmation ?? {}
  );

  const rawOptions = response.data.options as Record<string, unknown>;
  let serverOptions: Record<string, unknown>;

  if ('publicKey' in rawOptions && rawOptions.publicKey) {
    serverOptions = rawOptions.publicKey as Record<string, unknown>;
  } else if ('challenge' in rawOptions) {
    serverOptions = rawOptions;
  } else {
    throw new Error('Invalid options format from server');
  }

  return {
    options: prepareCredentialCreationOptions(serverOptions as unknown as PublicKeyCredentialCreationOptions),
    session_data: response.data.session_data,
  };
}

export async function registerPasskeyFinish(
  name: string,
  credential: PublicKeyCredential
): Promise<void> {
  const attestation = serializeAttestationResponse(credential);
  await apiClient.post('/tenant/passkeys/register/finish', { name, attestation });
}

export async function deletePasskey(id: string, confirmation?: Confirmation): Promise<void> {
  await apiClient.delete(`/tenant/passkeys/${id}`, { data: confirmation ?? {} });
}

// Password reset
export interface ForgotPasswordRequest {
  email: string;
}

export interface VerifyResetTokenResponse {
  email: string;
  first_name?: string;
  last_name?: string;
  tenant_code: string;
  tenant_name: string;
}

export interface ResetPasswordRequest {
  token: string;
  new_password: string;
}

export async function forgotPassword(data: ForgotPasswordRequest, turnstileToken?: string): Promise<void> {
  await apiClient.post('/tenant/auth/forgot-password', data, turnstileHeaders(turnstileToken));
}

export async function verifyResetToken(token: string): Promise<VerifyResetTokenResponse> {
  const response = await apiClient.post<VerifyResetTokenResponse>('/tenant/auth/reset-password/verify', { token });
  return response.data;
}

export async function resetPassword(data: ResetPasswordRequest): Promise<void> {
  await apiClient.post('/tenant/auth/reset-password', data);
}
