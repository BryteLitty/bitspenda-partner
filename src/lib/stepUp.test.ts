import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isStepUpRequiredMessage, stepUpActionFor } from './stepUp.ts';

test('money and security routes need a step-up, with the method that changes something', () => {
  const protectedCalls: [string, string][] = [
    ['post', '/tenant/payouts/q_123/initialize'],
    ['post', '/tenant/payouts/q_123/pay-from-balance'],
    ['post', '/tenant/wallet/payments/invoice'],
    ['post', '/tenant/wallet/payments/ln-address'],
    ['post', '/tenant/wallet/stablecoin-withdrawals'],
    ['post', '/tenant/wallet/swaps'],
    ['put', '/tenant/checkout/settings'],
    ['put', '/tenant/checkout/lightning-address'],
    ['delete', '/tenant/checkout/lightning-address'],
    ['put', '/tenant/checkout/external-lightning-address'],
    ['delete', '/tenant/checkout/external-lightning-address'],
    ['put', '/tenant/settings/webhook'],
    ['post', '/tenant/mfa/totp/disable'],
    ['delete', '/tenant/api-keys/key_1'],
    ['post', '/tenant/webhooks/endpoints'],
    ['post', '/tenant/wallet/freeze'],
    ['patch', '/tenant/webhooks/endpoints/ep_1'],
    ['post', '/tenant/webhooks/endpoints/ep_1/secret'],
    ['delete', '/tenant/webhooks/endpoints/ep_1'],
    ['post', '/tenant/team/invites'],
    ['patch', '/tenant/team/members/m_1'],
    ['delete', '/tenant/team/members/m_1'],
  ];
  for (const [method, url] of protectedCalls) assert.ok(stepUpActionFor(method, url), `${method} ${url}`);
  assert.ok(stepUpActionFor('POST', 'http://127.0.0.1:8080/tenant/wallet/payments/invoice?x=1'));
});

test('reads, quotes, collections and the step-up call itself do not', () => {
  const open: [string, string][] = [
    ['get', '/tenant/checkout/settings'],
    ['get', '/tenant/wallet/stablecoin-withdrawals'],
    ['post', '/tenant/payouts/quotes'],
    ['post', '/tenant/wallet/swaps/quote'],
    ['get', '/tenant/wallet/swaps'],
    ['post', '/tenant/wallet/collections'],
    ['post', '/tenant/wallet/deposit-addresses'],
    ['post', '/tenant/api-keys'],
    ['post', '/tenant/mfa/step-up'],
    ['get', '/tenant/team'],
    ['delete', '/tenant/team/invites/i_1'],
    ['get', '/tenant/mfa/step-up/passkey-challenge'],
    ['post', '/tenant/payouts/q_123/initialize/extra'],
  ];
  for (const [method, url] of open) assert.equal(stepUpActionFor(method, url), null, `${method} ${url}`);
  assert.equal(stepUpActionFor(undefined, '/tenant/settings/webhook'), null);
});

test('recognises the API asking for a confirmation, but not a spent token', () => {
  assert.ok(isStepUpRequiredMessage('Confirm this action with your authenticator code or passkey: call POST /tenant/mfa/step-up and send the token in the X-Step-Up-Token header.'));
  assert.equal(isStepUpRequiredMessage('The confirmation is invalid, expired or already used. Confirm again.'), false);
  assert.equal(isStepUpRequiredMessage(undefined), false);
});
