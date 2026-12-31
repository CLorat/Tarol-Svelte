// What the model says beyond names and types: a column that is not shown, the states a command can be called in and its help
// (fixtures/Depots.svelte).
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import type { ScreenAppModel, UserResolver } from '../src/lib/index.js';
import { expectAccessible } from './axe.js';
import Depots from './fixtures/Depots.svelte';
import { depotsClient } from './fixtures/depots.js';

let app: ReturnType<typeof mount> | undefined;
beforeEach(() => page.viewport(1024, 768));
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  location.hash = '';
});

function render(hash: string, change?: (app: ScreenAppModel) => ScreenAppModel, users?: UserResolver) {
  const c = depotsClient();
  location.hash = hash;
  app = mount(Depots, { target: document.body, props: { client: c.client, change, users } });
  flushSync();
  return c;
}

const menu = async (): Promise<string[]> => {
  await page.getByRole('button', { name: 'Actions' }).click();
  await expect.element(page.getByRole('menuitem').first()).toBeInTheDocument();
  return page
    .getByRole('menuitem')
    .elements()
    .map((e) => e.textContent.trim());
};
const headers = (): string[] =>
  page
    .getByRole('columnheader')
    .elements()
    .map((e) => e.textContent.trim());

it('leaves a hidden column out of a list, and does not read what only that column would name', async () => {
  const c = render('#/depots');
  await expect.element(page.getByRole('link', { name: 'North' })).toHaveAttribute('href', '#/depots/d1');
  expect(headers()).toEqual(['Name', 'State']);
  expect(c.reads).not.toContain('/people');
});

it('asks for the name of a user only where the column is shown', async () => {
  const asked: string[] = [];
  const names: UserResolver = (ids) => {
    asked.push(...ids);
    return Promise.resolve(new Map());
  };
  const columns = (list: readonly (string | { name: string; hidden: true })[]) => (a: ScreenAppModel) => ({
    ...a,
    reads: { ...a.reads, depots: { kind: 'list' as const, aggregate: 'Depot', columns: list, users: ['manager'] } },
  });
  render('#/depots', columns(['name', { name: 'manager', hidden: true }]), names);
  await expect.element(page.getByRole('link', { name: 'North' })).toBeInTheDocument();
  await new Promise((r) => setTimeout(r, 50));
  expect(asked).toEqual([]);
  if (app) await unmount(app);
  document.body.innerHTML = '';
  render('#/depots', columns(['name', 'manager']), names);
  await expect.poll(() => asked).toEqual(['p1']);
});

it('shows a copied name whose reference is hidden, and a reference whose copied name is', async () => {
  const columns = (hidden: string) => (a: ScreenAppModel) => ({
    ...a,
    reads: {
      ...a.reads,
      depots: {
        kind: 'list' as const,
        aggregate: 'Depot',
        columns: ['name', 'manager', 'state'].map((name) => (name === hidden ? { name, hidden: true as const } : name)),
        copies: { state: 'manager' },
        references: { manager: 'Person' },
      },
    },
  });
  render('#/depots', columns('manager'));
  await expect.element(page.getByRole('link', { name: 'North' })).toBeInTheDocument();
  expect(headers()).toEqual(['Name', 'State']);
  if (app) await unmount(app);
  document.body.innerHTML = '';
  render('#/depots', columns('state'));
  await expect.element(page.getByRole('gridcell', { name: 'Ada' })).toBeInTheDocument();
  expect(headers()).toEqual(['Name', 'Manager']);
});

it('offers only what the state of the record allows, in the menu and on the rows, and again after it changed', async () => {
  const c = render('#/depots/d1');
  const free = page.getByRole('table', { name: 'Docks' }).getByRole('button', { name: 'Free' });
  await expect.element(free).toBeInTheDocument();
  expect(await menu()).toEqual(['Change', 'Close']);
  await page.getByRole('menuitem', { name: 'Close' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).last().click();
  await expect.poll(() => page.getByRole('dialog').query()).toBeNull();
  await expect.element(free).not.toBeInTheDocument();
  await expect.element(page.getByRole('button', { name: 'Actions' })).toHaveFocus();
  expect(await menu()).toEqual(['Change', 'Open again']);
  await userEvent.keyboard('{Escape}');
  // somebody else opens it: the page knows once it has read again
  c.save({ state: 'Open' });
  window.dispatchEvent(new Event('focus'));
  await expect.element(free).toBeInTheDocument();
  expect(await menu()).toEqual(['Change', 'Close']);
});

it('keeps the place of the keyboard when the state leaves no command', async () => {
  render('#/depots/d1', (a) => ({ ...a, actions: (s) => s.actions.filter((x) => x.request === 'closeDepot') }));
  await expect.element(page.getByRole('button', { name: 'Actions' })).toBeInTheDocument();
  expect(await menu()).toEqual(['Close']);
  await userEvent.keyboard('{Enter}');
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).last().click();
  await expect.poll(() => page.getByRole('dialog').query()).toBeNull();
  await expect.element(page.getByRole('button', { name: 'Actions' })).not.toBeInTheDocument();
  await expect.poll(() => document.activeElement?.closest('.t-detail-actions')).not.toBeNull();
  await expectAccessible();
});

