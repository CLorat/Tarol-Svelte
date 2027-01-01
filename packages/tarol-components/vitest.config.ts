import { svelte } from '@sveltejs/vite-plugin-svelte';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [svelte()],
  test: {
    name: 'tarol-components',
    include: ['test/**/*.test.ts'],
    // Chromium may wait a second before it encodes a picture, and does where the processor is busy: the default of 1 s would
    // end the wait first. What is there is found at once all the same.
    expect: { poll: { timeout: 10_000 } },
    browser: { enabled: true, provider: playwright(), headless: true, instances: [{ browser: 'chromium' }] },
  },
});
