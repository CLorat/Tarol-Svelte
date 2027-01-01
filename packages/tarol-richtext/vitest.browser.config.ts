import { svelte } from '@sveltejs/vite-plugin-svelte';
import { playwright } from '@vitest/browser-playwright';
import type { BrowserCommand } from 'vitest/node';
import { defineConfig } from 'vitest/config';

/** The colours of a system that chooses its own, or none. */
const forcedColors: BrowserCommand<['active' | 'none']> = async (context, value) => {
  if (context.provider.name !== 'playwright') throw new Error('forcedColors needs the playwright provider');
  await context.page.emulateMedia({ forcedColors: value });
};

/** What the page looks like on paper. */
const media: BrowserCommand<['print' | 'screen']> = async (context, value) => {
  if (context.provider.name !== 'playwright') throw new Error('media needs the playwright provider');
  await context.page.emulateMedia({ media: value });
};

/** Chooses files in the file input of the field. */
const files: BrowserCommand<[names: string[]]> = async (context, names) => {
  if (context.provider.name !== 'playwright') throw new Error('files needs the playwright provider');
  // the smallest picture there is
  const base64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  await context.iframe
    .locator('input[type=file]')
    .setInputFiles(names.map((name) => ({ name, mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') })));
};

// What needs a page: drawing, reading back, the clipboard, the components. Keys of a person come in e2e/, where the policy
// counts too.
export default defineConfig({
  plugins: [svelte()],
  // found late it would load the page of a running test again
  optimizeDeps: { include: ['axe-core'] },
  test: {
    name: 'tarol-richtext page',
    include: ['test/{view,svelte}/**/*.test.ts'],
    browser: {
      enabled: true,
      provider: playwright(),
      headless: true,
      instances: [{ browser: 'chromium' }],
      commands: { forcedColors, media, files },
    },
  },
});
