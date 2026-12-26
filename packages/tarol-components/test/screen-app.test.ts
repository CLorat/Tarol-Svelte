// ScreenApp and its defaults (list, detail, command form) over the rentals example's generated files, against a client
// double that keeps the rentals in memory. Each default renders from the model alone and passes axe.
import type { ChangeRequest, ReadOptions, Result, TarolClient } from '@clorat/tarol-client';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { expectAccessible } from './axe.js';
import Screens from './fixtures/Screens.svelte';

let app: ReturnType<typeof mount> | undefined;
// wide enough for the navigation beside the page; the phone's site menu is shell.test.ts's
beforeEach(() => page.viewport(1024, 768));
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  location.hash = '';
});

const ok = <T>(value: T, status = 200, version?: number): Result<T> => ({
  ok: true,
  value,
  status,
  replayed: false,
  stale: false,
  notModified: false,
  ...(version === undefined ? {} : { version }),
});

type Row = Record<string, unknown>;

/** The rentals backend in memory: two rentals, one invoice and the settings; changes answer by `answer`. */
function rentalsClient() {
  const rentals: Row[] = [
    { id: 'r1', rider: 'ada', bike: 'B-1', startedAt: '2026-12-01T10:00:00Z', returnedAt: null, amountDue: null },
    { id: 'r2', rider: 'ben', bike: 'B-2', startedAt: '2026-12-02T10:00:00Z', returnedAt: null, amountDue: null },
  ].map((r) => ({ ...r, overdueFee: 0, state: 'Active', accessories: [], history: [], noteTexts: [] }));
  const invoices: Row[] = [{ id: 'i1', rental: 'r1', rentalBike: 'B-1', amount: 12.5, paid: false, state: 'Open' }];
  const reads: { path: string; query: Record<string, unknown> }[] = [];
  const changes: ChangeRequest[] = [];
  const listeners = new Set<() => void>();
  let answer: (r: ChangeRequest) => Result<unknown> = () => ok(undefined);
  const client: TarolClient = {
    read<T>(path: string, o?: ReadOptions) {
      const query = o?.query ?? {};
      reads.push({ path, query });
      const page = (items: Row[]) => {
        const state = query['state'];
        const filtered = typeof state === 'string' ? items.filter((i) => i['state'] === state) : items;
        return ok({ items: filtered, next: null, total: filtered.length }) as Result<T>;
      };
      // my rentals are ada's (the caller's), the station's are everyone's
      if (path === '/my/rentals') return Promise.resolve(page(rentals.filter((r) => r['rider'] === 'ada')));
      if (path === '/station-rentals') return Promise.resolve(page(rentals));
      if (path === '/invoices') return Promise.resolve(page(invoices));
      if (path === '/settings/rentals')
        return Promise.resolve(
          ok({ id: 's', overdueAfter: '1.00:00:00', damageWindow: '00:30:00' }, 200, 3) as Result<T>,
        );
      // the rental's photo (a file view, read with ?link): r1 has one, r2 none
      if (path.endsWith('/photo'))
        return Promise.resolve(
          (path === '/rentals/r1/photo' && 'link' in query
            ? ok({ url: '/tarol/files/t/f1?sig=s', expiresAt: '2026-12-19T12:05:00Z' })
            : { ok: false, status: 404, violation: { kind: 'error', code: 'File.NotFound' } }) as Result<T>,
        );
      const [, kind, id] = path.split('/');
      const found = (kind === 'rentals' ? rentals : invoices).find((x) => x['id'] === id);
      return Promise.resolve(
        (found
          ? ok({ ...found, note: null, damages: [] }, 200, 2)
          : { ok: false, status: 404, violation: { kind: 'error', code: 'Rental.NotFound' } }) as Result<T>,
      );
    },
    change<T>(r: ChangeRequest) {
      changes.push(r);
      const result = answer(r);
      if (result.ok) for (const l of listeners) l();
      return Promise.resolve(result as Result<T>);
    },
    url: (p) => p,
    invalidate: () => undefined,
    run: () => Promise.reject(new Error('no operation')),
    onChange: (l) => {
      const f = () => {
        l({ method: 'POST', path: '/rentals' });
      };
      listeners.add(f);
      return () => listeners.delete(f);
    },
    position: null,
  };
  return {
    client,
    reads,
    changes,
    rentals,
    answerWith(f: (r: ChangeRequest) => Result<unknown>) {
      answer = f;
    },
  };
}

function render(
  client: TarolClient,
  roles: readonly string[],
  hash = '',
  overrides = false,
  base?: string,
  photo = false,
  detailPhoto = false,
  scan = false,
  editPhoto = false,
  windows = false,
): void {
  location.hash = hash;
  app = mount(Screens, {
    target: document.body,
    props: {
      client,
      roles,
      overrides,
      ...(base ? { base } : {}),
      ...(photo ? { photo } : {}),
      ...(detailPhoto ? { detailPhoto } : {}),
      ...(scan ? { scan } : {}),
      ...(editPhoto ? { editPhoto } : {}),
      ...(windows ? { windows } : {}),
    },
  });
  flushSync();
}

