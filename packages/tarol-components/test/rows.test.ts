import { flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { expectAccessible } from './axe.js';
import RowsTable from './fixtures/RowsTable.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});
function render<P extends Record<string, unknown>>(component: Component<P>, props: NoInfer<P>): void {
  app = mount(component, { target: document.body, props });
  flushSync();
}

const owners = 'Ada Lovelace, Ben Franklin, Clara Schumann, Dora Maar, Emil Nolde, Frida Kahlo, Gustav Klimt';
const systems = [
  { id: 's1', name: 'billing', components: 9, owners },
  { id: 's2', name: 'Atlas', components: 10, owners: 'Ada' },
  { id: 's3', name: 'catalogue', components: 9, owners: 'Ben' },
  { id: 's4', name: 'auth', components: 2, owners: 'Clara' },
];
const names = () => [...document.querySelectorAll('tbody tr')].map((r) => r.querySelector('td')?.textContent.trim());

describe('DataTable over rows in memory', () => {
  it('shows the rows in their order, renders the column text without a cell snippet, has no "load more"', async () => {
    render(RowsTable, { rows: systems });
    await expect.element(page.getByRole('gridcell', { name: 'billing' })).toBeInTheDocument();
    expect(names()).toEqual(['billing', 'Atlas', 'catalogue', 'auth']);
    expect(page.getByRole('button', { name: 'Load more' }).query()).toBeNull();
    expect(page.getByRole('columnheader', { name: 'Owners' }).element().querySelector('button')).toBeNull();
    await expectAccessible();
  });

  it('sorts by a column in the browser, a second click reverses it, aria-sort follows', async () => {
    render(RowsTable, { rows: systems });
    const name = page.getByRole('columnheader', { name: /Name/ });
    await expect.element(name).not.toHaveAttribute('aria-sort');
    await page.getByRole('button', { name: /^Name/ }).click();
    expect(names()).toEqual(['Atlas', 'auth', 'billing', 'catalogue']); // case-insensitive
    await expect.element(name).toHaveAttribute('aria-sort', 'ascending');
    await expect.element(page.getByTestId('sort')).toHaveTextContent('name ascending');
    await page.getByRole('button', { name: /^Name/ }).click();
    expect(names()).toEqual(['catalogue', 'billing', 'auth', 'Atlas']);
    await expect.element(name).toHaveAttribute('aria-sort', 'descending');
    await expectAccessible();
  });

  it('sorts numbers as numbers, starts in the column`s first direction, and keeps ties in input order', async () => {
    render(RowsTable, { rows: systems });
    await page.getByRole('button', { name: /^Components/ }).click();
    expect(names()).toEqual(['Atlas', 'billing', 'catalogue', 'auth']); // 10 > 9, ties billing before catalogue
    await expect
      .element(page.getByRole('columnheader', { name: /Components/ }))
      .toHaveAttribute('aria-sort', 'descending');
    await expect.element(page.getByRole('columnheader', { name: /Name/ })).not.toHaveAttribute('aria-sort');
    await page.getByRole('button', { name: /^Components/ }).click();
    expect(names()).toEqual(['auth', 'billing', 'catalogue', 'Atlas']); // reversed, ties still in input order
  });

  it('lets a wrap column break its text; other cells stay on one line', () => {
    render(RowsTable, { rows: systems });
    const long = page.getByRole('gridcell', { name: owners }).element();
    expect(getComputedStyle(long).whiteSpace).toBe('normal');
    expect(getComputedStyle(page.getByRole('gridcell', { name: 'billing' }).element()).whiteSpace).toBe('nowrap');
  });
});
