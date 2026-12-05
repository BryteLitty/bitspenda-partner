import axios from 'axios';
import { apiClient } from './client';
import type {
  StablecoinBalance,
  DepositAddress,
  DepositAddressListResponse,
  StablecoinDeposit,
  StablecoinWithdrawal,
  CreateStablecoinWithdrawalRequest,
} from '@/types/stablecoin';

/**
 * True when a stablecoin read was refused because stablecoins are not enabled for this
 * platform yet (403), or the API does not have the endpoints yet (404).
 */
export function isStablecoinUnavailable(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false;
  return error.response?.status === 403 || error.response?.status === 404;
}

// One balance per enabled asset
export async function getStablecoinBalances(): Promise<StablecoinBalance[]> {
  const response = await apiClient.get<{ balances: StablecoinBalance[] }>('/tenant/wallet/stablecoin-balances');
  return response.data.balances ?? [];
}

// Deposit addresses issued so far, and the networks one can be issued on
export async function listDepositAddresses(): Promise<DepositAddressListResponse> {
  const response = await apiClient.get<DepositAddressListResponse>('/tenant/wallet/deposit-addresses');
  return response.data;
}

// The deposit address on a network, issued the first time it is asked for
export async function createDepositAddress(chain: string): Promise<DepositAddress> {
  const response = await apiClient.post<DepositAddress>('/tenant/wallet/deposit-addresses', { chain });
  return response.data;
}

// Credited deposits, newest first (limit at most 100)
export async function listStablecoinDeposits(limit: number = 50): Promise<StablecoinDeposit[]> {
  const response = await apiClient.get<{ deposits: StablecoinDeposit[] }>('/tenant/wallet/deposits', { params: { limit } });
  return response.data.deposits ?? [];
}

// Send stablecoins on-chain. Retrying with the same reference returns the same withdrawal.
export async function createStablecoinWithdrawal(data: CreateStablecoinWithdrawalRequest): Promise<StablecoinWithdrawal> {
  const response = await apiClient.post<StablecoinWithdrawal>('/tenant/wallet/stablecoin-withdrawals', data);
  return response.data;
}

// Withdrawals, newest first (limit at most 100)
export async function listStablecoinWithdrawals(limit: number = 50): Promise<StablecoinWithdrawal[]> {
  const response = await apiClient.get<{ withdrawals: StablecoinWithdrawal[] }>('/tenant/wallet/stablecoin-withdrawals', { params: { limit } });
  return response.data.withdrawals ?? [];
}

// Get a single withdrawal by its reference
export async function getStablecoinWithdrawal(reference: string): Promise<StablecoinWithdrawal> {
  const response = await apiClient.get<StablecoinWithdrawal>(`/tenant/wallet/stablecoin-withdrawals/${encodeURIComponent(reference)}`);
  return response.data;
}
