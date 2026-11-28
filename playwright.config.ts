import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { MOCK_API_PORT } from './e2e/mock-api/fixtures.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const authFile = join(__dirname, '.playwright/.auth/user.json');

// E2E runs against the local mock API (e2e/mock-api), never a real backend.
// Dedicated ports with strictPort and no server reuse, so a dev server pointed
// at another API can never be picked up by accident.
export const WEB_PORT = 5180;

export default defineConfig({
  testDir: './e2e',
  testIgnore: ['**/_quarantine/**', '**/mock-api/**'],
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /.*\.setup\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], storageState: authFile },
      dependencies: ['setup'],
    },
  ],
  webServer: [
    {
      command: 'node e2e/mock-api/server.mjs',
      url: `http://127.0.0.1:${MOCK_API_PORT}/__mock/requests`,
      env: { MOCK_PORT: String(MOCK_API_PORT) },
      reuseExistingServer: false,
    },
    {
      command: `npx vite --port ${WEB_PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${WEB_PORT}`,
      env: { VITE_API_URL: `http://127.0.0.1:${MOCK_API_PORT}` },
      reuseExistingServer: false,
    },
  ],
});
