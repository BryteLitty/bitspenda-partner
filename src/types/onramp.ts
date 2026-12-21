// On-ramp: the tenant's customers buy sats over Lightning, paying by mobile money (GHS, KES, UGX).

export type OnrampOrderStatus =
  | 'quote'
  | 'awaiting_payment'
  | 'collection_processing'
  | 'collection_completed'
  | 'collection_failed'
  | 'lightning_sending'
  | 'completed'
  | 'quote_expired'
  | 'lightning_failed'
  // The Lightning payment to the customer failed for good: the sats were
  // credited to the business's sats wallet instead.
  | 'credited';

export interface OnrampOrder {
  id: string;
  external_ref: string;
  direction: string;
  lightning_type: string;
  lightning_destination: string;
  phone_number: string;
  network?: string;
  amount_ghs: number;
  /** The mobile money country, currency and amounts (GH, KE, UG); absent on older orders. */
  country?: string;
  currency?: string;
  amount_fiat?: number;
  fee_fiat?: number;
  amount_usd: number;
  amount_sats: number;
  fee_ghs: number;
  rate_btc_usd: number;
  rate_ghs_usd: number;
  collection_provider: string;
  status: OnrampOrderStatus | string;
  collection_status: string;
  lightning_status: string;
  lightning_payment_hash?: string;
  error_message?: string;
  quote_expires_at: string;
  created_at: string;
  completed_at?: string;
}

export interface OnrampOrderList {
  orders: OnrampOrder[];
  total: number;
  limit: number;
  offset: number;
}
