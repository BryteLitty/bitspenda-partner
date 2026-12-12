import axios from 'axios';
import { apiClient } from './client';
import type {
  StablecoinBalance,
  DepositAddress,
  DepositAddressListResponse,
  StablecoinDeposit,
  StablecoinActivity,
  StablecoinWithdrawal,
  CreateStablecoinWithdrawalRequest,
  StablecoinCollection,
  CreateCollectionRequest,
  CollectionMarket,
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

// Every movement of the stablecoin balances, newest first (limit at most 100). null when the API
// has no such list yet (404), so the dashboard can hide the tab.
export async function listStablecoinActivity(limit: number = 50): Promise<StablecoinActivity[] | null> {
  try {
    const response = await apiClient.get<{ activity: StablecoinActivity[] }>('/tenant/wallet/stablecoin-activity', { params: { limit } });
    return response.data.activity ?? [];
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) return null;
    throw err;
  }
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

// The fee a withdrawal of the amount is charged and the total that leaves the balance. Nothing
// is sent. null when the API has no quote yet (404): the fee then shows once it is submitted.
export async function quoteStablecoinWithdrawal(asset: string, chain: string, amount: string): Promise<{ amount: string; fee: string; total: string } | null> {
  try {
    const response = await apiClient.get<{ amount: string; fee: string; total: string }>('/tenant/wallet/stablecoin-withdrawal-quote', { params: { asset, chain, amount } });
    return response.data;
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) return null;
    throw err;
  }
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

/** True when the collection routes answer 404: collections are switched off on this platform. */
export function isCollectionsUnavailable(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 404;
}

/** Ghana alone: what an API without the markets route collects in. */
export const GHANA_ONLY: CollectionMarket[] = [{ country: 'GH', currency: 'GHS', networks: ['mtn', 'telecel', 'airteltigo'] }];

// The countries this account may collect in. An API without the route (404) collects in Ghana only.
export async function getCollectionMarkets(): Promise<CollectionMarket[]> {
  try {
    const response = await apiClient.get<{ markets: CollectionMarket[] }>('/tenant/wallet/collection-markets');
    return response.data.markets ?? [];
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) return GHANA_ONLY;
    throw error;
  }
}

// Ask a customer for a mobile money payment that is credited to the balance.
// Retrying with the same reference returns the same collection.
export async function createCollection(data: CreateCollectionRequest): Promise<StablecoinCollection> {
  const response = await apiClient.post<StablecoinCollection>('/tenant/wallet/collections', data);
  return response.data;
}

// Collections, newest first (limit at most 100)
export async function listCollections(limit: number = 50): Promise<StablecoinCollection[]> {
  const response = await apiClient.get<{ collections: StablecoinCollection[] }>('/tenant/wallet/collections', { params: { limit } });
  return response.data.collections ?? [];
}

// Get a single collection by its reference
export async function getCollection(reference: string): Promise<StablecoinCollection> {
  const response = await apiClient.get<StablecoinCollection>(`/tenant/wallet/collections/${encodeURIComponent(reference)}`);
  return response.data;
}
