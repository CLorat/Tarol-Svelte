import { expect, test as base, type BrowserContextOptions, type Page } from '@playwright/test';
import type { Case } from './case.ts';
import { canonical, read, write } from './notation.ts';
import { Robot } from './robot.ts';

/** The page of the engine alone, or of the editor with its toolbar, on which the same has to work. */
export type Where = 'lab' | 'component';

/** One page for all cases of a worker, opened anew for each: a context for each would take most of the time. */
export const test = base.extend<{ robot: Robot; where: Where }, { shared: { page: Page } }>({
  where: ['lab', { option: true }],
  shared: [
    async ({ browser }, use, info) => {
      const { baseURL, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, permissions } = info.project.use;
      const options = Object.fromEntries(
        Object.entries({ baseURL, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, permissions }).filter(
          ([, v]) => v !== undefined,
        ),
      ) as BrowserContextOptions;
      const context = await browser.newContext(options);
      await use({ page: await context.newPage() });
      await context.close();
    },
    { scope: 'worker' },
  ],
  robot: async ({ shared, where }, use, info) => {
    const robot = new Robot(shared.page);
    await robot.open('', where);
    await use(robot);
    await robot.close();
    if (info.status !== info.expectedStatus) {
      // what a failed case left behind is nobody else's trouble
      const context = shared.page.context();
      await shared.page.close();
      shared.page = await context.newPage();
    }
  },
});
export { expect };

const parts = (s: string) => {
  const x = read(s);
  return write(x.parts, null);
};
export function play(cases: readonly Case[]): void {
  for (const c of cases)
    test(c.name, async ({ robot, where, browserName }) => {
      test.skip(
        browserName !== 'chromium' && c.do.some((a) => 'compose' in a || 'phone' in a),
        'compositions need the debugging protocol of Chromium',
      );
      await robot.load(c.from, { ...(c.rules ? { rules: c.rules } : {}), ...(c.kinds ? { kinds: c.kinds } : {}) });
      expect(await robot.written(), 'the text before').toBe(canonical(c.from));
      for (const a of c.do) await robot.do(a);
      if (c.anyCaret) {
        const s = await robot.state();
        expect(write(s.parts, null), c.why).toBe(parts(c.to));
      } else expect(await robot.written(), c.why).toBe(canonical(c.to));
      // the component says it in words
      if (c.lost && where === 'lab')
        expect(await robot.page.evaluate(() => window.lab.lost() ?? {}), 'what was left out').toEqual(c.lost);
      // a picture is looked at before it is sent
      if (c.left) await expect.poll(() => robot.left(), 'on their way').toEqual(c.left);
      expect(await robot.wrong(), 'what must always hold').toEqual([]);
      if (!c.noUndo) {
        expect(await robot.thereAndBack(), 'undo to the start, redo to the end').toEqual([]);
        expect(await robot.wrong(), 'what must always hold, after undo and redo').toEqual([]);
      }
    });
}
