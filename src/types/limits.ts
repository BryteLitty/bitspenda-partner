// A tenant's daily limits (GET /tenant/limits). Amounts are USD decimal strings with 2 decimals;
// null means there is no limit of that kind.

export interface TenantLimits {
  /** The window usage counts over, e.g. "24h" (rolling). */
  window: string;
  /** Where the limits come from: "tenant" (set for this account), the platform default, or "none". */
  source: string;
  limits: {
    daily_amount_usd: string | null;
    per_transaction_usd: string | null;
    daily_count: number | null;
  };
  used: {
    amount_usd: string;
    count: number;
  };
  remaining: {
    amount_usd: string | null;
    count: number | null;
  };
  updated_at?: string;
  as_of: string;
  /** The account's verification level, when its limits follow it. */
  verification_level?: number;
}
