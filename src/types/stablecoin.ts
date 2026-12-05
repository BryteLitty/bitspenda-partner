// Stablecoin balance types (USDT / USDC). Amounts are decimal strings, e.g. "12.500000".

export type StablecoinWithdrawalStatus = 'processing' | 'succeeded' | 'failed';

export interface StablecoinBalance {
  asset: string;
  available: string;
  reserved: string;
  decimals: number;
}

export interface DepositAddress {
  chain: string;
  address: string;
  /** The stablecoins this address receives. */
  assets: string[];
  created_at: string;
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
