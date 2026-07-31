import { apiClient } from './client';
import type {
  APIKey,
  CreateAPIKeyRequest,
  CreateAPIKeyResponse,
  APIKeyListResponse,
  MFAStatusResponse,
} from '@/types/api-key';
import { prepareCredentialRequestOptions, serializeAssertionResponse } from '@/lib/webauthn';

export async function checkMFAStatus(): Promise<MFAStatusResponse> {
  const response = await apiClient.get<MFAStatusResponse>('/tenant/api-keys/mfa-status');
  return response.data;
}

export async function passkeyChallenge(): Promise<{
  options: PublicKeyCredentialRequestOptions;
}> {
  const response = await apiClient.post<{ options: unknown }>('/tenant/api-keys/passkey/challenge');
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
  };
}

export async function createAPIKeyWithPasskey(name: string, credential: PublicKeyCredential): Promise<CreateAPIKeyResponse> {
  const assertion = serializeAssertionResponse(credential);
  const response = await apiClient.post<CreateAPIKeyResponse>('/tenant/api-keys', {
    name,
    passkey_assertion: assertion,
  });
  return response.data;
}

export async function listAPIKeys(includeRevoked = false): Promise<APIKey[]> {
  const response = await apiClient.get<APIKeyListResponse>('/tenant/api-keys', {
    params: { include_revoked: includeRevoked },
  });
  return response.data.keys;
}

export async function createAPIKey(data: CreateAPIKeyRequest): Promise<CreateAPIKeyResponse> {
  const response = await apiClient.post<CreateAPIKeyResponse>('/tenant/api-keys', data);
  return response.data;
}

export async function getAPIKey(id: string): Promise<APIKey> {
  const response = await apiClient.get<APIKey>(`/tenant/api-keys/${id}`);
  return response.data;
}

export async function revokeAPIKey(id: string): Promise<void> {
  await apiClient.delete(`/tenant/api-keys/${id}`);
}
