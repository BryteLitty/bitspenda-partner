import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCsv } from './csv.ts';
import { DEPOSIT_COLUMNS, PAYMENT_COLUMNS, TRANSACTION_COLUMNS, type TransactionRow } from './transaction-csv.ts';
import type { Payout } from '../types/payout.ts';
import type { Invoice, Payment } from '../types/wallet.ts';

const payout: Payout = {
  id: 'po_1', quote_id: 'qt_1', tenant_reference: 'ORD-1', status: 'completed', from_asset: 'BTC', to_currency: 'ghs',
  amount: '100.00', usd_amount: '100.50', settlement_amount: '1246.20', fees: '1.01', country: 'GH', customer_sats: '104200',
  created_at: '2026-11-28T10:00:00+01:00', completed_at: '2026-11-28T09:01:00Z',
};
const invoice: Invoice = {
  id: 'inv_1', payment_request: 'lnbc1', amount_sats: 21000, description: '=cmd|"/c calc"!A1, fee', status: 'credited',
  reference: 'DEP-1', created_at: '2026-11-27T08:00:00Z',
};
const payment: Payment = {
  id: 'pay_1', amount_sats: 5000, fee_sats: 12, status: 'failed', reference: '+PAY-1', error_message: 'no route\nretry later',
  created_at: '2026-11-26T08:00:00Z',
};

const lines = (csv: string) => csv.replace(/^\u{FEFF}/u, '').split('\r\n').filter(Boolean);

test('transactions CSV uses raw API values in machine-readable columns', () => {
  const rows: TransactionRow[] = [
    { type: 'payout', original: payout },
    { type: 'deposit', original: invoice },
    { type: 'wallet_payment', original: payment },
  ];
  const [header, p, d, w] = lines(toCsv(rows, TRANSACTION_COLUMNS));
  assert.equal(header, 'id,type,status,reference,description,created_at,completed_at,amount_usd,fee_usd,amount_sats,fee_sats,settlement_amount,settlement_currency,country');
  assert.equal(p, 'po_1,payout,completed,ORD-1,,2026-11-28T09:00:00.000Z,2026-11-28T09:01:00.000Z,100.50,1.01,104200,,1246.20,GHS,GH');
  assert.equal(d, `inv_1,deposit,credited,DEP-1,"'=cmd|""/c calc""!A1, fee",2026-11-27T08:00:00.000Z,,,,21000,,,,`);
  assert.equal(w, "pay_1,wallet_payment,failed,'+PAY-1,,2026-11-26T08:00:00.000Z,,,,5000,12,,,");
});

test('payout falls back to amount when usd_amount is missing, and to reference when tenant_reference is', () => {
  const [, p] = lines(toCsv([{ type: 'payout', original: { ...payout, usd_amount: undefined, tenant_reference: undefined, reference: 'R-9' } }], TRANSACTION_COLUMNS));
  assert.equal(p.split(',')[3], 'R-9');
  assert.equal(p.split(',')[7], '100.00');
});

test('deposits and payments CSVs', () => {
  const [dh, d] = lines(toCsv([invoice], DEPOSIT_COLUMNS));
  assert.equal(dh, 'id,status,reference,description,created_at,expires_at,amount_sats,payment_hash');
  assert.equal(d, `inv_1,credited,DEP-1,"'=cmd|""/c calc""!A1, fee",2026-11-27T08:00:00.000Z,,21000,`);
  const csv = toCsv([payment], PAYMENT_COLUMNS);
  assert.ok(csv.startsWith('\u{FEFF}id,status,reference,created_at,completed_at,amount_sats,fee_sats,payment_hash,error_message\r\n'));
  assert.ok(csv.endsWith(`pay_1,failed,'+PAY-1,2026-11-26T08:00:00.000Z,,5000,12,,"no route\nretry later"\r\n`));
});
