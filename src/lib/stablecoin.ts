// Helpers for the stablecoin balance. Amounts stay decimal strings: nothing here goes
// through a float, so what is shown and compared is exactly what the API sent.

const NETWORK_LABELS: Record<string, string> = {
  trc20: 'Tron (TRC-20)',
  bep20: 'BNB Smart Chain (BEP-20)',
  base: 'Base',
  ethereum: 'Ethereum (ERC-20)',
  polygon: 'Polygon',
  solana: 'Solana',
  arbitrum: 'Arbitrum',
  optimism: 'Optimism',
  plasma: 'Plasma',
};

// Which stablecoins each network carries: every network the provider (Bitnob) lists for
// production, read from its docs on 2026-12-05. Funds sent in another asset are lost.
// All of them can be picked; the API refuses, with a message, a network it does not support yet.
const NETWORK_ASSETS: Record<string, string[]> = {
  trc20: ['USDT'],
  bep20: ['USDC', 'USDT'],
  base: ['USDC'],
  ethereum: ['USDC', 'USDT'],
  polygon: ['USDC', 'USDT'],
  solana: ['USDC', 'USDT'],
  arbitrum: ['USDC', 'USDT'],
  optimism: ['USDC', 'USDT'],
  plasma: ['USDC', 'USDT'],
};

/** The networks the API offers today; used only until its own list has loaded. */
export const STABLECOIN_NETWORKS = ['trc20', 'bep20', 'base'];

export function networkLabel(chain: string): string {
  return NETWORK_LABELS[chain] ?? chain.toUpperCase();
}

/** The networks, out of `networks`, that carry `asset`. */
export function networksForAsset(asset: string, networks: string[] = STABLECOIN_NETWORKS): string[] {
  return networks.filter((chain) => NETWORK_ASSETS[chain]?.includes(asset));
}

/**
 * Every network that carries `asset`, for a network picker: the ones in `enabled` (what the
 * API offers) first, then the provider's other networks.
 */
export function networkOptions(asset: string, enabled: string[] = STABLECOIN_NETWORKS): { value: string; label: string }[] {
  const on = networksForAsset(asset, enabled);
  const rest = networksForAsset(asset, Object.keys(NETWORK_ASSETS)).filter((chain) => !on.includes(chain));
  return [...on, ...rest].map((chain) => ({ value: chain, label: networkLabel(chain) }));
}

const DECIMAL = /^\d+(\.\d+)?$/;

/** Compares two non-negative decimal strings exactly. Returns -1, 0 or 1; null if either is not a decimal. */
export function compareDecimals(a: string, b: string): -1 | 0 | 1 | null {
  if (!DECIMAL.test(a) || !DECIMAL.test(b)) return null;
  const [ai, af = ''] = a.split('.');
  const [bi, bf = ''] = b.split('.');
  const width = Math.max(af.length, bf.length);
  const x = BigInt(ai + af.padEnd(width, '0'));
  const y = BigInt(bi + bf.padEnd(width, '0'));
  return x < y ? -1 : x > y ? 1 : 0;
}

/** True for a decimal string greater than zero. */
export function isPositiveDecimal(value: string): boolean {
  return compareDecimals(value, '0') === 1;
}

/** "1234.500000" -> "1,234.50", with the asset appended when given. Keeps every significant decimal. */
export function formatStablecoin(value: string | null | undefined, asset?: string): string {
  if (!value || !DECIMAL.test(value)) return '—';
  const [int, frac = ''] = value.split('.');
  const grouped = (int.replace(/^0+(?=\d)/, '')).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const decimals = frac.replace(/0+$/, '').padEnd(2, '0');
  return `${grouped}.${decimals}${asset ? ` ${asset}` : ''}`;
}

/**
 * A Ghana mobile number in international form ("+233241234567"), from that form or the
 * local one ("0241234567"); spaces and dashes are ignored. Null when it is neither.
 */
export function ghanaPhone(input: string): string | null {
  const digits = input.replace(/[\s-]/g, '');
  const match = /^(?:\+233|0)(\d{9})$/.exec(digits);
  return match ? `+233${match[1]}` : null;
}

// Dial code and the national mobile number: Kenya's start 7, 10 or 11, Uganda's 7.
const MOBILE: Record<string, { code: string; local: RegExp }> = {
  KE: { code: '+254', local: /^(?:7\d|1[01])\d{7}$/ },
  UG: { code: '+256', local: /^7\d{8}$/ },
};

/**
 * A mobile number in the country, in international form, from local ("0712 345 678") or
 * international input; null when it is not one. Ghana keeps its own rule.
 */
export function mobilePhone(country: string, input: string): string | null {
  if (country === 'GH') return ghanaPhone(input);
  const rule = MOBILE[country];
  if (!rule) return null;
  const digits = input.replace(/[\s-]/g, '');
  const local = digits.startsWith(rule.code) ? digits.slice(rule.code.length) : digits.startsWith('0') ? digits.slice(1) : null;
  return local !== null && rule.local.test(local) ? `${rule.code}${local}` : null;
}

/**
 * What a stablecoin balance movement was, as the wallet's activity list names it. `payout_id` tells
 * a payout paid from the balance apart from a withdrawal: both are held the same way.
 */
export function activityLabel(entry: { type: string; payout_id?: string | null }): string {
  const forPayout = !!entry.payout_id;
  switch (entry.type) {
    case 'deposit_credit':
      return 'Deposit';
    case 'collection_credit':
      return 'Mobile money collection';
    case 'withdrawal_reserve':
      return forPayout ? 'Payout paid from balance' : 'Withdrawal';
    case 'withdrawal_release':
      return forPayout ? 'Payout returned to balance' : 'Withdrawal returned';
    case 'payout_refund_credit':
      return 'Credited from expired payout';
    case 'payout_refund_reversal':
      return 'Refund reversed — payout completed';
    case 'adjustment':
      return 'Adjustment';
    default:
      return entry.type ? entry.type.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : 'Balance change';
  }
}
