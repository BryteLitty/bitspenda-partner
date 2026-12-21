import { humanizeEnum } from './format.ts';

export type Tone = 'positive' | 'negative' | 'warning' | 'info' | 'neutral';

// Every status value the API returns for payouts, invoices, payments, checkout
// sessions, KYB/KYC and documents. Unknown values fall back to neutral.
const TONES: Record<string, Tone> = {
  completed: 'positive',
  credited: 'positive',
  paid: 'positive',
  settled: 'positive',
  succeeded: 'positive',
  approved: 'positive',
  active: 'positive',
  verified: 'positive',
  delivered: 'positive',

  failed: 'negative',
  settlement_failed: 'negative',
  collection_failed: 'negative',
  lightning_failed: 'negative',
  rejected: 'negative',
  cancelled: 'negative',
  frozen: 'negative',
  revoked: 'negative',

  awaiting_payment: 'warning',
  awaiting_deposit: 'warning',
  pending: 'warning',
  retrying: 'warning',
  open: 'warning',
  submitted: 'info',
  processing: 'info',
  initiated: 'info',
  dispatching: 'info',
  in_review: 'info',
  collection_processing: 'info',
  collection_completed: 'info',
  lightning_sending: 'info',

  quote: 'neutral',
  created: 'neutral',
  expired: 'neutral',
  quote_expired: 'neutral',
  inactive: 'neutral',
};

const LABELS: Record<string, string> = {
  awaiting_payment: 'Awaiting payment',
  awaiting_deposit: 'Awaiting deposit',
  submitted: 'In review',
  // A payment on its way out: its amount has already left the balance.
  dispatching: 'Pending',
  // On-ramp orders: the customer pays by mobile money, then sats go out over Lightning.
  collection_processing: 'Collecting payment',
  collection_completed: 'Paid, sending sats',
  collection_failed: 'Payment failed',
  lightning_sending: 'Sending sats',
  lightning_failed: 'Sats not sent',
  // An on-ramp order whose sats went to the business's wallet; elsewhere
  // "credited" means the same: the amount reached the balance.
  credited: 'Credited to your wallet',
};

export function statusTone(status: string | null | undefined): Tone {
  return (status && TONES[status.toLowerCase()]) || 'neutral';
}

export function statusLabel(status: string | null | undefined): string {
  if (!status) return 'Unknown';
  return LABELS[status.toLowerCase()] ?? humanizeEnum(status);
}
