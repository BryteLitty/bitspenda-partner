import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { MOCK_API_URL, MOCK_CREDENTIALS, MOCK_SECOND_CREDENTIALS } from './mock-api/fixtures.mjs';

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK_API_URL}/__mock/reset`);
});

async function seedTokens(page: Page, accessToken: string, refreshToken: string) {
  await page.goto('/login');
  await page.evaluate(
    ([a, r]) => {
      localStorage.setItem('tenant_access_token', a);
      localStorage.setItem('tenant_refresh_token', r);
    },
    [accessToken, refreshToken] as const,
  );
}

const storedRefreshToken = (page: Page) => page.evaluate(() => localStorage.getItem('tenant_refresh_token'));

async function openDashboard(page: Page) {
  await page.goto('/dashboard');
  await expect(page.getByRole('region', { name: 'Key figures' }).getByText(/^\$\d/).first()).toBeVisible();
}

async function openTransactions(page: Page) {
  const loaded = page
    .waitForResponse((r) => new URL(r.url()).pathname === '/tenant/payouts' && r.status() === 200, { timeout: 10_000 })
    .then(
      () => 'payouts loaded',
      () => 'no successful /tenant/payouts response',
    );
  await page.getByRole('link', { name: 'Transactions', exact: true }).click();
  expect(await loaded).toBe('payouts loaded');
  await expect(page).toHaveURL(/\/payouts$/);
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: /^Account menu/ }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
}

// Run twice: with the storage listener (tab B learns the new pair as soon as tab A writes it)
// and without storage events reaching tab B (as for a frozen background tab), where tab B
// hits the 401 with stale tokens and refreshAccessToken itself must adopt the stored pair.
for (const storageEvents of ['delivered', 'blocked'] as const) {
  test(`a tab with a stale token adopts the pair another tab rotated instead of signing both out (storage events ${storageEvents})`, async ({ context }) => {
    await rotationScenario(context, storageEvents === 'blocked');
  });
}

async function rotationScenario(context: BrowserContext, blockStorageEventsInTabB: boolean) {
  let accessOneExpired = false;
  let rotated = false;
  const refreshCalls: string[] = [];
  await context.route('**/tenant/**', async (route) => {
    const req = route.request();
    if (req.url().endsWith('/tenant/auth/refresh')) {
      const sent = req.postDataJSON()?.refresh_token as string;
      refreshCalls.push(sent);
      // Refresh tokens rotate: refresh-1 works once, then the server rejects it.
      if (sent === 'refresh-1' && !rotated) {
        rotated = true;
        await new Promise((r) => setTimeout(r, 200));
        return route.fulfill({ json: { access_token: 'access-2', refresh_token: 'refresh-2' } });
      }
      return route.fulfill({ status: 401, json: { error: { message: 'Refresh token revoked' } } });
    }
    if (accessOneExpired && req.headers().authorization === 'Bearer access-1') {
      return route.fulfill({ status: 401, json: { error: { message: 'Token expired' } } });
    }
    return route.fallback();
  });

  const tabA = await context.newPage();
  await seedTokens(tabA, 'access-1', 'refresh-1');
  const tabB = await context.newPage();
  if (blockStorageEventsInTabB) {
    await tabB.addInitScript(() => {
      const add = window.addEventListener.bind(window);
      window.addEventListener = ((type: string, ...rest: unknown[]) => {
        if (type === 'storage') return;
        return (add as (...a: unknown[]) => void)(type, ...rest);
      }) as typeof window.addEventListener;
    });
  }
  await openDashboard(tabB);
  await openDashboard(tabA);

  // access-1 expires. Tab A notices first and rotates the refresh token.
  accessOneExpired = true;
  await openTransactions(tabA);
  expect(await storedRefreshToken(tabA)).toBe('refresh-2');

  // Tab B still loaded its session as access-1/refresh-1; it must not spend refresh-1.
  await openTransactions(tabB);
  expect(refreshCalls).toEqual(['refresh-1']);
  expect(await storedRefreshToken(tabB)).toBe('refresh-2');

  // Both tabs are still signed in.
  await tabA.reload();
  await expect(tabA).toHaveURL(/\/payouts$/);
  await expect(tabB).toHaveURL(/\/payouts$/);
}

test('signing out in one tab signs out the other tab', async ({ context }) => {
  const tabA = await context.newPage();
  const tabB = await context.newPage();
  await openDashboard(tabA);
  await openDashboard(tabB);

  await signOut(tabA);
  await expect(tabA).toHaveURL(/\/login$/);
  await expect(tabB).toHaveURL(/\/login$/);
  await expect(tabB.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
});

test('a refresh that finishes after sign-out does not revive the session', async ({ page }) => {
  let releaseRefresh!: () => void;
  const refreshGate = new Promise<void>((r) => (releaseRefresh = r));
  const logoutBodies: string[] = [];
  await page.route('**/tenant/**', async (route) => {
    const req = route.request();
    if (req.url().endsWith('/tenant/auth/logout')) logoutBodies.push(req.postDataJSON()?.refresh_token);
    if (req.url().endsWith('/tenant/auth/refresh')) {
      await refreshGate;
      return route.fulfill({ json: { access_token: 'access-2', refresh_token: 'refresh-2' } });
    }
    if (req.headers().authorization === 'Bearer expired-access') {
      return route.fulfill({ status: 401, json: { error: { message: 'Token expired' } } });
    }
    return route.fallback();
  });

  await seedTokens(page, 'expired-access', 'refresh-1');
  const refreshStarted = page.waitForRequest((r) => r.url().endsWith('/tenant/auth/refresh'));
  await page.goto('/dashboard');
  await refreshStarted;

  // Sign out while the refresh is still waiting on the server.
  await signOut(page);
  await expect(page).toHaveURL(/\/login$/);

  const refreshDone = page.waitForResponse((r) => r.url().endsWith('/tenant/auth/refresh'));
  releaseRefresh();
  await refreshDone;
  // Give the app time to act on the late response (it would write tokens and redirect).
  await page.waitForTimeout(750);

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  expect(await storedRefreshToken(page)).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('tenant_access_token'))).toBeNull();
  // The pair the server issued after the sign-out is revoked, not just dropped.
  await expect.poll(() => logoutBodies).toContain('refresh-2');
});

// ---- Review follow-ups -------------------------------------------------------------------

// A fictional send draft, as the Send page keeps it in sessionStorage.
const DRAFT = JSON.stringify({
  step: 'confirm', countryCode: 'GH', amount: '100', accountNumber: '0240000000', accountName: 'Test Recipient',
  bankCode: '', network: 'MTN', quote: null, result: null,
});
const storedDraft = (page: Page) => page.evaluate(() => sessionStorage.getItem('payout_draft'));
const keyFigure = (page: Page) => page.getByRole('region', { name: 'Key figures' }).getByText(/^\$\d/).first();

async function signInAs(page: Page, credentials: { email: string; password: string }) {
  await page.getByPlaceholder('you@company.com').fill(credentials.email);
  await page.locator('input[type="password"]').fill(credentials.password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

/**
 * Storage events in this page are 'held' (queued until window.__flushStorageEvents(), as for a
 * background tab whose events run late) or 'blocked' (never delivered, as for a frozen tab).
 */
async function controlStorageEvents(page: Page, mode: 'held' | 'blocked') {
  await page.addInitScript((m) => {
    const queued: StorageEvent[] = [];
    const listeners: EventListener[] = [];
    const add = window.addEventListener.bind(window);
    window.addEventListener = ((type: string, fn: EventListener, ...rest: unknown[]) => {
      if (type === 'storage') {
        listeners.push(fn);
        return;
      }
      return (add as (...a: unknown[]) => void)(type, fn, ...rest);
    }) as typeof window.addEventListener;
    if (m === 'held') add('storage', (e) => queued.push(e));
    (window as unknown as { __flushStorageEvents: () => void }).__flushStorageEvents = () => {
      for (const e of queued.splice(0)) for (const fn of listeners) fn(e);
    };
  }, mode);
}

const accountMenu = (page: Page) => page.getByRole('button', { name: /^Account menu/ });

for (const storageEvents of ['delivered', 'held', 'blocked'] as const) {
  test(`a different admin signing in elsewhere signs this tab out, leaving no stale profile or draft (storage events ${storageEvents})`, async ({ context }) => {
    // Signing out revokes the first admin's tokens on the server.
    let firstSessionRevoked = false;
    await context.route('**/tenant/**', async (route) => {
      const req = route.request();
      if (firstSessionRevoked) {
        if (req.url().endsWith('/tenant/auth/refresh') && req.postDataJSON()?.refresh_token === 'mock-refresh-token') {
          return route.fulfill({ status: 401, json: { error: { message: 'Refresh token revoked' } } });
        }
        if (req.headers().authorization === 'Bearer mock-access-token') {
          return route.fulfill({ status: 401, json: { error: { message: 'Token revoked' } } });
        }
      }
      return route.fallback();
    });

    const tabA = await context.newPage();
    const tabB = await context.newPage();
    if (storageEvents !== 'delivered') await controlStorageEvents(tabB, storageEvents);
    await openDashboard(tabB);
    await expect(accountMenu(tabB)).toHaveAccessibleName(/Ada Tester/);
    await tabB.evaluate((d) => sessionStorage.setItem('payout_draft', d), DRAFT);
    await openDashboard(tabA);

    // Tab A: the first admin signs out, then the second admin signs in.
    await signOut(tabA);
    await expect(tabA).toHaveURL(/\/login$/);
    firstSessionRevoked = true;
    await signInAs(tabA, MOCK_SECOND_CREDENTIALS);
    await expect(accountMenu(tabA)).toHaveAccessibleName(/Grace Example/);

    // Tab B learns about it late (held events) or only from its next request (blocked).
    await expect.poll(() => storedRefreshToken(tabB)).toBe('mock-refresh-token-2');
    if (storageEvents === 'held') await tabB.evaluate(() => (window as unknown as { __flushStorageEvents: () => void }).__flushStorageEvents());
    if (storageEvents === 'blocked') await tabB.getByRole('link', { name: 'Transactions', exact: true }).click();

    await expect(tabB).toHaveURL(/\/login$/);
    await expect(tabB.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
    await expect(tabB.getByText('Ada Tester')).toHaveCount(0);
    expect(await storedDraft(tabB)).toBeNull();
    // Tab B left the second admin's session alone.
    expect(await storedRefreshToken(tabB)).toBe('mock-refresh-token-2');
    await tabA.reload();
    await expect(tabA).toHaveURL(/\/dashboard$/);
    await expect(accountMenu(tabA)).toHaveAccessibleName(/Grace Example/);
  });
}

test('signing out in another tab clears this tab’s send draft', async ({ context }) => {
  const tabA = await context.newPage();
  const tabB = await context.newPage();
  await openDashboard(tabA);
  await openDashboard(tabB);
  await tabB.evaluate((d) => sessionStorage.setItem('payout_draft', d), DRAFT);

  await signOut(tabA);
  await expect(tabB).toHaveURL(/\/login$/);
  expect(await storedDraft(tabB)).toBeNull();
});

test('a 401 that lands after a refresh finished is retried with the current token, without refreshing again', async ({ page }) => {
  const refreshCalls: string[] = [];
  const walletRetries: string[] = [];
  await page.route('**/tenant/**', async (route) => {
    const req = route.request();
    const auth = req.headers().authorization;
    const path = new URL(req.url()).pathname;
    if (path === '/tenant/auth/refresh') {
      const sent = req.postDataJSON()?.refresh_token as string;
      refreshCalls.push(sent);
      const n = sent === 'refresh-1' ? 2 : 3;
      return route.fulfill({ json: { access_token: `access-${n}`, refresh_token: `refresh-${n}` } });
    }
    if (auth === 'Bearer access-1') {
      // The wallet call is slow: its 401 arrives after the refresh for the other calls is done.
      if (path === '/tenant/wallet') await new Promise((r) => setTimeout(r, 1_500));
      return route.fulfill({ status: 401, json: { error: { message: 'Token expired' } } });
    }
    if (path === '/tenant/wallet') walletRetries.push(auth ?? '');
    return route.fallback();
  });

  await seedTokens(page, 'access-1', 'refresh-1');
  const walletRetried = page.waitForRequest((r) => new URL(r.url()).pathname === '/tenant/wallet' && r.headers().authorization !== 'Bearer access-1');
  await page.goto('/dashboard');
  await walletRetried;
  await expect(keyFigure(page)).toBeVisible();
  expect(refreshCalls).toEqual(['refresh-1']);
  expect(walletRetries.length).toBeGreaterThan(0);
  expect(walletRetries.every((a) => a === 'Bearer access-2')).toBe(true);
  expect(await storedRefreshToken(page)).toBe('refresh-2');
});

test('a rejected refresh adopts the pair another tab stored meanwhile instead of signing out', async ({ context }) => {
  let releaseRefresh!: () => void;
  const refreshGate = new Promise<void>((r) => (releaseRefresh = r));
  const refreshCalls: string[] = [];
  await context.route('**/tenant/**', async (route) => {
    const req = route.request();
    if (req.url().endsWith('/tenant/auth/refresh')) {
      refreshCalls.push(req.postDataJSON()?.refresh_token);
      await refreshGate;
      // Tab A spent refresh-1 first; the server rejects it now.
      return route.fulfill({ status: 401, json: { error: { message: 'Refresh token revoked' } } });
    }
    if (req.headers().authorization === 'Bearer access-1') {
      return route.fulfill({ status: 401, json: { error: { message: 'Token expired' } } });
    }
    return route.fallback();
  });

  const tabA = await context.newPage();
  await seedTokens(tabA, 'access-1', 'refresh-1');
  const tabB = await context.newPage();
  await controlStorageEvents(tabB, 'blocked'); // only refreshAccessToken can learn of the new pair
  const refreshStarted = tabB.waitForRequest((r) => r.url().endsWith('/tenant/auth/refresh'));
  await tabB.goto('/dashboard');
  await refreshStarted;

  // Meanwhile tab A finished its own rotation of the same session.
  await tabA.evaluate(() => {
    localStorage.setItem('tenant_access_token', 'access-2');
    localStorage.setItem('tenant_refresh_token', 'refresh-2');
  });
  // Storage reaches other tabs asynchronously; release once tab B can see the new pair.
  await expect.poll(() => storedRefreshToken(tabB)).toBe('refresh-2');
  releaseRefresh();

  await expect(keyFigure(tabB)).toBeVisible();
  await expect(tabB).toHaveURL(/\/dashboard$/);
  expect(refreshCalls).toEqual(['refresh-1']);
  expect(await storedRefreshToken(tabB)).toBe('refresh-2');
});

for (const storageEvents of ['delivered', 'blocked'] as const) {
  test(`signing out in another tab while this tab’s refresh is pending keeps everyone signed out (storage events ${storageEvents})`, async ({ context }) => {
    let releaseRefresh!: () => void;
    const refreshGate = new Promise<void>((r) => (releaseRefresh = r));
    const logoutBodies: string[] = [];
    await context.route('**/tenant/**', async (route) => {
      const req = route.request();
      if (req.url().endsWith('/tenant/auth/logout')) logoutBodies.push(req.postDataJSON()?.refresh_token);
      if (req.url().endsWith('/tenant/auth/refresh')) {
        await refreshGate;
        return route.fulfill({ json: { access_token: 'access-2', refresh_token: 'refresh-2' } });
      }
      if (req.headers().authorization === 'Bearer expired-access') {
        return route.fulfill({ status: 401, json: { error: { message: 'Token expired' } } });
      }
      return route.fallback();
    });

    const tabA = await context.newPage();
    await seedTokens(tabA, 'expired-access', 'refresh-1');
    const tabB = await context.newPage();
    if (storageEvents === 'blocked') await controlStorageEvents(tabB, 'blocked');
    const refreshStarted = tabB.waitForRequest((r) => r.url().endsWith('/tenant/auth/refresh'));
    await tabB.goto('/dashboard');
    await refreshStarted;

    // Tab A signs out (the storage side of authStore.logout()).
    await tabA.evaluate(() => {
      localStorage.removeItem('tenant_access_token');
      localStorage.removeItem('tenant_refresh_token');
      localStorage.removeItem('tenant_session_id');
    });
    // Storage reaches other tabs asynchronously; release once tab B can see the sign-out.
    await expect.poll(() => storedRefreshToken(tabB)).toBeNull();
    const refreshDone = tabB.waitForResponse((r) => r.url().endsWith('/tenant/auth/refresh'));
    releaseRefresh();
    await refreshDone;

    await expect(tabB).toHaveURL(/\/login$/);
    await tabB.waitForTimeout(500);
    expect(await storedRefreshToken(tabB)).toBeNull();
    expect(await tabB.evaluate(() => localStorage.getItem('tenant_access_token'))).toBeNull();
    // The pair the server issued after the sign-out is revoked.
    await expect.poll(() => logoutBodies).toContain('refresh-2');
  });
}

test('a new session does not wait on a refresh left over from the previous session', async ({ page }) => {
  let releaseOldRefresh!: () => void;
  const oldRefreshGate = new Promise<void>((r) => (releaseOldRefresh = r));
  let newSessionExpired = false;
  await page.route('**/tenant/**', async (route) => {
    const req = route.request();
    if (req.url().endsWith('/tenant/auth/refresh')) {
      if (req.postDataJSON()?.refresh_token === 'refresh-1') {
        await oldRefreshGate;
        return route.fulfill({ json: { access_token: 'access-2', refresh_token: 'refresh-2' } });
      }
      return route.fulfill({ json: { access_token: 'access-3', refresh_token: 'refresh-3' } });
    }
    const auth = req.headers().authorization;
    if (auth === 'Bearer expired-access' || (newSessionExpired && auth === 'Bearer mock-access-token')) {
      return route.fulfill({ status: 401, json: { error: { message: 'Token expired' } } });
    }
    return route.fallback();
  });

  try {
    await seedTokens(page, 'expired-access', 'refresh-1');
    const oldRefreshStarted = page.waitForRequest((r) => r.url().endsWith('/tenant/auth/refresh'));
    await page.goto('/dashboard');
    await oldRefreshStarted;

    // Sign out and back in while the old refresh is still pending.
    await signOut(page);
    await expect(page).toHaveURL(/\/login$/);
    await signInAs(page, MOCK_CREDENTIALS);

    // The new session's access token expires: it must refresh with its own token right away.
    newSessionExpired = true;
    const newRefresh = page.waitForRequest(
      (r) => r.url().endsWith('/tenant/auth/refresh') && r.postDataJSON()?.refresh_token === 'mock-refresh-token',
      { timeout: 5_000 },
    );
    await openTransactions(page);
    await newRefresh;
    expect(await storedRefreshToken(page)).toBe('refresh-3');
  } finally {
    releaseOldRefresh();
  }
});

test('a refresh from the previous session that lands after signing in again does not overwrite the new session', async ({ page }) => {
  let releaseOldRefresh!: () => void;
  const oldRefreshGate = new Promise<void>((r) => (releaseOldRefresh = r));
  const logoutBodies: string[] = [];
  await page.route('**/tenant/**', async (route) => {
    const req = route.request();
    if (req.url().endsWith('/tenant/auth/logout')) logoutBodies.push(req.postDataJSON()?.refresh_token);
    if (req.url().endsWith('/tenant/auth/refresh')) {
      await oldRefreshGate;
      return route.fulfill({ json: { access_token: 'access-2', refresh_token: 'refresh-2' } });
    }
    if (req.headers().authorization === 'Bearer expired-access') {
      return route.fulfill({ status: 401, json: { error: { message: 'Token expired' } } });
    }
    return route.fallback();
  });

  await seedTokens(page, 'expired-access', 'refresh-1');
  const oldRefreshStarted = page.waitForRequest((r) => r.url().endsWith('/tenant/auth/refresh'));
  await page.goto('/dashboard');
  await oldRefreshStarted;
  await signOut(page);
  await expect(page).toHaveURL(/\/login$/);
  await signInAs(page, MOCK_CREDENTIALS);
  await expect(keyFigure(page)).toBeVisible();

  const oldRefreshDone = page.waitForResponse((r) => r.url().endsWith('/tenant/auth/refresh'));
  releaseOldRefresh();
  await oldRefreshDone;
  await page.waitForTimeout(500);

  await expect(page).toHaveURL(/\/dashboard$/);
  expect(await storedRefreshToken(page)).toBe('mock-refresh-token');
  expect(await page.evaluate(() => localStorage.getItem('tenant_access_token'))).toBe('mock-access-token');
  await expect.poll(() => logoutBodies).toContain('refresh-2');
});

// ---- Second review: races on the cross-process storage view -------------------------------

/**
 * Lets a test hold this page's view of localStorage still (window.__freezeStorageView()), as
 * when another tab's write hasn't reached this tab yet. The page's own writes still go to real
 * storage. window.__thawStorageView() ends it; window.__realStorage(key) reads past it.
 */
async function controlStorageView(page: Page) {
  await page.addInitScript(() => {
    const realGet = Storage.prototype.getItem;
    const realSet = Storage.prototype.setItem;
    const realRemove = Storage.prototype.removeItem;
    let frozen: Map<string, string | null> | null = null;
    Storage.prototype.getItem = function (key: string) {
      if (frozen && this === window.localStorage) return frozen.has(key) ? frozen.get(key)! : realGet.call(this, key);
      return realGet.call(this, key);
    };
    Storage.prototype.setItem = function (key: string, value: string) {
      if (frozen && this === window.localStorage) frozen.set(key, value);
      return realSet.call(this, key, value);
    };
    Storage.prototype.removeItem = function (key: string) {
      if (frozen && this === window.localStorage) frozen.set(key, null);
      return realRemove.call(this, key);
    };
    const w = window as unknown as Record<string, unknown>;
    w.__freezeStorageView = () => {
      frozen = new Map();
      for (const k of ['tenant_access_token', 'tenant_refresh_token', 'tenant_session_id']) frozen.set(k, realGet.call(localStorage, k));
    };
    w.__thawStorageView = () => {
      frozen = null;
    };
    w.__realStorage = (key: string) => realGet.call(localStorage, key);
  });
}
const callPage = (page: Page, fn: '__freezeStorageView' | '__thawStorageView' | '__flushStorageEvents') =>
  page.evaluate((name) => (window as unknown as Record<string, () => void>)[name](), fn);
const realStoredRefreshToken = (page: Page) =>
  page.evaluate(() => (window as unknown as { __realStorage: (k: string) => string | null }).__realStorage('tenant_refresh_token'));

test('a refresh write that lands after another tab signed out is undone everywhere and revoked', async ({ context }) => {
  let releaseRefresh!: () => void;
  const refreshGate = new Promise<void>((r) => (releaseRefresh = r));
  const logoutBodies: string[] = [];
  await context.route('**/tenant/**', async (route) => {
    const req = route.request();
    if (req.url().endsWith('/tenant/auth/logout')) logoutBodies.push(req.postDataJSON()?.refresh_token);
    if (req.url().endsWith('/tenant/auth/refresh')) {
      await refreshGate;
      return route.fulfill({ json: { access_token: 'access-2', refresh_token: 'refresh-2' } });
    }
    if (req.headers().authorization === 'Bearer expired-access') {
      return route.fulfill({ status: 401, json: { error: { message: 'Token expired' } } });
    }
    return route.fallback();
  });

  const tabA = await context.newPage();
  await seedTokens(tabA, 'expired-access', 'refresh-1');
  const tabB = await context.newPage();
  await controlStorageEvents(tabB, 'held');
  await controlStorageView(tabB);
  const refreshStarted = tabB.waitForRequest((r) => r.url().endsWith('/tenant/auth/refresh'));
  await tabB.goto('/dashboard');
  await refreshStarted;

  // Tab A signs out, but tab B's view of storage hasn't caught up when its refresh lands.
  await callPage(tabB, '__freezeStorageView');
  await tabA.evaluate(() => {
    localStorage.removeItem('tenant_access_token');
    localStorage.removeItem('tenant_refresh_token');
    localStorage.removeItem('tenant_session_id');
  });
  await expect.poll(() => realStoredRefreshToken(tabB)).toBeNull();
  const refreshDone = tabB.waitForResponse((r) => r.url().endsWith('/tenant/auth/refresh'));
  releaseRefresh();
  await refreshDone;
  // Tab B wrote its new pair over the sign-out: the session is revived in storage.
  await expect.poll(() => storedRefreshToken(tabA)).toBe('refresh-2');

  // Then tab A's sign-out reaches tab B.
  await callPage(tabB, '__thawStorageView');
  await callPage(tabB, '__flushStorageEvents');
  await expect(tabB).toHaveURL(/\/login$/);
  await expect.poll(() => storedRefreshToken(tabA)).toBeNull();
  expect(await tabA.evaluate(() => localStorage.getItem('tenant_access_token'))).toBeNull();
  await expect.poll(() => logoutBodies).toContain('refresh-2');
});

test('a refresh rejected because another tab just rotated waits for that tab’s pair instead of signing everyone out', async ({ context }) => {
  let releaseRefresh!: () => void;
  const refreshGate = new Promise<void>((r) => (releaseRefresh = r));
  await context.route('**/tenant/**', async (route) => {
    const req = route.request();
    if (req.url().endsWith('/tenant/auth/refresh')) {
      await refreshGate;
      return route.fulfill({ status: 401, json: { error: { message: 'Refresh token already used' } } });
    }
    if (req.headers().authorization === 'Bearer access-1') {
      return route.fulfill({ status: 401, json: { error: { message: 'Token expired' } } });
    }
    return route.fallback();
  });

  const tabA = await context.newPage();
  await seedTokens(tabA, 'access-1', 'refresh-1');
  const tabB = await context.newPage();
  await controlStorageEvents(tabB, 'blocked');
  await controlStorageView(tabB);
  const refreshStarted = tabB.waitForRequest((r) => r.url().endsWith('/tenant/auth/refresh'));
  await tabB.goto('/dashboard');
  await refreshStarted;

  // Tab A wins the rotation; its pair hasn't reached tab B's view when B's rejection arrives.
  await callPage(tabB, '__freezeStorageView');
  await tabA.evaluate(() => {
    localStorage.setItem('tenant_access_token', 'access-2');
    localStorage.setItem('tenant_refresh_token', 'refresh-2');
  });
  await expect.poll(() => realStoredRefreshToken(tabB)).toBe('refresh-2');
  const refreshDone = tabB.waitForResponse((r) => r.url().endsWith('/tenant/auth/refresh'));
  releaseRefresh();
  await refreshDone;
  await callPage(tabB, '__thawStorageView'); // ...and arrives a moment later

  await expect(keyFigure(tabB)).toBeVisible();
  await expect(tabB).toHaveURL(/\/dashboard$/);
  await tabB.waitForTimeout(500);
  expect(await storedRefreshToken(tabA)).toBe('refresh-2');
});

test('accepting an invite while signed in: the previous session’s pending refresh can’t overwrite the new session', async ({ page }) => {
  let releaseRefresh!: () => void;
  const refreshGate = new Promise<void>((r) => (releaseRefresh = r));
  const logoutBodies: string[] = [];
  await page.route('**/tenant/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === '/tenant/auth/logout') logoutBodies.push(req.postDataJSON()?.refresh_token);
    if (path === '/tenant/auth/refresh') {
      await refreshGate;
      return route.fulfill({ json: { access_token: 'access-2', refresh_token: 'refresh-2' } });
    }
    if (path.startsWith('/tenant/invite/')) {
      return route.fulfill({ json: { access_token: 'mock-access-token-2', refresh_token: 'mock-refresh-token-2' } });
    }
    if (req.headers().authorization === 'Bearer expired-access') {
      return route.fulfill({ status: 401, json: { error: { message: 'Token expired' } } });
    }
    return route.fallback();
  });

  try {
    await seedTokens(page, 'expired-access', 'refresh-1');
    const refreshStarted = page.waitForRequest((r) => r.url().endsWith('/tenant/auth/refresh'));
    await page.goto('/dashboard');
    await refreshStarted;

    // Same tab, no reload: open an invite link and accept it as the second fictional admin.
    await page.evaluate(() => {
      history.pushState({}, '', '/invite/test-invite');
      dispatchEvent(new PopStateEvent('popstate'));
    });
    await page.getByLabel('Password', { exact: true }).fill(MOCK_SECOND_CREDENTIALS.password);
    await page.getByLabel('Confirm Password').fill(MOCK_SECOND_CREDENTIALS.password);
    await page.getByRole('button', { name: 'Create Account' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(accountMenu(page)).toHaveAccessibleName(/Grace Example/);

    const refreshDone = page.waitForResponse((r) => r.url().endsWith('/tenant/auth/refresh'));
    releaseRefresh();
    await refreshDone;
    await page.waitForTimeout(500);

    expect(await storedRefreshToken(page)).toBe('mock-refresh-token-2');
    expect(await page.evaluate(() => localStorage.getItem('tenant_access_token'))).toBe('mock-access-token-2');
    await expect(accountMenu(page)).toHaveAccessibleName(/Grace Example/);
    await expect.poll(() => logoutBodies).toContain('refresh-2');
  } finally {
    releaseRefresh();
  }
});

test('a 401 from the previous session that arrives after a new sign-in is not replayed with the new session’s token', async ({ page }) => {
  let releaseLate401!: () => void;
  const late401Gate = new Promise<void>((r) => (releaseLate401 = r));
  const replays: string[] = [];
  // Only the Transactions page asks for 100 invoices (the dashboard asks for 10).
  const isTransactionsInvoices = (url: URL) => url.pathname === '/tenant/wallet/invoices' && url.searchParams.get('limit') === '100';
  await page.route('**/tenant/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const auth = req.headers().authorization;
    if (url.pathname === '/tenant/auth/refresh') return; // never answers: the old session's refresh stays pending
    if (url.pathname.startsWith('/tenant/invite/')) {
      return route.fulfill({ json: { access_token: 'mock-access-token-2', refresh_token: 'mock-refresh-token-2' } });
    }
    if (isTransactionsInvoices(url) && auth !== 'Bearer expired-access') replays.push(auth ?? '');
    if (auth === 'Bearer expired-access') {
      if (isTransactionsInvoices(url)) await late401Gate; // this 401 arrives after the switch
      return route.fulfill({ status: 401, json: { error: { message: 'Token expired' } } });
    }
    return route.fallback();
  });

  try {
    await seedTokens(page, 'expired-access', 'refresh-1');
    const slowRequestSent = page.waitForRequest((r) => isTransactionsInvoices(new URL(r.url())));
    await page.goto('/payouts');
    await slowRequestSent;

    await page.evaluate(() => {
      history.pushState({}, '', '/invite/test-invite');
      dispatchEvent(new PopStateEvent('popstate'));
    });
    await page.getByLabel('Password', { exact: true }).fill(MOCK_SECOND_CREDENTIALS.password);
    await page.getByLabel('Confirm Password').fill(MOCK_SECOND_CREDENTIALS.password);
    await page.getByRole('button', { name: 'Create Account' }).click();
    await expect(accountMenu(page)).toHaveAccessibleName(/Grace Example/);

    releaseLate401();
    await page.waitForTimeout(1_000);
    expect(replays).toEqual([]);
  } finally {
    releaseLate401();
  }
});
