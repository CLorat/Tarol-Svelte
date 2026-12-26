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
