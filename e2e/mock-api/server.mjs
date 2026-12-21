// Local-only mock of the tenant API, used by Playwright e2e tests and for local UI review.
// All data is fictional. Listens on 127.0.0.1 only.
//
//   node e2e/mock-api/server.mjs                       # port 8797, "normal" data
//   MOCK_PORT=8790 MOCK_SCENARIO=empty node e2e/mock-api/server.mjs
//
// Test hooks (not part of the real API):
//   GET  /__mock/requests        -> requests received since the last reset (method, path, body)
//   POST /__mock/reset           -> clear the request log and restore the fixture state
//   POST /__mock/state           -> merge JSON into the mutable state (e.g. {"country":"KE","scenario":"empty"})
//                                   {"stablecoins":true} enables the stablecoin balance endpoints (403 otherwise);
//                                   {"collections":false} switches collections off (404 on their routes);
//                                   {"collectionMarkets":["GH","KE","UG"]} the countries the account may collect in (Ghana
//                                   only by default; false answers the markets route with 404, as an older API;
//                                   "error" answers it with 500)
//                                   {"payoutDisabled":["USDT"]} marks those balances payout_enabled: false
//                                   {"payoutCountries":["GH","KE"]} limits GET /tenant/markets payout rows ([] for none)
//                                   {"depositPayouts":false} refuses quotes with funding "deposit" (403, not enabled)
//                                   {"depositPayoutDisabled":["USDT"]} marks those balances deposit_payout_enabled: false
//                                   {"activity":false} answers GET /tenant/wallet/stablecoin-activity with 404 (an older API)
//                                   {"limitExceeded":true} answers payouts, withdrawals and Lightning payments with 422 LIMIT_EXCEEDED
//                                   {"limits":{"limits":{...},"used":{...}}} replaces GET /tenant/limits (null = no limit)
//                                   {"seedDepositPayouts":true} lists an expired and a completed deposit-funded payout
//                                   {"onramp":true} enables GET /tenant/onramp/orders (403 otherwise) and /status
//   POST /__mock/payouts/:id     -> merge JSON into that payout without resetting anything else, e.g.
//                                   {"status":"processing"} or {"status":"expired","deposit_credit":{...}}
//
// Step-up: money and security routes need X-Step-Up-Token, issued by POST /tenant/mfa/step-up for
// the code 123456 (or any passkey assertion). One token, one request, as on the real API.
import http from 'node:http';
import { buildFixtures, MOCK_API_PORT } from './fixtures.mjs';

const PORT = Number(process.env.MOCK_PORT || MOCK_API_PORT);
const DELAY = Number(process.env.MOCK_DELAY_MS || 80);

function initialState() {
  return { scenario: process.env.MOCK_SCENARIO || 'normal', country: 'GH', checkoutOverrides: {} };
}

// Fictional on-ramp orders of the signed-in tenant, newest first.
const ONRAMP_ORDERS = [
  { id: '6f1c0f3e-0000-4000-8000-000000000001', external_ref: 'ONR-MOCK-0001', direction: 'ghs_to_sats', lightning_type: 'address', lightning_destination: 'customer@mock.invalid', phone_number: '233200000001', network: 'MTN', amount_ghs: 120, amount_usd: 9.6, amount_sats: 9600, fee_ghs: 4.8, rate_btc_usd: 100000, rate_ghs_usd: 0.08, collection_provider: 'moolre', status: 'completed', collection_status: 'completed', lightning_status: 'success', quote_expires_at: '2026-12-10T10:10:00Z', created_at: '2026-12-10T10:00:00Z', completed_at: '2026-12-10T10:02:00Z' },
  { id: '6f1c0f3e-0000-4000-8000-000000000002', external_ref: 'ONR-MOCK-0002', direction: 'ghs_to_sats', lightning_type: 'address', lightning_destination: 'other@mock.invalid', phone_number: '254700000002', network: 'M-Pesa', country: 'KE', currency: 'KES', amount_fiat: 520, fee_fiat: 20, amount_ghs: 50, amount_usd: 4, amount_sats: 4000, fee_ghs: 2, rate_btc_usd: 100000, rate_ghs_usd: 0.08, collection_provider: 'moolre', status: 'collection_failed', collection_status: 'failed', lightning_status: 'pending', quote_expires_at: '2026-12-09T09:10:00Z', created_at: '2026-12-09T09:00:00Z' },
];

