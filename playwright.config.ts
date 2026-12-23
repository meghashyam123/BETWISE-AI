import { defineConfig, devices } from '@playwright/test';
/** Runs against the production build served by the real Worker runtime on this machine. Run "npm run build" first. */
const PORT = 8788;
export default defineConfig({
  testDir: 'e2e', timeout: 60_000, fullyParallel: true, retries: 0, workers: process.env.CI ? 2 : 3,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: `http://127.0.0.1:${PORT}`, serviceWorkers: 'block', trace: 'retain-on-failure', screenshot: 'only-on-failure', actionTimeout: 10_000 },
  webServer: { command: `npx wrangler d1 migrations apply DB --local -c wrangler.local.jsonc && npx wrangler dev -c wrangler.local.jsonc --port ${PORT}`, url: `http://127.0.0.1:${PORT}/api/status`, reuseExistingServer: true, timeout: 60_000, env: { CI: '1', WRANGLER_SEND_METRICS: 'false' } },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: /mobile/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile/ },
  ],
});
