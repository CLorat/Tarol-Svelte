import { defineConfig } from 'vitest/config';

// The form, the check and the model in Node: that they run there proves that they need no page.
export default defineConfig({
  test: {
    name: 'tarol-richtext',
    include: ['test/**/*.test.ts', 'e2e/*.test.ts'],
    exclude: ['test/{view,svelte}/**'],
    environment: 'node',
    // some go through thousands of texts, on a machine that does other things too
    testTimeout: 60_000,
  },
});
