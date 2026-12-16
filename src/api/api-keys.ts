import { apiClient } from './client';
import type {
  APIKey,
  APIKeyEvent,
  APIKeyScope,
  APIKeySecurity,
  RotationGrace,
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
  const response = await apiClient.get<{ options: unknown }>('/tenant/api-keys/passkey-challenge');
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

export async function createAPIKeyWithPasskey(
  name: string,
  credential: PublicKeyCredential,
  security: Pick<CreateAPIKeyRequest, 'require_signature' | 'scopes'> = {},
): Promise<CreateAPIKeyResponse> {
  const assertion = serializeAssertionResponse(credential);
  const response = await apiClient.post<CreateAPIKeyResponse>('/tenant/api-keys', {
    ...security,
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

/** The permissions a key can have, and whether the API offers per-key security. */
export async function listScopes(): Promise<{ scopes: APIKeyScope[]; security: boolean }> {
  try {
    const response = await apiClient.get<{ scopes: APIKeyScope[]; security: boolean }>('/tenant/api-keys/scopes');
    return response.data;
  } catch {
    return { scopes: [], security: false };
  }
}

/** Sets every security setting of a key at once. */
export async function updateKeySecurity(id: string, security: APIKeySecurity): Promise<APIKey> {
  const response = await apiClient.patch<APIKey>(`/tenant/api-keys/${id}/security`, security);
  return response.data;
}

/** A new signing secret, shown once; the old one stops working at once. */
export async function rollSigningSecret(id: string): Promise<string> {
  const response = await apiClient.post<{ signing_secret: string }>(`/tenant/api-keys/${id}/signing-secret`);
  return response.data.signing_secret;
}

/** A new key and signing secret, shown once; the old key expires after the grace period. */
export async function rotateKey(id: string, grace: RotationGrace): Promise<CreateAPIKeyResponse> {
  const response = await apiClient.post<CreateAPIKeyResponse>(`/tenant/api-keys/${id}/rotate`, { grace });
  return response.data;
}

/** A key's latest refused calls and first uses from new IPs. */
export async function listKeyEvents(id: string): Promise<APIKeyEvent[]> {
  const response = await apiClient.get<{ events: APIKeyEvent[] }>(`/tenant/api-keys/${id}/events`, { params: { limit: 50 } });
  return response.data.events ?? [];
}
