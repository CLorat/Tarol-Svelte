import { defineConfig } from 'vitest/config';

// The form, the check and the model in Node: that they run there proves that they need no page.
export default defineConfig({
  test: {
    name: 'tarol-richtext',
    include: ['test/**/*.test.ts', 'e2e/*.test.ts'],
    exclude: ['test/view/**'],
    environment: 'node',
  },
});
