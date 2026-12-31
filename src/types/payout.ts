import type { BrantaProof } from '@/lib/branta';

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
  /** The rate the tenant gets on a stablecoin quote: local currency per unit of the asset. */
  customer_rate?: string;
  /** "deposit" for a USDT or USDC payout paid by an on-chain deposit; "balance" when paid from the balance. */
  funding?: PayoutFunding;
  /** Deposit-funded only: the exact amount of the asset to send, to the asset's smallest unit (6 decimals). */
  amount_to_send?: string;
  /** A deposit-funded payout paid in parts: what has arrived so far and what is still missing. */
  amount_received?: string;
  amount_remaining?: string;
  /** Deposit-funded only: where to send it, and on which network ("tron" or "bsc"). */
  deposit_address?: string;
  deposit_chain?: string;
  /** Deposit-funded only: Branta's QR per coin, so a wallet can verify the address. */
  branta?: BrantaProof;
  /** Deposit-funded only: when the address stops accepting the deposit. */
  deposit_expires_at?: string;
  /** Deposit-funded only: what came back to the stablecoin balance from the deposit, if anything did. */
  deposit_credit?: DepositCredit;
}

export type PayoutFunding = 'balance' | 'deposit';

/** The networks a payout can be funded on by a deposit. */
export type DepositChain = 'TRON' | 'BSC';

export type DepositCreditStatus = 'credited' | 'manual_review' | 'reversed' | 'reversal_required' | 'resolved';
export type DepositCreditKind = 'expired' | 'failed' | 'overpaid' | 'late';

/** The refund of a deposit-funded payout's deposit to the stablecoin balance. */
export interface DepositCredit {
  status: DepositCreditStatus | (string & {});
  kind: DepositCreditKind | (string & {});
  asset: string;
  /** Decimal string, 6 decimals. */
  amount: string;
  created_at: string;
}

export type PayoutStatus =
  | 'quote'
  | 'initiated'
  | 'awaiting_payment'
  | 'awaiting_deposit'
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
  /**
   * "balance" for a USDT or USDC quote paid from the tenant's stablecoin balance; "deposit" for one
   * paid by an on-chain deposit, with `chain` TRON or BSC.
   */
  funding?: PayoutFunding;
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
