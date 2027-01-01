// A list whose model says what it is searched in (`search` of the read): the box above the list and a reference's box ask the
// server (fixtures/Depots.svelte), whose lists take `q` as Tarol-Net's [Contains] does.
import type { ReadOptions, Result, TarolClient } from '@clorat/tarol-client';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import type { ScreenAppModel } from '../src/lib/index.js';
import { expectAccessible } from './axe.js';
import { typeNow } from './fake.js';
import Depots from './fixtures/Depots.svelte';
import { depotsClient } from './fixtures/depots.js';
import Picker from './fixtures/Picker.svelte';

let app: ReturnType<typeof mount> | undefined;
beforeEach(() => page.viewport(1024, 900));
afterEach(async () => {
  vi.useRealTimers();
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  location.hash = '';
});

type Row = Readonly<Record<string, string>>;
const ok = <T>(value: T): Result<T> => ({
  ok: true,
  value,
  status: 200,
  replayed: false,
  stale: false,
  notModified: false,
});
const people: Row[] = [
  { id: 'p1', name: 'Ada', key: 'a-1' },
  { id: 'p2', name: 'Ben', key: 'b-2' },
  // behind the first page
  { id: 'p3', name: 'Cleo', key: 'c-3' },
  { id: 'p4', name: 'Zeno', key: 'z-4' },
  { id: 'p5', name: 'Zenobia', key: 'z-5' },
];
const depots: Row[] = [
  { id: 'd1', name: 'North', state: 'Open' },
  { id: 'd2', name: 'South', state: 'Open' },
];

/** The depot's server with lists that are searched; a list of people shows the first two rows until somebody searches. */
function server() {
  const base = depotsClient();
  const asked: { path: string; q: unknown; limit: unknown }[] = [];
  const gate: { wait?: Promise<unknown>; refuse?: boolean } = {};
  const client: TarolClient = {
    ...base.client,
    async read<T>(path: string, o?: ReadOptions): Promise<Result<T>> {
      const q = o?.query?.['q'];
      const rows = path === '/people' ? people : path === '/depots' ? depots : undefined;
      if (!rows) return base.client.read<T>(path, o);
      asked.push({ path, q, limit: o?.query?.['limit'] });
      if (typeof q !== 'string') {
        const first = path === '/people' ? rows.slice(0, 2) : rows;
        return ok({ items: first, next: first.length < rows.length ? 'more' : null, total: rows.length }) as Result<T>;
      }
      await gate.wait;
      if (o?.signal?.aborted) throw new DOMException('aborted', 'AbortError');
      if (gate.refuse) return { ok: false, status: 500, violation: { kind: 'error', code: 'Server' } };
      const found = rows.filter((r) => ['name', 'key'].some((c) => r[c]?.toLowerCase().includes(q.toLowerCase())));
      return ok({ items: found, next: null, total: found.length }) as Result<T>;
    },
  };
  return { ...base, client, asked, gate, searched: () => asked.flatMap((a) => (typeof a.q === 'string' ? [a.q] : [])) };
}

const searchable =
  (list: string, search: readonly string[]) =>
  (a: ScreenAppModel): ScreenAppModel => ({
    ...a,
    reads: { ...a.reads, [list]: { kind: 'list', aggregate: 'Depot', ...a.reads[list], search } },
  });

describe('a list that can be searched', () => {
  const show = (change?: (a: ScreenAppModel) => ScreenAppModel, page = '#/depots') => {
    const s = server();
    location.hash = page;
    app = mount(Depots, { target: document.body, props: { client: s.client, change } });
    flushSync();
    return s;
  };

  it('has a box that sends what is typed as q, without the spaces around it', async () => {
    const s = show(searchable('depots', ['name', 'manager']));
    const box = page.getByRole('searchbox', { name: 'Search' });
    // the columns' own labels, a hidden one's too: it is searched all the same
    await expect.element(box).toHaveAttribute('placeholder', 'Search: Name, Manager');
    await expect.element(page.getByRole('link', { name: 'South' })).toBeInTheDocument();
    await userEvent.type(box, ' sou ');
    await expect.element(page.getByRole('link', { name: 'North' })).not.toBeInTheDocument();
    await expect.element(page.getByRole('link', { name: 'South' })).toBeInTheDocument();
    await expect.element(page.getByText('1 of 1')).toBeInTheDocument();
    expect(s.searched().at(-1)).toBe('sou');
    await expect.element(box).toHaveValue(' sou ');
    await userEvent.type(box, 'x');
    await expect.element(page.getByText('No matches.')).toBeInTheDocument();
    await expect.element(box).toHaveFocus();
    await expectAccessible();
    // spaces alone search nothing
    await userEvent.fill(box, '  ');
    await expect.element(page.getByRole('link', { name: 'North' })).toBeInTheDocument();
    expect(s.asked.at(-1)?.q).toBeUndefined();
  });

  it('says that a search failed, above rows that are no answer to it', async () => {
    const s = show(searchable('depots', ['name']));
    await expect.element(page.getByRole('link', { name: 'South' })).toBeInTheDocument();
    s.gate.refuse = true;
    const box = page.getByRole('searchbox', { name: 'Search' });
    await userEvent.type(box, 'sou');
    await expect.element(page.getByRole('alert')).toHaveTextContent('Something went wrong.');
    await expect.element(page.getByRole('link', { name: 'North' })).toBeInTheDocument();
    await expectAccessible();
    s.gate.refuse = false;
    await userEvent.type(box, 't');
    await expect.element(page.getByRole('link', { name: 'North' })).not.toBeInTheDocument();
    expect(page.getByRole('alert').query()).toBeNull();
  });

  it('has the box above a list inside another page too', async () => {
    const s = show(searchable('depots', ['name']), '#/inside');
    await userEvent.type(page.getByRole('searchbox', { name: 'Search' }), 'sou');
    await expect.element(page.getByRole('link', { name: 'North' })).not.toBeInTheDocument();
    expect(s.asked.at(-1)?.q).toBe('sou');
  });

  it('has none where the model says nothing about a search', async () => {
    show();
    await expect.element(page.getByRole('link', { name: 'South' })).toBeInTheDocument();
    expect(page.getByRole('searchbox').query()).toBeNull();
  });
});

