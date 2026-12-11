import { defineConfig, devices } from '@playwright/test';
import { API_URL, WEB_PORT, WEB_URL, backendEnv } from './e2e/env';

// E2E (TESTING-STRATEGY §6). Needs Docker Postgres running and the E2E database created once;
// see e2e/env.ts. Stop dev servers on the E2E ports (default 4000/5173) first:
// reuseExistingServer is off so E2E never runs against the dev API and dev database.
export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  forbidOnly: true,
  reporter: [['list'], ['json', { outputFile: 'reports/playwright.json' }]],
  use: {
    baseURL: WEB_URL,
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npx tsx src/server.ts',
      cwd: '../backend',
      env: backendEnv,
      url: `${API_URL}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `npm run dev -- --port ${WEB_PORT}`,
      env: { API_PROXY_TARGET: API_URL },
      url: WEB_URL,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
