import { flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { expectAccessible } from './axe.js';
import { fakeClient, typeNow } from './fake.js';
import ListLive from './fixtures/ListLive.svelte';
import ListRows from './fixtures/ListRows.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  vi.useRealTimers();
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
/** A filter's chip: its label, or "label: value" once a value is chosen. */
const chip = (label: string) => page.getByRole('button', { name: new RegExp(`^${label}(: .*)?$`) });
/** Opens a filter's chip and chooses a value by its text (`All` for none). */
async function choose(label: string, value: string): Promise<void> {
  await chip(label).click();
  await page.getByRole('menuitemradio', { name: new RegExp(`^${value}( \\d+)?$`) }).click();
}
/** An element's text with its white space collapsed. */
const text = (l: { element(): Element }) => l.element().textContent.replace(/\s+/g, ' ').trim();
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
    await expect.element(chip('Framework')).toBeInTheDocument();
    await tabs.getByRole('tab', { name: 'On Svelte' }).click();
    await expect.element(page.getByText('2 of 2')).toBeInTheDocument();
    expect(names()).toEqual(['billing', 'Atlas']);
    expect(chip('Framework').elements()).toHaveLength(0); // the tab fixes it: no chip
    await expect.element(chip('Size')).toBeInTheDocument();
    await expect.element(page.getByTestId('tab')).toHaveTextContent('svelte');
    // a tab without a text in the messages: its key in words; a set of values keeps a row with any of them
    await tabs.getByRole('tab', { name: 'Jvm-or-dotnet' }).click();
    expect(names()).toEqual(['billing', '=cmd|calc', 'search, "full"']);
    await tabs.getByRole('tab', { name: 'All' }).click();
    await expect.element(page.getByText('4 of 4')).toBeInTheDocument();
    await expectAccessible();
  });

  it('shows "n of m", filters by a chip`s value, and "All" clears the filter', async () => {
    render(ListRows, { rows: systems });
    await expect.element(page.getByRole('heading', { level: 1, name: 'Systems' })).toBeInTheDocument();
    await expect.element(page.getByText('4 of 4')).toBeInTheDocument();
    const framework = chip('Framework');
    await expect.element(framework).toHaveAttribute('aria-expanded', 'false');
    await framework.click();
    await expect.element(framework).toHaveAttribute('aria-expanded', 'true');
    const menu = page.getByRole('menu', { name: 'Framework' });
    // "All", then the rows' distinct values by their text, each with the number of rows it keeps
    expect(
      menu
        .getByRole('menuitemradio')
        .elements()
        .map((e) => e.textContent.replace(/\s+/g, ' ').trim()),
    ).toEqual(['All', 'DOTNET 2', 'JAVA 1', 'SVELTE 2']);
    await expectAccessible();
    await menu.getByRole('menuitemradio', { name: /^SVELTE/ }).click();
    expect(names()).toEqual(['billing', 'Atlas']);
    await expect.element(page.getByText('2 of 4')).toBeInTheDocument();
    // the chip says the value and keeps the focus; the menu is closed
    await expect.element(chip('Framework')).toHaveAccessibleName('Framework: SVELTE');
    await expect.element(chip('Framework')).toHaveFocus();
    expect(page.getByRole('menu').query()).toBeNull();
    await choose('Framework', 'All');
    expect(names()).toHaveLength(4);
    await expect.element(page.getByTestId('chosen')).toHaveTextContent('{"framework":null}');
    await expectAccessible();
  });

  it('counts each value among the rows the search and the other filters keep, and disables a value that keeps none', async () => {
    render(ListRows, { rows: systems });
    await choose('Size', 'Small'); // =cmd|calc (java), search (dotnet)
    await chip('Framework').click();
    const svelte = page.getByRole('menuitemradio', { name: /^SVELTE/ });
    expect(text(svelte)).toBe('SVELTE 0');
    await expect.element(svelte).toBeDisabled();
    expect(text(page.getByRole('menuitemradio', { name: /^JAVA/ }))).toBe('JAVA 1');
    await userEvent.keyboard('{Escape}');
    await userEvent.type(page.getByRole('searchbox', { name: 'Search' }), 'search');
    await chip('Framework').click();
    await expect.element(page.getByRole('menuitemradio', { name: /^JAVA/ })).toBeDisabled();
    await expect.poll(() => text(page.getByRole('menuitemradio', { name: /^DOTNET/ }))).toBe('DOTNET 1');
  });

  it('moves the focus into the menu, chooses by keyboard, and Escape returns the focus to the chip', async () => {
    render(ListRows, { rows: systems });
    const framework = chip('Framework');
    framework.element().focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(page.getByRole('menuitemradio', { name: 'All' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(page.getByRole('menu').query()).toBeNull();
    await expect.element(framework).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}'); // All → DOTNET → JAVA
    expect(names()).toEqual(['=cmd|calc']);
    await expect.element(chip('Framework')).toHaveFocus();
    // reopened, the focus starts on the chosen value
    await userEvent.keyboard('{Enter}');
    await expect.element(page.getByRole('menuitemradio', { name: /^JAVA/ })).toHaveFocus();
    await expect.element(page.getByRole('menuitemradio', { name: /^JAVA/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('shows "Clear filters" while a filter is set; it clears them all', async () => {
    render(ListRows, { rows: systems });
    expect(page.getByRole('button', { name: 'Clear filters' }).query()).toBeNull();
    await choose('Framework', 'DOTNET');
    await choose('Size', 'Large');
    expect(names()).toEqual(['billing']);
    await page.getByRole('button', { name: 'Clear filters' }).click();
    expect(names()).toHaveLength(4);
    await expect.element(page.getByTestId('chosen')).toHaveTextContent('{"framework":null,"size":null}');
    expect(page.getByRole('button', { name: 'Clear filters' }).query()).toBeNull();
  });

  it('narrows a long list of values with a field above 8 values', async () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      id: `m${String(i)}`,
      name: `system ${String(i)}`,
      frameworks: [`fw${String(i)}`],
      components: i,
    }));
    render(ListRows, { rows: many });
    await chip('Framework').click();
    const find = page.getByRole('searchbox', { name: 'Find a value' });
    await expect.element(find).toHaveFocus();
    await userEvent.type(find, 'fw7');
    expect(page.getByRole('menuitemradio').elements()).toHaveLength(1); // "All" goes while narrowing
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(names()).toEqual(['system 7']);
    // a filter with fewer values has no field
    await chip('Size').click();
    expect(page.getByRole('searchbox', { name: 'Find a value' }).query()).toBeNull();
  });

  it('chooses several values of a `multiple` filter: checkboxes, the menu stays open, a row with any of them is kept', async () => {
    render(ListRows, { rows: systems, multiple: true });
    await chip('Framework').click();
    const menu = page.getByRole('menu', { name: 'Framework' });
    expect(menu.getByRole('menuitemradio').elements()).toHaveLength(0);
    await menu.getByRole('menuitemcheckbox', { name: /^JAVA/ }).click();
    await menu.getByRole('menuitemcheckbox', { name: /^SVELTE/ }).click();
    // OR within the filter: java or svelte; the menu is still open
    expect(names()).toEqual(['billing', 'Atlas', '=cmd|calc']);
    await expect.element(menu.getByRole('menuitemcheckbox', { name: /^JAVA/ })).toHaveAttribute('aria-checked', 'true');
    await expect.element(page.getByTestId('chosen')).toHaveTextContent('{"framework":["java","svelte"]}');
    await expectAccessible();
    await userEvent.keyboard('{Escape}');
    await expect.element(chip('Framework')).toHaveAccessibleName('Framework: JAVA +1');
    // AND across filters
    await choose('Size', 'Large');
    expect(names()).toEqual(['billing', 'Atlas']);
    // unchecking the last value is "All"; "All" clears every value and closes the menu
    await chip('Framework').click();
    await page.getByRole('menuitemcheckbox', { name: /^JAVA/ }).click();
    await expect.element(page.getByTestId('chosen')).toHaveTextContent('{"framework":["svelte"],"size":"large"}');
    await page.getByRole('menuitemcheckbox', { name: 'All' }).click();
    expect(page.getByRole('menu').query()).toBeNull();
    await expect.element(page.getByTestId('chosen')).toHaveTextContent('{"framework":null,"size":"large"}');
  });

  it('reads the query bar into the chips and the search, and writes a chip`s change back into the text', async () => {
    render(ListRows, { rows: systems, multiple: true, query: true });
    expect(page.getByRole('searchbox', { name: 'Search' }).query()).toBeNull(); // the bar replaces the field
    const bar = page.getByRole('combobox', { name: 'Filter and search' });
    await userEvent.type(bar, 'framework:java,svelte size:large bill');
    expect(names()).toEqual(['billing']);
    await expect.element(chip('Framework')).toHaveAccessibleName('Framework: JAVA +1');
    await expect.element(chip('Size')).toHaveAccessibleName('Size: Large');
    await expect.element(page.getByTestId('search')).toHaveTextContent('bill');
    // a chip writes the text in the filters' order, the search last
    await choose('Size', 'All');
    await expect.element(bar).toHaveValue('framework:java,svelte bill');
    // what it cannot read is named and changes nothing
    await userEvent.clear(bar);
    await userEvent.type(bar, 'colour:red size:huge');
    await expect
      .element(page.getByRole('status').filter({ hasText: 'No filter' }))
      .toHaveTextContent('No filter colour:red · No value size:huge');
    await expect.element(bar).toHaveAttribute('aria-invalid', 'true');
    expect(names()).toHaveLength(4);
    await expectAccessible();
  });

  it('completes a filter`s name, then its values, by keyboard', async () => {
    render(ListRows, { rows: systems, multiple: true, query: true });
    const bar = page.getByRole('combobox', { name: 'Filter and search' });
    await userEvent.type(bar, 'fr');
    const list = page.getByRole('listbox', { name: 'Filter and search' });
    expect(
      list
        .getByRole('option')
        .elements()
        .map((e) => e.textContent.replace(/\s+/g, ' ').trim()),
    ).toEqual(['Framework framework:']);
    await userEvent.keyboard('{Enter}');
    await expect.element(bar).toHaveValue('framework:');
    // after `name:` the values, by their text; the second is chosen with ArrowDown and taken with Tab
    await expect.poll(() => list.getByRole('option').elements().length).toBe(3);
    await userEvent.keyboard('{ArrowDown}{Tab}');
    await expect.element(bar).toHaveValue('framework:java ');
    expect(names()).toEqual(['=cmd|calc']);
    await userEvent.keyboard('{Backspace},');
    await expect.poll(() => list.getByRole('option').elements().length).toBe(2); // java is taken
    await userEvent.keyboard('{Escape}');
    await expect.element(list).not.toBeInTheDocument(); // hidden: no listbox to the accessibility tree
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
    await choose('Framework', 'DOTNET');
    await page.getByRole('button', { name: /^Components/ }).click(); // descending first
    expect(names()).toEqual(['billing', 'search, "full"']);
    await page.getByRole('button', { name: 'Download CSV' }).click();
    expect(csv.file()).toBe('systems.csv');
    expect(await csv.text()).toBe(
      '﻿Name,Frameworks,Components\r\nbilling,"svelte, dotnet",9\r\n"search, ""full""",dotnet,3\r\n',
    );
    await choose('Framework', 'JAVA');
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
    await chip('Status').click();
    // over a list the backend counts: the values come without a number
    await expect.poll(() => text(page.getByRole('menuitemradio', { name: 'Closed' }))).toBe('Closed');
    await page.getByRole('menuitemradio', { name: 'Closed' }).click();
    await expect.poll(() => f.reads.at(-1)?.query['status']).toBe('Closed');
    // rows are the backend's: no client filtering, no client sort (the Bids column's sortBy is ignored)
    expect(names()).toEqual(['Auction 0', 'Auction 1']);
    expect(page.getByRole('button', { name: /^Bids/ }).query()).toBeNull();
    await choose('Status', 'All');
    await expect.poll(() => f.reads.at(-1)?.query['status']).toBeUndefined();
    await expectAccessible();
  });

  it('asks the backend for the search text once the typing pauses, and says what it looks in', async () => {
    const f = fakeClient(3);
    const asked = () => f.reads.flatMap((r) => (typeof r.query['q'] === 'string' ? [r.query['q']] : []));
    render(ListLive, { client: f.client, searchIn: ['Title', 'Seller'] });
    const search = page.getByRole('searchbox', { name: 'Search' });
    await expect.element(search).toHaveAttribute('placeholder', 'Search: Title, Seller');
    await expect.element(search).toHaveAttribute('maxlength', '100');
    await expect.element(page.getByRole('gridcell', { name: 'Auction 1' })).toBeInTheDocument();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const pause = (ms: number) => {
      vi.advanceTimersByTime(ms);
      flushSync();
    };
    typeNow(search, 'vase');
    pause(149);
    typeNow(search, 'vase 1');
    pause(149);
    expect(asked()).toEqual([]);
    pause(1);
    expect(asked()).toEqual(['vase 1']);
    vi.useRealTimers();
    // the rows are the answer: nothing is looked for in them here
    expect(names()).toEqual(['Auction 0', 'Auction 1']);
    await userEvent.type(search, 's');
    await expect.poll(() => asked().at(-1)).toBe('vase 1s');
    await expect.element(search).toHaveFocus();
    await userEvent.clear(search);
    await expect.poll(() => f.reads.at(-1)?.query['q']).toBeUndefined();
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
