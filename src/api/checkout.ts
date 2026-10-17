import { apiClient } from './client';
import type {
  CheckoutSettings,
  UpdateCheckoutSettingsRequest,
  UpdateLightningAddressRequest,
  LightningAddressResponse,
  PaymentLink,
  CreatePaymentLinkRequest,
  UpdatePaymentLinkRequest,
  ListPaymentLinksParams,
  ListPaymentLinksResponse,
  CheckoutSession,
  CreateCheckoutSessionRequest,
  ListCheckoutSessionsParams,
  ListCheckoutSessionsResponse,
  CheckoutStats,
} from '@/types/checkout';

// ============================================================================
// Checkout Settings
// ============================================================================

/**
 * Get checkout settings for the tenant
 */
export async function getCheckoutSettings(): Promise<CheckoutSettings> {
  const response = await apiClient.get('/tenant/checkout/settings');
  return response.data;
}

/**
 * Update checkout settings
 */
export async function updateCheckoutSettings(
  data: UpdateCheckoutSettingsRequest
): Promise<CheckoutSettings> {
  const response = await apiClient.put('/tenant/checkout/settings', data);
  return response.data;
}

/**
 * Get Lightning Address settings (platform-assigned address like joescoffee@bitspenda.app)
 */
export async function getLightningAddress(): Promise<LightningAddressResponse> {
  const response = await apiClient.get('/tenant/checkout/lightning-address');
  return response.data;
}

/**
 * Claim or update Lightning Address
 */
export async function updateLightningAddress(
  data: UpdateLightningAddressRequest
): Promise<LightningAddressResponse> {
  const response = await apiClient.put('/tenant/checkout/lightning-address', data);
  return response.data;
}

/**
 * Disable Lightning Address
 */
export async function disableLightningAddress(): Promise<{ message: string }> {
  const response = await apiClient.delete('/tenant/checkout/lightning-address');
  return response.data;
}

// ============================================================================
// External Lightning Address (merchant's own wallet)
// ============================================================================

export interface ExternalLightningAddressResponse {
  external_lightning_address: string;
}

export interface UpdateExternalLightningAddressRequest {
  address: string;
}

/**
 * Get external Lightning address (merchant's own wallet like merchant@phoenix.app)
 */
export async function getExternalLightningAddress(): Promise<ExternalLightningAddressResponse> {
  const response = await apiClient.get('/tenant/checkout/external-lightning-address');
  return response.data;
}

/**
 * Set or update external Lightning address
 */
export async function updateExternalLightningAddress(
  data: UpdateExternalLightningAddressRequest
): Promise<ExternalLightningAddressResponse> {
  const response = await apiClient.put('/tenant/checkout/external-lightning-address', data);
  return response.data;
}

/**
 * Remove external Lightning address
 */
export async function removeExternalLightningAddress(): Promise<{ message: string }> {
  const response = await apiClient.delete('/tenant/checkout/external-lightning-address');
  return response.data;
}

// ============================================================================
// Payment Links
// ============================================================================

/**
 * List payment links
 */
export async function listPaymentLinks(
  params: ListPaymentLinksParams = {}
): Promise<ListPaymentLinksResponse> {
  const response = await apiClient.get('/tenant/checkout/links', { params });
  return response.data;
}

/**
 * Get a single payment link
 */
export async function getPaymentLink(id: string): Promise<PaymentLink> {
  const response = await apiClient.get(`/tenant/checkout/links/${id}`);
  return response.data;
}

/**
 * Create a new payment link
 */
export async function createPaymentLink(
  data: CreatePaymentLinkRequest
): Promise<PaymentLink> {
  const response = await apiClient.post('/tenant/checkout/links', data);
  return response.data;
}

/**
 * Update a payment link
 */
export async function updatePaymentLink(
  id: string,
  data: UpdatePaymentLinkRequest
): Promise<PaymentLink> {
  const response = await apiClient.patch(`/tenant/checkout/links/${id}`, data);
  return response.data;
}

/**
 * Delete (soft-delete) a payment link
 */
export async function deletePaymentLink(id: string): Promise<{ message: string }> {
  const response = await apiClient.delete(`/tenant/checkout/links/${id}`);
  return response.data;
}

// ============================================================================
// Checkout Sessions
// ============================================================================

/**
 * List checkout sessions
 */
export async function listCheckoutSessions(
  params: ListCheckoutSessionsParams = {}
): Promise<ListCheckoutSessionsResponse> {
  const response = await apiClient.get('/tenant/checkout/sessions', { params });
  return response.data;
}

/**
 * Get a single checkout session
 */
export async function getCheckoutSession(id: string): Promise<CheckoutSession> {
  const response = await apiClient.get(`/tenant/checkout/sessions/${id}`);
  return response.data;
}

/**
 * Create a new checkout session
 */
export async function createCheckoutSession(
  data: CreateCheckoutSessionRequest
): Promise<CheckoutSession> {
  const response = await apiClient.post('/tenant/checkout/sessions', data);
  return response.data;
}

/**
 * Get checkout session by reference
 */
export async function getCheckoutSessionByReference(
  reference: string
): Promise<CheckoutSession> {
  const response = await apiClient.get('/tenant/checkout/sessions/by-reference', {
    params: { reference },
  });
  return response.data;
}

// ============================================================================
// Stats
// ============================================================================

/**
 * Get checkout statistics
 */
export async function getCheckoutStats(): Promise<CheckoutStats> {
  const response = await apiClient.get('/tenant/checkout/stats');
  return response.data;
}
