import type { Market } from '../../api/markets.ts';
import { SUPPORTED_COUNTRIES, type Country } from './constants.ts';

/**
 * The payout destinations to offer: the tenant's payout markets that this form can fill in.
 * SUPPORTED_COUNTRIES gives the display details (name, flag, symbol, account format); the market
 * decides whether the country is offered and its limits. A market the form has no details for
 * (another country, or another method for a known country) is left out.
 */
export function payoutCountries(markets: Market[], known: Country[] = SUPPORTED_COUNTRIES): Country[] {
  const result: Country[] = [];
  for (const country of known) {
    const market = markets.find(
      (m) => m.direction === 'payout' && m.country === country.code && m.method === country.paymentType && m.currency === country.currency,
    );
    if (!market) continue;
    const min = toLimit(market.min_amount);
    const max = toLimit(market.max_amount);
    result.push({ ...country, minAmount: min ?? country.minAmount, maxAmount: max ?? country.maxAmount });
  }
  return result;
}

function toLimit(value: string | null | undefined): number | null {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
