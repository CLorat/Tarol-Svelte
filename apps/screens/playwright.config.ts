import { defineConfig, devices } from '@playwright/test';

// End-to-end tests of ScreenApp against Tarol-Language's rentals host (docs/migration/screens.md). The app is the
// production build served by `vite preview` on http://localhost:5174, which forwards `/api` to the host.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5174', trace: 'off', ...devices['Desktop Chrome'] },
  projects: [
    { name: 'host', testMatch: /host\.setup\.ts/, teardown: 'host teardown' },
    { name: 'host teardown', testMatch: /host\.teardown\.ts/ },
    { name: 'screens', testMatch: /screens\.spec\.ts/, dependencies: ['host'] },
  ],
  webServer: {
    command: 'pnpm build && pnpm exec vite preview',
    url: 'http://localhost:5174',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