let state = initialState();
let fixtures = buildFixtures(state);
let requests = [];
let stepUp = { next: 1, unused: new Set() };

const STEP_UP_CODE = '123456';
const STEP_UP_ROUTES = [
  ['POST', /^\/tenant\/payouts\/[^/]+\/(initialize|pay-from-balance)$/],
  ['POST', /^\/tenant\/wallet\/payments\/(invoice|ln-address)$/],
  ['POST', /^\/tenant\/wallet\/stablecoin-withdrawals$/],
  ['PUT', /^\/tenant\/checkout\/settings$/],
  ['PUT', /^\/tenant\/checkout\/(external-)?lightning-address$/],
  ['DELETE', /^\/tenant\/checkout\/(external-)?lightning-address$/],
  ['PUT', /^\/tenant\/settings\/webhook$/],
  ['POST', /^\/tenant\/mfa\/totp\/disable$/],
  ['DELETE', /^\/tenant\/api-keys\/[^/]+$/],
];

// Spends the request's step-up token; returns the refusal when it has none or a spent one.
function checkStepUp(method, path, token) {
  if (!STEP_UP_ROUTES.some(([m, re]) => m === method && re.test(path))) return null;
  if (!token) return [403, { error: { code: 'STEP_UP_REQUIRED', message: 'Confirm this action with your authenticator code or passkey: send X-Step-Up-Token' } }];
  if (!stepUp.unused.delete(token)) return [403, { error: { code: 'STEP_UP_INVALID', message: 'The confirmation is invalid, expired or already used. Confirm again.' } }];
  return null;
}

function send(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(body === undefined ? '' : JSON.stringify(body));
}

function paged(list, url) {
  const page = Number(url.searchParams.get('page') || 1);
  const perPage = Number(url.searchParams.get('per_page') || url.searchParams.get('limit') || 20);
  const offset = url.searchParams.has('offset') ? Number(url.searchParams.get('offset')) : (page - 1) * perPage;
  const status = url.searchParams.get('status');
  const reference = url.searchParams.get('reference');
  let filtered = status ? list.filter((x) => x.status === status) : list;
  if (reference) filtered = filtered.filter((x) => JSON.stringify(x).toLowerCase().includes(reference.toLowerCase()));
  const sorted = [...filtered].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  return {
    data: sorted.slice(offset, offset + perPage),
    total: filtered.length,
    limit: perPage,
    offset,
    pagination: { page, per_page: perPage, total_items: filtered.length, total: filtered.length, total_pages: totalPages },
  };
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      if (!raw) return resolve(undefined);
      try { resolve(JSON.parse(raw)); } catch { resolve(raw); }
    });
  });
}

