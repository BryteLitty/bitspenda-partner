export interface Payout {
  id: string;
  quote_id: string;
  external_id?: string;
  reference?: string;
  tenant_reference?: string;
  status: string;
  from_asset: string;
  to_currency: string;
  amount: string;
  settlement_amount: string;
  usd_amount?: string;
  fees: string;
  total_amount?: string;
  exchange_rate?: ExchangeRate;
  country: string;
  source?: string;
  chain?: string;
  beneficiary?: Beneficiary;
  customer_invoice?: string;
  customer_sats?: string;
  tenant_metadata?: Record<string, unknown>;
  error_message?: string;
  expires_at?: string;
  created_at: string;
  initialized_at?: string;
  finalized_at?: string;
  completed_at?: string;
}

export type PayoutStatus =
  | 'quote'
  | 'awaiting_payment'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'expired';

export interface ExchangeRate {
  rate: string;
  effective_rate?: string;
}

export interface Beneficiary {
  type: string;
  account_number?: string;
  account_name?: string;
  bank_code?: string;
  network?: string;
  country?: string;
}

export interface PayoutStats {
  total_payouts: number;
  total_volume_usd: string;
  completed_payouts: number;
  failed_payouts: number;
  total_fees_paid_usd: string;
}

export interface TenantStatus {
  tenant_id: string;
  code: string;
  name: string;
  status: string;
  fee_percentage?: string;
  webhook_url?: string;
  webhook_configured: boolean;
  alert_email?: string;
  alert_on_failure: boolean;
}

export interface ListPayoutsParams {
  page?: number;
  per_page?: number;
  status?: string;
  reference?: string;
}

export interface ListPayoutsResponse {
  data: Payout[];
  pagination: {
    page: number;
    per_page: number;
    total_items: number;
    total_pages: number;
  };
}

export interface CreateQuoteRequest {
  from_asset: string;
  to_currency: string;
  country: string;
  source: string;
  chain?: string;
  settlement_amount: string;
  settlement_currency: string;
  /** "balance" for a USDT or USDC quote paid from the tenant's stablecoin balance. */
  funding?: 'balance';
  /** The recipient, saved on the quote so it is listed by name before it is confirmed. */
  beneficiary?: InitializePayoutRequest['beneficiary'];
}

export interface InitializePayoutRequest {
  beneficiary: {
    type: 'bank' | 'mobile_money';
    account_number: string;
    account_name?: string;
    bank_code?: string;
    country: string;
    network?: string;
  };
  callback_url?: string;
  reference?: string;
  metadata?: Record<string, unknown>;
}

export interface Bank {
  code: string;
  name: string;
}
