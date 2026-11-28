// CSV column sets for the Transactions and Wallet exports. Values come from the API
// objects (raw status codes, ISO timestamps, plain decimals), never display strings.
import type { Payout } from '../types/payout.ts';
import type { Invoice, Payment } from '../types/wallet.ts';
import { decimal, integer, isoTimestamp, type CsvColumn } from './csv.ts';

export type TransactionRow =
  | { type: 'payout'; original: Payout }
  | { type: 'deposit'; original: Invoice }
  | { type: 'wallet_payment'; original: Payment };

const payout = (r: TransactionRow) => (r.type === 'payout' ? r.original : null);
const invoice = (r: TransactionRow) => (r.type === 'deposit' ? r.original : null);
const payment = (r: TransactionRow) => (r.type === 'wallet_payment' ? r.original : null);

export const TRANSACTION_COLUMNS: CsvColumn<TransactionRow>[] = [
  { header: 'id', value: (r) => r.original.id },
  { header: 'type', value: (r) => r.type },
  { header: 'status', value: (r) => r.original.status },
  { header: 'reference', value: (r) => (r.type === 'payout' ? r.original.tenant_reference || r.original.reference : r.original.reference) },
  { header: 'description', value: (r) => invoice(r)?.description },
  { header: 'created_at', value: (r) => isoTimestamp(r.original.created_at) },
  { header: 'completed_at', value: (r) => isoTimestamp(payout(r)?.completed_at ?? payment(r)?.completed_at) },
  { header: 'amount_usd', value: (r) => { const p = payout(r); return p ? decimal(p.usd_amount ?? p.amount) : null; } },
  { header: 'fee_usd', value: (r) => decimal(payout(r)?.fees) },
  {
    header: 'amount_sats',
    value: (r) => (r.type === 'payout' ? integer(r.original.customer_sats) : integer(r.original.amount_sats)),
  },
  { header: 'fee_sats', value: (r) => integer(payment(r)?.fee_sats) },
  { header: 'settlement_amount', value: (r) => decimal(payout(r)?.settlement_amount) },
  { header: 'settlement_currency', value: (r) => payout(r)?.to_currency?.toUpperCase() },
  { header: 'country', value: (r) => payout(r)?.country },
];

export const DEPOSIT_COLUMNS: CsvColumn<Invoice>[] = [
  { header: 'id', value: (i) => i.id },
  { header: 'status', value: (i) => i.status },
  { header: 'reference', value: (i) => i.reference },
  { header: 'description', value: (i) => i.description },
  { header: 'created_at', value: (i) => isoTimestamp(i.created_at) },
  { header: 'expires_at', value: (i) => isoTimestamp(i.expires_at) },
  { header: 'amount_sats', value: (i) => integer(i.amount_sats) },
  { header: 'payment_hash', value: (i) => i.payment_hash },
];

export const PAYMENT_COLUMNS: CsvColumn<Payment>[] = [
  { header: 'id', value: (p) => p.id },
  { header: 'status', value: (p) => p.status },
  { header: 'reference', value: (p) => p.reference },
  { header: 'created_at', value: (p) => isoTimestamp(p.created_at) },
  { header: 'completed_at', value: (p) => isoTimestamp(p.completed_at) },
  { header: 'amount_sats', value: (p) => integer(p.amount_sats) },
  { header: 'fee_sats', value: (p) => integer(p.fee_sats) },
  { header: 'payment_hash', value: (p) => p.payment_hash },
  { header: 'error_message', value: (p) => p.error_message },
];
