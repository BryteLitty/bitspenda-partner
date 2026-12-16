import axios from 'axios';
import { apiClient } from './client';

export interface OverviewVolume {
  count: number;
  volume_usd: string;
}

export interface OverviewFiat {
  currency: string;
  count: number;
  amount_minor: number;
}

export interface OverviewItem {
  id: string;
  reference?: string;
  amount: string;
  currency: string;
  detail?: string;
  at: string;
}

export interface OverviewItems {
  count: number;
  items: OverviewItem[];
}

export interface Overview {
  since: string;
  payouts: OverviewVolume;
  checkout: { count: number; volume_sats: number };
  collections: OverviewFiat[];
  onramp: OverviewVolume;
  attention: {
    failed_payouts: OverviewItems;
    credited_onramp: OverviewItems;
    underpaid_deposits: OverviewItems;
  };
}

/** Today's volume per product and what needs attention. Null when the API does not offer it yet (404). */
export async function getOverview(): Promise<Overview | null> {
  try {
    const response = await apiClient.get('/tenant/overview');
    return response.data;
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) return null;
    throw err;
  }
}
