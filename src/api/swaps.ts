import { apiClient } from './client';
import type { Swap } from '@/types/swap';

// The price of swapping amount (major units of from) into to. Nothing is held until it is confirmed.
export async function quoteSwap(from: string, to: string, amount: string): Promise<Swap> {
  const response = await apiClient.post<Swap>('/tenant/wallet/swaps/quote', { from_asset: from, to_asset: to, amount });
  return response.data;
}

// Makes the swap of a quote. The same reference again returns the same swap.
export async function confirmSwap(quoteId: string, reference: string): Promise<Swap> {
  const response = await apiClient.post<Swap>('/tenant/wallet/swaps', { quote_id: quoteId, reference });
  return response.data;
}

// Confirmed swaps, newest first.
export async function listSwaps(limit: number = 50): Promise<Swap[]> {
  const response = await apiClient.get<{ swaps: Swap[] }>('/tenant/wallet/swaps', { params: { limit } });
  return response.data.swaps ?? [];
}
