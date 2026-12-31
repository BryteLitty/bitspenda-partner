import type { BrantaProof } from '@/lib/branta';

// Stablecoin balance types (USDT / USDC). Amounts are decimal strings, e.g. "12.500000".

export type StablecoinWithdrawalStatus = 'processing' | 'succeeded' | 'failed';

export interface StablecoinBalance {
  asset: string;
  available: string;
  reserved: string;
  decimals: number;
  /** Whether the platform lets this tenant pay payouts from this balance. Absent from older APIs. */
  payout_enabled?: boolean;
  /**
   * Whether the platform lets this tenant pay payouts funded by an on-chain deposit of this coin
   * ("Pay on-chain"), without a balance. Absent from older APIs.
   */
  deposit_payout_enabled?: boolean;
}

export interface DepositAddress {
  chain: string;
  address: string;
  /** The stablecoins this address receives. */
  assets: string[];
  created_at: string;
  /** Present once the address is registered with Branta. */
  branta?: BrantaProof;
}

export interface DepositAddressListResponse {
  addresses: DepositAddress[];
  networks: string[];
}

export interface StablecoinDeposit {
  id: string;
  chain: string;
  address: string;
  asset: string;
  /** Amount arrived, fee was kept, credited went to the balance. */
  amount: string;
  fee: string;
  credited: string;
  tx_hash: string;
  credited_at: string;
}

export interface StablecoinWithdrawal {
  reference: string;
  asset: string;
  chain: string;
  address: string;
  amount: string;
  fee: string;
  /** amount + fee: what leaves the balance. */
  total: string;
  status: StablecoinWithdrawalStatus;
  tx_hash?: string;
  created_at: string;
  completed_at?: string;
}

export interface CreateStablecoinWithdrawalRequest {
  asset: string;
  chain: string;
  address: string;
  amount: string;
  /** Unique per withdrawal; the same reference with the same details sends nothing new. */
  reference: string;
}

export type CollectionStatus = 'pending' | 'succeeded' | 'failed';

/** A mobile money collection from a customer into the stablecoin balance. */
export interface StablecoinCollection {
  reference: string;
  status: CollectionStatus;
  country: string;
  currency: string;
  /** What the customer is asked for, in the currency. */
  amount: string;
  phone: string;
  network: string;
  asset: string;
  /** The asset received for one unit of the currency, after the spread. */
  rate: string;
  /** Gross is the amount at that rate, fee what is kept, credited what reaches the balance when the customer pays. */
  gross: string;
  fee: string;
  credited: string;
  message?: string;
  created_at: string;
  completed_at?: string;
}

/** A country the tenant may collect in (GET /tenant/wallet/collection-markets). */
export interface CollectionMarket {
  country: string;
  currency: string;
  networks: string[];
  /** Smallest and largest amount, in the currency, where the API publishes them. */
  min?: string;
  max?: string;
}

export interface CreateCollectionRequest {
  asset: string;
  country: string;
  currency: string;
  amount: string;
  /** International form, e.g. "+233241234567". */
  phone: string;
  network: string;
  /** Unique per collection; the same reference with the same details asks the customer nothing new. */
  reference: string;
}

/** One movement of a stablecoin balance, from the ledger (GET /tenant/wallet/stablecoin-activity). */
export interface StablecoinActivity {
  id: string;
  /** The ledger entry type: deposit_credit, collection_credit, withdrawal_reserve, payout_refund_credit, ... */
  type: string;
  asset: string;
  direction: 'in' | 'out';
  /** Decimal amount without a sign, e.g. "8.123457". */
  amount: string;
  description: string;
  /** The payout the movement belongs to (a refund credited or taken back), if any. */
  payout_id: string | null;
  created_at: string;
}
