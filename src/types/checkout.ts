// Checkout Settings
export type SettlementMode = 'lightning' | 'fiat';
export type PayoutTiming = 'instant' | 'daily' | 'weekly';

export interface SettlementSplit {
  destination: 'lightning' | 'bank' | 'momo';
  percentage: number;
  bank_code?: string;
  account_number?: string;
  account_name?: string;
  momo_provider?: string;
  momo_number?: string;
}

export interface SettlementConfig {
  splits: SettlementSplit[];
  timing: PayoutTiming;
  min_payout_sats: number;
}

export interface CheckoutSettings {
  tenant_id: string;
  is_enabled: boolean;
  settlement_mode: SettlementMode;
  settlement_config: SettlementConfig;
  fiat_currency?: string;
  bank_code?: string;
  account_number?: string;
  account_name?: string;
  momo_provider?: string;
  momo_number?: string;
  lightning_address?: string;
  lightning_address_enabled: boolean;
  external_lightning_address?: string; // Merchant's own Lightning address (e.g., merchant@phoenix.app)
  updated_at: string;
}

export interface UpdateCheckoutSettingsRequest {
  is_enabled?: boolean;
  settlement_mode?: SettlementMode;
  settlement_config?: SettlementConfig;
  fiat_currency?: string;
  bank_code?: string;
  account_number?: string;
  account_name?: string;
  momo_provider?: string;
  momo_number?: string;
}

export interface UpdateLightningAddressRequest {
  address: string;
}

export interface LightningAddressResponse {
  lightning_address: string;
  lightning_address_enabled: boolean;
  full_address: string;
}

// Payment Links
export interface PaymentLink {
  id: string;
  tenant_id: string;
  code: string;
  name: string;
  description?: string;
  amount_sats?: number;
  is_active: boolean;
  is_single_use: boolean;
  payment_count: number;
  total_sats: number;
  url: string;
  created_at: string;
  updated_at?: string;
}

export interface CreatePaymentLinkRequest {
  name: string;
  description?: string;
  amount_sats?: number;
  is_single_use?: boolean;
}

export interface UpdatePaymentLinkRequest {
  name?: string;
  description?: string;
  amount_sats?: number;
  is_active?: boolean;
}

export interface ListPaymentLinksParams {
  page?: number;
  per_page?: number;
  active_only?: boolean;
}

export interface ListPaymentLinksResponse {
  data: PaymentLink[];
  pagination: {
    page: number;
    per_page: number;
    total_items: number;
    total_pages: number;
  };
}

// Checkout Sessions
export type CheckoutSessionStatus = 'open' | 'paid' | 'expired' | 'settled' | 'settlement_failed';

export interface CheckoutSession {
  id: string;
  tenant_id: string;
  invoice_id?: string;
  payment_link_id?: string;
  amount_sats: number;
  description?: string;
  reference: string;
  status: CheckoutSessionStatus;
  lightning_provider: string;
  payment_request?: string;
  expires_at: string;
  paid_at?: string;
  settled_at?: string;
  created_at: string;
}

export interface CreateCheckoutSessionRequest {
  amount_sats: number;
  description?: string;
  reference?: string;
  expires_in_minutes?: number;
}

export interface ListCheckoutSessionsParams {
  page?: number;
  per_page?: number;
  status?: CheckoutSessionStatus;
  reference?: string;
}

export interface ListCheckoutSessionsResponse {
  data: CheckoutSession[];
  pagination: {
    page: number;
    per_page: number;
    total_items: number;
    total_pages: number;
  };
}

// Stats
export interface CheckoutStats {
  total_sessions: number;
  paid_sessions: number;
  settled_sessions: number;
  total_received_sats: number;
  total_settled_sats: number;
  pending_settlement_sats: number;
}
