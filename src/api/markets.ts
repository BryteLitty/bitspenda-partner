import { apiClient } from './client';

/** A country, currency and method this tenant can pay out to or collect from. */
export interface Market {
  direction: 'payout' | 'collection' | string;
  country: string;
  currency: string;
  method: 'bank' | 'mobile_money' | string;
  /** Decimal places of the currency; null for a currency the engine does not know. */
  decimals: number | null;
  /** Decimal strings in the currency, or null when there is no known limit. */
  min_amount: string | null;
  max_amount: string | null;
}

/** The markets this tenant can pay out to (GET /tenant/markets, payout rows only). */
export async function getPayoutMarkets(): Promise<Market[]> {
  const response = await apiClient.get<{ success?: boolean; data?: Market[] }>('/tenant/markets');
  return (response.data.data ?? []).filter((m) => m.direction === 'payout');
}
