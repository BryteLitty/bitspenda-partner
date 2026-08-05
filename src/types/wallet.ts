// Wallet Types

export type InvoiceStatus = 'created' | 'pending' | 'paid' | 'credited' | 'expired' | 'failed';
export type PaymentStatus = 'created' | 'dispatching' | 'paid' | 'failed';

export interface WalletBalance {
  wallet_id: string;
  tenant_id: string;
  asset: string;
  status: 'active' | 'frozen';
  available_sats: number;
  reserved_sats: number;
  total_sats: number;
  frozen_reason?: string;
  frozen_at?: string;
}

export interface Invoice {
  id: string;
  payment_request: string;
  payment_hash?: string;
  preimage?: string;
  amount_sats: number;
  description: string;
  status: InvoiceStatus;
  reference?: string;
  expires_at?: string;
  created_at: string;
}

export interface Payment {
  id: string;
  provider_payment_id?: string;
  payment_hash?: string;
  preimage?: string;
  transaction_id?: string;
  amount_sats?: number;
  fee_sats?: number;
  status: PaymentStatus;
  reference: string;
  error_message?: string;
  created_at: string;
  completed_at?: string;
}

// Request types
export interface CreateInvoiceRequest {
  amount: number;
  description: string;
}

export interface PayInvoiceRequest {
  request: string;
  reference: string;
}

export interface PayLightningAddressRequest {
  destination: string;
  amount_sats: number;
  reference: string;
}

// Response types
export interface InvoiceListResponse {
  data: Invoice[];
  total: number;
  limit: number;
  offset: number;
}

export interface PaymentListResponse {
  data: Payment[];
  total: number;
  limit: number;
  offset: number;
}

// BTC Rate
export interface BTCRate {
  btc_usd: number;
  source: string;
  fetched_at: string;
}
