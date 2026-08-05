import { apiClient } from './client';

export interface TenantProfile {
  id: string;
  code: string;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  country: string | null;
  contact_name: string | null;
  status: string;
}

export interface UpdateProfileRequest {
  name?: string;
  address?: string;
  phone?: string;
  email?: string;
  country?: string;
  contact_name?: string;
}

export async function getProfile(): Promise<TenantProfile> {
  const res = await apiClient.get('/tenant/company');
  return res.data;
}

export async function updateProfile(data: UpdateProfileRequest): Promise<TenantProfile> {
  const res = await apiClient.put('/tenant/company', data);
  return res.data;
}