it('keeps the place of the keyboard when somebody else changes the state', async () => {
  const c = render('#/depots/d1', (a) => ({ ...a, actions: (s) => s.actions.filter((x) => x.states) }));
  const actions = page.getByRole('button', { name: 'Actions' });
  const others = (state: string): void => {
    c.save({ state });
    window.dispatchEvent(new Event('focus'));
  };
  await expect.element(actions).toBeInTheDocument();
  // the menu is open on the command that goes away
  expect(await menu()).toEqual(['Close']);
  await expect.element(page.getByRole('menuitem', { name: 'Close' })).toHaveFocus();
  others('Closed');
  await expect.element(page.getByRole('menuitem', { name: 'Open again' })).toBeInTheDocument();
  await expect.element(actions).toHaveFocus();
  // no command is left
  others('Sold');
  await expect.element(actions).not.toBeInTheDocument();
  expect(document.activeElement?.closest('.t-detail-actions')).not.toBeNull();
  await expectAccessible();
  // and nobody is brought there who is somewhere else
  const link = page.getByRole('navigation').getByRole('link').first();
  link.element().focus();
  others('Open');
  await expect.element(actions).toBeInTheDocument();
  others('Sold');
  await expect.element(actions).not.toBeInTheDocument();
  await expect.element(link).toHaveFocus();
  link.element().blur();
  others('Open');
  await expect.element(actions).toBeInTheDocument();
  others('Sold');
  await expect.element(actions).not.toBeInTheDocument();
  expect(document.activeElement).toBe(document.body);
});

it('offers every command when the model or the view names no state', async () => {
  render('#/depots/d1', (a) => ({
    ...a,
    actions: (s) => s.actions.map(({ request, label, aggregate, kind }) => ({ request, label, aggregate, kind })),
  }));
  await expect.element(page.getByRole('button', { name: 'Actions' })).toBeInTheDocument();
  expect(await menu()).toEqual(['Change', 'Close', 'Open again']);
  if (app) await unmount(app);
  document.body.innerHTML = '';
  const c = render('');
  c.save({ state: undefined });
  location.hash = '#/depots/d1';
  await expect.element(page.getByRole('button', { name: 'Actions' })).toBeInTheDocument();
  expect(await menu()).toEqual(['Change', 'Close', 'Open again']);
});

it("shows a command's help in its dialog and reads it out with the title", async () => {
  render('#/depots/d1');
  await expect.element(page.getByRole('button', { name: 'Actions' })).toBeInTheDocument();
  await menu();
  await page.getByRole('menuitem', { name: 'Close' }).click();
  const dialog = page.getByRole('dialog', { name: 'Close' });
  const help = 'Nothing can be delivered to a closed depot. It can be opened again.';
  await expect.element(dialog.getByText(help)).toBeVisible();
  await expect.element(dialog).toHaveAccessibleDescription(help);
  await expectAccessible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  // a command without one describes nothing
  await menu();
  await page.getByRole('menuitem', { name: 'Change' }).click();
  await expect.element(page.getByRole('dialog', { name: 'Change' })).toBeInTheDocument();
  expect(page.getByRole('dialog').element().hasAttribute('aria-describedby')).toBe(false);
});

it('shows the help of a command that creates, too', async () => {
  render('#/depots');
  await page.getByRole('button', { name: 'Open a depot' }).click();
  await expect.element(page.getByRole('dialog')).toHaveAccessibleDescription('It gets no address yet.');
  await expect.element(page.getByRole('dialog').getByRole('textbox', { name: 'Name' })).toHaveFocus();
});
