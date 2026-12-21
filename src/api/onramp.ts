import axios from 'axios';
import { apiClient } from './client';
import type { OnrampOrder, OnrampOrderList } from '@/types/onramp';

/**
 * True when an on-ramp read was refused because on-ramp is not enabled for this
 * tenant (403), or the API has no on-ramp routes yet (404).
 */
export function isOnrampUnavailable(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false;
  return error.response?.status === 403 || error.response?.status === 404;
}

// The tenant's own on-ramp orders, newest first (limit at most 100).
export async function listOnrampOrders(params: { limit: number; offset: number; status?: string }): Promise<OnrampOrderList> {
  const response = await apiClient.get<OnrampOrderList>('/tenant/onramp/orders', { params });
  return { ...response.data, orders: response.data.orders ?? [] };
}

export async function getOnrampOrder(id: string): Promise<OnrampOrder> {
  const response = await apiClient.get<OnrampOrder>(`/tenant/onramp/orders/${encodeURIComponent(id)}`);
  return response.data;
}

/**
 * Whether on-ramp is on for this tenant. The status route answers 200 either way, so the
 * check is quiet on every page; any failure (404 on an older API included) means hidden.
 */
export async function onrampAvailable(): Promise<boolean> {
  try {
    const response = await apiClient.get<{ enabled: boolean }>('/tenant/onramp/status');
    return response.data.enabled === true;
  } catch {
    return false;
  }
}