describe('a reference to a list that can be searched', () => {
  /** Opens the form that changes the depot. */
  const open = async (search: readonly string[] | null = ['name', 'key']) => {
    const s = server();
    location.hash = '#/depots/d1';
    const change = search ? searchable('people', search) : undefined;
    app = mount(Depots, { target: document.body, props: { client: s.client, change } });
    flushSync();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Change' }).click();
    const dialog = page.getByRole('dialog');
    await expect.element(dialog.getByRole('combobox', { name: 'Manager' })).toHaveValue('Ada');
    const save = dialog.getByRole('button', { name: 'Change', exact: true });
    return { s, dialog, save, manager: dialog.getByRole('combobox', { name: 'Manager' }) };
  };
  const option = (name: string) => page.getByRole('option', { name, exact: true });
  const body = (s: ReturnType<typeof server>) => s.sent.at(-1)?.body as Record<string, unknown> | undefined;

  it('finds a row behind the first page by any text searched, and keeps its name', async () => {
    const { s, dialog, save, manager } = await open();
    await userEvent.fill(manager, 'c-3');
    await option('Cleo').click();
    await expect.element(manager).toHaveValue('Cleo');
    // the list opened again is the first page, with the one chosen in it
    await userEvent.click(manager);
    await expect.element(option('Ben')).toBeVisible();
    await expect.element(option('Cleo')).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(dialog.getByRole('textbox', { name: 'Name' }));
    await expect.element(manager).toHaveValue('Cleo');
    await save.click();
    await expect.poll(() => body(s)?.['manager']).toBe('p3');
    expect(s.searched()).toEqual(['c-3']);
  });

  it('doesn’t search again for what was chosen from when the form is saved at once', async () => {
    const { s, save, manager } = await open();
    await userEvent.fill(manager, 'c-3');
    await expect.element(option('Cleo')).toBeVisible();
    const click = (what: Element): void => {
      (what as HTMLElement).click();
      flushSync();
    };
    click(option('Cleo').element());
    click(save.element());
    await expect.poll(() => body(s)?.['manager']).toBe('p3');
    // what is on the page is read again after a change
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    expect(s.searched()).toEqual(['c-3']);
  });

  it('asks once the typing pauses', async () => {
    const { s, manager } = await open();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const pause = (ms: number) => {
      vi.advanceTimersByTime(ms);
      flushSync();
    };
    typeNow(manager, 'zen');
    pause(149);
    typeNow(manager, 'zeno');
    pause(149);
    expect(s.searched()).toEqual([]);
    pause(1);
    expect(s.searched()).toEqual(['zeno']);
    // a part of the list is enough to choose from
    expect(s.asked.at(-1)?.limit).toBe(50);
  });

  it('offers nothing that answers an older text', async () => {
    const { s, manager } = await open();
    await userEvent.fill(manager, 'zen');
    await expect.element(option('Zeno')).toBeVisible();
    let answer!: () => void;
    s.gate.wait = new Promise<void>((done) => (answer = done));
    await userEvent.type(manager, 'ob');
    // the option before would move away under the arrow
    await expect.element(option('Zeno')).not.toBeInTheDocument();
    await expect.element(page.getByText('Loading…')).toBeVisible();
    await expect.poll(() => s.searched().at(-1)).toBe('zenob');
    answer();
    await expect.element(option('Zenobia')).toBeVisible();
    // the only one there is: the server sent every match
    await userEvent.keyboard('{Enter}');
    await expect.element(manager).toHaveValue('Zenobia');
    expect(s.sent).toEqual([]);
  });

  it('chooses with Enter pressed before the answer is there', async () => {
    const { s, manager } = await open();
    await userEvent.fill(manager, 'zenob');
    await userEvent.keyboard('{Enter}');
    await expect.element(manager).toHaveValue('Zenobia');
    expect(s.sent).toEqual([]);
  });

  it('keeps what is typed when it starts with the name of the choice', async () => {
    const { manager } = await open();
    await userEvent.fill(manager, 'zeno');
    await option('Zeno').click();
    await userEvent.fill(manager, 'Zen');
    await expect.element(option('Zenobia')).toBeVisible();
    // the choice's name, and the next letter before the answer to it
    typeNow(manager, 'Zeno');
    await userEvent.keyboard('b');
    await expect.element(option('Zeno')).not.toBeInTheDocument();
    await expect.element(option('Zenobia')).toBeVisible();
    await expect.element(manager).toHaveValue('Zenob');
  });

  it('offers a row once that an answer and the first page have', async () => {
    const { manager } = await open();
    await userEvent.fill(manager, 'b-2');
    await option('Ben').click();
    await expect.element(manager).toHaveValue('Ben');
    await userEvent.click(manager);
    await expect.element(option('Ada')).toBeVisible();
    expect(
      [...document.querySelectorAll('.t-listbox:popover-open [role=option]')].map((o) => o.textContent.trim()),
    ).toEqual(['Ada', 'Ben']);
  });

  it('shows the choice again when the box is left with another text in it', async () => {
    const { s, dialog, save, manager } = await open();
    await userEvent.fill(manager, 'zeno');
    await expect.element(option('Zeno')).toBeVisible();
    await userEvent.click(dialog.getByRole('textbox', { name: 'Name' }));
    await expect.element(manager).toHaveValue('Ada');
    await userEvent.fill(dialog.getByRole('textbox', { name: 'Name' }), 'East');
    await save.click();
    await expect.poll(() => body(s)?.['manager']).toBe('p1');
  });

  it('adds several, each by its name', async () => {
    const { s, dialog, save } = await open();
    const partners = dialog.getByRole('combobox', { name: 'Partners' });
    for (const [text, name] of [
      ['cle', 'Cleo'],
      ['z-4', 'Zeno'],
    ] as const) {
      await userEvent.fill(partners, text);
      await option(name).click();
      await expect.element(partners).toHaveValue('');
    }
    const chosen = dialog.getByRole('list', { name: 'Partners' });
    await expect.element(chosen.getByRole('button', { name: 'Remove Cleo' })).toBeVisible();
    await expect.element(chosen.getByRole('button', { name: 'Remove Zeno' })).toBeVisible();
    await expectAccessible();
    await save.click();
    await expect.poll(() => body(s)?.['partners']).toEqual(['p1', 'p3', 'p4']);
  });

  it('looks among the rows it has while the search fails, and says so where none fits', async () => {
    const { s, manager } = await open();
    s.gate.refuse = true;
    await userEvent.fill(manager, 'cleo');
    await expect.element(page.getByRole('status').getByText('Something went wrong.')).toBeVisible();
    expect(page.getByText('No matches.').query()).toBeNull();
    await userEvent.fill(manager, 'be');
    await option('Ben').click();
    await expect.element(manager).toHaveValue('Ben');
    expect(s.searched()).toEqual(['cleo', 'be']);
  });

  it('asks for as many characters as the server takes', async () => {
    const { s, manager } = await open();
    await userEvent.fill(manager, 'z'.repeat(120));
    await expect.poll(() => s.searched()).toEqual(['z'.repeat(100)]);
  });

  it.each([
    ['the list is not searched', null],
    ['the name it shows is not searched', ['key']],
  ])('looks among the rows it has where %s', async (_, search) => {
    const { s, manager } = await open(search);
    await userEvent.fill(manager, 'be');
    await option('Ben').click();
    await expect.element(manager).toHaveValue('Ben');
    expect(s.searched()).toEqual([]);
  });
});

describe('a box of an app over a list', () => {
  it('waits with Enter for the answer to what is typed, and never takes the one found before', async () => {
    const s = server();
    app = mount(Picker, { target: document.body, props: { client: s.client, wait: 100 } });
    const box = page.getByRole('combobox', { name: 'Person' });
    await box.fill('ada');
    await expect.element(page.getByRole('option', { name: 'Ada' })).toBeVisible();
    await box.fill('ben');
    await userEvent.keyboard('{Enter}');
    await expect.element(page.getByTestId('chosen')).not.toHaveTextContent('nobody');
    await expect.element(page.getByTestId('chosen')).toHaveTextContent('p2');
    await expect.element(box).toHaveValue('Ben');
    expect(s.searched()).toEqual(['ada', 'ben']);
  });
});
