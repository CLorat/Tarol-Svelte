import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// What needs a page: drawing, reading back, the clipboard. Keys of a person come in e2e/, where the policy counts too.
export default defineConfig({
  // found late it would load the page of a running test again
  optimizeDeps: { include: ['axe-core'] },
  test: {
    name: 'tarol-richtext page',
    include: ['test/view/**/*.test.ts'],
    browser: { enabled: true, provider: playwright(), headless: true, instances: [{ browser: 'chromium' }] },
  },
});
