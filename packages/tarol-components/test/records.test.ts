// Records in the default screens (S-6, S-7, S-12), the findings page (S-10) and the navigation's group headings (S-8),
// over a small hand-written model (fixtures/Trailers.svelte) and a client double.
import type { ChangeRequest, ReadOptions, Result, TarolClient } from '@clorat/tarol-client';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { expectAccessible } from './axe.js';
import Trailers from './fixtures/Trailers.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  location.hash = '';
});

const ok = <T>(value: T): Result<T> => ({
  ok: true,
  value,
  status: 200,
  replayed: false,
  stale: false,
  notModified: false,
});

function client() {
  const changes: ChangeRequest[] = [];
  const reads: { path: string; query: Readonly<Record<string, unknown>> }[] = [];
  const probes = [
    { id: 'p1', name: 'PT-100' },
    { id: 'p2', name: 'Door switch' },
  ];
  const findings = [
    {
      code: 'trailer-open',
      severity: 'Error',
      aggregate: 'Trailer',
      id: 't1',
      values: { name: 'T-17', since: '2026-12-06T08:20:00Z' },
    },
    { code: 'probe-old', severity: 'Warning', aggregate: 'Depot', id: 'd1', values: {} },
  ];
  const c: TarolClient = {
    read<T>(path: string, o?: ReadOptions) {
      const query = o?.query ?? {};
      reads.push({ path, query });
      const pageOf = (items: unknown[]) => ok({ items, next: null }) as Result<T>;
      if (path === '/trailers') return Promise.resolve(pageOf([{ id: 't1', name: 'T-17' }]));
      if (path === '/probe-types') return Promise.resolve(pageOf(probes));
      if (path === '/findings') {
        const codes = query['code'];
        return Promise.resolve(
          pageOf(Array.isArray(codes) ? findings.filter((f) => codes.includes(f.code)) : findings),
        );
      }
      if (path === '/trailers/t1')
        return Promise.resolve(
          ok({
            id: 't1',
            name: 'T-17',
            policies: [
              { kind: 'Air', minimum: 2, probe: 'p1' },
              { kind: 'Door', minimum: 0, probe: 'p2' },
            ],
          }) as Result<T>,
        );
      return Promise.resolve(ok({ id: 'p1', name: 'PT-100' }) as Result<T>);
    },
    change<T>(r: ChangeRequest) {
      changes.push(r);
      return Promise.resolve(ok({ id: 't2', version: 1 }) as Result<T>);
    },
    url: (p) => p,
    invalidate: () => undefined,
    onChange: () => () => undefined,
    position: null,
  };
  return { client: c, changes, reads };
}

function render(c: TarolClient, hash: string, findings = false): void {
  location.hash = hash;
  app = mount(Trailers, { target: document.body, props: { client: c, findings } });
  flushSync();
}

