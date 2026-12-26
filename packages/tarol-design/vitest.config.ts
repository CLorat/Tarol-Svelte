import { svelte } from '@sveltejs/vite-plugin-svelte';
import { playwright } from '@vitest/browser-playwright';
import type { BrowserCommand } from 'vitest/node';
import { defineConfig } from 'vitest/config';

/** `prefers-reduced-motion` for the motion tests (TS-35); Playwright emulates it for the page and its frames. */
const reducedMotion: BrowserCommand<['reduce' | 'no-preference']> = async (context, value) => {
  if (context.provider.name !== 'playwright') throw new Error('reducedMotion needs the playwright provider');
  await context.page.emulateMedia({ reducedMotion: value });
};

/** Drags the middle of an element with the mouse in steps (none: a click), for the divider of SplitPane. */
const drag: BrowserCommand<[selector: string, x: number, y: number]> = async (context, selector, x, y) => {
  if (context.provider.name !== 'playwright') throw new Error('drag needs the playwright provider');
  const box = await context.iframe.locator(selector).boundingBox();
  if (!box) throw new Error(`nothing to drag: ${selector}`);
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await context.page.mouse.move(from.x, from.y);
  await context.page.mouse.down();
  if (x !== 0 || y !== 0) await context.page.mouse.move(from.x + x, from.y + y, { steps: 5 });
  await context.page.mouse.up();
};

export default defineConfig({
  plugins: [svelte()],
  test: {
    name: 'tarol-design',
    include: ['test/**/*.test.ts'],
    browser: {
      enabled: true,
      provider: playwright(),
      headless: true,
      instances: [{ browser: 'chromium' }],
      commands: { reducedMotion, drag },
    },
  },
});