function route(method, path, url, body, authorization, stepUpToken) {
  const f = fixtures;
  const refused = checkStepUp(method, path, stepUpToken);
  if (refused) return refused;
  const key = `${method} ${path}`;
  const statics = {
    'POST /tenant/auth/login': () => {
      if (body?.email === f.credentials.email && body?.password === f.credentials.password) return [200, f.tokens];
      if (body?.email === f.secondCredentials.email && body?.password === f.secondCredentials.password) return [200, f.secondTokens];
      return [401, { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } }];
    },
    'POST /tenant/auth/refresh': () => [200, body?.refresh_token === f.secondTokens.refresh_token ? f.secondTokens : f.tokens],
    'POST /tenant/auth/logout': () => [204],
    'GET /tenant/profile': () => [200, authorization === `Bearer ${f.secondTokens.access_token}` ? f.secondAdmin : f.admin],
    'GET /tenant/status': () => [200, f.tenantStatus],
    'GET /tenant/company': () => [200, f.company],
    'PUT /tenant/company': () => { Object.assign(f.company, body || {}); if (body?.country) state.country = body.country; return [200, f.company]; },
    'GET /tenant/payouts/stats': () => [200, f.payoutStats],
    'GET /tenant/wallet': () => [200, f.wallet],
    'GET /v1/rates/btc': () => [200, f.btcRate],
    'GET /tenant/kyb/status': () => [200, f.kybStatus],
    'GET /tenant/kyb/documents': () => [200, { documents: f.kybDocuments }],
    'GET /tenant/kyc/status': () => [200, f.kycStatus],
    'GET /tenant/kyc/documents': () => [200, { documents: [] }],
    'GET /tenant/banners': () => [200, { data: f.banners }],
    'GET /tenant/notifications/unread-count': () => [200, { unread_count: f.notifications.filter((n) => !n.is_read).length }],
    'GET /tenant/checkout/stats': () => [200, f.checkoutStats],
    'GET /tenant/checkout/settings': () => [200, f.checkoutSettings],
    'PUT /tenant/checkout/settings': () => { Object.assign(f.checkoutSettings, body || {}); return [200, f.checkoutSettings]; },
    'GET /tenant/checkout/lightning-address': () => [200, f.lightningAddress],
    'GET /tenant/checkout/external-lightning-address': () => [200, { external_lightning_address: '' }],
    'GET /tenant/mfa/status': () => [200, f.mfaStatus],
    'GET /tenant/markets': () => [200, { success: true, data: f.markets }],
    'GET /tenant/limits': () => [200, f.tenantLimits],
    'GET /tenant/mfa/step-up/passkey-challenge': () => [200, { options: { publicKey: { challenge: 'bW9jay1jaGFsbGVuZ2U', rpId: 'localhost', allowCredentials: [], userVerification: 'preferred' } }, session_data: 'mock-session' }],
    'POST /tenant/mfa/step-up': () => {
      if (body?.totp_code !== STEP_UP_CODE && !body?.passkey_assertion) return [400, { error: { code: 'VALIDATION_ERROR', message: 'Invalid TOTP code' } }];
      const token = `stepup_${stepUp.next++}`;
      stepUp.unused.add(token);
      return [200, { step_up_token: token, expires_in: 300, header: 'X-Step-Up-Token' }];
    },
    'GET /tenant/api-keys/mfa-status': () => [200, { mfa_enabled: true, ...f.mfaStatus }],
    'GET /tenant/api-keys': () => [200, { keys: f.apiKeys }],
    'GET /tenant/passkeys': () => [200, { passkeys: [] }],
    'GET /tenant/sessions': () => [200, { sessions: f.sessions }],
    'GET /tenant/settings/webhook': () => [200, f.tenantStatus],
    'GET /v1/banks/resolve': () => [200, { success: true, account_name: 'TEST ACCOUNT HOLDER' }],
    'GET /v1/banks/gh/resolve': () => [200, { success: true, account_name: 'TEST ACCOUNT HOLDER' }],
    'GET /v1/momo/resolve': () => [200, { success: true, account_name: 'TEST MOMO HOLDER' }],
  };
  if (statics[key]) return statics[key]();

  const lists = {
    '/tenant/payouts': f.payouts,
    '/tenant/wallet/invoices': f.invoices,
    '/tenant/wallet/payments': f.payments,
    '/tenant/checkout/sessions': f.checkoutSessions,
    '/tenant/checkout/links': f.paymentLinks,
    '/tenant/audit-logs': f.auditLogs,
    '/tenant/notifications': f.notifications,
  };
  if (method === 'GET' && lists[path]) return [200, paged(lists[path], url)];

  const banks = path.match(/^\/v1\/banks\/([a-z]{2})$/);
  if (method === 'GET' && banks) return [200, { data: f.banks[banks[1].toUpperCase()] || [] }];

  const payout = path.match(/^\/tenant\/payouts\/([^/]+)$/);
  if (method === 'GET' && payout) {
    const p = f.payouts.find((x) => x.id === payout[1]);
    return p ? [200, p] : [404, { error: { code: 'NOT_FOUND', message: 'Payout not found' } }];
  }
  if (method === 'POST' && path === '/tenant/payouts/quotes') {
    if (body?.funding === 'deposit') {
      if (!state.stablecoins) return [403, { error: { code: 'FORBIDDEN', message: 'stablecoin wallets are not enabled' } }];
      if (state.depositPayouts === false) return [403, { error: { code: 'FORBIDDEN', message: `payouts funded by a ${body.from_asset} deposit are not enabled for this account` } }];
      if (!['TRON', 'TRC20', 'BSC', 'BEP20'].includes(String(body.chain).toUpperCase())) return [400, { error: { code: 'VALIDATION_ERROR', message: 'a quote funded by a deposit needs chain TRON (TRC20) or BSC (BEP20)' } }];
    }
    return [201, f.makeQuote(body)];
  }
  // Every route that spends against the account's daily limits.
  const limited = /^\/tenant\/(payouts\/[^/]+\/(initialize|pay-from-balance)|wallet\/stablecoin-withdrawals|wallet\/payments\/(invoice|ln-address))$/;
  if (method === 'POST' && state.limitExceeded && limited.test(path)) return f.limitExceeded;
  const init = path.match(/^\/tenant\/payouts\/([^/]+)\/initialize$/);
  if (method === 'POST' && init) return [200, f.makeInitializedPayout(init[1], body)];

  // Stablecoin balance: off (403) unless the test turns it on, as on the real API.
  const stablecoinPath = /^\/tenant\/wallet\/(stablecoin-balances|deposit-addresses|deposits|stablecoin-activity|stablecoin-withdrawals)(\/|$)/.test(path);
  const payFromBalance = path.match(/^\/tenant\/payouts\/([^/]+)\/pay-from-balance$/);
  if ((stablecoinPath || payFromBalance) && !state.stablecoins) {
    return [403, { error: { code: 'FORBIDDEN', message: 'stablecoin wallets are not enabled' } }];
  }
  if (method === 'GET' && path === '/tenant/wallet/stablecoin-balances') return [200, { balances: f.stablecoinBalances }];
  if (method === 'GET' && path === '/tenant/wallet/deposit-addresses') return [200, { addresses: f.depositAddresses, networks: ['trc20', 'bep20', 'base'] }];
  if (method === 'POST' && path === '/tenant/wallet/deposit-addresses') {
    const address = f.makeDepositAddress(body?.chain);
    return address ? [200, address] : [400, { error: { code: 'VALIDATION_ERROR', message: 'chain must be one of: trc20, bep20, base' } }];
  }
  if (method === 'GET' && path === '/tenant/wallet/deposits') return [200, { deposits: f.stablecoinDeposits }];
  if (method === 'GET' && path === '/tenant/wallet/stablecoin-activity') {
    if (state.activity === false) return [404, { error: { code: 'NOT_FOUND', message: 'not found' } }];
    return [200, { activity: f.stablecoinActivity }];
  }
  if (method === 'GET' && path === '/tenant/wallet/stablecoin-withdrawals') return [200, { withdrawals: f.stablecoinWithdrawals }];
  if (method === 'POST' && path === '/tenant/wallet/stablecoin-withdrawals') return f.makeWithdrawal(body);
  const withdrawal = path.match(/^\/tenant\/wallet\/stablecoin-withdrawals\/([^/]+)$/);
  if (method === 'GET' && withdrawal) {
    const w = f.stablecoinWithdrawals.find((x) => x.reference === decodeURIComponent(withdrawal[1]));
    return w ? [200, w] : [404, { error: { code: 'NOT_FOUND', message: 'withdrawal not found' } }];
  }
  if (method === 'POST' && payFromBalance) return [200, f.makeBalancePayout(payFromBalance[1], body)];

  if (method === 'GET' && path === '/tenant/wallet/collection-markets') {
    if (!state.stablecoins) return [403, { error: { code: 'FORBIDDEN', message: 'stablecoin wallets are not enabled' } }];
    if (state.collections === false || state.collectionMarkets === false) return [404, { error: { code: 'NOT_FOUND', message: 'not found' } }];
    if (state.collectionMarkets === 'error') return [500, { error: { code: 'INTERNAL', message: 'markets are unavailable' } }];
    const all = {
      GH: { country: 'GH', currency: 'GHS', networks: ['mtn', 'telecel', 'airteltigo'] },
      KE: { country: 'KE', currency: 'KES', networks: ['mpesa'], min: '100', max: '145000' },
      UG: { country: 'UG', currency: 'UGX', networks: ['mtn', 'airtel'], min: '5000', max: '4000000' },
    };
    return [200, { markets: (state.collectionMarkets ?? ['GH']).map((c) => all[c]).filter(Boolean) }];
  }

  // Collections into the balance: 403 with stablecoins off, 404 when collections are switched off.
  const collection = path.match(/^\/tenant\/wallet\/collections(?:\/([^/]+))?$/);
  if (collection) {
    if (!state.stablecoins) return [403, { error: { code: 'FORBIDDEN', message: 'stablecoin wallets are not enabled' } }];
    if (state.collections === false) return [404, { error: { code: 'NOT_FOUND', message: 'not found' } }];
    if (method === 'POST' && !collection[1]) return f.makeCollection(body);
    if (method === 'GET' && !collection[1]) return [200, { collections: f.collections }];
    if (method === 'GET') {
      const c = f.readCollection(decodeURIComponent(collection[1]));
      return c ? [200, c] : [404, { error: { code: 'NOT_FOUND', message: 'collection not found' } }];
    }
  }

  // On-ramp orders: off (403) unless the test turns them on, as on the real API.
  if (method === 'GET' && path === '/tenant/onramp/status') return [200, { enabled: !!state.onramp }];
  const onrampOrder = path.match(/^\/tenant\/onramp\/orders(?:\/([^/]+))?$/);
  if (onrampOrder && method === 'GET') {
    if (!state.onramp) return [403, { error: { code: 'FORBIDDEN', message: 'on-ramp is not enabled' } }];
    if (onrampOrder[1]) {
      const o = ONRAMP_ORDERS.find((x) => x.id === decodeURIComponent(onrampOrder[1]));
      return o ? [200, o] : [404, { error: { code: 'NOT_FOUND', message: 'order not found' } }];
    }
    const status = url.searchParams.get('status');
    const limit = Number(url.searchParams.get('limit') || 20);
    const offset = Number(url.searchParams.get('offset') || 0);
    const matched = ONRAMP_ORDERS.filter((o) => !status || o.status === status);
    return [200, { orders: matched.slice(offset, offset + limit), total: matched.length, limit, offset }];
  }

  const read = path.match(/^\/tenant\/notifications\/([^/]+)\/read$/);
  if (method === 'POST' && read) {
    const n = f.notifications.find((x) => x.id === read[1]);
    if (n) n.is_read = true;
    return [204];
  }

  if (method === 'GET') return [404, { error: { code: 'NOT_FOUND', message: `No mock for ${path}` } }];
  return [200, { message: 'ok' }];
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const origin = req.headers.origin || '';
  if (/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Passkey-Assertion, X-TOTP-Code, X-Step-Up-Token');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  if (req.method === 'OPTIONS') return send(res, 204);

  const body = await readBody(req);

  if (url.pathname === '/__mock/requests') return send(res, 200, requests);
  if (url.pathname === '/__mock/reset') {
    state = initialState(); fixtures = buildFixtures(state); requests = []; stepUp = { next: 1, unused: new Set() };
    return send(res, 200, { ok: true });
  }
  const mockPayout = url.pathname.match(/^\/__mock\/payouts\/([^/]+)$/);
  if (mockPayout && req.method === 'POST') {
    const p = fixtures.payouts.find((x) => x.id === mockPayout[1]);
    if (!p) return send(res, 404, { error: `no payout ${mockPayout[1]}` });
    Object.assign(p, body || {});
    return send(res, 200, p);
  }
  if (url.pathname === '/__mock/state') {
    state = { ...state, ...(body || {}) }; fixtures = buildFixtures(state);
    return send(res, 200, state);
  }

  const stepUpToken = req.headers['x-step-up-token'];
  requests.push({ method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams), body, ...(stepUpToken ? { stepUpToken } : {}) });

  const isAuth = url.pathname.startsWith('/tenant/auth/');
  if (!isAuth && url.pathname.startsWith('/tenant/') && !req.headers.authorization) {
    return send(res, 401, { error: { code: 'UNAUTHORIZED', message: 'Missing token' } });
  }
  if (state.scenario === 'error' && !isAuth) {
    return setTimeout(() => send(res, 500, { error: { code: 'INTERNAL', message: 'Mock server error' } }), DELAY);
  }
  const [code, payload] = route(req.method, url.pathname, url, body, req.headers.authorization, stepUpToken);
  setTimeout(() => send(res, code, payload), DELAY);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`mock api (${state.scenario}) listening on http://127.0.0.1:${PORT}`);
});
