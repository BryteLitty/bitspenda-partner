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
  assert.equal(header, 'id,type,status,reference,description,created_at,completed_at,amount_usd,fee_usd,amount_sats,fee_sats,settlement_amount,settlement_currency,country,asset,asset_amount,asset_fee,received_asset,received_amount');
  assert.equal(p, 'po_1,payout,completed,ORD-1,,2026-11-28T09:00:00.000Z,2026-11-28T09:01:00.000Z,100.50,1.01,104200,,1246.20,GHS,GH,,,,,');
  assert.equal(d, `inv_1,deposit,credited,DEP-1,"'=cmd|""/c calc""!A1, fee",2026-11-27T08:00:00.000Z,,,,21000,,,,,,,,,`);
  assert.equal(w, "pay_1,wallet_payment,failed,'+PAY-1,,2026-11-26T08:00:00.000Z,,,,5000,12,,,,,,,,");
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

test('transactions CSV covers swaps, stablecoin deposits and withdrawals, and collections', () => {
  const rows: TransactionRow[] = [
    { type: 'swap', original: { id: 'sw_1', from_asset: 'USDT', to_asset: 'BTC', send_amount: '2', receive_amount: '0.0000429', rate: '0.00002145', status: 'completed', reference: 'SW-1', created_at: '2026-12-17T20:27:01Z', completed_at: '2026-12-17T20:27:12Z' } },
    { type: 'stablecoin_deposit', original: { id: 'sd_1', chain: 'tron', address: 'T1', asset: 'USDT', amount: '10', fee: '0.5', credited: '9.5', tx_hash: '0xabc', credited_at: '2026-12-10T10:00:00Z' } },
    { type: 'stablecoin_withdrawal', original: { reference: 'WD-1', asset: 'USDT', chain: 'tron', address: 'T2', amount: '2', fee: '1', total: '3', status: 'completed', created_at: '2026-12-09T02:39:00Z', completed_at: '2026-12-09T02:45:00Z' } },
    { type: 'collection', original: { reference: 'COL-1', status: 'succeeded', country: 'KE', currency: 'KES', amount: '500', phone: '+254700000000', network: 'mpesa', asset: 'USDT', rate: '0.0072', gross: '3.6', fee: '0.04', credited: '3.56', created_at: '2026-12-12T22:21:00Z' } },
  ] as TransactionRow[];
  const [, sw, sd, wd, col] = lines(toCsv(rows, TRANSACTION_COLUMNS));
  assert.equal(sw, 'sw_1,swap,completed,SW-1,,2026-12-17T20:27:01.000Z,2026-12-17T20:27:12.000Z,,,,,,,,USDT,2,,BTC,0.0000429');
  assert.equal(sd, 'sd_1,stablecoin_deposit,credited,0xabc,,2026-12-10T10:00:00.000Z,2026-12-10T10:00:00.000Z,,,,,,,,USDT,9.5,0.5,,');
  assert.equal(wd, 'WD-1,stablecoin_withdrawal,completed,WD-1,,2026-12-09T02:39:00.000Z,2026-12-09T02:45:00.000Z,,,,,,,,USDT,2,1,,');
  assert.equal(col, 'COL-1,collection,succeeded,COL-1,,2026-12-12T22:21:00.000Z,,,,,,,,KE,USDT,3.56,0.04,,');
});

test('transactions CSV covers on-ramp orders in their local currency', () => {
  const order = {
    id: 'onr_1', external_ref: 'ONR-1', direction: 'buy', lightning_type: 'address', lightning_destination: 'a@b.c',
    phone_number: '254700000000', network: 'mpesa', amount_ghs: 0, country: 'KE', currency: 'KES', amount_fiat: 150.13,
    fee_fiat: 12.5, amount_usd: 1.16, amount_sats: 2000, fee_ghs: 0, rate_btc_usd: 58000, rate_ghs_usd: 0.08,
    collection_provider: 'bitnob_momo', status: 'completed', collection_status: 'completed', lightning_status: 'completed',
    quote_expires_at: '2026-12-24T10:05:00Z', created_at: '2026-12-24T10:00:00Z', completed_at: '2026-12-24T10:01:00Z',
  };
  const [, o] = lines(toCsv([{ type: 'onramp', original: order }], TRANSACTION_COLUMNS));
  assert.equal(o, 'onr_1,onramp,completed,ONR-1,,2026-12-24T10:00:00.000Z,2026-12-24T10:01:00.000Z,1.16,,2000,,150.13,KES,KE,,,,,');
});
