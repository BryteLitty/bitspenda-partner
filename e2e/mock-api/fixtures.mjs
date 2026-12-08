// Fictional fixtures for the local mock API. No real tenant, customer or financial data.
// Data is generated from a fixed seed relative to "now" so charts always have recent activity.

export const MOCK_API_PORT = 8797;
export const MOCK_API_URL = `http://127.0.0.1:${MOCK_API_PORT}`;

export const MOCK_CREDENTIALS = { email: 'admin@example.test', password: 'mock-only-password' };
// A second fictional admin of the same tenant, for tests where a different user signs in.
export const MOCK_SECOND_CREDENTIALS = { email: 'second-admin@example.test', password: 'mock-only-password-2' }; // ae:allow-secret (fictional mock-only value)

const DAY = 86_400_000;
const HOUR = 3_600_000;

function seeded(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function buildFixtures(state) {
  const now = Date.now();
  const iso = (ms) => new Date(ms).toISOString();
  const rnd = seeded(7);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const empty = state.scenario === 'empty';

  const payoutStatuses = ['completed', 'completed', 'completed', 'completed', 'processing', 'failed', 'awaiting_payment', 'expired'];
  const currencies = { GH: 'GHS', NG: 'NGN', KE: 'KES' };
  const rates = { GH: 12.4, NG: 1540, KE: 129, RW: 1448, GM: 71, CI: 600 };
  const payouts = empty ? [] : Array.from({ length: 42 }, (_, i) => {
    const usd = rnd() * 1800 + 12;
    const created = now - Math.floor(rnd() * 13 * DAY);
    const country = pick(['GH', 'NG', 'KE']);
    const status = pick(payoutStatuses);
    return {
      id: `po_${1000 + i}`,
      quote_id: `qt_${(0x9000 + i).toString(16)}abcdef`,
      tenant_reference: `ORD-${20400 + i}`,
      status,
      from_asset: 'BTC',
      to_currency: currencies[country],
      amount: usd.toFixed(2),
      usd_amount: usd.toFixed(2),
      settlement_amount: (usd * rates[country]).toFixed(2),
      fees: (usd * 0.01).toFixed(2),
      total_amount: (usd * 1.01).toFixed(2),
      country,
      source: 'lightning',
      exchange_rate: { rate: String(rates[country]) },
      beneficiary: { type: 'mobile_money', account_number: '0240000000', account_name: 'Test Recipient', network: 'MTN', country },
      error_message: status === 'failed' ? 'Recipient account could not be credited' : undefined,
      created_at: iso(created),
      completed_at: status === 'completed' ? iso(created + 60_000) : undefined,
    };
  });

  const invoices = empty ? [] : Array.from({ length: 14 }, (_, i) => ({
    id: `inv_${i}`,
    payment_request: 'lnbc1mockinvoice0000000000000000000000000000',
    amount_sats: Math.floor(rnd() * 400_000 + 1_000),
    description: `Test deposit ${i + 1}`,
    status: pick(['credited', 'paid', 'pending', 'expired']),
    reference: `DEP-${300 + i}`,
    created_at: iso(now - Math.floor(rnd() * 10 * DAY)),
  }));

  const payments = empty ? [] : Array.from({ length: 8 }, (_, i) => ({
    id: `pay_${i}`,
    amount_sats: Math.floor(rnd() * 90_000 + 500),
    fee_sats: i % 3 === 0 ? 0 : 12,
    status: pick(['paid', 'paid', 'failed', 'dispatching']),
    reference: `PAY-${700 + i}`,
    created_at: iso(now - Math.floor(rnd() * 10 * DAY)),
  }));

  const checkoutSessions = empty ? [] : Array.from({ length: 12 }, (_, i) => ({
    id: `cs_${i}`,
    tenant_id: 'tn_test',
    reference: `CHK-${1000 + i}`,
    description: `Test order ${i + 1}`,
    amount_sats: Math.floor(rnd() * 300_000 + 2_000),
    status: pick(['paid', 'open', 'expired', 'settled']),
    lightning_provider: 'mock',
    created_at: iso(now - i * DAY / 2),
    expires_at: iso(now + DAY),
  }));

  const paymentLinks = empty ? [] : Array.from({ length: 5 }, (_, i) => ({
    id: `pl_${i}`,
    tenant_id: 'tn_test',
    code: `test${i}`,
    name: `Test product ${i + 1}`,
    description: 'Fictional item',
    amount_sats: i === 2 ? undefined : 21_000 * (i + 1),
    is_active: i !== 3,
    is_single_use: i === 4,
    payment_count: i * 3,
    total_sats: i * 63_000,
    url: `http://localhost/pay/test${i}`,
    created_at: iso(now - i * 3 * DAY),
  }));

  // Deposit-funded USDT payouts (fictional), listed only when a test asks for them so the
  // default payout count stays as other specs expect.
  if (state.seedDepositPayouts && !empty) {
    const depositBase = {
      from_asset: 'USDT', to_currency: 'GHS', country: 'GH', source: 'onchain', chain: 'tron', funding: 'deposit',
      amount: '8.123457', amount_to_send: '8.123457', usd_amount: '8.06', settlement_amount: '100.00', fees: '0.080430',
      total_amount: '8.123457', customer_rate: '12.3100', exchange_rate: { rate: '12.4' },
      deposit_address: 'TMockPayoutDeposit00000000000000001', deposit_chain: 'tron',
      beneficiary: { type: 'mobile_money', account_number: '0240000000', account_name: 'Test Recipient', network: 'MTN', country: 'GH' },
    };
    payouts.push(
      {
        ...depositBase, id: 'po_dep_expired', quote_id: 'qt_dep_expired', tenant_reference: 'ORD-DEP-EXPIRED', status: 'expired',
        created_at: iso(now - 60_000), deposit_expires_at: iso(now - 30_000),
        deposit_credit: { status: 'credited', kind: 'expired', asset: 'USDT', amount: '5.000000', created_at: iso(now - 20_000) },
      },
      {
        ...depositBase, id: 'po_dep_reversed', quote_id: 'qt_dep_reversed', tenant_reference: 'ORD-DEP-REVERSED', status: 'completed',
        created_at: iso(now - 120_000), completed_at: iso(now - 90_000), deposit_expires_at: iso(now - 100_000),
        deposit_credit: { status: 'reversed', kind: 'late', asset: 'USDT', amount: '8.123457', created_at: iso(now - 95_000) },
      },
    );
  }

  // The account's daily limits (GET /tenant/limits). A test can replace limits and used via state.limits.
  const limitsConfig = {
    limits: { daily_amount_usd: '5000.00', per_transaction_usd: '1000.00', daily_count: 120 },
    used: { amount_usd: '4879.50', count: 3 },
    ...(state.limits || {}),
  };
  const centsLeft = (limit, used) => {
    const toCents = (v) => BigInt(v.replace('.', ''));
    const left = toCents(limit) - toCents(used);
    const cents = left < 0n ? 0n : left;
    return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
  };

  const completed = payouts.filter((p) => p.status === 'completed');

  return {
    credentials: MOCK_CREDENTIALS,
    tokens: { requires_mfa: false, requires_mfa_setup: false, access_token: 'mock-access-token', refresh_token: 'mock-refresh-token' },
    admin: {
      id: 'adm_test', tenant_id: 'tn_test', email: MOCK_CREDENTIALS.email, first_name: 'Ada', last_name: 'Tester',
      is_active: true, created_at: iso(now - 90 * DAY), updated_at: iso(now),
    },
    secondCredentials: MOCK_SECOND_CREDENTIALS,
    secondTokens: { requires_mfa: false, requires_mfa_setup: false, access_token: 'mock-access-token-2', refresh_token: 'mock-refresh-token-2' },
    secondAdmin: {
      id: 'adm_second', tenant_id: 'tn_test', email: MOCK_SECOND_CREDENTIALS.email, first_name: 'Grace', last_name: 'Example',
      is_active: true, created_at: iso(now - 30 * DAY), updated_at: iso(now),
    },
    tenantStatus: {
      tenant_id: 'tn_test', code: 'ACME', name: 'Acme Test Co', status: 'active', fee_percentage: '1.0',
      webhook_configured: true, webhook_url: 'http://localhost:9999/webhook', alert_email: 'alerts@example.test', alert_on_failure: true,
    },
    company: {
      id: 'tn_test', code: 'ACME', name: 'Acme Test Co', address: '1 Test Street', phone: '+000000000',
      email: 'ops@example.test', country: state.country, contact_name: 'Ada Tester', status: 'active',
    },
    payoutStats: {
      total_payouts: payouts.length,
      completed_payouts: completed.length,
      failed_payouts: payouts.filter((p) => p.status === 'failed').length,
      total_volume_usd: completed.reduce((s, p) => s + Number(p.usd_amount), 0).toFixed(2),
      total_fees_paid_usd: completed.reduce((s, p) => s + Number(p.fees), 0).toFixed(2),
    },
    wallet: {
      wallet_id: 'w_test', tenant_id: 'tn_test', asset: 'BTC', status: 'active',
      available_sats: empty ? 0 : 4_823_117, reserved_sats: empty ? 0 : 120_000, total_sats: empty ? 0 : 4_943_117,
    },
    btcRate: { btc_usd: 96_421.55, source: 'mock', fetched_at: iso(now) },
    kybStatus: empty
      ? { status: 'pending', can_transact: false }
      : { status: 'approved', can_transact: true, business_name: 'Acme Test Co', business_registration_number: 'TEST-0001', business_type: 'llc', approved_at: iso(now - 30 * DAY) },
    kybDocuments: [],
    kycStatus: { status: 'approved' },
    banners: [],
    notifications: empty ? [] : [
      { id: 'n1', type: 'announcement', title: 'Scheduled maintenance', content: 'Payouts may be delayed briefly during maintenance.', created_at: iso(now - DAY), is_read: false },
      { id: 'n2', type: 'alert', title: 'Webhook failures', content: 'Your webhook endpoint returned errors for 3 events.', created_at: iso(now - 2 * DAY), is_read: false },
      { id: 'n3', type: 'custom', title: 'Welcome', content: 'Thanks for testing.', created_at: iso(now - 9 * DAY), is_read: true },
    ],
    checkoutStats: {
      total_sessions: checkoutSessions.length,
      paid_sessions: checkoutSessions.filter((s) => s.status === 'paid').length,
      settled_sessions: checkoutSessions.filter((s) => s.status === 'settled').length,
      total_received_sats: empty ? 0 : 1_834_000,
      total_settled_sats: empty ? 0 : 1_500_000,
      pending_settlement_sats: empty ? 0 : 334_000,
    },
    checkoutSettings: {
      tenant_id: 'tn_test', is_enabled: true, settlement_mode: 'lightning',
      settlement_config: { splits: [{ destination: 'lightning', percentage: 100 }], timing: 'instant', min_payout_sats: 10_000 },
      lightning_address_enabled: false, updated_at: iso(now - DAY),
      ...state.checkoutOverrides,
    },
    lightningAddress: { lightning_address: '', lightning_address_enabled: false, full_address: '' },
    mfaStatus: { totp_enabled: true, passkey_enabled: false },
    // The tenant's markets (GET /tenant/markets): every built-in payout country unless the test limits them.
    markets: [
      ...[['GH', 'GHS', 'mobile_money', '20.00', '10000.00'], ['NG', 'NGN', 'bank', '1000.00', '2000000.00'], ['KE', 'KES', 'mobile_money', '150.00', '100000.00'], ['UG', 'UGX', 'mobile_money', '5500', '5000000'], ['CM', 'XAF', 'mobile_money', '100', '1000000'], ['RW', 'RWF', 'mobile_money', '100', '10000000'], ['GM', 'GMD', 'mobile_money', '10.00', '50000.00'], ['CI', 'XOF', 'mobile_money', '100', '2000000']]
        .filter(([country]) => !state.payoutCountries || state.payoutCountries.includes(country))
        .map(([country, currency, method, min, max]) => ({ direction: 'payout', country, currency, method, decimals: 2, min_amount: min, max_amount: max })),
      { direction: 'collection', country: 'GH', currency: 'GHS', method: 'mobile_money', decimals: 2, min_amount: '1.00', max_amount: '5000.00' },
    ],
    apiKeys: empty ? [] : [
      { id: 'k1', name: 'Test server key', key_prefix: 'hk_test_ab12', created_by: 'adm_test', created_at: iso(now - 20 * DAY), last_used_at: iso(now - DAY), is_revoked: false },
      { id: 'k2', name: 'Old key', key_prefix: 'hk_test_zz99', created_by: 'adm_test', created_at: iso(now - 60 * DAY), revoked_at: iso(now - 30 * DAY), is_revoked: true },
    ],
    sessions: [{ id: 's1', ip_address: '127.0.0.1', device_name: 'Test browser', created_at: iso(now - DAY), is_current: true }],
    auditLogs: empty ? [] : Array.from({ length: 6 }, (_, i) => ({
      id: `al_${i}`, admin_id: 'adm_test', action: pick(['login', 'api_key.create', 'payout.create', 'settings.update']),
      resource_type: 'tenant', ip_address: '127.0.0.1', user_agent: 'Mozilla/5.0 (Test)',
      actor_type: i === 5 ? 'platform_admin' : 'tenant_admin', actor_name: i === 5 ? 'BitSpenda support' : 'Test Admin',
      ...(i === 5 ? {} : { actor_email: 'admin@example.test' }),
      details: i === 1 ? { reason: 'step-up token missing' } : {}, created_at: iso(now - i * DAY / 3),
    })),
    payouts,
    invoices,
    payments,
    checkoutSessions,
    paymentLinks,
    banks: {
      GH: [{ code: 'GH001', name: 'Test Bank of Ghana' }, { code: 'GH002', name: 'United Bank of Africa' }, { code: 'GH003', name: 'Sample Savings Bank' }],
      NG: [{ code: '001', name: 'Test Bank Nigeria' }, { code: '002', name: 'Sample Trust Bank' }],
      KE: [],
      UG: [],
    },
    // Stablecoin balance (USDT / USDC). Served only when state.stablecoins is on; otherwise 403.
    stablecoinBalances: [
      { asset: 'USDT', available: '120.500000', reserved: '4.000000', decimals: 6, payout_enabled: !(state.payoutDisabled ?? []).includes('USDT'), deposit_payout_enabled: !(state.depositPayoutDisabled ?? []).includes('USDT') },
      { asset: 'USDC', available: '0.000000', reserved: '0.000000', decimals: 6, payout_enabled: !(state.payoutDisabled ?? []).includes('USDC'), deposit_payout_enabled: !(state.depositPayoutDisabled ?? []).includes('USDC') },
    ],
    // Every movement of the stablecoin balances, newest first (GET /tenant/wallet/stablecoin-activity).
    stablecoinActivity: [
      { id: 'act_5', type: 'payout_refund_reversal', asset: 'USDT', direction: 'out', amount: '8.123457', description: 'USDT refund of payout po_dep_expired taken back', payout_id: 'po_dep_expired', created_at: iso(now - 2 * HOUR) },
      { id: 'act_4', type: 'payout_refund_credit', asset: 'USDT', direction: 'in', amount: '8.123457', description: 'USDT credited from expired payout po_dep_expired', payout_id: 'po_dep_expired', created_at: iso(now - 5 * HOUR) },
      { id: 'act_3', type: 'withdrawal_reserve', asset: 'USDT', direction: 'out', amount: '4.000000', description: 'USDT payout paid from the balance', payout_id: 'po_bal_1', created_at: iso(now - 8 * HOUR) },
      { id: 'act_2', type: 'deposit_credit', asset: 'USDT', direction: 'in', amount: '99.500000', description: 'USDT deposit on trc20', payout_id: null, created_at: iso(now - DAY) },
      { id: 'act_1', type: 'deposit_credit', asset: 'USDT', direction: 'in', amount: '25.000000', description: 'USDT deposit on trc20', payout_id: null, created_at: iso(now - 2 * DAY) },
    ],
    depositAddresses: [{ chain: 'trc20', address: 'TMockTronAddress0000000000000000001', assets: ['USDT'], created_at: iso(now - 3 * DAY) }],
    stablecoinDeposits: [
      { id: 'dep_2', chain: 'trc20', address: 'TMockTronAddress0000000000000000001', asset: 'USDT', amount: '100.000000', fee: '0.500000', credited: '99.500000', tx_hash: 'mocktx00000000000000000000000000000000000000000000000000000002', credited_at: iso(now - DAY) },
      { id: 'dep_1', chain: 'trc20', address: 'TMockTronAddress0000000000000000001', asset: 'USDT', amount: '25.000000', fee: '0.000000', credited: '25.000000', tx_hash: 'mocktx00000000000000000000000000000000000000000000000000000001', credited_at: iso(now - 2 * DAY) },
    ],
    stablecoinWithdrawals: [
      { reference: 'wd-seed-1', asset: 'USDT', chain: 'trc20', address: 'TMockRecipient00000000000000000001', amount: '10.000000', fee: '1.000000', total: '11.000000', status: 'succeeded', tx_hash: 'mocktx00000000000000000000000000000000000000000000000000000003', created_at: iso(now - DAY), completed_at: iso(now - DAY + 60_000) },
    ],
    // Collections into the balance (Ghana mobile money). 404 when state.collections is false.
    collections: [
      { reference: 'col-seed-2', status: 'failed', country: 'GH', currency: 'GHS', amount: '80.00', phone: '+233201112223', network: 'telecel', asset: 'USDT', rate: '0.079000', gross: '6.320000', fee: '0.063200', credited: '6.256800', message: 'the customer did not approve the payment', created_at: iso(now - DAY), completed_at: iso(now - DAY + 120_000) },
      { reference: 'col-seed-1', status: 'succeeded', country: 'GH', currency: 'GHS', amount: '250.00', phone: '+233241234567', network: 'mtn', asset: 'USDT', rate: '0.079000', gross: '19.750000', fee: '0.197500', credited: '19.552500', created_at: iso(now - 2 * DAY), completed_at: iso(now - 2 * DAY + 60_000) },
    ],
    collectionPolls: {},
    tenantLimits: {
      window: '24h', source: state.limits ? 'tenant' : 'platform_default',
      limits: limitsConfig.limits,
      used: limitsConfig.used,
      remaining: {
        amount_usd: limitsConfig.limits.daily_amount_usd === null ? null : centsLeft(limitsConfig.limits.daily_amount_usd, limitsConfig.used.amount_usd),
        count: limitsConfig.limits.daily_count === null ? null : Math.max(0, limitsConfig.limits.daily_count - limitsConfig.used.count),
      },
      as_of: iso(now),
    },
    // The 422 the API answers when a payout, withdrawal or Lightning payment would go over a limit.
    limitExceeded: [422, { error: { code: 'LIMIT_EXCEEDED', message: 'daily payout limit reached: 5,000.00 USD per 24 hours, 120.50 USD left' } }],
    // The last quote asked for, so initialize knows whether it is paid by a deposit.
    lastQuote: null,
    depositPayouts: 0,
    // Same reference + same details returns the same collection; other details answer 409.
    makeCollection(body) {
      const existing = this.collections.find((c) => c.reference === body?.reference);
      if (existing) {
        const same = existing.asset === body.asset && existing.phone === body.phone && existing.network === body.network && Number(existing.amount) === Number(body.amount);
        return same ? [200, existing] : [409, { error: { code: 'CONFLICT', message: 'the reference was used for another collection' } }];
      }
      const amount = Number(body?.amount);
      if (!(amount >= 1)) return [400, { error: { code: 'VALIDATION_ERROR', message: 'the amount is below the minimum of GHS 1.00' } }];
      const gross = amount * 0.079;
      const collection = {
        reference: body.reference, status: 'pending', country: body.country, currency: body.currency, amount: amount.toFixed(2),
        phone: body.phone, network: body.network, asset: body.asset, rate: '0.079000', gross: gross.toFixed(6), fee: (gross * 0.01).toFixed(6),
        credited: (gross * 0.99).toFixed(6), created_at: iso(Date.now()),
      };
      this.collections.unshift(collection);
      return [200, collection];
    },
    // A pending collection succeeds on its second status read, so polling can be watched.
    readCollection(reference) {
      const collection = this.collections.find((c) => c.reference === reference);
      if (!collection) return null;
      if (collection.status === 'pending') {
        this.collectionPolls[reference] = (this.collectionPolls[reference] || 0) + 1;
        if (this.collectionPolls[reference] >= 2) Object.assign(collection, { status: 'succeeded', completed_at: iso(Date.now()) });
      }
      return collection;
    },
    makeDepositAddress(chain) {
      const assets = { trc20: ['USDT'], bep20: ['USDC', 'USDT'], base: ['USDC'] }[chain];
      if (!assets) return null;
      let address = this.depositAddresses.find((a) => a.chain === chain);
      if (!address) {
        address = { chain, address: `0xMock${chain}Address000000000000000000000001`, assets, created_at: iso(Date.now()) };
        this.depositAddresses.push(address);
      }
      return address;
    },
    // Same reference + same details returns the same withdrawal; other details answer 409.
    makeWithdrawal(body) {
      const existing = this.stablecoinWithdrawals.find((w) => w.reference === body?.reference);
      if (existing) {
        const same = existing.asset === body.asset && existing.chain === body.chain && existing.address === body.address && Number(existing.amount) === Number(body.amount);
        return same ? [200, existing] : [409, { error: { code: 'CONFLICT', message: 'the reference was used for another withdrawal' } }];
      }
      if (Number(body?.amount) + 1 > 120.5) return [400, { error: { code: 'VALIDATION_ERROR', message: 'the balance does not cover the amount and the fee' } }];
      const amount = Number(body.amount);
      const withdrawal = {
        reference: body.reference, asset: body.asset, chain: body.chain, address: body.address,
        amount: amount.toFixed(6), fee: '1.000000', total: (amount + 1).toFixed(6), status: 'processing', created_at: iso(Date.now()),
      };
      this.stablecoinWithdrawals.unshift(withdrawal);
      return [200, withdrawal];
    },
    makeBalancePayout(quoteId, body) {
      return {
        ...this.makeQuote({ settlement_amount: '100', country: body?.beneficiary?.country, funding: 'balance', from_asset: 'USDT' }),
        id: 'po_new', quote_id: quoteId, status: 'processing', beneficiary: body?.beneficiary,
      };
    },
    makeQuote(body) {
      const amount = Number(body?.settlement_amount || 0);
      const rate = rates[body?.country] || 12.4;
      const usd = amount / rate;
      if (body?.funding === 'deposit') {
        // The amount to send is fixed (fictional), to the coin's 6 decimals, as the API states it.
        const quote = {
          id: 'po_new', quote_id: 'qt_new', status: 'quote', from_asset: body.from_asset, to_currency: body?.to_currency || 'GHS',
          amount: '8.123457', amount_to_send: '8.123457', total_amount: '8.123457', usd_amount: usd.toFixed(2),
          settlement_amount: amount.toFixed(2), fees: '0.080430', customer_rate: '12.3100', exchange_rate: { rate: String(rate) },
          country: body?.country || 'GH', source: 'onchain', chain: String(body.chain).toLowerCase(), funding: 'deposit',
          expires_at: iso(Date.now() + 5 * 60_000), created_at: iso(Date.now()),
        };
        this.lastQuote = quote;
        return quote;
      }
      this.lastQuote = null;
      return {
        id: 'po_new', quote_id: 'qt_new', status: 'quote', from_asset: body?.funding === 'balance' ? body.from_asset : 'BTC', to_currency: body?.to_currency || 'GHS',
        amount: usd.toFixed(2), usd_amount: usd.toFixed(2), settlement_amount: amount.toFixed(2), fees: (usd * 0.01).toFixed(2),
        total_amount: (usd * 1.01).toFixed(2), country: body?.country || 'GH', exchange_rate: { rate: String(rate) },
        expires_at: iso(Date.now() + 5 * 60_000), created_at: iso(Date.now()),
      };
    },
    // Initializing a deposit-funded quote: the payout waits for the deposit at an address that
    // closes in 15 minutes. It is listed, so GET /tenant/payouts/:id answers while polling.
    makeDepositPayout(quoteId, body) {
      const quote = this.lastQuote;
      this.depositPayouts += 1;
      const tron = quote.chain === 'tron' || quote.chain === 'trc20';
      const payout = {
        ...quote,
        id: `po_dep_${this.depositPayouts}`, quote_id: quoteId, status: 'awaiting_deposit', beneficiary: body?.beneficiary,
        deposit_chain: tron ? 'tron' : 'bsc',
        deposit_address: tron ? 'TMockPayoutDeposit00000000000000009' : '0xMockPayoutDeposit000000000000000000000009',
        deposit_expires_at: iso(Date.now() + 15 * 60_000), initialized_at: iso(Date.now()), created_at: iso(Date.now()),
      };
      this.payouts.unshift(payout);
      return payout;
    },
    makeInitializedPayout(quoteId, body) {
      if (this.lastQuote?.funding === 'deposit') return this.makeDepositPayout(quoteId, body);
      return {
        ...this.makeQuote({ settlement_amount: '100', country: body?.beneficiary?.country }),
        id: 'po_new', quote_id: quoteId, status: 'awaiting_payment', beneficiary: body?.beneficiary,
        customer_invoice: 'lnbc1mockinvoice0000000000000000000000000000', customer_sats: '8400',
        expires_at: iso(Date.now() + 10 * 60_000),
      };
    },
  };
}
