// Helpers for the stablecoin balance. Amounts stay decimal strings: nothing here goes
// through a float, so what is shown and compared is exactly what the API sent.

const NETWORK_LABELS: Record<string, string> = {
  trc20: 'Tron (TRC-20)',
  bep20: 'BNB Smart Chain (BEP-20)',
  base: 'Base',
  // Other networks the provider lists. They are offered only if the API returns them, and
  // for a withdrawal only once NETWORK_ASSETS below says which coins they carry.
  ethereum: 'Ethereum (ERC-20)',
  polygon: 'Polygon',
  solana: 'Solana',
  arbitrum: 'Arbitrum',
  optimism: 'Optimism',
  avalanche: 'Avalanche',
};

// Which stablecoins each network carries. Funds sent in another asset are lost.
const NETWORK_ASSETS: Record<string, string[]> = {
  trc20: ['USDT'],
  bep20: ['USDC', 'USDT'],
  base: ['USDC'],
};

export const STABLECOIN_NETWORKS = Object.keys(NETWORK_ASSETS);

export function networkLabel(chain: string): string {
  return NETWORK_LABELS[chain] ?? chain.toUpperCase();
}

/** The networks, out of `networks`, that carry `asset`. */
export function networksForAsset(asset: string, networks: string[] = STABLECOIN_NETWORKS): string[] {
  return networks.filter((chain) => NETWORK_ASSETS[chain]?.includes(asset));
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
