import { apiClient } from './client';
import type {
  APIKey,
  CreateAPIKeyRequest,
  CreateAPIKeyResponse,
  APIKeyListResponse,
  MFAStatusResponse,
} from '@/types/api-key';

export async function checkMFAStatus(): Promise<boolean> {
  const response = await apiClient.get<MFAStatusResponse>('/tenant/api-keys/mfa-status');
  return response.data.mfa_enabled;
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
