// The editor of a person at a desk: keys alone, or the mouse. Everything is found by its role and its name (plan of part 2, 1).
import { press, type } from './lib/actions.ts';
import { bare, Component, english, german, type Name } from './lib/component.ts';
import { everything } from './lib/lab.ts';
import { canonical } from './lib/notation.ts';
import { expect, test as base } from './lib/test.ts';

const test = base.extend<{ c: Component }>({
  c: async ({ robot }, use) => {
    await robot.page.setViewportSize({ width: 1280, height: 720 });
    await robot.open('', 'component');
    await use(new Component(robot));
    await robot.page.setViewportSize({ width: 1280, height: 720 });
  },
});
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

test.describe('the editor with its toolbar', () => {
  const does: [name: Name, from: string, to: string][] = [
    ['bold', 'p ^one| two', 'p *^one|* two'],
    ['italic', 'p ^one| two', 'p _^one|_ two'],
    ['number', 'p one|', '# one|'],
    ['bullet', 'p one|', '- one|'],
    ['indent', '# one\n# two|', '# one\n## two|'],
    ['outdent', '# one\n## two|', '# one\n# two|'],
    ['plain', 'p ^*one*| two', 'p ^one| two'],
    ['moveUp', 'p one\np two|', 'p two|\np one'],
    ['moveDown', 'p one|\np two', 'p two\np one|'],
    ['countOn', '# one\np x\n#@5 two|', '# one\np x\n# two|'],
  ];
  for (const [name, from, to] of does)
    test(`${english[name]} does it with the mouse, and the text keeps the focus`, async ({ c, robot }) => {
      await robot.load(from);
      await c.use(name);
      expect(await robot.written()).toBe(canonical(to));
      expect(await c.inText()).toBe(true);
      expect(await robot.wrong()).toEqual([]);
      expect(await robot.thereAndBack()).toEqual([]);
    });

  test('Undo and Redo', async ({ c, robot }) => {
    await robot.load('p one|');
    await expect(c.button('undo')).toHaveAttribute('aria-disabled', 'true');
    await robot.do(type('x'));
    await c.use('undo');
    expect(await robot.written()).toBe(canonical('p one|'));
    await c.use('redo');
    expect(await robot.written()).toBe(canonical('p onex|'));
  });

  test('bold with only a caret is pressed at once and counts for what is typed next', async ({ c, robot }) => {
    await robot.load('p a |');
    await c.button('bold').click();
    await expect(c.button('bold')).toHaveAttribute('aria-pressed', 'true');
    await robot.do(type('x'));
    expect(await robot.written()).toBe(canonical('p a *x|*'));
    await c.button('bold').click();
    await expect(c.button('bold')).toHaveAttribute('aria-pressed', 'false');
    await robot.do(type('y'));
    expect(await robot.written()).toBe(canonical('p a *x*y|'));
  });

  test('a button says what is on, and "mixed" for a part', async ({ c, robot }) => {
    await robot.load('p *one|* two');
    await expect(c.button('bold')).toHaveAttribute('aria-pressed', 'true');
    await robot.do(press('Control+a'));
    await expect(c.button('bold')).toHaveAttribute('aria-pressed', 'mixed');
    await robot.do(press('End'));
    await expect(c.button('bold')).toHaveAttribute('aria-pressed', 'false');
  });

  test('what can’t be done here is told, and stays where the keys find it', async ({ c, robot }) => {
    await robot.load('# one|');
    await expect(c.button('indent')).toHaveAttribute('aria-disabled', 'true');
    await expect(c.button('indent')).not.toHaveAttribute('disabled');
    await c.button('indent').click({ force: true });
    expect(await robot.written()).toBe(canonical('# one|'));
  });

  test('what the field doesn’t allow isn’t shown at all', async ({ c, robot }) => {
    await robot.load('p one|', { rules: { bold: true } });
    expect(await c.has('bold')).toBe(true);
    for (const name of ['italic', 'number', 'indent', 'link', 'picture', 'table', 'ask'] as const)
      expect(await c.has(name), name).toBe(false);
  });

  test('the kind of a paragraph: the button says it, the menu changes it', async ({ c, robot }) => {
    await robot.load('p one|\nh2 two');
    await expect(c.bar.getByRole('button', { name: 'Kind of paragraph: Text', exact: true })).toBeVisible();
    await c.button('kind').click();
    await c.entry('Heading 2').click();
    expect(await robot.written()).toBe(canonical('h2 one|\nh2 two'));
    await expect(c.bar.getByRole('button', { name: 'Kind of paragraph: Heading 2', exact: true })).toBeVisible();
    await robot.do(type('x'));
    expect(await robot.written()).toBe(canonical('h2 onex|\nh2 two'));
  });

  test('one Tab stop, and the arrows go through the buttons', async ({ c, robot }) => {
    await robot.load('p one|');
    const { page } = robot;
    await robot.do({ focus: 'before' });
    await page.keyboard.press('Tab');
    const now = () =>
      page.evaluate(
        () => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent.trim(),
      );
    const inBar = () => page.evaluate(() => !!document.activeElement?.closest('[role=toolbar]'));
    expect(await inBar()).toBe(true);
    const seen = new Set<string | undefined>();
    await page.keyboard.press('Home');
    const first = await now();
    for (let i = 0; i < 30; i++) {
      seen.add(await now());
      await page.keyboard.press('ArrowRight');
      expect(await inBar()).toBe(true);
    }
    expect(seen.size).toBeGreaterThanOrEqual(12);
    await page.keyboard.press('Home');
    expect(await now()).toBe(first);
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowLeft');
    expect(await inBar()).toBe(true);
    // to the text with one key, whatever button it was
    await page.keyboard.press('Tab');
    expect(await c.inText()).toBe(true);
    await page.keyboard.press('Shift+Tab');
    expect(await inBar()).toBe(true);
  });

  test('Alt+F10 goes into the toolbar, to the button used last, and Escape back to the caret', async ({ c, robot }) => {
    await robot.load('p on|e');
    const { page } = robot;
    await page.keyboard.press('Alt+F10');
    expect(await c.inText()).toBe(false);
    await page.keyboard.press('Escape');
    expect(await c.inText()).toBe(true);
    expect(await robot.written()).toBe(canonical('p on|e'));
    await page.keyboard.press('Alt+F10');
    await c.button('italic').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Alt+F10');
    await expect(c.button('italic')).toBeFocused();
    await page.keyboard.press('Escape');
    await robot.do(type('x'));
    expect(await robot.written()).toBe(canonical('p on_x|_e'));
  });

  test('a menu by keys: Down opens it, a choice goes back to the text', async ({ c, robot }) => {
    await robot.load('p one|');
    const { page } = robot;
    await page.keyboard.press('Alt+F10');
    await c.button('kind').focus();
    await page.keyboard.press('ArrowDown');
    await expect(c.entry('Heading 1')).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await robot.settled();
    expect(await robot.written()).toBe(canonical('h1 one|'));
    expect(await c.inText()).toBe(true);
    // and Escape closes one without a choice
    await page.keyboard.press('Alt+F10');
    await c.button('kind').focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    await expect(c.entry('Heading 1')).toBeHidden();
    expect(await robot.written()).toBe(canonical('h1 one|'));
  });

  for (const width of [320, 360, 768, 1280])
    test(`everything is there at ${width} pixels, on one line, and the page doesn’t scroll sideways`, async ({
      c,
      robot,
    }) => {
      await robot.page.setViewportSize({ width, height: 720 });
      await robot.load('# one\n# two|');
      const all: Name[] = [
        'undo',
        'redo',
        'kind',
        'bold',
        'italic',
        'textStyle',
        'number',
        'bullet',
        'outdent',
        'indent',
        'link',
        'ask',
        'picture',
        'table',
        'moveUp',
        'moveDown',
        'startAt',
        'plain',
        'keys',
      ];
      for (const name of all)
        expect(await c.reaches(name, name === 'kind' ? 'Heading 2' : 'Term'), english[name]).toBe(true);
      const { over, tops } = await robot.page.evaluate(() => ({
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        tops: Array.from(document.querySelectorAll('[role=toolbar] button'), (b) => b.getBoundingClientRect())
          .filter((b) => b.width)
          .map((b) => Math.round(b.top + b.height / 2)),
      }));
      expect(over).toBeLessThanOrEqual(0);
      expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(2);
    });

  // --- web addresses
  test('Ctrl+K: an address and its words, by keys alone', async ({ c, robot }) => {
    await robot.load('p see |');
    await robot.do(press('Control+k'));
    await expect(c.dialog).toBeVisible();
    await expect(c.dialog).toHaveAccessibleName('Web address');
    await c.dialog.getByLabel('Address').fill('example.org/x');
    await c.dialog.getByLabel('Words').fill('here');
    await c.dialog.getByLabel('Words').press('Enter');
    await expect(c.dialog).toBeHidden();
    expect(await c.inText()).toBe(true);
    await robot.do(type(' x'));
    expect(await robot.written()).toBe(canonical('p see <here>(https://example.org/x) x|'));
    expect(await robot.wrong()).toEqual([]);
  });
  test('Ctrl+K in the middle of a link: both are there, and it can be taken away', async ({ c, robot }) => {
    await robot.load('p see <the| rules>(https://example.org/r) x');
    await robot.do(press('Control+k'));
    await expect(c.dialog.getByLabel('Address')).toHaveValue('https://example.org/r');
    await expect(c.dialog.getByLabel('Words')).toHaveValue('the rules');
    await c.dialog.getByRole('button', { name: 'Remove link' }).click();
    await expect(c.dialog).toBeHidden();
    expect(bare(await robot.written())).toBe(bare('p see the rules x'));
    expect(await c.inText()).toBe(true);
  });
  test('an address that can’t be used: the dialog says so and stays', async ({ c, robot }) => {
    await robot.load('p ^one| x');
    await c.use('link');
    await expect(c.dialog.getByLabel('Words')).toHaveValue('one');
    await c.dialog.getByLabel('Address').fill(['javascript', 'alert(1)'].join(':'));
    await c.dialog.getByLabel('Address').press('Enter');
    await expect(
      c.dialog.getByText('This address can’t be used').or(c.dialog.getByText("This address can't be used")),
    ).toBeVisible();
    await robot.page.keyboard.press('Escape');
    await expect(c.dialog).toBeHidden();
    expect(await robot.written()).toBe(canonical('p ^one| x'));
    expect(await c.inText()).toBe(true);
  });

  // --- tables
  test('a new table by keys: three by three with a head', async ({ c, robot }) => {
    await robot.load('p one|');
    const { page } = robot;
    await page.keyboard.press('Alt+F10');
    await c.button('table').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await robot.settled();
    expect(await robot.written()).toBe(canonical('p one\ntabh | ¦ ¦ ‖ ¦ ¦ ‖ ¦ ¦'));
    await robot.do(type('x'));
    expect(await robot.written()).toBe(canonical('p one\ntabh x| ¦ ¦ ‖ ¦ ¦ ‖ ¦ ¦'));
  });
  test('a larger table by keys', async ({ c, robot }) => {
    await robot.load('p one|');
    const { page } = robot;
    await page.keyboard.press('Alt+F10');
    await c.button('table').focus();
    await page.keyboard.press('Enter');
    for (const key of ['ArrowRight', 'ArrowDown', 'ArrowDown']) await page.keyboard.press(key);
    await page.keyboard.press('Enter');
    const table = (await robot.state()).parts.find((p) => p.rows)!;
    expect([table.rows!.length, table.columns!.length]).toEqual([5, 4]);
  });
  test('F2 in a table opens its menu, and what is chosen is done where the caret was', async ({ c, robot }) => {
    await robot.load('tab a ¦ b ‖ c| ¦ d\np x');
    await robot.do(press('F2'));
    for (const name of [
      'rowBefore',
      'rowAfter',
      'rowRemove',
      'rowBack',
      'columnBefore',
      'columnAfter',
      'columnRemove',
      'head',
      'tableRemove',
    ] as const)
      await expect(c.entry(name), english[name]).toBeVisible();
    await c.entry('rowAfter').click();
    await robot.settled();
    expect(bare(await robot.written())).toBe(bare('tab a ¦ b ‖ c ¦ d ‖ ¦\np x'));
    expect(await c.inText()).toBe(true);
  });
  for (const [name, to] of [
    ['rowBefore', 'tab a ¦ b ‖ ¦ ‖ c ¦ d'],
    ['rowRemove', 'tab a ¦ b'],
    ['rowBack', 'tab c ¦ d ‖ a ¦ b'],
    ['columnAfter', 'tab a ¦ ¦ b ‖ c ¦ ¦ d'],
    ['columnRemove', 'tab b ‖ d'],
    ['columnOn', 'tab b ¦ a ‖ d ¦ c'],
    ['head', 'tabh a ¦ b ‖ c ¦ d'],
    ['tableRemove', 'p'],
  ] as const)
    test(`the table’s menu: ${english[name]}`, async ({ c, robot }) => {
      await robot.load('tab a ¦ b ‖ c| ¦ d');
      await c.button('table').click();
      await c.entry(name).click();
      await robot.settled();
      expect(bare(await robot.written())).toBe(bare(to));
      expect(await robot.wrong()).toEqual([]);
      expect(await robot.thereAndBack()).toEqual([]);
    });
  test('a grip beside the row selects it and opens its menu', async ({ c, robot }) => {
    await robot.load('p x\ntab a ¦ b ‖ c| ¦ d');
    const box = await robot.page.evaluate(() => window.lab.box({ part: 'p00002', row: 'r00002' }));
    const at = await robot.page.evaluate(
      ({ x, y }) => {
        for (let left = 2; left < 48; left += 2)
          if (document.elementFromPoint(x - left, y)?.closest('button')) return x - left;
        return undefined;
      },
      { x: box!.x, y: box!.y + box!.height / 2 },
    );
    expect(at, 'a button to the left of the row').toBeDefined();
    await robot.page.mouse.click(at!, box!.y + box!.height / 2);
    expect(await robot.written()).toMatch(/\[c ¦ d\]|c\] ¦ \[d/);
    await c.entry('rowRemove').click();
    await robot.settled();
    expect(bare(await robot.written())).toBe(bare('p x\ntab a ¦ b'));
  });

  // --- pictures
  test('a picture by the button, its description, its width, another one in its place', async ({ c, robot }) => {
    await robot.load('# one|\n# two');
    const choose = async (press: () => Promise<void>, name: string) => {
      const [files] = await Promise.all([robot.page.waitForEvent('filechooser'), press()]);
      await files.setFiles([{ name, mimeType: 'image/png', buffer: png }]);
      await robot.do({ arrive: true });
    };
    await choose(() => c.use('picture'), 'one.png');
    expect(await robot.written()).toMatch(/^# one\|?\n>?img1 up1\n# two/);
    await robot.page.locator('[data-part] img').click();
    await robot.do(press('F2'));
    await expect(c.dialog).toBeVisible();
    await c.dialog.getByRole('textbox').fill('The gate');
    await c.dialog.getByRole('button', { name: 'Apply' }).click();
    await expect(c.dialog).toBeHidden();
    expect(await robot.written()).toBe(canonical('# one\n>img1 up1 "The gate"\n# two'));
    expect(await c.inText()).toBe(true);
    await c.page.getByRole('button', { name: /^Width/ }).click();
    await c.entry('50').click();
    await robot.settled();
    expect(await robot.written()).toBe(canonical('# one\n>img1 up1 50% "The gate"\n# two'));
    await choose(() => c.page.getByRole('button', { name: 'Replace', exact: true }).click(), 'two.png');
    expect(await robot.written()).toMatch(/\nimg1 up2 50% "The gate"\n|\n>img1 up2 50% "The gate"\n/);
    expect(await robot.wrong()).toEqual([]);
  });
  test('a description of two lines passes the check', async ({ c, robot }) => {
    await robot.load('p a\n>img pic1');
    await robot.do(press('F2'));
    await c.dialog.getByRole('textbox').fill('The gate\nof the yard');
    await c.dialog.getByRole('button', { name: 'Apply' }).click();
    await expect(c.dialog).toBeHidden();
    expect((await robot.state()).parts[1]!.alt).toMatch(/^The gate\sof the yard$/);
    expect(await robot.wrong()).toEqual([]);
  });
  test('a picture without a description says so', async ({ c, robot }) => {
    await robot.load('p a\n>img pic1');
    await expect(c.page.getByText('Description missing').first()).toBeVisible();
    await robot.load('p a\n>img pic1 "Hall"');
    await expect(c.page.getByText('Description missing')).toHaveCount(0);
  });
  test('a picture that fails: the reason, and Try again', async ({ c, robot }) => {
    await robot.load('p a|');
    await robot.do({ takes: 0, fails: true });
    await robot.do({ send: [{ width: 300, height: 200, name: 'one.png' }] });
    await robot.do({ arrive: true });
    const box = c.page.locator('[data-upload]');
    await expect(box).toContainText('Not sent');
    await robot.do({ takes: 0 });
    await box.getByRole('button', { name: 'Try again' }).click();
    await robot.do({ arrive: true });
    expect(await robot.written()).toMatch(/^p a\|?\n>?img up1$/);
  });
  test('a picture on its way can be given up by the keyboard', async ({ c, robot }) => {
    await robot.load('p a|');
    await robot.do({ takes: 5000 });
    await robot.do({ send: [{ width: 300, height: 200, name: 'one.png' }] });
    const cancel = c.page.locator('[data-upload]').getByRole('button', { name: 'Cancel' });
    await expect(cancel).toBeVisible();
    await cancel.focus();
    await robot.page.keyboard.press('Enter');
    await expect(c.page.locator('[data-upload]')).toHaveCount(0);
    expect(await robot.written()).toMatch(/^p a/);
    expect(await robot.wrong()).toEqual([]);
  });

  // --- the list behind "@"
  test('"@" and some letters: the first hit is chosen with Enter', async ({ c, robot }) => {
    await robot.load('p Ask the |');
    await robot.do(type('@dri'));
    await expect(c.list).toBeVisible();
    await expect(c.list.getByRole('option').first()).toContainText('Driver');
    await expect(c.list.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
    expect(await c.inText()).toBe(true);
    // no "aria-expanded", which the plan names too: a text field has none
    const active = await c.text.getAttribute('aria-activedescendant');
    expect(await robot.page.evaluate((id) => document.getElementById(id ?? '')?.getAttribute('role'), active)).toBe(
      'option',
    );
    await robot.do(press('Enter'));
    await expect(c.list).toBeHidden();
    expect(await robot.written()).toMatch(/^p Ask the \{role:r1\}[ ␣]?\|$/);
    await robot.do(type('x'));
    expect(await robot.wrong()).toEqual([]);
  });
  test('Down, Up and Tab in the list; the caret doesn’t move', async ({ c, robot }) => {
    await robot.load('p a |\np b');
    await robot.do(type('@'));
    await expect(c.list.getByRole('option').nth(1)).toBeVisible();
    const chosen = () => c.list.locator('[aria-selected=true]').textContent();
    const first = await chosen();
    await robot.do(press('ArrowDown'));
    expect(await chosen()).not.toBe(first);
    await robot.do(press('ArrowUp'));
    expect(await chosen()).toBe(first);
    await robot.do(press('Tab'));
    await expect(c.list).toBeHidden();
    expect(await robot.written()).toMatch(/^p a \{(asset|role):[^}]+\}[ ␣]?\|\np b$/);
  });
  test('Escape closes the list and leaves what was typed; a blank right behind "@" closes it too', async ({
    c,
    robot,
  }) => {
    await robot.load('p |');
    await robot.do(type('@dri'));
    await expect(c.list).toBeVisible();
    await robot.do(press('Escape'));
    await expect(c.list).toBeHidden();
    expect(await c.inText()).toBe(true);
    expect(await robot.written()).toBe(canonical('p @dri|'));
    await robot.do(type('v'));
    await robot.page.waitForTimeout(300);
    await expect(c.list).toBeHidden();
    await robot.load('p |');
    await robot.do(type('@'));
    await expect(c.list).toBeVisible();
    await robot.do(type(' '));
    await expect(c.list).toBeHidden();
    expect(await robot.written()).toBe(canonical('p @ |'));
  });
  test('the mouse chooses, and the button asks as "@" does', async ({ c, robot }) => {
    await robot.load('p a |');
    await c.use('ask');
    await expect(c.list).toBeVisible();
    await robot.do(type('ware'));
    await c.list.getByRole('option', { name: /Warehouse manager/ }).click();
    expect(await robot.written()).toMatch(/^p a \{role:warehouse-manager\}[ ␣]?\|$/);
    expect(await c.inText()).toBe(true);
  });
  test('nothing found, a slow search, a failing one', async ({ c, robot }) => {
    await robot.load('p |');
    await robot.do(type('@zzz'));
    await expect(c.page.getByText(/Nothing found for .zzz./).first()).toBeVisible();
    await robot.do(press('Enter'));
    expect((await robot.state()).parts).toHaveLength(2);
    await robot.load('p |', { search: 'slow' });
    await robot.do(type('@dri'));
    await expect(c.page.getByText('Searching…').first()).toBeVisible();
    // what is typed goes on into the text meanwhile
    await robot.do(type('ver'));
    expect(await robot.written()).toBe(canonical('p @driver|'));
    await expect(c.list.getByRole('option').first()).toContainText('Driver', { timeout: 10_000 });
    await robot.load('p |', { search: 'fails' });
    await robot.do(type('@dri'));
    await expect(c.page.getByText('The search failed').first()).toBeVisible();
    expect(await robot.wrong()).toEqual([]);
  });
  test('the list stays in the window at its lower right corner', async ({ c, robot }) => {
    await robot.load(`${'p line\n'.repeat(60)}p ${'word '.repeat(24)}|`);
    await robot.do(type('@'));
    const box = (await c.list.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(1280);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(720);
  });
  test('"@" in a cell', async ({ c, robot }) => {
    await robot.load('tab a | ¦ b');
    await robot.do(type('@dri'));
    await expect(c.list.getByRole('option').first()).toContainText('Driver');
    await robot.do(press('Enter'));
    expect(await robot.written()).toMatch(/^tab a \{role:r1\}[ ␣]?\| ¦ b$/);
  });

  // --- what is said
  test('what is to do: the line counts it, and a click goes there', async ({ c, robot }) => {
    const stored = { v: 1 as const, parts: [] };
    await robot.load('p one|\np a {role:r1}\np end', { rules: { ...everything, targets: ['asset'] }, stored });
    const line = c.page.getByRole('button', { name: '1 thing to do' });
    await expect(line).toBeVisible();
    await line.click();
    await c.page.getByRole('button', { name: /possible in this text/ }).click();
    const s = await robot.state();
    expect(s.selection?.kind === 'text' ? s.selection.head.part : s.selection?.part).toBe('p00002');
    expect(await c.inText()).toBe(true);
  });
  test('after a paste that left something out, writing goes on behind what came', async ({ c, robot }) => {
    const far = '<img src="https://example.org/a.png">';
    for (const [html, then] of [
      [`<ol><li>one</li><li>two ${far}</li></ol>`, /\n# two ?!\|\n# last$/],
      ['<p>one</p><p style="color:red">two</p>', /\np1 two!\|\n# last$/],
      // behind a table is the line below it
      [`<h1>one</h1><table><tr><td>a</td><td>${far}b</td></tr></table>`, /\n>?tab a ¦ b\n# !\|last$/],
    ] as const) {
      await robot.load('# first|\n# last');
      await robot.do({ outside: { html } });
      await robot.do(type('!'));
      expect(await robot.written()).toMatch(then);
      expect(await robot.wrong()).toEqual([]);
      await expect(c.page.getByRole('button', { name: 'Close', exact: true })).toBeVisible();
    }
  });
  test('what a paste left out is said with its number, and can be closed', async ({ c, robot }) => {
    await robot.load('p a|', { rules: { ...everything, images: false } });
    await robot.do({ outside: { files: [{}, {}] } });
    // for the eyes, and for a screen reader
    await expect(c.page.getByRole('status').filter({ hasText: /2 pictures/ })).toHaveCount(1);
    const said = c.page.getByText(/2 pictures/).filter({ visible: true });
    await expect(said.first()).toBeVisible();
    await c.page.getByRole('button', { name: 'Close' }).filter({ visible: true }).click();
    await expect(c.page.getByRole('button', { name: 'Close' }).filter({ visible: true })).toHaveCount(0);
  });
  test('how full the text is, from 80 percent on', async ({ c, robot }) => {
    await robot.load(`p ${'x'.repeat(70)}|`, { rules: { max: 100 } });
    await expect(c.page.getByText(/% of the length/)).toHaveCount(0);
    await robot.do(type('x'.repeat(12)));
    await expect(c.page.getByText(/^82\s?% of the length is used/)).toBeVisible();
  });
  test('read only: the toolbar is there and off, the text can be selected and copied', async ({ c, robot }) => {
    await robot.load('p one two|', { readOnly: true });
    await expect(c.bar).toBeVisible();
    for (const name of ['bold', 'number', 'link'] as const) await expect(c.button(name)).toBeDisabled();
    await robot.do({ click: { words: 'one' }, count: 2 });
    expect(await robot.page.evaluate(() => getSelection()!.toString().trim())).toBe('one');
    await robot.do(type('x'));
    expect((await robot.state()).parts[0]!.runs).toEqual([{ text: 'one two' }]);
  });
  test('all shortcuts in a dialog, and back to the text', async ({ c, robot }) => {
    await robot.load('p on|e');
    await c.use('keys');
    await expect(c.dialog).toBeVisible();
    await expect(c.dialog).toContainText('Bold');
    await robot.page.keyboard.press('Escape');
    await expect(c.dialog).toBeHidden();
    expect(await c.inText()).toBe(true);
    expect(await robot.written()).toBe(canonical('p on|e'));
  });
  test('in German every name is another one', async ({ robot }) => {
    await robot.open('?lang=de', 'component');
    const c = new Component(robot, german);
    await robot.load('# eins\n# zwei|');
    await expect(c.bar).toBeVisible();
    await expect(c.bar.getByRole('button', { name: 'Absatzart: Nummerierung' }).or(c.button('kind'))).toBeVisible();
    for (const name of [
      'undo',
      'redo',
      'bold',
      'italic',
      'textStyle',
      'number',
      'bullet',
      'outdent',
      'indent',
      'link',
      'ask',
      'picture',
      'table',
      'moveUp',
      'moveDown',
      'startAt',
      'plain',
      'keys',
    ] as const)
      expect(await c.has(name), german[name]).toBe(true);
    await robot.load('tab a ¦ b ‖ c| ¦ d');
    await robot.do(press('F2'));
    for (const name of [
      'rowBefore',
      'rowAfter',
      'rowRemove',
      'columnBefore',
      'columnAfter',
      'columnRemove',
      'head',
      'tableRemove',
    ] as const)
      await expect(c.entry(name), german[name]).toBeVisible();
  });
});
