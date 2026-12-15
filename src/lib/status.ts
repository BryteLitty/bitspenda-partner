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

  quote: 'neutral',
  created: 'neutral',
  expired: 'neutral',
  inactive: 'neutral',
};

const LABELS: Record<string, string> = {
  awaiting_payment: 'Awaiting payment',
  awaiting_deposit: 'Awaiting deposit',
  submitted: 'In review',
  // A payment on its way out: its amount has already left the balance.
  dispatching: 'Pending',
};

export function statusTone(status: string | null | undefined): Tone {
  return (status && TONES[status.toLowerCase()]) || 'neutral';
}

export function statusLabel(status: string | null | undefined): string {
  if (!status) return 'Unknown';
  return LABELS[status.toLowerCase()] ?? humanizeEnum(status);
}
