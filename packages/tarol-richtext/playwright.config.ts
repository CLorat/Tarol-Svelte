import { defineConfig, devices } from '@playwright/test';
import type { Where } from './e2e/lib/test.ts';

// The robot (docs/migration/richtext.md): keys, phones, the clipboard, other programs and random actions on the built lab.
// RICHTEXT_CHROMIUM: a browser that is there already. RICHTEXT_BROWSERS=all: also Firefox and WebKit, which only shows what
// works there: supported are Chrome and Edge, on the desktop and on Android.
const executablePath = process.env['RICHTEXT_CHROMIUM'];
const launchOptions = executablePath ? { executablePath } : {};
// another port, where two of them run at once
const port = process.env['RICHTEXT_PORT'] ?? '5199';
const permissions = ['clipboard-read', 'clipboard-write'];
const others = process.env['RICHTEXT_BROWSERS'] === 'all';

export default defineConfig<{ where: Where }>({
  testDir: 'e2e',
  testMatch: /\.spec\.ts$/,
  fullyParallel: true,
  workers: 2,
  retries: 0,
  timeout: 30_000,
  reporter: [['list']],
  // RICHTEXT_PAGE=component: whatever is played, on the editor with its toolbar
  use: {
    where: process.env['RICHTEXT_PAGE'] === 'component' ? 'component' : 'lab',
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], launchOptions, permissions },
      testIgnore: /phone\.spec/,
    },
    { name: 'phone', use: { ...devices['Pixel 7'], launchOptions, permissions }, testMatch: /(phone|monkey)\.spec/ },
    // the cases once more on the editor with its toolbar: what stands beside the text must not be in the way
    {
      name: 'component',
      use: { ...devices['Desktop Chrome'], launchOptions, permissions, where: 'component' },
      testMatch: /cases\.spec/,
    },
    {
      name: 'component phone',
      use: { ...devices['Pixel 7'], launchOptions, permissions, where: 'component' },
      testMatch: /\/phone\.spec/,
    },
    ...(others
      ? [
          { name: 'firefox', use: devices['Desktop Firefox'], testMatch: /(cases|corpus|page)\.spec/ },
          { name: 'webkit', use: devices['Desktop Safari'], testMatch: /(cases|corpus|page)\.spec/ },
        ]
      : []),
  ],
  webServer: {
    command: 'pnpm lab && pnpm exec vite preview -c lab/vite.config.ts',
    url: `http://127.0.0.1:${port}/lab.html`,
    reuseExistingServer: !process.env['CI'],
    timeout: 60_000,
  },
});
