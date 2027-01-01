// What the sheets need can't be loaded (docs/migration/plans-2.md).
import { en } from '@clorat/tarol-design';
import '@clorat/tarol-design/tokens.css';
import { flushSync, mount, unmount } from 'svelte';
import { expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { fakeClient } from './fake.js';
import Sheets from './fixtures/Sheets.svelte';

vi.mock('../src/lib/plans/PlanSheetsEditor.svelte', () => {
  throw new Error('gone');
});

it('says that the sheets can’t be changed, and tries again', async () => {
  const app = mount(Sheets, {
    target: document.body,
    props: {
      client: fakeClient(0).client,
      server: { v: { plan: { sheets: [] } }, version: 1 },
      upload: () => Promise.resolve(''),
      picture: () => '',
      words: en,
    },
  });
  await expect.element(page.getByRole('alert')).toHaveTextContent('Plan: That did not work.');
  (page.getByRole('button', { name: 'Try again' }).element() as HTMLElement).click();
  flushSync();
  expect(document.querySelector('.t-sheets-wait')).not.toBeNull();
  await expect.element(page.getByRole('alert')).toHaveTextContent('Plan: That did not work.');
  await unmount(app);
});
