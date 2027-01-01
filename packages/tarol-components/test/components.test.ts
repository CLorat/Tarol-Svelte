import { flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { expectAccessible } from './axe.js';
import { fakeClient, type Row } from './fake.js';
import type { ChangeRequest, FileLink, Result } from '@clorat/tarol-client';
import BidForm from './fixtures/BidForm.svelte';
import ChoiceForm from './fixtures/ChoiceForm.svelte';
import ConsentForm from './fixtures/ConsentForm.svelte';
import Failing from './fixtures/Failing.svelte';
import OrphanForm from './fixtures/OrphanForm.svelte';
import PhotoForm from './fixtures/PhotoForm.svelte';
import ShellActions from './fixtures/ShellActions.svelte';
import Table from './fixtures/Table.svelte';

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

describe('DataTable in QueryState and AppShell', () => {
  it('shows the first page, appends the next with the button, and passes axe', async () => {
    const f = fakeClient(3);
    render(Table, { client: f.client });
    await expect.element(page.getByRole('gridcell', { name: 'Auction 1' })).toBeInTheDocument();
    expect(document.querySelectorAll('tbody tr')).toHaveLength(2);
    await expectAccessible();
    await page.getByRole('button', { name: 'Load more' }).click();
    await expect.element(page.getByRole('gridcell', { name: 'Auction 2' })).toBeInTheDocument();
    await expect.poll(() => page.getByRole('button', { name: 'Load more' }).query()).toBeNull();
    // other reads may be revalidations (the click focuses the window); the page read is the one with the cursor
    expect(f.reads.filter((r) => r.query['after'] !== undefined).map((r) => r.query['after'])).toEqual(['c2']);
  });

  it('a header switches the backend sort and marks it with aria-sort', async () => {
    const f = fakeClient(3);
    render(Table, { client: f.client });
    await expect.element(page.getByRole('columnheader', { name: /Bids/ })).toHaveAttribute('aria-sort', 'descending');
    // the rows stay in the backend's order: a list table never sorts in the browser (the Bids column has a sortBy)
    await expect.element(page.getByRole('gridcell', { name: 'Auction 1' })).toBeInTheDocument();
    expect([...document.querySelectorAll('tbody tr')].map((r) => r.querySelector('td')?.textContent.trim())).toEqual([
      'Auction 0',
      'Auction 1',
    ]);
    await page.getByRole('button', { name: /^Title/ }).click();
    await expect.element(page.getByTestId('sort')).toHaveTextContent('Title');
    await expect.element(page.getByRole('columnheader', { name: /Title/ })).toHaveAttribute('aria-sort', 'ascending');
    await expect.poll(() => f.reads.at(-1)?.query['sort']).toBe('Title');
    expect(f.reads.at(-1)?.query['after']).toBeUndefined(); // a new sort starts at page 1
  });

  it('a second click on a header turns the sort around, when the list can sort both ways', async () => {
    const f = fakeClient(3);
    render(Table, { client: f.client });
    const title = page.getByRole('columnheader', { name: /Title/ });
    await title.getByRole('button').click();
    await expect.element(title).toHaveAttribute('aria-sort', 'ascending');
    await title.getByRole('button').click();
    await expect.element(title).toHaveAttribute('aria-sort', 'descending');
    await expect.element(title.getByRole('button')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => f.reads.at(-1)?.query['sort']).toBe('TitleDown');
    await title.getByRole('button').click();
    await expect.element(title).toHaveAttribute('aria-sort', 'ascending');
    // a column without the other way keeps its one
    const bids = page.getByRole('columnheader', { name: /Bids/ });
    await bids.getByRole('button').click();
    await bids.getByRole('button').click();
    await expect.element(bids).toHaveAttribute('aria-sort', 'descending');
    await expect.element(page.getByTestId('sort')).toHaveTextContent('HighestBid');
  });

  it('renders at most a window of rows above 200 (virtualization)', async () => {
    const f = fakeClient(1000);
    render(Table, { client: f.client, limit: 1000 });
    await expect.element(page.getByRole('gridcell', { name: 'Auction 0', exact: true })).toBeInTheDocument();
    const rendered = document.querySelectorAll('tbody tr:not([aria-hidden])').length;
    expect(rendered).toBeGreaterThan(0);
    expect(rendered).toBeLessThanOrEqual(60);
    expect(document.querySelector('table')?.getAttribute('aria-rowcount')).toBe('1001');
    const scroller = document.querySelector<HTMLElement>('.t-table-scroll')!;
    scroller.scrollTop = 500 * 40;
    scroller.dispatchEvent(new Event('scroll'));
    await expect.element(page.getByRole('gridcell', { name: 'Auction 500', exact: true })).toBeInTheDocument();
    expect(page.getByRole('gridcell', { name: 'Auction 0', exact: true }).query()).toBeNull();
  });

  it('is a grid with one tab stop: arrows, Home/End, Ctrl+End and Page Down move the focus', async () => {
    render(Table, { client: fakeClient(25).client, limit: 50 });
    await expect.element(page.getByRole('grid', { name: 'Auctions' })).toBeInTheDocument();
    await expect.element(page.getByRole('gridcell', { name: 'Auction 24' })).toBeInTheDocument();
    // the one tab stop is the first header's sort button
    page.getByRole('link', { name: 'Skip to content' }).element().focus();
    await userEvent.tab();
    await userEvent.tab();
    expect(document.activeElement?.textContent).toContain('Title');
    const focused = () => document.activeElement?.closest('td, th')?.textContent.trim();
    await userEvent.keyboard('{ArrowDown}');
    expect(focused()).toBe('Auction 0');
    await userEvent.keyboard('{ArrowRight}');
    expect(focused()).toBe('0');
    await userEvent.keyboard('{ArrowRight}'); // stays at the edge
    expect(focused()).toBe('0');
    await userEvent.keyboard('{PageDown}');
    expect(focused()).toBe(String(10 % 7));
    await userEvent.keyboard('{Home}');
    expect(focused()).toBe('Auction 10');
    await userEvent.keyboard('{Control>}{End}{/Control}');
    expect(focused()).toBe(String(24 % 7));
    await userEvent.keyboard('{Control>}{Home}{/Control}');
    expect(focused()).toContain('Title');
    // only one element of the grid is in the tab order
    const tabbable = [...document.querySelectorAll<HTMLElement>('table *')].filter((e) => e.tabIndex >= 0);
    expect(tabbable).toHaveLength(1);
    await expectAccessible();
  });

  it('focuses the widget of a cell, and reaches virtual rows by scrolling', async () => {
    render(Table, { client: fakeClient(1000).client, limit: 1000, links: true });
    await expect.element(page.getByRole('link', { name: 'Auction 0', exact: true })).toBeInTheDocument();
    page.getByRole('link', { name: 'Auction 0', exact: true }).element().focus();
    expect(document.activeElement?.tagName).toBe('A');
    for (let i = 0; i < 30; i++) await userEvent.keyboard('{PageDown}');
    await expect.poll(() => document.activeElement?.textContent).toBe('Auction 300');
    expect(document.activeElement?.tagName).toBe('A');
    await userEvent.keyboard('{Control>}{End}{/Control}');
    await expect.poll(() => document.activeElement?.closest('td')?.textContent.trim()).toBe(String(999 % 7));
  });

  it('shows only the rows a filter keeps, with the grid row count over them (TS-22)', async () => {
    render(Table, { client: fakeClient(5).client, limit: 5, filter: (r: Row) => r.bids >= 3 });
    await expect.element(page.getByRole('gridcell', { name: 'Auction 3' })).toBeVisible();
    expect([...document.querySelectorAll('tbody tr')].map((r) => r.querySelector('td')?.textContent.trim())).toEqual([
      'Auction 3',
      'Auction 4',
    ]);
    expect(page.getByRole('grid').element().getAttribute('aria-rowcount')).toBe('3');
    await expectAccessible();
  });

  it('has a skip link to the main landmark and a named navigation', async () => {
    await page.viewport(1024, 768); // on a phone the navigation is in the closed site menu (shell.test.ts)
    try {
      render(Table, { client: fakeClient(1).client });
      await expect.element(page.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#t-main');
      await expect.element(page.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
      await expect.element(page.getByRole('main')).toBeInTheDocument();
    } finally {
      await page.viewport(414, 896);
    }
  });

  it('keeps a phone`s page and its site menu as wide as the screen, with the header`s actions in the menu', async () => {
    await page.viewport(393, 852);
    try {
      render(ShellActions, {});
      await page.getByRole('button', { name: 'Menu' }).click();
      await expect.element(page.getByRole('searchbox', { name: /Find/ })).toBeInTheDocument();
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(393);
      const field = page.getByRole('searchbox', { name: /Find/ }).element().getBoundingClientRect();
      expect(field.right).toBeLessThanOrEqual(393);
    } finally {
      await page.viewport(414, 896);
    }
  });
});

describe('ChangeForm and FormField', () => {
  it('checks rules on blur with the message and bounds, and does not send', async () => {
    let sent = 0;
    render(BidForm, {
      client: fakeClient(
        0,
        () => (
          (sent += 1),
          { ok: true, value: undefined, status: 201, replayed: false, stale: false, notModified: false }
        ),
      ).client,
    });
    const title = page.getByLabelText(/Title/);
    await userEvent.type(title, 'ab');
    await userEvent.tab();
    await expect.element(title).toHaveAccessibleDescription('Enter between 3 and 80 characters.');
    await page.getByRole('button', { name: 'Create' }).click();
    expect(sent).toBe(0);
    await expectAccessible();
  });

  it('sends with one click after a blocked submit was corrected (the error clears while typing)', async () => {
    let sent = 0;
    const f = fakeClient(0, () => {
      sent += 1;
      return { ok: true, value: undefined, status: 201, replayed: false, stale: false, notModified: false };
    });
    render(BidForm, { client: f.client });
    await page.getByRole('button', { name: 'Create' }).click();
    const title = page.getByLabelText(/Title/);
    await expect.element(title).toHaveAttribute('aria-invalid', 'true');
    await userEvent.type(title, 'Irises');
    await expect.element(title).not.toHaveAttribute('aria-invalid'); // before the blur: no layout shift on the click
    await page.getByRole('button', { name: 'Create' }).click();
    await expect.poll(() => sent).toBe(1);
  });

  it('binds by path, submits with Enter and puts the server field error on its field', async () => {
    const f = fakeClient(0, () => ({
      ok: false,
      status: 400,
      violation: { kind: 'invalid', errors: { reserve: ['Range'] }, details: { reserve: [{ code: 'Range' }] } },
    }));
    render(BidForm, { client: f.client });
    await userEvent.type(page.getByLabelText(/Title/), 'Irises');
    await userEvent.type(page.getByLabelText('Reserve'), '5{Enter}');
    expect(JSON.parse(page.getByTestId('values').element().textContent)).toEqual({ title: 'Irises', reserve: 5 });
    await expect
      .element(page.getByLabelText('Reserve'))
      .toHaveAccessibleDescription('Enter a value between 1 and 1000000.');
  });

  const consents = () =>
    (JSON.parse(page.getByTestId('values').element().textContent) as { consents: { terms: boolean; photos: boolean } })
      .consents;

  it('a checkbox field binds a boolean by path and gets the server error of its path (TS-4)', async () => {
    let sent = 0;
    const f = fakeClient(
      0,
      () => (
        (sent += 1),
        {
          ok: false,
          status: 400,
          violation: { kind: 'invalid', errors: { 'consents.terms': ['Required'] }, details: {} },
        }
      ),
    );
    render(ConsentForm, { client: f.client });
    const terms = page.getByRole('checkbox', { name: /I accept the terms/ });
    await page.getByRole('checkbox', { name: 'Photos may be shared' }).click();
    expect(consents()).toEqual({ terms: false, photos: true });
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect.poll(() => sent).toBe(1);
    await expect.element(terms).toHaveAttribute('aria-invalid', 'true');
    await expect.element(terms).toHaveAccessibleDescription('This field is required.');
    await expectAccessible();
    await terms.click(); // touched on the change: the server's error is gone at once
    await expect.element(terms).not.toHaveAttribute('aria-invalid');
    expect(consents().terms).toBe(true);
  });

  it('announces a client rule error of a path no field shows, instead of blocking silently (TS-12)', async () => {
    let sent = 0;
    const f = fakeClient(0, () => {
      sent += 1;
      return { ok: true, value: undefined, status: 201, replayed: false, stale: false, notModified: false };
    });
    render(OrphanForm, { client: f.client, guardian: true });
    await page.getByRole('button', { name: 'Add' }).click();
    await expect.element(page.getByRole('alert')).toHaveTextContent('This field is required.');
    expect(sent).toBe(0);
    await expectAccessible();
  });

  it('keeps the error of a path a FormField shows on that field, even before it has a value (TS-12)', async () => {
    render(OrphanForm, { client: fakeClient(0).client, guardian: false });
    await page.getByRole('button', { name: 'Add' }).click();
    // the field that shows `note` has its own error, although the input has no value for it yet
    await expect.element(page.getByLabelText('Note')).toHaveAttribute('aria-invalid', 'true');
    expect(page.getByRole('alert').query()).toBeNull();
  });

  it('select, radio, date and time fields bind by path; a row error lands on its row (TS-16)', async () => {
    const f = fakeClient(0, () => ({
      ok: false,
      status: 400,
      violation: {
        kind: 'invalid',
        errors: { 'windows[1].to': ['Range'], setting: ['Required'] },
        details: { 'windows[1].to': [{ code: 'Range' }], setting: [{ code: 'Required' }] },
      },
    }));
    render(ChoiceForm, { client: f.client });
    const read = () => JSON.parse(page.getByTestId('values').element().textContent) as Record<string, unknown>;
    await userEvent.selectOptions(page.getByRole('combobox', { name: 'State' }), 'Hamburg');
    await userEvent.fill(page.getByLabelText('Start'), '2026-12-01');
    await userEvent.fill(page.getByLabelText('Until 1'), '11:30');
    expect(read()).toMatchObject({ state: 'HH', setting: null, start: '2026-12-01' });
    expect((read()['windows'] as { to: string }[])[0]?.to).toBe('11:30');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect.element(page.getByLabelText('Until 2')).toHaveAttribute('aria-invalid', 'true');
    await expect.element(page.getByLabelText('Until 1')).not.toHaveAttribute('aria-invalid');
    const group = page.getByRole('radiogroup', { name: 'Setting' });
    await expect.element(group).toHaveAccessibleDescription('This field is required.');
    await userEvent.click(page.getByRole('radio', { name: 'In rented rooms' }));
    expect(read()['setting']).toBe('Rooms');
    await expect.element(group).not.toHaveAttribute('aria-invalid'); // touched on the change
    await userEvent.clear(page.getByLabelText('Start'));
    expect(read()['start']).toBeNull();
    await expectAccessible();
  });

  it('shows the bounds of the server detail on a field without client rules', async () => {
    const f = fakeClient(0, () => ({
      ok: false,
      status: 400,
      requestId: '1ab7b7af266c4111b857fa99a936bc1b',
      violation: {
        kind: 'invalid',
        errors: { reserve: ['Range'] },
        details: { reserve: [{ code: 'Range', detail: '1..1000000' }] },
      },
    }));
    render(BidForm, { client: f.client, clientRules: false });
    await userEvent.type(page.getByLabelText(/Title/), 'Irises');
    await userEvent.type(page.getByLabelText('Reserve'), '0{Enter}');
    await expect
      .element(page.getByLabelText('Reserve'))
      .toHaveAccessibleDescription('Enter a value between 1 and 1000000.');
  });

  it('offers nothing as a choice only in a select that is not required', async () => {
    render(ChoiceForm, { client: fakeClient(0).client });
    const nothing = (name: RegExp) => page.getByRole('combobox', { name }).getByRole('option', { name: 'Choose' });
    await expect.element(nothing(/^State/)).toBeEnabled();
    await expect.element(nothing(/^Country/)).toBeDisabled();
  });

  it("shows the server's bounds, not those of the client rule, when the server refuses the value", async () => {
    let detail = '10..500';
    const f = fakeClient(0, () => ({
      ok: false,
      status: 400,
      violation: { kind: 'invalid', errors: { reserve: ['Range'] }, details: { reserve: [{ code: 'Range', detail }] } },
    }));
    render(BidForm, { client: f.client }); // its own rule says 1..1000000
    const reserve = page.getByLabelText('Reserve');
    await userEvent.type(page.getByLabelText(/Title/), 'Irises');
    await userEvent.type(reserve, '900{Enter}');
    await expect.element(reserve).toHaveAccessibleDescription('Enter a value between 10 and 500.');
    detail = '..500';
    await userEvent.type(reserve, '1{Enter}');
    await expect.element(reserve).toHaveAccessibleDescription('Enter a value of at most 500.');
    // the client rule's own error keeps its bounds
    await userEvent.fill(reserve, '0');
    await userEvent.tab();
    await expect.element(reserve).toHaveAccessibleDescription('Enter a value between 1 and 1000000.');
  });

  it('shows the request id of a refusal as its reference', async () => {
    const f = fakeClient(0, () => ({
      ok: false,
      status: 403,
      requestId: 'r-42',
      violation: { kind: 'error', code: 'Auth.Forbidden' },
    }));
    render(BidForm, { client: f.client });
    await userEvent.type(page.getByLabelText(/Title/), 'Irises');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect.element(page.getByRole('alert')).toHaveTextContent('You are not allowed to do this. Reference: r-42');
    await expectAccessible();
  });

  it('shows the request id of a failed read in QueryState', async () => {
    const f = fakeClient(0);
    f.client.read = <T>() =>
      Promise.resolve({
        ok: false,
        status: 404,
        requestId: 'r-7',
        violation: { kind: 'error', code: 'NotFound' },
      } as Result<T>);
    render(Failing, { client: f.client });
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent('This item does not exist (any more). Reference: r-7 Try again');
  });

  it('says that an empty list is behind, and that there is nothing once it isn’t', async () => {
    const f = fakeClient(0);
    const state = { stale: true };
    f.client.read = <T>() =>
      Promise.resolve({
        ok: true,
        value: { items: [], next: null },
        status: 200,
        replayed: false,
        stale: state.stale,
        notModified: false,
      } as Result<T>);
    render(Failing, { client: f.client, rows: true });
    await expect.element(page.getByText('Updating…')).toBeInTheDocument();
    await expectAccessible();
    state.stale = false;
    window.dispatchEvent(new Event('focus'));
    await expect.element(page.getByText('Nothing here yet.')).toBeInTheDocument();
    await expect.element(page.getByText('Updating…')).not.toBeInTheDocument();
  });

  it('lists the reasons of a refusal under its message, each translated (TS-33, Tarol-Net TN-36)', async () => {
    const f = fakeClient(0, () => ({
      ok: false,
      status: 409,
      violation: { kind: 'error', code: 'Auth.Forbidden', reasons: ['Auth.Required', 'NotFound'] },
    }));
    render(BidForm, { client: f.client });
    await userEvent.type(page.getByLabelText(/Title/), 'Irises');
    await page.getByRole('button', { name: 'Create' }).click();
    const alert = page.getByRole('alert');
    await expect.element(alert.getByText('You are not allowed to do this.')).toBeInTheDocument();
    const items = alert
      .getByRole('listitem')
      .elements()
      .map((li) => li.textContent);
    expect(items).toEqual(['Please sign in again.', 'This item does not exist (any more).']);
    await expectAccessible();
  });

  it('shows a warning to confirm with its arguments and resends with Tarol-Confirm on Confirm (TS-33, TN-37)', async () => {
    const sent: (string | undefined)[] = [];
    const f = fakeClient(0, (_, o) => {
      sent.push(o?.headers?.['tarol-confirm']);
      return o?.headers?.['tarol-confirm'] === 'Auction.HighReserve'
        ? { ok: true, value: undefined, status: 204, replayed: false, stale: false, notModified: false }
        : {
            ok: false,
            status: 409,
            violation: {
              kind: 'error',
              code: 'Auction.HighReserve',
              confirm: { code: 'Auction.HighReserve', args: { reserve: '900', limit: '500' } },
            },
          };
    });
    render(BidForm, {
      client: f.client,
      messages: { 'Auction.HighReserve': 'A reserve of {reserve} is above {limit}.' },
    });
    await userEvent.type(page.getByLabelText(/Title/), 'Irises');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect.element(page.getByRole('alert').getByText('A reserve of 900 is above 500.')).toBeInTheDocument();
    await expectAccessible();
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect.poll(() => sent).toEqual([undefined, 'Auction.HighReserve']);
    await expect.poll(() => page.getByRole('alert').query()).toBeNull();
    expect(page.getByRole('button', { name: 'Confirm' }).query()).toBeNull();
  });

  it('offers to sign in again for a change that needs it, only when the client can (TM-3)', async () => {
    const asked: unknown[] = [];
    const signIn = { maxAge: 300 };
    const f = fakeClient(0, () => ({
      ok: false,
      status: 401,
      violation: { kind: 'error', code: 'Auth.SignInAgain', signIn },
    }));
    render(BidForm, { client: f.client });
    await userEvent.type(page.getByLabelText(/Title/), 'Irises');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect.element(page.getByRole('alert')).toHaveTextContent('Sign in again, then repeat this step.');
    expect(page.getByRole('button', { name: 'Sign in again' }).query()).toBeNull();
    Object.assign(f.client, {
      signInAgain: (challenge: unknown) => {
        asked.push(challenge);
        return Promise.resolve();
      },
    });
    await page.getByRole('button', { name: 'Create' }).click();
    await page.getByRole('button', { name: 'Sign in again' }).click();
    expect(asked).toEqual([signIn]);
    await expectAccessible();
  });

  it('confirms a change with a code by e-mail, and a wrong one is typed anew', async () => {
    const sent: (string | undefined)[] = [];
    const asked: unknown[] = [];
    const signIn = { codeFor: 'CreateAuction', codeOnly: true };
    const f = fakeClient(0, () => ({
      ok: false,
      status: 401,
      violation: { kind: 'error', code: sent.at(-1) ? 'Auth.CodeWrong' : 'Auth.SecondFactor', signIn },
    }));
    const change = f.client.change.bind(f.client);
    let refuse = true;
    let answers = 0;
    Object.assign(f.client, {
      signInAgain: () => Promise.resolve(),
      change: (request: never, o?: { headers?: Record<string, string> }) => {
        sent.push(o?.headers?.['tarol-sign-in-code']);
        return change(request, o);
      },
      run: (request: unknown) => {
        asked.push(request);
        answers += 1;
        return Promise.resolve(
          refuse
            ? { ok: false, status: 429, violation: { kind: 'error', code: 'Auth.TooManyCodes' } }
            : { ok: true, status: 200, value: { id: `id${String(answers)}`, sentTo: 'a…@example.com' } },
        );
      },
    });
    render(BidForm, { client: f.client });
    await userEvent.type(page.getByLabelText(/Title/), 'Irises');
    await page.getByRole('button', { name: 'Create' }).click();
    expect(page.getByRole('button', { name: 'Sign in again' }).query()).toBeNull(); // it would not help
    await page.getByRole('button', { name: 'Send a code by e-mail' }).click();
    await expect.element(page.getByRole('alert')).toHaveTextContent('Too many codes. Try again later.');
    refuse = false;
    await page.getByRole('button', { name: 'Send a code by e-mail' }).click();
    await expect.element(page.getByText('Sent to a…@example.com')).toBeVisible();
    expect(asked[0]).toEqual({ method: 'POST', path: '/sign-in-codes', body: { for: 'CreateAuction' } });
    await expectAccessible();
    await userEvent.type(page.getByLabelText('Code from the e-mail'), '123 456{Enter}');
    await expect.element(page.getByRole('alert')).toHaveTextContent('The code is wrong or expired.');
    await expect.element(page.getByLabelText('Code from the e-mail')).toHaveValue('');
    await userEvent.type(page.getByLabelText('Code from the e-mail'), '654321');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect.poll(() => sent).toEqual([undefined, 'id2.123456', 'id2.654321']);
    await page.getByRole('button', { name: 'Create' }).click(); // without a code typed: none is sent again
    await expect.poll(() => sent.length).toBe(4);
    expect(sent[3]).toBeUndefined();
  });

  it('announces a coded refusal above the button, in German with the de catalogue', async () => {
    const f = fakeClient(0, () => ({ ok: false, status: 403, violation: { kind: 'error', code: 'Auth.Forbidden' } }));
    render(BidForm, { client: f.client, locale: 'de' });
    await userEvent.type(page.getByLabelText(/Title/), 'Irises');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect.element(page.getByRole('alert')).toHaveTextContent('Dazu fehlt Ihnen die Berechtigung.');
    await expectAccessible();
  });
});

describe('PhotoField (Tarol-Net FI-B, FI-D)', () => {
  /** A real PNG of w × h pixels, as a camera or the picker would hand it over. */
  async function png(w: number, h: number): Promise<File> {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#c33';
    ctx.fillRect(0, 0, w, h);
    const blob = await new Promise<Blob>((r) => {
      canvas.toBlob((b) => {
        r(b!);
      }, 'image/png');
    });
    return new File([blob], 'bike.png', { type: 'image/png' });
  }
  function choose(file: File, camera = false): void {
    const inputs = document.querySelectorAll<HTMLInputElement>('input[type=file]');
    const input = [...inputs].find((i) => i.hasAttribute('capture') === camera)!;
    const list = new DataTransfer();
    list.items.add(file);
    input.files = list.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  it('picks a photo, shows it, and sends it as a file part with the form', async () => {
    const sent: ChangeRequest[] = [];
    const f = fakeClient(0, (r) => {
      sent.push(r);
      return { ok: true, value: undefined, status: 204, replayed: false, stale: false, notModified: false };
    });
    render(PhotoForm, { client: f.client, camera: false });
    await expect.element(page.getByRole('group', { name: /Photo of the bike/ })).toBeInTheDocument();
    await expect.element(page.getByText('No photo yet.')).toBeInTheDocument();
    expect(page.getByRole('button', { name: 'Take photo' }).query()).toBeNull();
    await expectAccessible();
    await page.getByRole('button', { name: 'Register' }).click();
    const choosePhoto = page.getByRole('button', { name: 'Choose photo' });
    await expect.element(choosePhoto).toHaveAccessibleDescription('This field is required.');
    expect(sent).toHaveLength(0);
    const file = await png(8, 6);
    choose(file);
    await expect
      .poll(() => page.getByRole('img', { name: 'Photo of the bike' }).query()?.getAttribute('src'))
      .toMatch(/^blob:/);
    await expect.element(choosePhoto).not.toHaveAttribute('aria-invalid');
    await page.getByRole('button', { name: 'Register' }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]?.body).toEqual({ name: 'Bolt' });
    expect(sent[0]?.files?.['photo']).toBe(file);
    await expectAccessible();
  });

  it('refuses a photo too large before sending, with the bound in words, and a type not allowed', async () => {
    const f = fakeClient(0);
    render(PhotoForm, { client: f.client, camera: true });
    choose(new File([new Uint8Array(5000)], 'big.jpg', { type: 'image/jpeg' }), true);
    const take = page.getByRole('button', { name: 'Take photo' });
    await expect.element(take).toHaveAccessibleDescription('The file is too large (at most 4 KB).');
    choose(new File([new Uint8Array(10)], 'bike.heic', { type: 'image/heic' }));
    await expect.element(take).toHaveAccessibleDescription('This kind of file is not allowed here.');
    expect(document.querySelector('input[type=file]')?.getAttribute('accept')).toBe('image/jpeg,image/png');
  });

  it('scales a large photo down to maxSide as a JPEG', async () => {
    const sent: ChangeRequest[] = [];
    const f = fakeClient(0, (r) => {
      sent.push(r);
      return { ok: true, value: undefined, status: 204, replayed: false, stale: false, notModified: false };
    });
    render(PhotoForm, { client: f.client, camera: false, maxSide: 40 });
    choose(await png(400, 200));
    await expect.element(page.getByRole('img', { name: 'Photo of the bike' })).toBeInTheDocument();
    await page.getByRole('button', { name: 'Register' }).click();
    await expect.poll(() => sent.length).toBe(1);
    const photo = sent[0]?.files?.['photo'];
    if (!photo) throw new Error('no photo sent');
    expect(photo.type).toBe('image/jpeg');
    const bitmap = await createImageBitmap(photo);
    expect([bitmap.width, bitmap.height]).toEqual([40, 20]);
  });

  it('shows the stored photo through a signed link, and none when the view has no photo', async () => {
    const stored = URL.createObjectURL(await png(4, 3));
    const link = (): Promise<Result<FileLink>> =>
      Promise.resolve({
        ok: true,
        value: { url: stored, expiresAt: '2026-12-19T10:05:00Z' },
        status: 200,
        replayed: false,
        stale: false,
        notModified: false,
      });
    render(PhotoForm, { client: fakeClient(0).client, current: link, camera: false });
    await expect.element(page.getByRole('img', { name: 'Photo of the bike' })).toHaveAttribute('src', stored);
    choose(await png(2, 2));
    await expect
      .poll(() => page.getByRole('img', { name: 'Photo of the bike' }).query()?.getAttribute('src'))
      .not.toBe(stored);
    await unmount(app!);
    app = undefined;
    const none = (): Promise<Result<FileLink>> =>
      Promise.resolve({ ok: false, status: 404, violation: { kind: 'error', code: 'File.NotFound' } });
    render(PhotoForm, { client: fakeClient(0).client, current: none, camera: false });
    await expect.element(page.getByText('No photo yet.')).toBeInTheDocument();
  });
});
