// CSV column sets for the Transactions and Wallet exports. Values come from the API
// objects (raw status codes, ISO timestamps, plain decimals), never display strings.
import type { Payout } from '../types/payout.ts';
import type { Invoice, Payment } from '../types/wallet.ts';
import type { StablecoinCollection, StablecoinDeposit, StablecoinWithdrawal } from '../types/stablecoin.ts';
import type { Swap } from '../types/swap.ts';
import type { OnrampOrder } from '../types/onramp.ts';
import { decimal, integer, isoTimestamp, type CsvColumn } from './csv.ts';

export type TransactionRow =
  | { type: 'payout'; original: Payout }
  | { type: 'deposit'; original: Invoice }
  | { type: 'wallet_payment'; original: Payment }
  | { type: 'swap'; original: Swap }
  | { type: 'stablecoin_deposit'; original: StablecoinDeposit }
  | { type: 'stablecoin_withdrawal'; original: StablecoinWithdrawal }
  | { type: 'collection'; original: StablecoinCollection }
  | { type: 'onramp'; original: OnrampOrder };

const payout = (r: TransactionRow) => (r.type === 'payout' ? r.original : null);
const invoice = (r: TransactionRow) => (r.type === 'deposit' ? r.original : null);
const payment = (r: TransactionRow) => (r.type === 'wallet_payment' ? r.original : null);

// Withdrawals and collections are identified by their reference; a deposit has no status of its
// own and is listed once credited.
function rowId(r: TransactionRow): string {
  switch (r.type) {
    case 'stablecoin_withdrawal':
    case 'collection':
      return r.original.reference;
    default:
      return r.original.id;
  }
}

function rowStatus(r: TransactionRow): string {
  return r.type === 'stablecoin_deposit' ? 'credited' : r.original.status;
}

function rowReference(r: TransactionRow): string | undefined {
  switch (r.type) {
    case 'payout':
      return r.original.tenant_reference || r.original.reference;
    case 'stablecoin_deposit':
      return r.original.tx_hash;
    case 'onramp':
      return r.original.external_ref;
    default:
      return r.original.reference;
  }
}

function rowCreated(r: TransactionRow): string | undefined {
  return r.type === 'stablecoin_deposit' ? r.original.credited_at : r.original.created_at;
}

function rowCompleted(r: TransactionRow): string | undefined {
  switch (r.type) {
    case 'payout':
    case 'wallet_payment':
    case 'swap':
    case 'stablecoin_withdrawal':
    case 'collection':
    case 'onramp':
      return r.original.completed_at;
    case 'stablecoin_deposit':
      return r.original.credited_at;
    default:
      return undefined;
  }
}

// What moved, in the asset itself: a swap's amount sent, a deposit's credit, a withdrawal's
// amount, a collection's credit.
function assetAmount(r: TransactionRow): { asset?: string; amount?: string; fee?: string } {
  switch (r.type) {
    case 'swap':
      return { asset: r.original.from_asset, amount: r.original.send_amount };
    case 'stablecoin_deposit':
      return { asset: r.original.asset, amount: r.original.credited, fee: r.original.fee };
    case 'stablecoin_withdrawal':
      return { asset: r.original.asset, amount: r.original.amount, fee: r.original.fee };
    case 'collection':
      return { asset: r.original.asset, amount: r.original.credited, fee: r.original.fee };
    default:
      return {};
  }
}

const swap = (r: TransactionRow) => (r.type === 'swap' ? r.original : null);
const collection = (r: TransactionRow) => (r.type === 'collection' ? r.original : null);
const onramp = (r: TransactionRow) => (r.type === 'onramp' ? r.original : null);

export const TRANSACTION_COLUMNS: CsvColumn<TransactionRow>[] = [
  { header: 'id', value: rowId },
  { header: 'type', value: (r) => r.type },
  { header: 'status', value: rowStatus },
  { header: 'reference', value: rowReference },
  { header: 'description', value: (r) => invoice(r)?.description },
  { header: 'created_at', value: (r) => isoTimestamp(rowCreated(r)) },
  { header: 'completed_at', value: (r) => isoTimestamp(rowCompleted(r)) },
  { header: 'amount_usd', value: (r) => { const p = payout(r); if (p) return decimal(p.usd_amount ?? p.amount); const o = onramp(r); return o ? decimal(o.amount_usd) : null; } },
  { header: 'fee_usd', value: (r) => decimal(payout(r)?.fees) },
  {
    header: 'amount_sats',
    value: (r) => (r.type === 'payout' ? integer(r.original.customer_sats) : r.type === 'deposit' || r.type === 'wallet_payment' || r.type === 'onramp' ? integer(r.original.amount_sats) : null),
  },
  { header: 'fee_sats', value: (r) => integer(payment(r)?.fee_sats) },
  { header: 'settlement_amount', value: (r) => { const o = onramp(r); return o ? decimal(o.amount_fiat ?? o.amount_ghs) : decimal(payout(r)?.settlement_amount); } },
  { header: 'settlement_currency', value: (r) => { const o = onramp(r); return o ? (o.currency ?? 'GHS').toUpperCase() : payout(r)?.to_currency?.toUpperCase(); } },
  { header: 'country', value: (r) => payout(r)?.country ?? collection(r)?.country ?? onramp(r)?.country },
  { header: 'asset', value: (r) => assetAmount(r).asset },
  { header: 'asset_amount', value: (r) => decimal(assetAmount(r).amount) },
  { header: 'asset_fee', value: (r) => decimal(assetAmount(r).fee) },
  { header: 'received_asset', value: (r) => swap(r)?.to_asset },
  { header: 'received_amount', value: (r) => decimal(swap(r)?.receive_amount) },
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
