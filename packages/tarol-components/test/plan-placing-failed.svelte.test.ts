// What placing needs can't be loaded, e.g. a page that is older than the server's files (docs/migration/plans-2.md).
import { flushSync, mount, unmount } from 'svelte';
import { expect, it, vi } from 'vitest';
import '@clorat/tarol-design/tokens.css';
import { page, userEvent } from 'vitest/browser';
import PlanView from '../src/lib/plans/PlanView.svelte';

vi.mock('../src/lib/plans/PlanPlacing.svelte', () => {
  throw new Error('gone');
});

it('says that placing did not work, and leaves the plan as it was', async () => {
  await page.viewport(1100, 900);
  const given = {
    label: 'Building',
    sheets: [{ id: 'a', name: 'Ground floor', src: 'data:image/svg+xml,<svg/>', width: 20, height: 10 }],
    items: [{ key: 'c', name: 'Camera 1' }],
    onplace: vi.fn(),
  };
  const app = mount(PlanView, { target: document.body, props: given });
  flushSync();
  await userEvent.click(page.getByText(/^Not placed yet/).first());
  await userEvent.click(page.getByRole('button', { name: 'Place Camera 1', exact: true }));
  await expect.element(page.getByRole('alert')).toHaveTextContent('That did not work.');
  await expect.element(page.getByRole('button', { name: 'Place Camera 1', exact: true })).toBeVisible();
  expect(given.onplace).not.toHaveBeenCalled();
  await unmount(app);
});
