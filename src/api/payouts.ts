import { apiClient } from './client';
import type {
  Payout,
  PayoutStats,
  TenantStatus,
  ListPayoutsParams,
  ListPayoutsResponse,
  CreateQuoteRequest,
  InitializePayoutRequest,
} from '@/types/payout';

/**
 * Get tenant status and configuration (JWT auth)
 */
export async function getTenantStatus(): Promise<TenantStatus> {
  const response = await apiClient.get('/tenant/status');
  return response.data;
}

/**
 * Get payout statistics for the tenant (JWT auth)
 */
export async function getPayoutStats(): Promise<PayoutStats> {
  const response = await apiClient.get('/tenant/payouts/stats');
  return response.data;
}

/**
 * List payouts with optional filters (JWT auth)
 */
export async function listPayouts(params: ListPayoutsParams = {}): Promise<ListPayoutsResponse> {
  const response = await apiClient.get('/tenant/payouts', { params });
  return response.data;
}

/**
 * Get a single payout by ID (JWT auth)
 */
export async function getPayout(id: string): Promise<Payout> {
  const response = await apiClient.get(`/tenant/payouts/${id}`);
  return response.data;
}

/**
 * Update webhook settings (JWT auth)
 */
// Saving the URL keeps the signing secret. webhook_secret is sent only when
// a new one was made (the first save); older APIs always send one.
export async function updateWebhook(webhookUrl: string): Promise<{ message: string; webhook_url: string; webhook_secret?: string; secret_changed?: boolean }> {
  const response = await apiClient.put('/tenant/settings/webhook', { webhook_url: webhookUrl });
  return response.data;
}

/**
 * A new signing secret for the primary webhook URL, shown once (JWT auth).
 */
export async function rollWebhookSecret(): Promise<{ webhook_secret: string }> {
  const response = await apiClient.post('/tenant/settings/webhook/roll-secret');
  return response.data;
}

/**
 * Update alert settings (JWT auth)
 */
export async function updateAlerts(alertEmail: string | null, alertOnFailure: boolean | null): Promise<{ message: string; alert_email: string; alert_on_failure: boolean }> {
  const response = await apiClient.put('/tenant/settings/alerts', {
    alert_email: alertEmail,
    alert_on_failure: alertOnFailure,
  });
  return response.data;
}

/**
 * Create a payout quote (JWT auth)
 */
export async function createQuote(data: CreateQuoteRequest): Promise<Payout> {
  const response = await apiClient.post('/tenant/payouts/quotes', data);
  return response.data;
}

/**
 * Initialize a payout with beneficiary details (JWT auth)
 */
export async function initializePayout(quoteId: string, data: InitializePayoutRequest): Promise<Payout> {
  const response = await apiClient.post(`/tenant/payouts/${quoteId}/initialize`, data);
  return response.data;
}

/**
 * Pay a quote created with funding "balance" from the stablecoin balance (JWT auth).
 * Takes the same body as initialize and answers in the same payout shape.
 */
export async function payFromBalance(quoteId: string, data: InitializePayoutRequest): Promise<Payout> {
  const response = await apiClient.post(`/tenant/payouts/${quoteId}/pay-from-balance`, data);
  return response.data;
}