describe('ScreenApp', () => {
  it('shows the screens the roles may open, grouped, and opens the first one', async () => {
    const c = rentalsClient();
    render(c.client, ['staff']);
    const nav = page.getByRole('navigation', { name: 'Screens' });
    await expect.element(nav.getByRole('link', { name: 'My rentals' })).toHaveAttribute('aria-current', 'page');
    await expect.element(nav.getByRole('list', { name: 'Admin' })).toHaveTextContent('InvoicesSettings');
    await expect.element(page.getByRole('heading', { level: 1, name: 'My rentals' })).toBeInTheDocument();
    await expectAccessible();
  });

  it('hides what a role may not use: screens, the creating button and the changes', async () => {
    const c = rentalsClient();
    render(c.client, ['rider'], '#/invoices/i1');
    const nav = page.getByRole('navigation', { name: 'Screens' });
    await expect.element(nav.getByRole('link', { name: 'My rentals' })).toBeInTheDocument();
    expect(nav.getByRole('link', { name: 'Invoices' }).elements()).toHaveLength(0);
    // the rider may read the invoice's screen by its link (the server decides), but has no action there
    await expect.element(page.getByRole('heading', { level: 1, name: 'B-1' })).toBeInTheDocument();
    expect(page.getByRole('button', { name: 'Actions' }).elements()).toHaveLength(0);
  });

  it('shows a creating action only to the roles that may run it', async () => {
    const c = rentalsClient();
    render(c.client, ['rider'], '#/rentals');
    await expect.element(page.getByRole('button', { name: 'Start rental' })).toBeInTheDocument();
    if (app) await unmount(app);
    // staff may not start a rental (only riders may): the same screen without the button
    render(c.client, ['staff'], '#/rentals');
    await expect.element(page.getByRole('grid').getByRole('link', { name: 'B-1' })).toBeInTheDocument();
    expect(page.getByRole('button', { name: 'Start rental' }).elements()).toHaveLength(0);
  });

  it('routes by the hash, and says when a page does not exist', async () => {
    const c = rentalsClient();
    render(c.client, ['staff'], '#/nowhere');
    await expect
      .element(page.getByRole('heading', { level: 1, name: 'This page does not exist.' }))
      .toBeInTheDocument();
    await page.getByRole('link', { name: 'Go to the start page' }).click();
    await expect.element(page.getByRole('heading', { level: 1, name: 'My rentals' })).toBeInTheDocument();
    await expectAccessible();
  });

  it('takes the app’s overrides: an extra route, a whole screen, a cell, an aside and a form input', async () => {
    const c = rentalsClient();
    render(c.client, ['staff'], '#/map/north', true);
    await expect.element(page.getByRole('heading', { level: 1, name: 'Map of north' })).toBeInTheDocument();
    location.hash = '#/settings';
    await expect.element(page.getByRole('heading', { level: 1, name: 'Own settings page' })).toBeInTheDocument();
    location.hash = '#/rentals';
    await expect.element(page.getByTestId('state').first()).toHaveTextContent('Active!');
    location.hash = '#/rentals/r1';
    await expect.element(page.getByTestId('aside')).toHaveTextContent('Aside of B-1');
    location.hash = '#/invoices';
    await page.getByRole('button', { name: 'Issue invoice' }).click();
    await expect.element(page.getByTestId('amount')).toHaveTextContent('Amount at amount');
  });

  it('shows a screen’s icon before its title, hidden from assistive technology, and none for the others', async () => {
    const c = rentalsClient();
    render(c.client, ['staff'], '#/rentals', true);
    const nav = page.getByRole('navigation', { name: 'Screens' });
    const mine = nav.getByRole('link', { name: 'My rentals', exact: true });
    await expect.element(mine.getByTestId('icon')).toBeInTheDocument();
    expect(mine.getByTestId('icon').element().closest('[aria-hidden="true"]')).not.toBeNull();
    // AppShell sizes it with the text (1.25em)
    expect(mine.getByTestId('icon').element().getBoundingClientRect().width).toBeGreaterThan(0);
    expect(nav.getByRole('link', { name: 'Station' }).element().querySelector('svg')).toBeNull();
    await expectAccessible();
  });

  it('renders the icon the model names through one snippet, and lets icons win for its screen', async () => {
    const c = rentalsClient();
    render(c.client, ['staff'], '#/rentals', true);
    const nav = page.getByRole('navigation', { name: 'Screens' });
    const invoices = nav.getByRole('link', { name: 'Invoices' });
    await expect.element(invoices.getByTestId('named-icon')).toHaveAttribute('data-name', 'invoice');
    expect(invoices.getByTestId('named-icon').element().closest('[aria-hidden="true"]')).not.toBeNull();
    // MyRentalsScreen has an entry in icons: that one shows, not the snippet
    const mine = nav.getByRole('link', { name: 'My rentals', exact: true });
    await expect.element(mine.getByTestId('icon')).toBeInTheDocument();
    expect(mine.element().querySelector('[data-testid="named-icon"]')).toBeNull();
    await expectAccessible();
  });
});

