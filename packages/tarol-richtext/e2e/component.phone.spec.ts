// The editor in a hand: the toolbar at the bottom, the keyboard stays open, "@" by touch (plan of part 2, 1.1 and 1.2).
import { direct, gboard, letters, swiftkey } from './lib/actions.ts';
import { bare, Component, english, type Name } from './lib/component.ts';
import { canonical } from './lib/notation.ts';
import { expect, test as base } from './lib/test.ts';

const test = base.extend<{ c: Component }>({
  c: async ({ robot }, use) => {
    const was = robot.page.viewportSize()!;
    // a small phone with its keyboard open
    await robot.page.setViewportSize({ width: 360, height: 400 });
    await robot.open('', 'component');
    await use(new Component(robot));
    await robot.page.setViewportSize(was);
  },
});

test.describe('the editor on a phone', () => {
  test('the toolbar stands at the bottom, one line of large buttons', async ({ c, robot }) => {
    await robot.load(`${'p line\n'.repeat(40)}p end|`);
    const bar = (await c.bar.boundingBox())!;
    expect(Math.abs(bar.y + bar.height - 400)).toBeLessThanOrEqual(2);
    expect(bar.height).toBeLessThanOrEqual(60);
    const buttons = await c.bar.getByRole('button').evaluateAll((all) =>
      all
        .map((b) => b.getBoundingClientRect())
        .filter((b) => b.width)
        .map((b) => ({ width: b.width, height: b.height })),
    );
    expect(buttons).toHaveLength(8);
    for (const b of buttons) {
      // the bar is as wide as the field, and the lab's page has a margin: 45 at 360 pixels without one
      expect(b.width).toBeGreaterThanOrEqual(bar.width / 8 - 3);
      expect(b.height).toBeGreaterThanOrEqual(44);
    }
  });

  test('the caret never hides behind the toolbar', async ({ c, robot }) => {
    await robot.load('p |');
    for (let i = 0; i < 12; i++) {
      await robot.do(gboard(letters('line'), 'enter'));
      const { caret, bar } = {
        caret: await robot.page.evaluate(() => window.lab.box('caret')),
        bar: (await c.bar.boundingBox())!,
      };
      expect(caret!.y + caret!.height).toBeLessThanOrEqual(bar.y + 1);
      expect(caret!.y).toBeGreaterThanOrEqual(0);
    }
  });

  /** Below the window's top and above the toolbar with all that stands on it, and as far from the window's end as it says. */
  const seen = async ({ page }: Component): Promise<void> => {
    await expect(async () => {
      const [caret, head] = await page.evaluate(() => [
        window.lab.box('caret'),
        document.querySelector('[role=toolbar]')!.closest('.t-head')!.getBoundingClientRect().top,
      ]);
      expect(caret!.y).toBeGreaterThanOrEqual(0);
      expect(caret!.y + caret!.height).toBeLessThanOrEqual(head + 1);
    }).toPass({ timeout: 2000 });
  };

  test('the list for "@" doesn’t cover the line that is written in', async ({ c, robot }) => {
    await robot.load(`${'p line\n'.repeat(30)}p |`);
    await robot.do(gboard(letters('one'), 'enter', letters('Ask ')));
    await robot.do(gboard(letters('@dri')));
    await expect(c.list.getByRole('option').first()).toContainText('Driver');
    await seen(c);
  });

  test('a keyboard that opens doesn’t cover the line that was tapped', async ({ c, robot }) => {
    await robot.page.setViewportSize({ width: 360, height: 740 });
    await robot.load(`${'p line\n'.repeat(12)}p words${'\np line'.repeat(30)}`);
    await c.page.getByText('words').tap();
    await robot.page.setViewportSize({ width: 360, height: 400 });
    await seen(c);
    // whoever scrolls away with the keyboard open stays where they are
    await robot.page.evaluate(() => {
      document.documentElement.scrollTop = 0;
    });
    await robot.page.waitForTimeout(200);
    expect(await robot.page.evaluate(() => document.documentElement.scrollTop)).toBe(0);
  });

  test('in a dialog that scrolls the caret stays above the toolbar too', async ({ c, robot }) => {
    await robot.load(`${'p line\n'.repeat(30)}p |`);
    await robot.page.evaluate(() => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync('body{margin:0} #app{block-size:340px;overflow:auto}');
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    });
    for (let i = 0; i < 3; i++) {
      await robot.do(gboard(letters('one'), 'enter'));
      await seen(c);
    }
    await robot.do(gboard(letters('@dri')));
    await expect(c.list.getByRole('option').first()).toContainText('Driver');
    await seen(c);
  });

  test('everything can be reached: eight places, and the rest under More', async ({ c, robot }) => {
    await robot.load('# one\n# two|');
    for (const name of ['undo', 'look', 'number', 'outdent', 'indent', 'picture', 'ask', 'more'] as const)
      await expect(c.button(name), english[name]).toBeVisible();
    await c.button('more').tap();
    for (const name of ['bullet', 'link', 'table', 'redo', 'moveUp', 'moveDown', 'startAt', 'plain'] satisfies Name[])
      await expect(c.entry(name), english[name]).toBeVisible();
    const menu = (await c.page.getByRole('menu').filter({ visible: true }).boundingBox())!;
    expect(menu.y).toBeGreaterThanOrEqual(0);
    expect(menu.x + menu.width).toBeLessThanOrEqual(360);
  });

  for (const [name, keys] of [
    ['a composing keyboard', gboard],
    ['a keyboard without compositions', direct],
  ] as const) {
    test(`${name}: a button in the middle of writing leaves the keyboard open`, async ({ c, robot }) => {
      await robot.load('p |');
      await robot.do(keys(letters('one')));
      await c.button('number').tap();
      expect(await c.inText()).toBe(true);
      await robot.do(keys(letters(' two'), 'enter', letters('three'), 'done'));
      await c.button('indent').tap();
      expect(await robot.written()).toBe(canonical('# one two\n## three|'));
      expect(await c.inText()).toBe(true);
      expect(await robot.wrong()).toEqual([]);
    });
    test(`${name}: bold for what comes next, from the menu "Aa"`, async ({ c, robot }) => {
      await robot.load('p |');
      await robot.do(keys(letters('one '), 'done'));
      await c.button('look').tap();
      await c.entry('bold').tap();
      expect(await c.inText()).toBe(true);
      await robot.do(keys(letters('two'), 'done'));
      expect(await robot.written()).toBe(canonical('p one *two|*'));
    });
    test(`${name}: "@" and letters, a tap on the strip`, async ({ c, robot }) => {
      await robot.load('p |');
      await robot.do(keys(letters('Ask '), letters('@'), letters('dri')));
      const option = c.list.getByRole('option').first();
      await expect(option).toContainText('Driver');
      const strip = (await c.list.boundingBox())!;
      const bar = (await c.bar.boundingBox())!;
      expect(strip.y + strip.height).toBeLessThanOrEqual(bar.y + 1);
      expect(bar.y - (strip.y + strip.height)).toBeLessThanOrEqual(12);
      expect(strip.height).toBeLessThanOrEqual(160);
      await option.tap();
      expect(await robot.written()).toMatch(/^p Ask \{role:r1\}[ ␣]?\|$/);
      expect(await c.inText()).toBe(true);
      await robot.do(keys(letters('now'), 'done'));
      expect(await robot.wrong()).toEqual([]);
      expect((await robot.written()).replace(' ', '')).toContain('now|');
    });
    test(`${name}: "@" and letters, Enter chooses`, async ({ c, robot }) => {
      await robot.load('p |');
      await robot.do(keys(letters('@dri')));
      await expect(c.list.getByRole('option').first()).toContainText('Driver');
      await robot.do(keys('enter'));
      expect(await robot.written()).toMatch(/^p \{role:r1\}[ ␣]?\|$/);
      expect(await robot.wrong()).toEqual([]);
    });
  }

  test('SwiftKey: a word with its blank behind "@" goes on in the question', async ({ c, robot }) => {
    await robot.load('p |');
    await robot.do(swiftkey(letters('@')));
    await robot.do(swiftkey(letters('warehouse'), 'space', letters('man')));
    await expect(c.list.getByRole('option').first()).toContainText('Warehouse manager');
  });

  test('letters that are selected change the middle of the toolbar', async ({ c, robot }) => {
    await robot.load('p one two|');
    await expect(c.button('bold')).toBeHidden();
    await robot.do({ selectByHandles: { words: 'one', side: 'start' }, to: { words: 'one', side: 'end' } });
    for (const name of ['bold', 'italic', 'link'] as const) await expect(c.button(name), english[name]).toBeVisible();
    await c.button('bold').tap();
    expect(bare(await robot.written())).toBe(bare('p *one* two'));
  });

  test('in a table the button of a picture is the one of the table', async ({ c, robot }) => {
    await robot.load('p x|\ntab a ¦ b ‖ c ¦ d');
    await expect(c.button('picture')).toBeVisible();
    await robot.do({ tap: { words: 'c', side: 'end' } });
    await expect(c.button('table')).toBeVisible();
    await c.button('table').tap();
    await c.entry('rowAfter').tap();
    await robot.settled();
    expect(bare(await robot.written())).toBe(bare('p x\ntab a ¦ b ‖ c ¦ d ‖ ¦'));
    expect(await c.inText()).toBe(true);
  });

  test('two round handles make a selection of cells larger', async ({ robot }) => {
    await robot.load('tab [a ¦ b] ‖ c ¦ d ‖ e ¦ f');
    const to = robot.page.locator('[data-handle="to"]');
    const box = (await to.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    const end = await robot.cell([3, 2]);
    const cdp = await robot.cdp();
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    for (const part of [0.5, 1])
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: at.x + (end.x - at.x) * part, y: at.y + (end.y - at.y) * part }],
      });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    expect(await robot.written()).toBe(canonical('tab [a ¦ b ‖ c ¦ d ‖ e ¦ f]'));
    expect(await robot.wrong()).toEqual([]);
  });
});
