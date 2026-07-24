import { apiClient } from './client';
import type { Bank } from '@/types/payout';

/**
 * Fetch banks for a given country
 */
export async function getBanks(countryCode: string): Promise<Bank[]> {
  const response = await apiClient.get(`/v1/banks/${countryCode.toLowerCase()}`);
  return response.data.data;
}
