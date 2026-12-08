import axios from 'axios';
import { apiClient } from './client';
import type { TenantLimits } from '@/types/limits';

/** The account's daily limits and what has counted against them in the last 24 hours (JWT auth). */
export async function getTenantLimits(): Promise<TenantLimits> {
  const response = await apiClient.get<TenantLimits>('/tenant/limits');
  return response.data;
}

/**
 * True when a payout, withdrawal or Lightning payment was refused because it would go over the
 * account's limits (422 LIMIT_EXCEEDED). The API's message says which limit and what is left.
 */
export function isLimitExceeded(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false;
  const code = (error.response?.data as { error?: { code?: unknown } } | undefined)?.error?.code;
  return error.response?.status === 422 && code === 'LIMIT_EXCEEDED';
}
