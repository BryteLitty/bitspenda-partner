import { test } from 'node:test';
import assert from 'node:assert/strict';
import { endpointUrlProblem, eventsLabel } from './endpointRules.ts';

test('endpoint URLs must be full https URLs without credentials', () => {
  assert.equal(endpointUrlProblem(' https://api.example.com/hooks '), null);
  assert.ok(endpointUrlProblem(''));
  assert.ok(endpointUrlProblem('api.example.com/hooks'));
  assert.ok(endpointUrlProblem('http://api.example.com/hooks'));
  assert.ok(endpointUrlProblem('https://user:pass@api.example.com/hooks'));
  assert.ok(endpointUrlProblem('https://api.example.com/' + 'a'.repeat(2048)));
});

test('events label', () => {
  assert.equal(eventsLabel([]), 'All events');
  assert.equal(eventsLabel(['payout.completed']), 'payout.completed');
  assert.equal(eventsLabel(['payout.completed', 'payout.failed']), '2 events');
});
