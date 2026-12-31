// "Changed meanwhile" for every kind of input of a generated form (fixtures/Depots.svelte): somebody else saves the field that
// is being changed, both answers end the conflict, and the save after either is taken.
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent, type Locator } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { expectAccessible } from './axe.js';
import Depots from './fixtures/Depots.svelte';
import { words } from '../src/lib/words.js';
import { depotsClient } from './fixtures/depots.js';

let app: ReturnType<typeof mount> | undefined;
beforeEach(() => page.viewport(1024, 900));
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  location.hash = '';
});

/** Opens the form that changes the depot. */
async function open(props: { own?: boolean; morePeople?: boolean; before?: Record<string, unknown> } = {}) {
  const server = depotsClient(props.morePeople);
  if (props.before) server.save(props.before);
  location.hash = '#/depots/d1';
  app = mount(Depots, { target: document.body, props: { client: server.client, own: props.own } });
  flushSync();
  await page.getByRole('button', { name: 'Actions' }).click();
  const read = server.reads.length;
  await page.getByRole('menuitem', { name: 'Change' }).click();
  const dialog = page.getByRole('dialog');
  await expect.element(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue('North');
  return { server, read, dialog, submit: dialog.getByRole('button', { name: 'Change', exact: true }) };
}
/** Somebody else saves, and the page reads it. */
function others(server: ReturnType<typeof depotsClient>, values: Record<string, unknown>): void {
  server.save(values);
  window.dispatchEvent(new Event('focus'));
}
const said = (dialog: Locator) => dialog.getByRole('status').filter({ hasText: 'Changed meanwhile' });

interface Kind {
  readonly field: string;
  /** What the person changes. */
  readonly edit: (form: Locator) => Promise<unknown>;
  readonly mine: unknown;
  /** What somebody else saves meanwhile, and how the notice says it. */
  readonly theirs: unknown;
  readonly words: string;
}
const kinds: Readonly<Record<string, Kind>> = {
  text: {
    field: 'name',
    edit: (f) => f.getByRole('textbox', { name: 'Name' }).fill('South'),
    mine: 'South',
    theirs: 'West',
    words: 'West',
  },
  number: {
    field: 'size',
    edit: (f) => f.getByRole('spinbutton', { name: 'Size' }).fill('5'),
    mine: 5,
    theirs: 9,
    words: '9',
  },
  select: {
    field: 'kind',
    edit: (f) => f.getByRole('combobox', { name: 'Kind' }).selectOptions(''),
    mine: null,
    theirs: 'Dry',
    words: 'Dry store',
  },
  date: {
    field: 'opened',
    edit: (f) => f.getByLabelText('Opened').fill('2026-02-02'),
    mine: '2026-02-02',
    theirs: '2026-03-04',
    words: '3/4/2026',
  },
  scan: {
    field: 'code',
    edit: (f) => f.getByRole('textbox', { name: 'Code' }).fill('N-2'),
    mine: 'N-2',
    theirs: 'N-3',
    words: 'N-3',
  },
  reference: {
    field: 'manager',
    edit: async (f) => {
      await f.getByRole('combobox', { name: 'Manager' }).fill('Ben');
      await userEvent.keyboard('{Enter}');
    },
    mine: 'p2',
    theirs: 'p3',
    words: 'Cleo',
  },
  references: {
    field: 'partners',
    edit: async (f) => {
      await f.getByRole('combobox', { name: 'Partners' }).fill('Ben');
      await userEvent.keyboard('{Enter}');
    },
    mine: ['p1', 'p2'],
    theirs: ['p1', 'p3'],
    words: 'Ada, Cleo',
  },
  record: {
    field: 'address',
    edit: (f) => f.getByRole('textbox', { name: /^City/ }).fill('Kiel'),
    mine: { street: 'Quay 1', city: 'Kiel', floor: null, gates: ['East'], position: { x: 1, since: null } },
    // what the form has no input for may be all that changed
    theirs: {
      street: '',
      city: 'Hamburg',
      floor: null,
      gates: ['East', 'West'],
      position: { x: 1.5, since: '2026-03-04' },
    },
    words: 'Street: —; City: Hamburg; Floor: —; Gates: East, West; Position: X: 1.5; Since: 3/4/2026',
  },
  records: {
    field: 'docks',
    edit: (f) => f.getByRole('textbox', { name: /^Label/ }).fill('B'),
    mine: [{ label: 'B', free: true, keeper: 'p1' }],
    theirs: [
      { label: 'C', free: false, keeper: 'p3' },
      { label: 'D', free: true, keeper: null },
    ],
    words: 'Label: C; Free: No; Keeper: Cleo, Label: D; Free: Yes; Keeper: —',
  },
  'records, all removed': {
    field: 'docks',
    edit: (f) => f.getByRole('textbox', { name: /^Label/ }).fill('B'),
    mine: [{ label: 'B', free: true, keeper: 'p1' }],
    theirs: [],
    words: '—',
  },
  choices: {
    field: 'days',
    edit: (f) => f.getByRole('checkbox', { name: 'Tuesdays' }).click(),
    mine: ['Monday', 'Tuesday'],
    theirs: ['Tuesday'],
    words: 'Tuesdays',
  },
  texts: {
    field: 'notes',
    edit: (f) => f.getByRole('textbox', { name: 'Notes' }).fill('new gate'),
    mine: ['new gate'],
    theirs: ['sold', 'empty'],
    words: 'sold, empty',
  },
};

describe.each(Object.entries(kinds))('%s, changed here and by somebody else', (_, kind) => {
  it.each([
    ['Use the new value', 'theirs'],
    ['Keep mine', 'mine'],
  ] as const)('says so, and "%s" leads to a save', async (answer, whose) => {
    const { server, dialog, submit } = await open();
    await kind.edit(dialog);
    others(server, { [kind.field]: kind.theirs });
    await expect
      .element(said(dialog))
      .toHaveTextContent(`Changed meanwhile to “${kind.words}”. Use the new value Keep mine`);
    expect(said(dialog).elements()).toHaveLength(1);
    await expectAccessible();
    const field = said(dialog).element().parentElement;
    await dialog.getByRole('button', { name: answer }).click();
    await expect.element(said(dialog)).not.toBeInTheDocument();
    // the buttons are gone: the keyboard goes on in the same field
    await expect.poll(() => field?.contains(document.activeElement)).toBe(true);
    await submit.click();
    await expect.poll(() => page.getByRole('dialog').query()).toBeNull();
    expect(server.sent.map((x) => x.version)).toEqual([2]);
    expect((server.sent[0]?.body as Record<string, unknown>)[kind.field]).toEqual(kind[whose]);
  });
});

describe('what somebody else saved', () => {
  it("is said in the page's language, as the field shows it", () => {
    const t = Object.assign((id: string) => id, { locale: 'de' });
    // every digit, as the input has them: two values never read the same
    expect([0.0004, 1.2346, 2026, 1234.5].map((n) => words(n, 'number', [], t))).toEqual([
      '0,0004',
      '1,2346',
      '2026',
      '1234,5',
    ]);
    expect(words('2026-03-04', 'date', [], t)).toBe('4.3.2026');
    expect(words(new Date(2026, 2, 4, 15, 6).toISOString(), 'datetime', [], t)).toBe('4.3.2026, 15:06:00');
    expect(words('08:30', 'time', [], t)).toBe('08:30');
    expect([words(true, 'checkbox', [], t), words(false, 'checkbox', [], t)]).toEqual(['ui.yes', 'ui.no']);
    expect(words('Dry', 'select', [{ value: 'Dry', label: 'Dry store' }], t)).toBe('Dry store');
    expect(words(null, 'text', [], t)).toBe('');
  });

  it('is named only then: a form with references in its records asks for no names before', async () => {
    const { server, read, dialog } = await open();
    await dialog.getByRole('textbox', { name: /^Label/ }).fill('B');
    expect(server.reads.slice(read)).toEqual(['/people', '/people', '/people']); // the pickers
    others(server, { docks: [{ label: 'C', free: true, keeper: 'p2' }] });
    await expect.poll(() => said(dialog).query()?.textContent).toContain('Keeper: Ben');
  });

  it('is followed without a word where nothing was changed here', async () => {
    const { server, dialog } = await open();
    others(server, { address: { street: 'Quay 9', city: 'Kiel' }, partners: ['p3'], notes: ['sold'] });
    await expect.element(dialog.getByRole('textbox', { name: /^City/ })).toHaveValue('Kiel');
    await expect.element(dialog.getByRole('textbox', { name: 'Notes' })).toHaveValue('sold');
    expect(said(dialog).elements()).toHaveLength(0);
  });

  it('is followed where a record was empty and stayed so, and asked about once something is typed', async () => {
    const { server, dialog, submit } = await open({ before: { address: null } });
    const city = dialog.getByRole('textbox', { name: /^City/ });
    others(server, { address: { street: 'Quay 9', city: 'Kiel', gates: [], position: { x: 1, since: null } } });
    await expect.element(city).toHaveValue('Kiel');
    expect(said(dialog).elements()).toHaveLength(0);
    // emptied by somebody else, and filled by both
    others(server, { address: null });
    await expect.element(city).toHaveValue('');
    await city.fill('Bremen');
    others(server, { address: { street: 'Quay 9', city: 'Husum', gates: [], position: { x: 1, since: null } } });
    await expect.poll(() => said(dialog).query()?.textContent).toContain('City: Husum');
    await dialog.getByRole('button', { name: 'Use the new value' }).click();
    await submit.click();
    await expect.poll(() => page.getByRole('dialog').query()).toBeNull();
    expect(server.depot()['address']).toMatchObject({ city: 'Husum' });
  });

  it('is asked about where a record that was empty is emptied here again', async () => {
    const { server, dialog } = await open({ before: { address: null } });
    const none = { street: null, city: null, floor: null, gates: [], position: { x: null, since: null } };
    const floor = dialog.getByRole('spinbutton', { name: 'Floor' });
    others(server, { address: { ...none, floor: 2 } });
    await expect.element(floor).toHaveValue(2);
    await floor.fill('');
    others(server, { address: { ...none, floor: 3 } });
    await expect.poll(() => said(dialog).query()?.textContent).toContain('Floor: 3');
  });

  it("is said at an app's own radio buttons, and the focus is on the chosen one afterwards", async () => {
    const { server, dialog } = await open({ own: true });
    await dialog.getByRole('radio', { name: 'Dry store' }).click();
    others(server, { kind: null });
    await expect.poll(() => said(dialog).query()?.textContent).toContain('to “—”');
    await dialog.getByRole('button', { name: 'Keep mine' }).click();
    await expect.element(dialog.getByRole('radio', { name: 'Dry store' })).toHaveFocus();
  });

  it('is said where a form offers only a few values, by the text it offers it with', async () => {
    const server = depotsClient();
    location.hash = '#/depots/d1';
    app = mount(Depots, { target: document.body, props: { client: server.client, own: true } });
    flushSync();
    await page.getByRole('radio', { name: 'Cleo, nights' }).click();
    others(server, { manager: null });
    await expect.poll(() => said(page.getByRole('main')).query()?.textContent).toContain('to “Nobody”');
    await page.getByRole('button', { name: 'Use the new value' }).click();
    await expect.element(page.getByRole('radio', { name: 'Nobody' })).toHaveFocus();
    await expect.element(page.getByRole('radio', { name: 'Nobody' })).toBeChecked();
  });

  it('takes one decision each for two fields, and the save waits for both', async () => {
    const { server, dialog, submit } = await open();
    await dialog.getByRole('textbox', { name: 'Name' }).fill('South');
    await dialog.getByRole('textbox', { name: 'Notes' }).fill('new gate');
    others(server, { name: 'West', notes: ['sold'] });
    await expect.poll(() => said(dialog).elements().length).toBe(2);
    await dialog.getByRole('button', { name: 'Keep mine' }).first().click();
    await submit.click();
    await expect.poll(() => server.sent.map((x) => x.version)).toEqual([1]); // refused: the notes wait
    await dialog.getByRole('button', { name: 'Use the new value' }).click();
    await submit.click();
    await expect.poll(() => page.getByRole('dialog').query()).toBeNull();
    expect(server.depot()).toMatchObject({ name: 'South', notes: ['sold'] });
  });
});

describe('Enter in a reference', () => {
  it('takes the only name that matches, where the list has no more than it shows', async () => {
    const { dialog } = await open();
    const manager = dialog.getByRole('combobox', { name: 'Manager' });
    await manager.fill('Be');
    await userEvent.keyboard('{Enter}');
    await expect.element(manager).toHaveValue('Ben');
  });

  it.each(['Manager', 'Partners'])('takes the exact name only, where the list goes on: %s', async (name) => {
    const { server, dialog, submit } = await open({ morePeople: true });
    const box = dialog.getByRole('combobox', { name });
    await box.fill('Be');
    await userEvent.keyboard('{Enter}');
    await expect.element(box).toHaveValue('Be');
    await expect.element(page.getByRole('option', { name: 'Ben' })).toBeVisible(); // still narrowed by what is typed
    await expect.element(page.getByRole('option', { name: 'Ada' })).not.toBeInTheDocument();
    await box.fill('ben');
    await userEvent.keyboard('{Enter}');
    await submit.click();
    await expect.poll(() => server.sent.length).toBe(1);
    expect(server.sent[0]?.body).toMatchObject(name === 'Manager' ? { manager: 'p2' } : { partners: ['p1', 'p2'] });
  });
});
