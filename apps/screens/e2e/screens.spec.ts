// ScreenApp against the rentals host: navigate, create, change, a refusal at its field, a confirmation, the reference
// picker, and a role without a command sees no button. The host keeps its data in memory for its lifetime, so every
// run uses its own bike codes.
import { expect, test, type Page } from '@playwright/test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const axePath = require.resolve('axe-core/axe.min.js');
const run = String(Date.now() % 1_000_000);
const bike = (n: number): string => `E${run}-${String(n)}`;

declare global {
  interface Window {
    axe: {
      run: (root: Element, o: unknown) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }>;
    };
  }
}

/** axe-core's WCAG 2.0–2.2 A/AA rules on the page: no violation. */
async function expectAccessible(page: Page): Promise<void> {
  await page.addScriptTag({ path: axePath });
  const violations = await page.evaluate(async () => {
    const r = await window.axe.run(document.body, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  });
  expect(violations).toEqual([]);
}

/** Opens the app as a user with roles (the host's development sign-in) at a route. */
async function open(page: Page, as: string, route = '/'): Promise<void> {
  await page.goto(`/?as=${as}#${route}`);
}

/** Starts a rental from the list as the rider ada; lands on its detail. */
async function startRental(page: Page, code: string): Promise<void> {
  await open(page, 'ada:rider', '/rentals');
  await page.getByRole('button', { name: 'Start rental' }).click();
  const dialog = page.getByRole('dialog', { name: 'Start rental' });
  await dialog.getByRole('textbox', { name: /^Bike/ }).fill(code);
  await dialog.getByRole('button', { name: 'Start rental' }).click();
  await expect(page.getByRole('heading', { level: 1, name: code })).toBeVisible();
}

test('navigation shows the screens of the roles, grouped, and an unknown route says so', async ({ page }) => {
  await open(page, 'ada:rider');
  const nav = page.getByRole('navigation', { name: 'Screens' });
  await expect(nav.getByRole('link')).toHaveText(['My rentals', 'Station']);
  await expect(page.getByRole('heading', { level: 1, name: 'My rentals' })).toBeVisible();
  await open(page, 'sam:staff');
  await expect(nav.getByRole('list', { name: 'Admin' }).getByRole('link')).toHaveText(['Invoices', 'Settings']);
  await nav.getByRole('link', { name: 'Invoices' }).click();
  await expect(page).toHaveURL(/#\/invoices$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Invoices' })).toBeVisible();
  await open(page, 'sam:staff', '/nowhere');
  await expect(page.getByRole('heading', { level: 1, name: 'This page does not exist.' })).toBeVisible();
  await expectAccessible(page);
});

test('creates a rental from the list and opens its detail', async ({ page }) => {
  await startRental(page, bike(1));
  await expect(page).toHaveURL(/#\/rentals\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('definition').filter({ hasText: /^ada$/ })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('link', { name: 'My rentals' }).click();
  await expect(page.getByRole('grid').getByRole('link', { name: bike(1) })).toBeVisible();
});

test('a taken bike is refused at the bike field (409 of a unique key)', async ({ page }) => {
  await startRental(page, bike(2));
  await open(page, 'ada:rider', '/rentals');
  await page.getByRole('button', { name: 'Start rental' }).click();
  const dialog = page.getByRole('dialog', { name: 'Start rental' });
  const field = dialog.getByRole('textbox', { name: /^Bike/ });
  await field.fill(bike(2).toLowerCase()); // the key ignores case
  await dialog.getByRole('button', { name: 'Start rental' }).click();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveAccessibleDescription(/The bike is out\./);
  await expectAccessible(page);
});

test('a bike code too long is refused in the browser, before a request', async ({ page }) => {
  await open(page, 'ada:rider', '/rentals');
  await page.getByRole('button', { name: 'Start rental' }).click();
  const dialog = page.getByRole('dialog', { name: 'Start rental' });
  const field = dialog.getByRole('textbox', { name: /^Bike/ });
  let posted = false;
  page.on('request', (r) => {
    if (r.method() === 'POST') posted = true;
  });
  await field.fill('X'.repeat(21));
  await dialog.getByRole('button', { name: 'Start rental' }).click();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  expect(posted).toBe(false);
});

test('changes a rental from its detail: a damage, confirmed when no listed kind fits', async ({ page }) => {
  await startRental(page, bike(3));
  await page.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Report damage' }).click();
  const dialog = page.getByRole('dialog', { name: 'Report damage' });
  await dialog.getByRole('combobox', { name: /^Kind/ }).selectOption({ label: 'Other' });
  await dialog.getByRole('button', { name: 'Report damage' }).click();
  // the backend asks once more (a 409 with `confirm`); the form offers to confirm
  await expect(dialog.getByText('None of the listed kinds fits?')).toBeVisible();
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('definition').filter({ hasText: 'Other' })).toBeVisible();
});

test('staff issue an invoice, picking the rental by its bike; a refusal without a field shows above the button', async ({
  page,
}) => {
  await startRental(page, bike(4));
  await open(page, 'sam:staff', '/invoices');
  await page.getByRole('button', { name: 'Issue invoice' }).click();
  const dialog = page.getByRole('dialog', { name: 'Issue invoice' });
  await dialog.getByRole('combobox', { name: /^Rental/ }).fill(bike(4));
  await dialog.getByRole('option', { name: bike(4) }).click();
  await dialog.getByRole('spinbutton', { name: /^Amount/ }).fill('12.50');
  await dialog.getByRole('button', { name: 'Issue invoice' }).click();
  // the rental is still out: Invoice.RentalNotReturned belongs to no field
  await expect(dialog.getByRole('alert')).toContainText('Only a returned rental is invoiced.');
  await expectAccessible(page);
});

test('a role without a command sees no button for it', async ({ page }) => {
  await startRental(page, bike(5));
  const detail = page.url().split('#')[1] ?? '';
  // staff may not start rentals: the list has no button
  await open(page, 'sam:staff', '/rentals');
  await expect(page.getByRole('heading', { level: 1, name: 'My rentals' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start rental' })).toHaveCount(0);
  // a rider without the right to issue invoices: no button on the screen (the link to it still works; the server decides)
  await open(page, 'ada:rider', '/invoices');
  await expect(page.getByRole('heading', { level: 1, name: 'Invoices' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Issue invoice' })).toHaveCount(0);
  // staff may change any rental: the menu lists both changes
  await open(page, 'sam:staff', detail);
  await page.getByRole('button', { name: 'Actions' }).click();
  await expect(page.getByRole('menuitem')).toHaveText(['Return bike', 'Report damage']);
});
