// The change history against a real Tarol-Net host (e2e/history-host: MapAudit over the in-memory store): an item is opened,
// renamed and retired through the generated client, and ChangeHistory shows three changes, newest first, labelled from the
// app's messages, after each change without a reload (own changes revalidate with Tarol-Read-After).
import { expectAccessible, expect, test } from './fixtures.js';

test('opening, renaming and retiring an item make three labelled changes', async ({ page }) => {
  await page.goto('/history.html');
  await page.getByRole('button', { name: 'Open item' }).click();
  const history = page.getByRole('list', { name: 'Change history' });
  const changes = history.locator(':scope > li');
  await expect(changes).toHaveCount(1);
  const opened = changes.nth(0);
  await expect(opened).toContainText('Item Lamp: Opened'); // the target by label(id), the event from the messages
  await expect(opened).toContainText('created');
  await expect(opened).toContainText('Kind: Lamp'); // enum.ItemKind.Light
  await expect(opened).toContainText('Name: Lamp');
  await expect(opened).toContainText('Tags: new, cheap');
  await expect(opened).toContainText('ada');

  await page.getByLabel('Name').fill('Desk lamp');
  await page.getByRole('button', { name: 'Rename' }).click();
  await expect(changes).toHaveCount(2);
  await expect(changes.nth(0)).toContainText('Renamed');
  await expect(changes.nth(0)).toContainText('Name: Lamp → to Desk lamp');

  await page.getByRole('button', { name: 'Retire' }).click();
  await expect(changes).toHaveCount(3);
  await expect(changes.nth(0)).toContainText('Retired'); // item.was_retired: a lifecycle step without fields
  await expect(changes.nth(0).locator('ul')).toHaveCount(0);
  await expect(changes.nth(2)).toContainText('Opened');
  const times = await history.locator('time').evaluateAll((ts) => ts.map((t) => t.getAttribute('datetime') ?? ''));
  expect(times.map((t) => Date.parse(t))).toEqual([...times.map((t) => Date.parse(t))].sort((a, b) => b - a));
  await expectAccessible(page);
});