describe('ScreenApp on a phone (Tarol Workbook WS-6)', () => {
  it('navPosition="bottom" puts the menu in a bar at the bottom of the viewport, the page above it', async () => {
    await page.viewport(360, 740);
    location.hash = '#/rentals';
    const c = rentalsClient();
    app = mount(Screens, {
      target: document.body,
      props: { client: c.client, roles: ['staff'], overrides: true, navPosition: 'bottom' },
    });
    flushSync();
    const nav = page.getByRole('navigation', { name: 'Screens' });
    await expect.element(nav.getByRole('link', { name: 'My rentals' })).toBeInTheDocument();
    const bar = nav.element().getBoundingClientRect();
    expect(bar.bottom).toBe(window.innerHeight);
    expect(document.querySelector('main')!.getBoundingClientRect().bottom).toBeLessThanOrEqual(bar.top + 0.5);
    await expectAccessible();
    await page.viewport(1024, 768);
  });
});

describe('the default list', () => {
  it('has the model’s columns and labels, enum labels, a filter, and links to the detail', async () => {
    const c = rentalsClient();
    render(c.client, ['staff'], '#/rentals');
    const table = page.getByRole('grid');
    await expect.element(table.getByRole('columnheader', { name: 'Bike' })).toBeInTheDocument();
    await expect.element(table.getByRole('columnheader', { name: /^Started at/ })).toBeInTheDocument();
    expect(table.getByRole('columnheader', { name: 'Rider' }).elements()).toHaveLength(0); // not a model column
    await expect.element(table.getByRole('link', { name: 'B-1' })).toHaveAttribute('href', '#/rentals/r1');
    await page.getByRole('button', { name: 'State' }).click();
    await page.getByRole('menuitemradio', { name: 'Returned' }).click();
    await expect.poll(() => c.reads.at(-1)?.query['state']).toBe('Returned');
    await expectAccessible();
  });

  it('links a reference column by the copied name to the referenced detail', async () => {
    const c = rentalsClient();
    render(c.client, ['staff'], '#/invoices');
    const link = page.getByRole('grid').getByRole('link', { name: 'B-1' });
    await expect.element(link).toHaveAttribute('href', '#/rentals/r1');
    // the id column the name stands for is not shown
    expect(page.getByRole('columnheader', { name: 'Rental' }).elements()).toHaveLength(0);
  });

  it('creates from the list in a dialog and opens the new record', async () => {
    const c = rentalsClient();
    c.answerWith((r) => {
      c.rentals.push({ ...c.rentals[0], id: 'r9', bike: (r.body as Row)['bike'] });
      return ok({ id: 'r9', version: 1 }, 201);
    });
    render(c.client, ['rider'], '#/rentals');
    await page.getByRole('button', { name: 'Start rental' }).click();
    const dialog = page.getByRole('dialog', { name: 'Start rental' });
    await dialog.getByRole('textbox', { name: /^Bike/ }).fill('B-9');
    await expectAccessible();
    await dialog.getByRole('button', { name: 'Start rental' }).click();
    await expect
      .poll(() => c.changes.map((x) => [x.method, x.path, x.body]))
      .toEqual([['POST', '/rentals', { bike: 'B-9', note: null }]]);
    await expect.poll(() => location.hash).toBe('#/rentals/r9');
    await expect.element(page.getByRole('heading', { level: 1, name: 'B-9' })).toBeInTheDocument();
  });

  it("shows a view's photo through a signed link to its file view, and says when there is none", async () => {
    const c = rentalsClient();
    render(c.client, ['staff'], '#/rentals/r1', false, undefined, false, true);
    const photo = page.getByRole('img', { name: 'Photo of the bike' });
    await expect.element(photo).toHaveAttribute('src', '/tarol/files/t/f1?sig=s');
    expect(c.reads).toContainEqual({ path: '/rentals/r1/photo', query: { link: '' } });
    await expectAccessible();
    location.hash = '#/rentals/r2';
    await expect.element(page.getByText('No photo yet.')).toBeInTheDocument();
    expect(page.getByRole('img', { name: 'Photo of the bike' }).elements()).toHaveLength(0);
  });

  it('hides a photo the roles may not read and never asks for its link', async () => {
    const c = rentalsClient();
    render(c.client, ['rider'], '#/rentals/r1', false, undefined, false, true);
    await expect.element(page.getByRole('heading', { level: 1, name: 'B-1' })).toBeInTheDocument();
    expect(page.getByText('Photo of the bike').elements()).toHaveLength(0);
    expect(c.reads.some((r) => r.path.endsWith('/photo'))).toBe(false);
  });

  it('shows the stored photo in an edit form, keeps it when none is chosen, and Remove takes back a new one', async () => {
    const c = rentalsClient();
    c.answerWith(() => ok(undefined, 204));
    render(c.client, ['staff'], '#/rentals/r1', false, undefined, false, true, false, true);
    await expect
      .element(page.getByRole('img', { name: 'Photo of the bike' }))
      .toHaveAttribute('src', '/tarol/files/t/f1?sig=s');
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Return bike' }).click();
    const dialog = page.getByRole('dialog', { name: 'Return bike' });
    const stored = dialog.getByRole('img');
    await expect.element(stored).toHaveAttribute('src', '/tarol/files/t/f1?sig=s');
    await expect
      .element(dialog.getByRole('button', { name: 'Choose photo' }))
      .toHaveAccessibleDescription('Kept unless you choose another.');
    // nothing to remove: the stored photo is removed by a command of its own
    expect(dialog.getByRole('button', { name: 'Remove photo' }).elements()).toHaveLength(0);
    await expectAccessible();
    const input = document.querySelector<HTMLInputElement>('dialog input[type=file]:not([capture])')!;
    const list = new DataTransfer();
    list.items.add(new File([new Uint8Array([0xff, 0xd8, 0xff])], 'new.jpg', { type: 'image/jpeg' }));
    input.files = list.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await expect.poll(() => stored.element().getAttribute('src')).toMatch(/^blob:/);
    expect(dialog.getByText('Kept unless you choose another.').elements()).toHaveLength(0);
    await dialog.getByRole('button', { name: 'Remove photo' }).click();
    await expect.element(stored).toHaveAttribute('src', '/tarol/files/t/f1?sig=s');
    await dialog.getByRole('button', { name: 'Return bike' }).click();
    await expect
      .poll(() => c.changes.map((x) => [x.path, x.files?.['photo'] ?? null]))
      .toEqual([['/rentals/r1/return-bike', null]]);
    expect(c.changes[0]?.body).toEqual({});
  });

  it('shows no stored photo in a form whose roles may not read it', async () => {
    const c = rentalsClient();
    render(c.client, ['rider'], '#/rentals/r1', false, undefined, false, true, false, true);
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Return bike' }).click();
    const dialog = page.getByRole('dialog', { name: 'Return bike' });
    await expect.element(dialog.getByText('No photo yet.')).toBeInTheDocument();
    expect(dialog.getByText('Kept unless you choose another.').elements()).toHaveLength(0);
    expect(c.reads.some((r) => r.path.endsWith('/photo'))).toBe(false);
  });

  it('asks for a photo the change takes (x-tarol-files) and sends it as a file part', async () => {
    const c = rentalsClient();
    c.answerWith(() => ok({ id: 'r1', version: 1 }, 201));
    render(c.client, ['rider'], '#/rentals', false, undefined, true);
    await page.getByRole('button', { name: 'Start rental' }).click();
    const dialog = page.getByRole('dialog', { name: 'Start rental' });
    await dialog.getByRole('textbox', { name: /^Bike/ }).fill('B-9');
    await expect.element(dialog.getByRole('group', { name: /^Photo/ })).toBeInTheDocument();
    await dialog.getByRole('button', { name: 'Start rental' }).click();
    await expect
      .element(dialog.getByRole('button', { name: 'Choose photo' }))
      .toHaveAccessibleDescription('This field is required.');
    expect(c.changes).toHaveLength(0);
    const input = document.querySelector<HTMLInputElement>('dialog input[type=file]:not([capture])')!;
    const list = new DataTransfer();
    const photo = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'bike.jpg', { type: 'image/jpeg' });
    list.items.add(photo);
    input.files = list.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await expect.element(dialog.getByRole('button', { name: 'Choose photo' })).not.toHaveAttribute('aria-invalid');
    await expectAccessible();
    await dialog.getByRole('button', { name: 'Start rental' }).click();
    await expect
      .poll(() => c.changes.map((x) => [x.path, x.body, x.files?.['photo']]))
      .toEqual([['/rentals', { bike: 'B-9', note: null }, photo]]);
  });

  it('types or scans an input the model scans: a keyboard scanner, or the camera with the formats of `scans`', async () => {
    const c = rentalsClient();
    c.answerWith(() => ok({ id: 'r1', version: 1 }, 201));
    // a touch device with a camera and BarcodeDetector (Android Chrome); restored after the test
    const g = globalThis as { BarcodeDetector?: unknown };
    const asked: unknown[] = [];
    g.BarcodeDetector = class {
      constructor(o: unknown) {
        asked.push(o);
      }
      static getSupportedFormats = () => Promise.resolve(['qr_code', 'code_128', 'ean_13']);
      detect = () => Promise.resolve([{ rawValue: 'B-5' }]);
    };
    const media = navigator.mediaDevices as { getUserMedia: unknown };
    const original = media.getUserMedia;
    Object.defineProperty(media, 'getUserMedia', {
      value: () => Promise.resolve(document.createElement('canvas').captureStream()),
      configurable: true,
    });
    const coarse = vi.spyOn(window, 'matchMedia').mockImplementation(
      (q: string) =>
        ({
          matches: q === '(pointer: coarse)',
          media: q,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
    try {
      render(c.client, ['rider'], '#/rentals', false, undefined, false, false, true);
      await page.getByRole('button', { name: 'Start rental' }).click();
      const dialog = page.getByRole('dialog', { name: 'Start rental' });
      const bike = dialog.getByRole('textbox', { name: /^Bike/ });
      // DataWedge types the code and Enter: the focus goes on, nothing is sent
      await bike.click();
      await userEvent.keyboard('B-9{Enter}');
      expect(document.activeElement).not.toBe(bike.element());
      expect(c.changes).toHaveLength(0);
      await expectAccessible();
      await dialog.getByRole('button', { name: 'Scan' }).click();
      await expect.element(bike).toHaveValue('B-5');
      expect(asked).toEqual([{ formats: ['code_128', 'qr_code'] }]);
      await dialog.getByRole('button', { name: 'Start rental' }).click();
      await expect.poll(() => c.changes.map((x) => x.body)).toEqual([{ bike: 'B-5', note: null }]);
    } finally {
      coarse.mockRestore();
      delete g.BarcodeDetector;
      Object.defineProperty(media, 'getUserMedia', { value: original, configurable: true });
    }
  });

  it('lives below a base in a page with a router of its own: routes, links and the new record', async () => {
    const c = rentalsClient();
    c.answerWith((r) => {
      c.rentals.push({ ...c.rentals[0], id: 'r9', bike: (r.body as Row)['bike'] });
      return ok({ id: 'r9', version: 1 }, 201);
    });
    // a hash outside the base is the page's own: the app shows its home
    render(c.client, ['rider'], '#/components/Other', false, '/docs/app');
    await expect.element(page.getByRole('heading', { level: 1, name: 'My rentals' })).toBeInTheDocument();
    const nav = page.getByRole('navigation', { name: 'Screens' });
    await expect.element(nav.getByRole('link', { name: 'Station' })).toHaveAttribute('href', '#/docs/app/station');
    await expect
      .element(page.getByRole('grid').getByRole('link', { name: 'B-1' }))
      .toHaveAttribute('href', '#/docs/app/rentals/r1');
    await page.getByRole('button', { name: 'Start rental' }).click();
    const dialog = page.getByRole('dialog', { name: 'Start rental' });
    await dialog.getByRole('textbox', { name: /^Bike/ }).fill('B-9');
    await dialog.getByRole('button', { name: 'Start rental' }).click();
    await expect.poll(() => location.hash).toBe('#/docs/app/rentals/r9');
    await expect.element(page.getByRole('heading', { level: 1, name: 'B-9' })).toBeInTheDocument();
  });
});

describe('the default detail', () => {
  it('shows the view’s fields with labels and links a reference by its name', async () => {
    const c = rentalsClient();
    render(c.client, ['staff'], '#/invoices/i1');
    await expect.element(page.getByRole('heading', { level: 1, name: 'B-1' })).toBeInTheDocument();
    const terms = page
      .getByRole('term')
      .elements()
      .map((e) => e.textContent);
    expect(terms).toEqual(['Rental', 'Amount', 'Paid', 'State']);
    // the rental is named by its picker list's text column (Rental → stationRentals.bike)
    await expect
      .element(page.getByRole('definition').getByRole('link', { name: 'B-1' }))
      .toHaveAttribute('href', '#/rentals/r1');
    await expect.element(page.getByRole('definition').filter({ hasText: 'No' })).toBeInTheDocument();
    await expectAccessible();
  });

  it('opens a change from the menu, pre-filled from the view, sends the version, and closes after success', async () => {
    const c = rentalsClient();
    render(c.client, ['staff'], '#/settings');
    await expect.element(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Change rental settings' }).click();
    const dialog = page.getByRole('dialog', { name: 'Change rental settings' });
    const overdue = dialog.getByRole('textbox', { name: /^Overdue after/ });
    await expect.element(overdue).toHaveValue('1.00:00:00');
    await overdue.fill('2.00:00:00');
    await dialog.getByRole('button', { name: 'Change rental settings' }).click();
    await expect
      .poll(() => c.changes.map((x) => [x.method, x.path, x.body]))
      .toEqual([['PUT', '/settings/rentals', { overdueAfter: '2.00:00:00', damageWindow: '00:30:00' }]]);
    await expect.element(dialog).not.toBeInTheDocument();
  });
});

describe('the command form', () => {
  it('checks the backend’s rules in the browser before sending', async () => {
    const c = rentalsClient();
    render(c.client, ['rider'], '#/rentals');
    await page.getByRole('button', { name: 'Start rental' }).click();
    const dialog = page.getByRole('dialog', { name: 'Start rental' });
    await dialog.getByRole('textbox', { name: /^Bike/ }).fill('B'.repeat(21));
    await dialog.getByRole('button', { name: 'Start rental' }).click();
    await expect.element(dialog.getByRole('textbox', { name: /^Bike/ })).toHaveAttribute('aria-invalid', 'true');
    expect(c.changes).toEqual([]);
  });

  it('shows a 409 of a unique key at its field (errorFields) and a 422 above the button', async () => {
    const c = rentalsClient();
    c.answerWith(() => ({ ok: false, status: 409, violation: { kind: 'error', code: 'Rental.BikeOut' } }));
    render(c.client, ['rider'], '#/rentals');
    await page.getByRole('button', { name: 'Start rental' }).click();
    const dialog = page.getByRole('dialog', { name: 'Start rental' });
    const bike = dialog.getByRole('textbox', { name: /^Bike/ });
    await bike.fill('B-1');
    await dialog.getByRole('button', { name: 'Start rental' }).click();
    await expect.element(bike).toHaveAccessibleDescription(/The bike is out\./);
    await expectAccessible();
    c.answerWith(() => ({ ok: false, status: 422, violation: { kind: 'error', code: 'Rental.UnspecificDamage' } }));
    await userEvent.type(bike.element(), 'x');
    await dialog.getByRole('button', { name: 'Start rental' }).click();
    await expect.element(dialog.getByRole('alert')).toHaveTextContent('None of the listed kinds fits?');
  });

  it('shows a 400’s field error at its field', async () => {
    const c = rentalsClient();
    c.answerWith(() => ({
      ok: false,
      status: 400,
      violation: { kind: 'invalid', errors: { bike: ['Length'] }, details: {} },
    }));
    render(c.client, ['rider'], '#/rentals');
    await page.getByRole('button', { name: 'Start rental' }).click();
    const dialog = page.getByRole('dialog', { name: 'Start rental' });
    const bike = dialog.getByRole('textbox', { name: /^Bike/ });
    await bike.fill('B-1');
    await dialog.getByRole('button', { name: 'Start rental' }).click();
    await expect.element(bike).toHaveAttribute('aria-invalid', 'true');
  });

  it('picks a reference from the aggregate’s picker list and sends its id', async () => {
    const c = rentalsClient();
    c.answerWith(() => ok({ id: 'i2', version: 1 }, 201));
    render(c.client, ['staff'], '#/invoices');
    await page.getByRole('button', { name: 'Issue invoice' }).click();
    const dialog = page.getByRole('dialog', { name: 'Issue invoice' });
    await dialog.getByRole('combobox', { name: /^Rental/ }).fill('B-2');
    await dialog.getByRole('option', { name: 'B-2' }).click();
    await dialog.getByRole('spinbutton', { name: /^Amount/ }).fill('9.5');
    await dialog.getByRole('button', { name: 'Issue invoice' }).click();
    // B-2 is ben's: only the list the model names for rentals (stationRentals) has it, not my rentals
    await expect
      .poll(() => c.changes.map((x) => [x.path, x.body]))
      .toEqual([['/invoices', { rental: 'r2', amount: 9.5 }]]);
  });

  it('offers an enum as a select with the model’s labels', async () => {
    const c = rentalsClient();
    render(c.client, ['rider'], '#/rentals/r1');
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Report damage' }).click();
    const kind = page.getByRole('dialog').getByRole('combobox', { name: /^Kind/ });
    await expect.element(kind.getByRole('option', { name: 'Flat tyre' })).toBeInTheDocument();
    await kind.selectOptions('Brakes');
    await page.getByRole('dialog').getByRole('button', { name: 'Report damage' }).click();
    await expect
      .poll(() => c.changes.map((x) => [x.path, x.body]))
      .toEqual([['/rentals/r1/report-damage', { kind: 'Brakes', description: null }]]);
    await expectAccessible();
  });
});

describe('pages in windows of their own (PageWindows)', () => {
  const corner = () => page.getByRole('button', { name: 'Open this page in its own window' });
  const renderWindows = (hash: string, overrides = false, base?: string): void => {
    render(rentalsClient().client, ['staff'], hash, overrides, base, false, false, false, false, true);
  };
  /** Opens the page shown in a window, and waits until it is drawn there. */
  const openWindow = async (): Promise<Window> => {
    const open = vi.spyOn(window, 'open');
    await corner().click();
    const w = open.mock.results.at(-1)?.value as Window;
    await vi.waitFor(() => {
      expect(w.document.querySelector('main h1')).not.toBeNull();
    });
    return w;
  };
  const heading = (w: Window) => w.document.querySelector('h1')?.textContent;

  it('is offered only when the app asks for it, and for a page there is', async () => {
    render(rentalsClient().client, ['staff'], '#/rentals');
    await expect.element(page.getByRole('heading', { level: 1, name: 'My rentals' })).toBeInTheDocument();
    expect(corner().elements()).toHaveLength(0);
    if (app) await unmount(app);
    renderWindows('#/nowhere');
    await expect
      .element(page.getByRole('heading', { level: 1, name: 'This page does not exist.' }))
      .toBeInTheDocument();
    expect(corner().elements()).toHaveLength(0);
  });

  it('a list stays in its window while its links lead the app’s', async () => {
    renderWindows('#/rentals');
    await expect.element(page.getByRole('gridcell', { name: 'B-1' })).toBeInTheDocument();
    await expectAccessible();
    const w = await openWindow();
    expect(w.document.title).toBe('My rentals');
    await vi.waitFor(() => {
      expect(w.document.querySelectorAll('tbody tr')).toHaveLength(1);
    });
    await expectAccessible(w.document.documentElement);
    // here a text stands in its place, under the same heading
    await expect.element(page.getByRole('heading', { level: 1, name: 'My rentals' })).toBeInTheDocument();
    await expect.element(page.getByText('This page is in its own window.')).toBeInTheDocument();
    expect(corner().elements()).toHaveLength(0);
    await expectAccessible();

    [...w.document.querySelectorAll('tbody tr')]
      .find((r) => r.textContent.includes('B-1'))
      ?.querySelector('a')
      ?.click();
    await expect.element(page.getByRole('heading', { level: 1, name: 'B-1' })).toBeInTheDocument();
    expect(location.hash).toBe('#/rentals/r1');
    expect(heading(w)).toBe('My rentals');
    expect(w.document.querySelectorAll('tbody tr')).toHaveLength(1);

    // back on the list's page: the window comes to the front, then the page comes back
    location.hash = '#/rentals';
    const front = vi.spyOn(w, 'focus');
    await page.getByRole('button', { name: 'Show it' }).click();
    expect(front).toHaveBeenCalledOnce();
    await page.getByRole('button', { name: 'Bring it back' }).click();
    expect(w.closed).toBe(true);
    await expect.element(page.getByRole('gridcell', { name: 'B-1' })).toBeInTheDocument();
    await expect.element(corner()).toHaveFocus();

    // and again, on this page and on another one
    const again = await openWindow();
    expect(heading(again)).toBe('My rentals');
    again.close();
    location.hash = '#/invoices';
    await expect.element(page.getByRole('heading', { level: 1, name: 'Invoices' })).toBeInTheDocument();
    expect(heading(await openWindow())).toBe('Invoices');
  });

  it('two pages have two windows; one that is closed comes back, and all close with the app', async () => {
    renderWindows('#/rentals');
    await expect.element(page.getByRole('heading', { level: 1, name: 'My rentals' })).toBeInTheDocument();
    const list = await openWindow();
    location.hash = '#/invoices';
    await expect.element(page.getByRole('heading', { level: 1, name: 'Invoices' })).toBeInTheDocument();
    const invoices = await openWindow();
    expect([heading(list), heading(invoices)]).toEqual(['My rentals', 'Invoices']);
    invoices.close();
    await expect.element(corner()).toBeInTheDocument();
    expect(list.closed).toBe(false);
    if (app) await unmount(app);
    app = undefined;
    expect(list.closed).toBe(true);
  });

  it('a link with data-t-stay changes the window’s own page, another one the app’s', async () => {
    renderWindows('#/admin/map/north', true, '/admin');
    await expect.element(page.getByRole('heading', { level: 1, name: 'Map of north' })).toBeInTheDocument();
    const w = await openWindow();
    const click = (text: string) => {
      [...w.document.querySelectorAll('a')].find((a) => a.textContent === text)?.click();
    };
    click('West');
    await vi.waitFor(() => {
      expect(heading(w)).toBe('Map of west');
    });
    expect(location.hash).toBe('#/admin/map/north');
    // both pages are in the window: the one it came from and the one it shows
    await expect.element(page.getByText('This page is in its own window.')).toBeInTheDocument();
    location.hash = '#/admin/settings';
    await expect.element(page.getByRole('heading', { level: 1, name: 'Own settings page' })).toBeInTheDocument();
    location.hash = '#/admin/map/west';
    await expect.element(page.getByText('This page is in its own window.')).toBeInTheDocument();
    // the same page on another tab is another page
    location.hash = '#/admin/map/west?tab=open';
    await expect.element(corner()).toBeInTheDocument();
    click('Ada’s rental');
    expect(location.hash).toBe('#/my-rentals/r1');
    expect(heading(w)).toBe('Map of west');
  });

  it('keeps a page the app leaves while a part of it is in a window', async () => {
    renderWindows('#/admin/parts', true, '/admin');
    await page.getByRole('button', { name: 'Count 0' }).click();
    const open = vi.spyOn(window, 'open');
    const undock = async (name: string): Promise<Window> => {
      await page.getByRole('tab', { name }).click();
      await page.getByRole('button', { name: `Open “${name}” in its own window` }).click();
      const w = open.mock.results.at(-1)?.value as Window;
      await vi.waitFor(() => {
        expect(w.document.querySelector('[data-part]')).not.toBeNull();
      });
      return w;
    };
    const settings = page.getByRole('heading', { level: 1, name: 'Own settings page' });
    const bikes = await undock('Bikes');
    const notes = await undock('Notes');
    // a link in the part's window leads the app away, and the window stays
    bikes.document.querySelector('a')?.click();
    await expect.element(settings).toBeInTheDocument();
    expect([bikes.closed, notes.closed]).toEqual([false, false]);
    // the page left is there, and nobody sees it, not even a screen reader
    expect(page.getByRole('heading', { level: 1 }).elements()).toHaveLength(1);
    await expectAccessible();
    bikes.document.querySelector('a')?.click();
    // back on it: the same page as before
    location.hash = '#/admin/parts';
    await expect.element(page.getByRole('button', { name: 'Count 1' })).toBeVisible();
    const notesPanel = page.getByRole('tabpanel', { name: 'Notes' });
    await expect.element(notesPanel.getByText('This part is in its own window.')).toBeVisible();
    expect(settings.elements()).toHaveLength(0);
    // it goes when its last window closes, not before
    location.hash = '#/admin/settings';
    await expect.element(settings).toBeInTheDocument();
    bikes.close();
    await vi.waitFor(() => {
      expect(document.querySelectorAll('[role=tabpanel]')).toHaveLength(1);
    });
    expect(notes.closed).toBe(false);
    notes.close();
    await vi.waitFor(() => {
      expect(document.querySelectorAll('.t-page')).toHaveLength(1);
    });
    location.hash = '#/admin/parts';
    await expect.element(page.getByRole('button', { name: 'Count 0' })).toBeVisible();
    // the whole page in a window: its parts come back with it, and nothing of it is left here
    const part = await undock('Bikes');
    await openWindow();
    await vi.waitFor(() => {
      expect(part.closed).toBe(true);
    });
    location.hash = '#/admin/settings';
    await expect.element(settings).toBeInTheDocument();
    expect(document.querySelectorAll('.t-page')).toHaveLength(1);
  });

  it('says so when the browser blocks the window, and keeps the page', async () => {
    renderWindows('#/rentals');
    await expect.element(page.getByRole('gridcell', { name: 'B-1' })).toBeInTheDocument();
    vi.spyOn(window, 'open').mockReturnValue(null);
    await corner().click();
    await expect
      .element(page.getByText('The browser blocked the window. Allow pop-ups and try again.'))
      .toHaveRole('alert');
    await expect.element(page.getByRole('gridcell', { name: 'B-1' })).toBeInTheDocument();
    await expect.element(corner()).toHaveFocus();
    location.hash = '#/invoices';
    await expect.element(page.getByRole('heading', { level: 1, name: 'Invoices' })).toBeInTheDocument();
    expect(page.getByText(/^The browser blocked/).elements()).toHaveLength(0);
  });

  it('its button stands beside the page, at every density, and makes nothing scroll', async () => {
    renderWindows('#/rentals');
    await expect.element(corner()).toBeInTheDocument();
    const main = document.querySelector('main')!;
    for (const density of ['comfortable', 'compact']) {
      document.querySelector('.t-root')?.setAttribute('data-density', density);
      const [b, m, first] = [corner().element(), main, main.querySelector('h1') as HTMLElement].map((e) =>
        e.getBoundingClientRect(),
      ) as [DOMRect, DOMRect, DOMRect];
      expect(b.width, density).toBeGreaterThanOrEqual(24);
      expect(b.height, density).toBeGreaterThanOrEqual(24);
      expect(b.right, density).toBeCloseTo(m.right, 0);
      expect(b.bottom, density).toBeLessThanOrEqual(first.top);
      expect(main.scrollWidth, density).toBe(main.clientWidth);
    }
  });
});