describe('records', () => {
  it("shows a list of records on a detail as a table: the members' labels, enum texts, references by name and link", async () => {
    render(client().client, '#/trailers/t1');
    const table = page.getByRole('table', { name: 'Policies' });
    await expect.element(table.getByRole('columnheader', { name: 'Sensor type' })).toBeInTheDocument();
    await expect.element(table.getByRole('columnheader', { name: 'Lowest' })).toBeInTheDocument();
    await expect.element(table.getByRole('cell', { name: 'Air temperature' })).toBeInTheDocument();
    await expect.element(table.getByRole('link', { name: 'PT-100' })).toHaveAttribute('href', '#/probe-types/p1');
    await expect.element(table.getByRole('link', { name: 'Door switch' })).toBeInTheDocument();
    await expectAccessible();
  });

  it('edits a list of records in the default form: a row per entry, add and remove, and sends them', async () => {
    const c = client();
    render(c.client, '#/trailers');
    await page.getByRole('button', { name: 'Define trailer' }).click();
    await page.getByRole('textbox', { name: 'Name' }).fill('T-18');
    const policies = page.getByRole('group', { name: 'Policies' });
    await policies.getByRole('button', { name: 'Add' }).click();
    await policies.getByRole('button', { name: 'Add' }).click();
    await expect.element(policies.getByRole('group', { name: 'Entry 2' })).toBeInTheDocument();
    const first = policies.getByRole('group', { name: 'Entry 1' });
    await first.getByRole('combobox', { name: /^Sensor type/ }).selectOptions('Air temperature');
    await first.getByRole('spinbutton', { name: /^Lowest/ }).fill('3');
    await first.getByRole('combobox', { name: /^Probe/ }).fill('PT');
    await page.getByRole('option', { name: 'PT-100' }).click();
    await policies.getByRole('button', { name: 'Remove Entry 2' }).click();
    expect(policies.getByRole('group', { name: 'Entry 2' }).elements()).toHaveLength(0);
    await expectAccessible();
    await page.getByRole('dialog').getByRole('button', { name: 'Define trailer' }).click();
    await expect.poll(() => c.changes.length).toBe(1);
    expect(c.changes[0]?.body).toEqual({ name: 'T-18', policies: [{ kind: 'Air', minimum: 3, probe: 'p1' }] });
  });

  it("checks a record member's client rule at its row", async () => {
    const c = client();
    render(c.client, '#/trailers');
    await page.getByRole('button', { name: 'Define trailer' }).click();
    const policies = page.getByRole('group', { name: 'Policies' });
    await policies.getByRole('button', { name: 'Add' }).click();
    await policies.getByRole('spinbutton', { name: /^Lowest/ }).fill('99');
    await userEvent.tab();
    await expect.element(policies.getByText('Enter a value between 0 and 50.')).toBeInTheDocument();
  });
});

describe('navigation and findings', () => {
  it("heads a navigation group with its text from the messages, in the model's case", async () => {
    render(client().client, '#/trailers');
    await expect.element(page.getByRole('list', { name: 'Fleet assets' })).toBeInTheDocument();
    const heading = page.getByText('Fleet assets').element();
    expect(getComputedStyle(heading).textTransform).toBe('none');
    const link = page.getByRole('link', { name: 'Probe types' }).element();
    const accent = getComputedStyle(link).getPropertyValue('--t-color-accent').trim();
    expect(accent).not.toBe('');
    const probe = document.createElement('span');
    probe.style.color = accent;
    link.after(probe);
    expect(getComputedStyle(link).color).toBe(getComputedStyle(probe).color);
  });

  it('lists the findings with their messages, values and links, and counts what needs someone now', async () => {
    const c = client();
    render(c.client, '#/attention', true);
    const nav = page.getByRole('navigation', { name: 'Screens' });
    await expect.element(nav.getByRole('link', { name: /Needs attention/ })).toHaveAttribute('aria-current', 'page');
    await expect.element(nav.getByRole('status')).toHaveTextContent('1');
    const since = new Date('2026-12-06T08:20:00Z').toLocaleString(undefined, {
      dateStyle: 'short',
      timeStyle: 'short',
    });
    await expect
      .element(page.getByRole('link', { name: `T-17: the door is open since ${since}.` }))
      .toHaveAttribute('href', '#/trailers/t1');
    // no screen shows a depot: the finding is text, by its code when the texts lack its message
    await expect.element(page.getByText('probe-old')).toBeInTheDocument();
    expect(page.getByRole('link', { name: 'probe-old' }).elements()).toHaveLength(0);
    await expect.element(page.getByText('Error', { exact: true })).toBeInTheDocument();
    await expect.element(page.getByText('Warning', { exact: true })).toBeInTheDocument();
    expect(c.reads.some((r) => r.path === '/findings' && JSON.stringify(r.query) === '{"code":["trailer-open"]}')).toBe(
      true,
    );
    await expectAccessible();
  });
});
