import { apiClient } from './client';
import type { Bank } from '@/types/payout';

/**
 * Fetch banks for a given country
 */
export async function getBanks(countryCode: string): Promise<Bank[]> {
  const response = await apiClient.get(`/v1/banks/${countryCode.toLowerCase()}`);
  return response.data.data;
}

export interface ResolveAccountNameResponse {
  success: boolean;
  account_name: string;
}

/**
 * Resolve account name for a Nigerian bank account
 */
export async function resolveAccountName(
  accountNumber: string,
  bankCode: string
): Promise<ResolveAccountNameResponse> {
  const response = await apiClient.get('/v1/banks/resolve', {
    params: { account_number: accountNumber, bank_code: bankCode },
  });
  return response.data;
}

/**
 * Resolve account name for a Ghana mobile money number
 */
export async function resolveMomoName(
  phone: string,
  network: string
): Promise<ResolveAccountNameResponse> {
  const response = await apiClient.get('/v1/momo/resolve', {
    params: { phone, network },
  });
  return response.data;
}

/**
 * Resolve account name for a Ghana bank account
 */
export async function resolveGhanaBankName(
  accountNumber: string,
  bankCode: string
): Promise<ResolveAccountNameResponse> {
  const response = await apiClient.get('/v1/banks/gh/resolve', {
    params: { account_number: accountNumber, bank_code: bankCode },
  });
  return response.data;
}
