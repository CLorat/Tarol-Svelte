import type { Locator } from '@playwright/test';
import { expect, expectAccessible, test } from './fixtures.js';
import { components, others } from './routes.js';

for (const theme of ['light', 'dark'] as const) {
  test.describe(`${theme} theme`, () => {
    for (const name of components) {
      test(`component ${name}: renders, axe 0, CLS ≤ 0.01`, async ({ page }) => {
        await page.goto(`/?theme=${theme}#/components/${name}`);
        await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
        await expect(page.locator('[data-testid=example]')).toBeVisible();
        await expect(page.locator('[data-testid=example] [aria-busy=true]')).toHaveCount(0);
        await expect(page.getByRole('table', { name: `Props of ${name}` }).or(page.getByText('None.'))).toBeVisible();
        await expectAccessible(page);
      });
    }
    for (const hash of others) {
      test(`page ${hash}: axe 0, CLS ≤ 0.01`, async ({ page }) => {
        await page.goto(`/?theme=${theme}${hash}`);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expectAccessible(page);
      });
    }
  });
}

test('the props tables come from the components’ types', async ({ page }) => {
  await page.goto('/#/components/Combobox');
  const table = page.getByRole('table', { name: 'Props of Combobox' });
  await expect(table.getByRole('rowheader', { name: 'filter?' })).toBeVisible();
  await expect(table).toContainText('(option: ComboboxOption, text: string) => boolean');
  await expect(table.getByRole('row', { name: /value\?.*bindable/ })).toContainText('null');
});

