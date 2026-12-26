import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'tarol-codegen',
    include: ['test/**/*.test.ts'],
    environment: 'node',
    // many tests compile generated code with the TypeScript compiler: 1 s alone, over 5 s beside the browser tests on a busy runner
    testTimeout: 20_000,
  },
});
