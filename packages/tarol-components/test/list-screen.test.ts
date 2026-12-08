import { flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { expectAccessible } from './axe.js';
import { fakeClient } from './fake.js';
import ListLive from './fixtures/ListLive.svelte';
import ListRows from './fixtures/ListRows.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});
function render<P extends Record<string, unknown>>(component: Component<P>, props: NoInfer<P>): void {
  app = mount(component, { target: document.body, props });
  flushSync();
}

const systems = [
  { id: 's1', name: 'billing', frameworks: ['svelte', 'dotnet'], components: 9 },
  { id: 's2', name: 'Atlas', frameworks: ['svelte'], components: 12 },
  { id: 's3', name: '=cmd|calc', frameworks: ['java'], components: 1 },
  { id: 's4', name: 'search, "full"', frameworks: ['dotnet'], components: 3 },
];
const names = () => [...document.querySelectorAll('tbody tr')].map((r) => r.querySelector('td')?.textContent.trim());

/** Captures the CSV download: the Blob's text and the file name, without a real download. */
function captureDownload(): { text: () => Promise<string>; file: () => string | undefined } {
  let blob: Blob | undefined;
  let file: string | undefined;
  vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => {
    blob = b as Blob;
    return 'blob:csv';
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    file = this.download;
  });
  return {
    text: async () => new TextDecoder('utf-8', { ignoreBOM: true }).decode(await blob!.arrayBuffer()),
    file: () => file,
  };
}

describe('ListScreen over rows in memory', () => {
  it('shows the tabs: a tab keeps the rows its filter has the value for and hides that filter (Tarol Atlas 16)', async () => {
    render(ListRows, {
      rows: systems,
      tabs: [
        { key: 'svelte', label: 'tab.SystemsScreen.svelte', query: { framework: 'svelte' } },
        { key: 'jvm-or-dotnet', label: 'tab.SystemsScreen.jvm', query: { framework: ['java', 'dotnet'] } },
      ],
    });
    const tabs = page.getByRole('tablist', { name: 'Systems' });
    await expect.element(tabs.getByRole('tab', { name: 'All' })).toHaveAttribute('aria-selected', 'true');
    await expect.element(page.getByText('4 of 4')).toBeInTheDocument();
    await expect.element(page.getByRole('combobox', { name: 'Framework' })).toBeInTheDocument();
    await tabs.getByRole('tab', { name: 'On Svelte' }).click();
    await expect.element(page.getByText('2 of 2')).toBeInTheDocument();
    expect(names()).toEqual(['billing', 'Atlas']);
    expect(page.getByRole('combobox', { name: 'Framework' }).elements()).toHaveLength(0);
    await expect.element(page.getByTestId('tab')).toHaveTextContent('svelte');
    // a tab without a text in the messages: its key in words; a set of values keeps a row with any of them
    await tabs.getByRole('tab', { name: 'Jvm-or-dotnet' }).click();
    expect(names()).toEqual(['billing', '=cmd|calc', 'search, "full"']);
    await tabs.getByRole('tab', { name: 'All' }).click();
    await expect.element(page.getByText('4 of 4')).toBeInTheDocument();
    await expectAccessible();
  });

  it('shows "n of m", filters by a value a row has, and "All" clears the filter', async () => {
    render(ListRows, { rows: systems });
    await expect.element(page.getByRole('heading', { level: 1, name: 'Systems' })).toBeInTheDocument();
    await expect.element(page.getByText('4 of 4')).toBeInTheDocument();
    const framework = page.getByRole('combobox', { name: 'Framework' });
    // the choices are the rows' distinct values by their text, after "All"
    expect([...framework.element().querySelectorAll('option')].map((o) => o.textContent)).toEqual([
      'All',
      'DOTNET',
      'JAVA',
      'SVELTE',
    ]);
    await userEvent.selectOptions(framework, 'SVELTE');
    expect(names()).toEqual(['billing', 'Atlas']);
    await expect.element(page.getByText('2 of 4')).toBeInTheDocument();
    await userEvent.selectOptions(framework, 'All');
    expect(names()).toHaveLength(4);
    await expect.element(page.getByTestId('chosen')).toHaveTextContent('{"framework":null}');
    await expectAccessible();
  });

  it('searches the columns` text, case-insensitive, and says when nothing matches', async () => {
    render(ListRows, { rows: systems });
    const search = page.getByRole('searchbox', { name: 'Search' });
    await userEvent.type(search, 'ATL');
    expect(names()).toEqual(['Atlas']);
    await userEvent.clear(search);
    await userEvent.type(search, 'dotnet'); // the Frameworks column's text
    expect(names()).toEqual(['billing', 'search, "full"']);
    await userEvent.type(search, 'zzz');
    await expect.element(page.getByText('No matches.')).toBeInTheDocument();
    expect(page.getByRole('grid').query()).toBeNull();
    await expect.element(page.getByText('0 of 4')).toBeInTheDocument();
  });

  it('downloads exactly the rows shown, in the table`s order, as UTF-8 CSV with the formula guard', async () => {
    render(ListRows, { rows: systems });
    const csv = captureDownload();
    await userEvent.selectOptions(page.getByRole('combobox', { name: 'Framework' }), 'DOTNET');
    await page.getByRole('button', { name: /^Components/ }).click(); // descending first
    expect(names()).toEqual(['billing', 'search, "full"']);
    await page.getByRole('button', { name: 'Download CSV' }).click();
    expect(csv.file()).toBe('systems.csv');
    expect(await csv.text()).toBe(
      '﻿Name,Frameworks,Components\r\nbilling,"svelte, dotnet",9\r\n"search, ""full""",dotnet,3\r\n',
    );
    await userEvent.selectOptions(page.getByRole('combobox', { name: 'Framework' }), 'JAVA');
    await page.getByRole('button', { name: 'Download CSV' }).click();
    expect(await csv.text()).toBe("﻿Name,Frameworks,Components\r\n'=cmd|calc,java,1\r\n");
  });
});

describe('ListScreen over a list', () => {
  it('gives the chosen filter value to the list`s query, keeps the backend sort, has no search box', async () => {
    const f = fakeClient(3);
    render(ListLive, { client: f.client });
    await expect.element(page.getByRole('gridcell', { name: 'Auction 1' })).toBeInTheDocument();
    expect(page.getByRole('searchbox').query()).toBeNull();
    await expect.element(page.getByText('2 loaded')).toBeInTheDocument(); // the page has no total
    await userEvent.selectOptions(page.getByRole('combobox', { name: 'Status' }), 'Closed');
    await expect.poll(() => f.reads.at(-1)?.query['status']).toBe('Closed');
    // rows are the backend's: no client filtering, no client sort (the Bids column's sortBy is ignored)
    expect(names()).toEqual(['Auction 0', 'Auction 1']);
    expect(page.getByRole('button', { name: /^Bids/ }).query()).toBeNull();
    await userEvent.selectOptions(page.getByRole('combobox', { name: 'Status' }), 'All');
    await expect.poll(() => f.reads.at(-1)?.query['status']).toBeUndefined();
    await expectAccessible();
  });

  it('downloads the rows loaded so far', async () => {
    render(ListLive, { client: fakeClient(3).client });
    const csv = captureDownload();
    await expect.element(page.getByRole('gridcell', { name: 'Auction 1' })).toBeInTheDocument();
    await page.getByRole('button', { name: 'Download CSV' }).click();
    expect(await csv.text()).toBe('﻿Title,Bids\r\nAuction 0,0\r\nAuction 1,1\r\n');
  });
});