test('the keyboard table and a live example work together: the menu button by keys', async ({ page }) => {
  await page.goto('/#/components/MenuButton');
  await expect(page.getByRole('table', { name: 'Keyboard support of MenuButton' })).toBeVisible();
  await page.getByRole('button', { name: 'Actions' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeFocused(); // the menu opens on its toggle event
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Chosen: delete')).toBeVisible();
});

test('ScreenApp lives below its catalogue page: a record opens there, and a refused bid shows at its field', async ({
  page,
}) => {
  await page.goto('/#/components/ScreenApp');
  const example = page.locator('[data-testid=example]');
  await expect(example.getByRole('heading', { level: 1, name: 'Auctions' })).toBeVisible();
  await example.getByRole('grid').getByRole('link').first().click();
  await expect(page).toHaveURL(/#\/components\/ScreenApp\/auctions\/[^/]+$/);
  await expect(page.getByRole('heading', { level: 1, name: 'ScreenApp', exact: true })).toBeVisible();
  await example.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Place bid' }).click();
  const dialog = page.getByRole('dialog', { name: 'Place bid' });
  await dialog.getByRole('spinbutton', { name: /^Amount/ }).fill('50');
  await dialog.getByRole('button', { name: 'Place bid' }).click();
  await expect(dialog.getByRole('spinbutton', { name: /^Amount/ })).toHaveAttribute('aria-invalid', 'true');
});

test('Undock: a part in a window of its own has the stylesheets, works, and comes back', async ({ page }) => {
  await page.goto('/?theme=dark#/components/Undock');
  const example = page.locator('[data-testid=example]');
  const opens = page.waitForEvent('popup');
  await example.getByRole('button', { name: 'Open in its own window' }).click();
  const popup = await opens;
  await expect(popup).toHaveTitle('Bids');
  const bid = popup.getByRole('button', { name: 'Bid', exact: true });
  await bid.click();
  await expect(popup.getByText('1 bids, shown in a window of their own.')).toBeVisible();
  // the built app's CSS is a file: the window waited for it
  await expect(bid).toHaveCSS('border-radius', '6px');
  await expect(popup.locator('.t-root')).toHaveCSS('background-color', 'rgb(21, 23, 28)');
  await expectAccessible(popup);
  await expect(example.getByText('This part is in its own window.')).toBeVisible();
  await expectAccessible(page);
  // with the button: a window somebody closes brings the part back without an input here, a layout shift by definition
  const closed = popup.waitForEvent('close');
  await example.getByRole('button', { name: 'Bring it back' }).click();
  await closed;
  await expect(example.getByText('1 bids, shown in the page.')).toBeVisible();
});

test('UndockTabs: a panel stays in its window while the page shows another tab; leaving the page closes it', async ({
  page,
}) => {
  await page.goto('/#/components/UndockTabs');
  const example = page.locator('[data-testid=example]');
  await example.getByRole('tab', { name: 'Bids' }).click();
  const opens = page.waitForEvent('popup');
  await example.getByRole('button', { name: 'Open “Bids” in its own window' }).click();
  const popup = await opens;
  await example.getByRole('tab', { name: 'History' }).click();
  await expect(example.getByRole('tabpanel')).toHaveText('The history of the auction.');
  await expect(popup.getByText('The bids of the auction.')).toBeVisible();
  const closed = popup.waitForEvent('close');
  await page.reload();
  await closed;
  await expect(example.getByRole('tabpanel')).toHaveText('The details of the auction.');
});

test('PageWindows: a list stays in its window while the app goes on; a link followed there leads the app', async ({ page }) => {
  await page.goto('/#/components/PageWindows');
  const example = page.locator('[data-testid=example]');
  await expect(example.getByRole('row')).not.toHaveCount(0);
  const opens = page.waitForEvent('popup');
  await example.getByRole('button', { name: 'Open this page in its own window' }).click();
  const popup = await opens;
  await expect(popup).toHaveTitle('Auctions');
  await expect(example.getByText('This page is in its own window.')).toBeVisible();
  await expectAccessible(popup);
  await expectAccessible(page);
  // the list stays, the record opens in the app's window
  const record = popup.getByRole('row').nth(1).getByRole('link').first();
  await record.click();
  await expect(page).toHaveURL(/#\/components\/PageWindows\/auctions\/.+/);
  await expect(example.getByRole('button', { name: 'Open this page in its own window' })).toBeVisible();
  await expect(record).toBeVisible();
});

test('PlanView: a real mouse moves the sheet and then uses the card; the button prints a page per sheet', async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => undefined;
  });
  await page.goto('/#/components/PlanView');
  const example = page.locator('[data-testid=example]');
  const sheet = example.getByRole('img', { name: 'Ground floor' });
  const view = example.getByRole('group', { name: 'Ground floor: 7 entries' });
  await view.scrollIntoViewIfNeeded();
  await example.getByRole('button', { name: 'Zoom in' }).click();
  const place = async (of: Locator) => (await of.boundingBox()) ?? { x: NaN, y: NaN, width: NaN, height: NaN };
  const from = await place(sheet);
  const box = await place(view);
  const [x, y] = [box.x + box.width / 2, box.y + box.height * 0.8];
  await page.mouse.move(x, y);
  await page.mouse.down();
  // out of the view: the sheet keeps following
  await page.mouse.move(x - 40, y - 20, { steps: 4 });
  await page.mouse.move(x - 60, box.y + box.height + 30, { steps: 4 });
  await page.mouse.up();
  const to = await place(sheet);
  expect(Math.round(to.x - from.x)).toBe(-60);
  // a drag was no tap
  await expect(example.getByRole('application')).toHaveCount(0);
  await example.getByRole('link', { name: 'Door 1, Door, Inspection due soon' }).click();
  await example.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(example.getByRole('button', { name: 'Close', exact: true })).toHaveCount(0);

  // the two floors, and what has no spot of its own; nothing of the page around it. Sideways a name keeps its drawing too
  const margin = { top: '15mm', bottom: '15mm', left: '15mm', right: '15mm' };
  for (const landscape of [false, true]) {
    await example.getByRole('button', { name: 'Print' }).click();
    await expect(page.locator('.t-paper')).toBeAttached();
    const pdf = (await page.pdf({ format: 'A4', margin, landscape })).toString('latin1');
    expect(pdf.match(/\/Type \/Page\b/g)).toHaveLength(3);
  }
});

test('PlanView: the browser prints the whole sheet, also when somebody has zoomed in', async ({ page }) => {
  await page.goto('/#/components/PlanView');
  const example = page.locator('[data-testid=example]');
  for (let i = 0; i < 4; i++) await example.getByRole('button', { name: 'Zoom in' }).click();
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  const view = await example.getByRole('group', { name: 'Ground floor: 7 entries' }).boundingBox();
  const pins = await example.locator('[data-pin]').all();
  expect(pins).toHaveLength(5);
  for (const pin of pins) {
    const box = await pin.boundingBox();
    expect(box && view && box.x >= view.x && box.x + box.width <= view.x + view.width && box.y + box.height <= view.y + view.height).toBe(true);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

test('PlanView: a spot is tapped, seen and tapped again; everything is large enough for a finger', async ({ page }) => {
  await page.goto('/#/components/PlanView');
  const example = page.locator('[data-testid=example]');
  const sheet = example.getByRole('img', { name: 'Ground floor' });
  const spot = example.getByRole('application');
  const tap = async (x: number, y: number) => {
    await sheet.scrollIntoViewIfNeeded();
    const box = (await sheet.boundingBox()) ?? { x: NaN, y: NaN, width: NaN, height: NaN };
    await page.touchscreen.tap(box.x + x * box.width, box.y + y * box.height);
    await expect(spot).toBeVisible();
    // what is in the middle of the cross is the cross: the card is not over it
    return spot.evaluate((e) => {
      const b = e.getBoundingClientRect();
      return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === e;
    });
  };
  expect(await tap(0.2, 0.7)).toBe(true);
  await expect(example.getByText(/^(20|19\.\d|20\.\d) % from the left/)).toBeVisible();
  expect(await tap(0.5, 0.85)).toBe(true);
  await expect(example.getByText(/^(50|49\.\d|50\.\d) % from the left/)).toBeVisible();
  await expect(example.getByText('The arrow keys move it')).toBeHidden();
  const buttons = await example.locator('.t-plan button:visible:not(.t-plan-skip, [data-pin])').evaluateAll((all) => all.map((b) => [b.textContent.trim(), b.getBoundingClientRect().height]));
  expect(buttons.length).toBeGreaterThan(10);
  expect(buttons.filter(([, height]) => Number(height) < 44)).toEqual([]);
});
});
