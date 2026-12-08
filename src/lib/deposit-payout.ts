// Helpers for payouts paid by an on-chain USDT / USDC deposit ("Pay on-chain"). Amounts stay
// decimal strings: the amount to send is shown exactly as the API returned it.
import type { DepositChain, DepositCredit } from '../types/payout.ts';

export const DEPOSIT_ASSETS = ['USDT', 'USDC'] as const;
export type DepositAsset = (typeof DEPOSIT_ASSETS)[number];

/** The networks the API accepts a payout deposit on, and the coins each carries (USDC is not on TRON). */
export const DEPOSIT_CHAINS: { value: DepositChain; label: string; assets: readonly DepositAsset[] }[] = [
  { value: 'TRON', label: 'TRON (TRC-20)', assets: ['USDT'] },
  { value: 'BSC', label: 'BSC (BEP-20)', assets: ['USDT', 'USDC'] },
];

/**
 * The coins a payout can be paid on-chain with: those whose balance says deposit_payout_enabled.
 * An older API that does not send the flag at all leaves both on; the quote's 403 then tells.
 */
export function depositPayoutAssets(balances: { asset: string; deposit_payout_enabled?: boolean }[]): DepositAsset[] {
  const known = balances.some((b) => typeof b.deposit_payout_enabled === 'boolean');
  if (!known) return balances.length > 0 ? [...DEPOSIT_ASSETS] : [];
  return DEPOSIT_ASSETS.filter((a) => balances.some((b) => b.asset === a && b.deposit_payout_enabled === true));
}

/** True when `asset` can be deposited on `chain`. */
export function chainCarries(chain: DepositChain, asset: string): boolean {
  return DEPOSIT_CHAINS.some((c) => c.value === chain && (c.assets as readonly string[]).includes(asset));
}

/** The first network that carries `asset`, for when the picked one does not. */
export function defaultChainFor(asset: string): DepositChain {
  return DEPOSIT_CHAINS.find((c) => (c.assets as readonly string[]).includes(asset))?.value ?? 'BSC';
}

/** "tron", "TRC20", "TRON" -> "TRON (TRC-20)"; the API answers with the lower-case name. */
export function depositChainLabel(chain: string | null | undefined): string {
  if (!chain) return '—';
  const key = chain.trim().toUpperCase();
  const value = key === 'TRC20' ? 'TRON' : key === 'BEP20' ? 'BSC' : key;
  return DEPOSIT_CHAINS.find((c) => c.value === value)?.label ?? chain.toUpperCase();
}

/** The warning shown next to a deposit address: the one coin and network it takes. */
export function depositNetworkWarning(asset: string, chain: string | null | undefined): string {
  return `Send only ${asset} on ${depositChainLabel(chain)} to this address. Any other coin or network is lost.`;
}

/**
 * What a deposit credit means for the tenant, as the wallet activity and payout details name it.
 * Unknown values fall back to a plain reading of the status.
 */
export function depositCreditLabel(credit: Pick<DepositCredit, 'status' | 'kind'>): string {
  switch (credit.status) {
    case 'credited':
      if (credit.kind === 'expired') return 'Credited from expired payout';
      if (credit.kind === 'failed') return 'Credited from failed payout';
      if (credit.kind === 'overpaid') return 'Overpayment credited';
      if (credit.kind === 'late') return 'Late deposit credited';
      return 'Credited to balance';
    case 'reversed':
      return 'Refund reversed — payout completed';
    case 'manual_review':
    case 'reversal_required':
      return 'Being checked by our team';
    case 'resolved':
      return 'Resolved by our team';
    default:
      return 'Deposit refund';
  }
}
