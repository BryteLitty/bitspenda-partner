import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inviteEmailProblem, roleLabel } from './roles.ts';

test('roles: labels, with owner for older accounts that have none', () => {
  assert.equal(roleLabel('developer'), 'Developer');
  assert.equal(roleLabel(undefined), 'Owner');
});

test('invite emails: empty, malformed and fine', () => {
  assert.equal(inviteEmailProblem(''), 'Enter an email address');
  assert.equal(inviteEmailProblem('no-at-sign'), 'Enter a valid email address');
  assert.equal(inviteEmailProblem('a b@x.com'), 'Enter a valid email address');
  assert.equal(inviteEmailProblem(' finance@shop.com '), '');
});
