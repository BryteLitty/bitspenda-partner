import axios from 'axios';
import { apiClient } from './client';

export type WebhookDeliveryState = 'delivered' | 'retrying' | 'failed' | 'pending';

export interface WebhookDelivery {
  id: string;
  event_type: string;
  state: WebhookDeliveryState;
  url: string;
  attempts: number;
  response_status?: number;
  next_retry_at?: string;
  delivered_at?: string;
  created_at: string;
  payout_id?: string;
  /** A test event sent from the dashboard. */
  test?: boolean;
  /** Only on a single delivery, not in the list. */
  payload?: unknown;
  /** What your server answered (first 1 KB), or why the request failed. */
  response_body?: string;
}

export interface WebhookDeliveryPage {
  deliveries: WebhookDelivery[];
  total: number;
  limit: number;
  offset: number;
}

export interface ListDeliveriesParams {
  state?: WebhookDeliveryState;
  event_type?: string;
  limit?: number;
  offset?: number;
}

/**
 * Your business's webhook deliveries, newest first. Null when the API does not
 * offer the delivery log yet (it answers 404), so the page can leave it out.
 */
export async function listDeliveries(params: ListDeliveriesParams = {}): Promise<WebhookDeliveryPage | null> {
  try {
    const response = await apiClient.get('/tenant/webhooks/deliveries', { params });
    return response.data;
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) return null;
    throw err;
  }
}

/** One delivery, with the payload sent and your server's answer. */
export async function getDelivery(id: string): Promise<WebhookDelivery> {
  const response = await apiClient.get(`/tenant/webhooks/deliveries/${encodeURIComponent(id)}`);
  return response.data;
}

/** Sends the same event again, to your current webhook URL. Returns the new delivery. */
export async function resendDelivery(id: string): Promise<WebhookDelivery> {
  const response = await apiClient.post(`/tenant/webhooks/deliveries/${encodeURIComponent(id)}/resend`);
  return response.data;
}

export interface TestEventType {
  type: string;
  description: string;
}

/**
 * The events you can send yourself as a test. Empty when the API does not offer
 * test events by type yet (only the plain webhook.test).
 */
export async function listTestEventTypes(): Promise<TestEventType[]> {
  try {
    const response = await apiClient.get('/tenant/webhooks/test-events');
    return response.data.events ?? [];
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) return [];
    throw err;
  }
}

/**
 * Sends a signed test event to your webhook URL once and returns the result. The
 * body has the real event's shape with sample data, an `evt_test_` id and
 * `"test": true`. Without an event type a `webhook.test` is sent.
 */
export async function sendTestEvent(eventType?: string): Promise<WebhookDelivery> {
  const response = await apiClient.post('/tenant/webhooks/test', eventType ? { event_type: eventType } : undefined);
  return response.data;
}
