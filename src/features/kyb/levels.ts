import type { TenantLimits } from '../../types/limits.ts';

/** The verification levels and their standard limits (USD), as the engine applies them. */
export const LEVELS = [
  { level: 0, title: 'Not verified', unlocks: 'Test mode only' },
  { level: 1, title: 'Identity verified', unlocks: 'Live payments up to $500 a day, $100 per payment' },
  { level: 2, title: 'Business verified', unlocks: 'Live payments up to $10,000 a day, $2,500 per payment' },
] as const;

function usd(v: string | null): string | null {
  if (v === null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : null;
}

/** One line on the account's limits right now, or null when they are unknown. */
export function limitsLine(l: TenantLimits | null): string | null {
  if (!l) return null;
  const day = usd(l.limits.daily_amount_usd);
  const per = usd(l.limits.per_transaction_usd);
  if (!day && !per) return 'Your account has no payout limits.';
  const parts = [day && `${day} a day`, per && `${per} per payment`].filter(Boolean).join(', ');
  return l.source === 'tenant' ? `Your limits, set by BitSpenda: ${parts}.` : `Your limits now: ${parts}.`;
}

/** What to do next to reach the following level. */
export function nextStep(level: number): string | null {
  if (level <= 0) return 'Verify your identity to turn on live payments.';
  if (level === 1) return 'Verify your business to raise your limits.';
  return null;
}
