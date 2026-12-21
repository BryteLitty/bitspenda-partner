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
  /** The extra endpoint it went to; absent for your primary webhook URL. */
  endpoint_id?: string;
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
  /** "primary" or an extra endpoint's id. */
  endpoint?: string;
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

/** Sends the same event again, to the same endpoint at its current URL. Returns the new delivery. */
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
 * Sends a signed test event once and returns the result: to your primary webhook
 * URL, or to the extra endpoint named. The body has the real event's shape with
 * sample data, an `evt_test_` id and `"test": true`. Without an event type a
 * `webhook.test` is sent.
 */
export async function sendTestEvent(eventType?: string, endpointId?: string): Promise<WebhookDelivery> {
  const body = { ...(eventType ? { event_type: eventType } : {}), ...(endpointId ? { endpoint_id: endpointId } : {}) };
  const response = await apiClient.post('/tenant/webhooks/test', Object.keys(body).length ? body : undefined);
  return response.data;
}

/** An extra endpoint that gets webhooks besides your primary webhook URL. */
export interface WebhookEndpoint {
  id: string;
  url: string;
  description: string;
  /** The events it gets; empty means every event. */
  events: string[];
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface WebhookEndpointList {
  endpoints: WebhookEndpoint[];
  /** Every event an endpoint can listen to. */
  events: TestEventType[];
  /** How many extra endpoints a business may have. */
  max: number;
}

/** Your extra endpoints. Null when the API does not offer them yet (404). */
export async function listEndpoints(): Promise<WebhookEndpointList | null> {
  try {
    const response = await apiClient.get('/tenant/webhooks/endpoints');
    return response.data;
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) return null;
    throw err;
  }
}

export interface EndpointFields {
  url: string;
  description: string;
  events: string[];
}

/** Adds an endpoint. The secret is returned only this once. */
export async function createEndpoint(fields: EndpointFields): Promise<{ endpoint: WebhookEndpoint; secret: string }> {
  const response = await apiClient.post('/tenant/webhooks/endpoints', fields);
  return response.data;
}

/** Changes an endpoint; leave a field out to keep it. */
export async function updateEndpoint(id: string, changes: Partial<EndpointFields> & { enabled?: boolean }): Promise<WebhookEndpoint> {
  const response = await apiClient.patch(`/tenant/webhooks/endpoints/${encodeURIComponent(id)}`, changes);
  return response.data.endpoint;
}

/** Gives the endpoint a new signing secret, returned only this once; the old one stops working at once. */
export async function rollEndpointSecret(id: string): Promise<string> {
  const response = await apiClient.post(`/tenant/webhooks/endpoints/${encodeURIComponent(id)}/secret`);
  return response.data.secret;
}

/** Removes an endpoint. Its past deliveries stay in the log. */
export async function deleteEndpoint(id: string): Promise<void> {
  await apiClient.delete(`/tenant/webhooks/endpoints/${encodeURIComponent(id)}`);
}
