// The audit page names who acted (BitSpenda support for platform admins) and why a refused
// action was refused. Runs against the local mock API (fictional data).
import { test, expect } from '@playwright/test';
import { MOCK_API_URL } from './mock-api/fixtures.mjs';

test('audit entries show the actor and the reason a refused action was refused', async ({ page, request }) => {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
  await page.goto('/audit-logs');
  await expect(page.getByText('Test Admin').first()).toBeVisible();
  await expect(page.getByText('BitSpenda support')).toBeVisible();
  await expect(page.getByText('Refused: step-up token missing')).toBeVisible();
});
