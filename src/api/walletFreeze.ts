import axios from 'axios';
import { apiClient } from './client';

export interface WalletFreezeState {
  asset: string;
  frozen: boolean;
  frozen_reason?: string;
  frozen_at?: string;
}

export interface FreezeStatus {
  frozen: boolean;
  wallets: WalletFreezeState[];
}

/** Whether your wallets are frozen. Null when the API does not offer this yet (404). */
export async function getFreezeStatus(): Promise<FreezeStatus | null> {
  try {
    const response = await apiClient.get('/tenant/wallet/freeze');
    return response.data;
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) return null;
    throw err;
  }
}

/** Freezes every wallet of the business. Only BitSpenda can unfreeze them. */
export async function freezeWallets(reason: string): Promise<FreezeStatus> {
  const response = await apiClient.post('/tenant/wallet/freeze', { reason });
  return response.data;
}
