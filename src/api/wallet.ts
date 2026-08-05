import axios from 'axios';
import { apiClient } from './client';
import type {
  WalletBalance,
  Invoice,
  Payment,
  CreateInvoiceRequest,
  PayInvoiceRequest,
  PayLightningAddressRequest,
  InvoiceListResponse,
  PaymentListResponse,
  BTCRate,
} from '@/types/wallet';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080';

// Get wallet balance
export async function getBalance(): Promise<WalletBalance> {
  const response = await apiClient.get<WalletBalance>('/tenant/wallet');
  return response.data;
}

// Create a Lightning invoice for deposits
export async function createInvoice(
  data: CreateInvoiceRequest,
  idempotencyKey?: string
): Promise<Invoice> {
  const headers: Record<string, string> = {};
  if (idempotencyKey) {
    headers['X-Idempotency-Key'] = idempotencyKey;
  }
  const response = await apiClient.post<Invoice>('/tenant/wallet/invoices', data, { headers });
  return response.data;
}

// List invoices with pagination
export async function listInvoices(
  limit: number = 50,
  offset: number = 0
): Promise<InvoiceListResponse> {
  const response = await apiClient.get<InvoiceListResponse>('/tenant/wallet/invoices', {
    params: { limit, offset },
  });
  return response.data;
}

// Get single invoice (refreshes status from provider)
export async function getInvoice(invoiceId: string): Promise<Invoice> {
  const response = await apiClient.get<Invoice>(`/tenant/wallet/invoices/${invoiceId}`);
  return response.data;
}

// Pay a Lightning invoice
export async function payInvoice(data: PayInvoiceRequest): Promise<Payment> {
  const response = await apiClient.post<Payment>('/tenant/wallet/payments/invoice', data);
  return response.data;
}

// Pay a Lightning address (user@domain.com)
export async function payLightningAddress(data: PayLightningAddressRequest): Promise<Payment> {
  const response = await apiClient.post<Payment>('/tenant/wallet/payments/ln-address', data);
  return response.data;
}

// List payments with pagination
export async function listPayments(
  limit: number = 50,
  offset: number = 0
): Promise<PaymentListResponse> {
  const response = await apiClient.get<PaymentListResponse>('/tenant/wallet/payments', {
    params: { limit, offset },
  });
  return response.data;
}

// Get current BTC/USD rate (public endpoint)
export async function getBTCRate(): Promise<BTCRate> {
  const response = await axios.get<BTCRate>(`${API_URL}/v1/rates/btc`);
  return response.data;
}
