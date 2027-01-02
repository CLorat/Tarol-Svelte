// A further place of a thing, and an entry that goes while it is being placed (docs/migration/plans-4.md).
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import type { PlanItem, PlanSheet, SavePlace } from '../src/lib/plans/index.js';
import { expectAccessible } from './axe.js';
import Plan from './fixtures/Plan.svelte';
import PlanFurther from './fixtures/PlanFurther.svelte';

const src = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"/>')}`;
const sheets: PlanSheet[] = ['ground', 'first'].map((id) => ({
  id,
  name: `The ${id} floor`,
  src,
  width: 4000,
  height: 2000,
}));
const on = (x: number, sheet = 'ground', y = 2000) => ({ place: { sheet, x, y } });
const items: PlanItem[] = [
  { key: 'c1:a', thing: 'c1', name: 'Camera 1', ...on(1000) },
  { key: 'd1', name: 'Door 1' },
  { key: 'c2', name: 'Camera 2', ...on(5000) },
  { key: 'd2', name: 'Door 2' },
  { key: 'd3', name: 'Door 3', above: { name: 'the site' } },
];
const ok = { ok: true, value: undefined, status: 204, replayed: false, stale: false, notModified: false } as const;

let app: ReturnType<typeof mount> | undefined;
beforeEach(() => page.viewport(1100, 900));
afterEach(async () => {
  vi.restoreAllMocks();
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});
interface Given {
  label: string;
  sheets: PlanSheet[];
  items: readonly PlanItem[];
  onplace?: SavePlace | undefined;
  mayPlace?: (item: PlanItem) => boolean;
  further?: (item: PlanItem) => PlanItem;
  onopen?: () => void;
  at?: string;
}
/** PlanPlacing alone. */
interface Alone {
  sheets: PlanSheet[];
  items: readonly PlanItem[];
  item: string;
  onplace: SavePlace;
  onclose: () => void;
  takeOff?: (item: PlanItem) => boolean;
}
interface More {
  locale?: string;
  theme?: 'light' | 'dark';
  most?: number;
  answer?: () => string | undefined;
  read?: (then: () => void) => void;
}
const onplace = vi.fn<SavePlace>();
function render(change: Partial<Given> = {}, more: More = {}) {
  onplace.mockReset();
  const given = $state<Given>({ label: 'Building 2', sheets, items, onplace, ...change });
  app = mount(PlanFurther, { target: document.body, props: { given, ...more } });
  flushSync();
  return given;
}
const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
const text = (selector: string) => document.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim();
const heading = (name: string) =>
  [...document.querySelectorAll('summary')].find((s) => s.textContent.trim().startsWith(name))!;
const title = () => text('.t-placing strong');
const pins = () => [...document.querySelectorAll('[data-pin]')].map((p) => p.getAttribute('aria-label'));
const active = () => document.activeElement?.textContent.trim();
const card = (name: string) => page.getByRole('group', { name });
/** What is said at once. One is always there, for the picture. */
const alerts = () =>
  [...document.querySelectorAll('[role=alert]')].map((e) => e.textContent.trim()).filter((says) => says !== '');
/** Chooses another spot than the one where the cross began: that of the thing itself, when it was chosen before. */
async function elsewhere() {
  await expect.element(page.getByRole('application')).toHaveFocus();
  await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}');
}

describe('a further place', () => {
  it('is offered beside Move, and in the list, for what has a place and can have one more', async () => {
    const given = render({ at: 'c1:a', onopen: () => undefined });
    await expect.element(card('Camera 1').getByRole('button', { name: 'Move' })).toBeVisible();
    await expect.element(card('Camera 1').getByRole('button', { name: 'Another place' })).toBeVisible();
    await expect.element(button('Another place for Camera 1')).toBeVisible();
    await expect.element(button('Another place for Camera 2')).toBeVisible();
    // one that has no place gets its first, and one on another plan can have a further one here
    await userEvent.click(heading('Not placed yet'));
    await userEvent.click(heading('On another plan'));
    await expect.element(button('Place Door 1')).toBeVisible();
    await expect.element(button('Another place for Door 1')).not.toBeInTheDocument();
    await expect.element(button('Another place for Door 3')).toBeVisible();
    await expectAccessible();
    given.onplace = undefined;
    flushSync();
    await expect.element(button(/Another place/)).not.toBeInTheDocument();
  });

  it('isn’t offered once there are as many as there can be', async () => {
    render({ at: 'c1:a' }, { most: 1 });
    await expect.element(card('Camera 1').getByRole('button', { name: 'Move' })).toBeVisible();
    await expect.element(button(/Another place/)).not.toBeInTheDocument();
  });

  it('is offered to who may not move it, for that is the application’s to say', async () => {
    render({ at: 'c1:a', mayPlace: (i) => i.key !== 'c1:a' });
    await expect.element(card('Camera 1').getByRole('button', { name: 'Another place' })).toBeVisible();
    await expect.element(button('Move')).not.toBeInTheDocument();
  });

  it('begins where somebody looks, as close as they are, and is a pin of the same thing then', async () => {
    const given = render();
    await userEvent.click(button('The first floor: 0 entries'));
    await userEvent.click(button('Zoom in'));
    await userEvent.click(button('Zoom in'));
    const shown = document.querySelector<HTMLElement>('.t-plan-view')!;
    shown.focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowDown}');
    const sheet = () => document.querySelector<HTMLElement>('.t-plan-sheet, .t-placing-sheet')!.getBoundingClientRect();
    const middle = () => {
      const v = document.querySelector('.t-plan-view, .t-placing-view')!.getBoundingClientRect();
      return [(v.x + v.width / 2 - sheet().x) / sheet().width, (v.y + v.height / 2 - sheet().y) / sheet().height];
    };
    const [x, y] = middle();
    await userEvent.click(heading('The ground floor'));
    await userEvent.click(button('Another place for Camera 1'));
    await expect.poll(title).toBe('Another place for Camera 1');
    await expect.element(button('The first floor')).toHaveAttribute('aria-pressed', 'true');
    expect(middle()[0]).toBeCloseTo(x!, 2);
    expect(middle()[1]).toBeCloseTo(y!, 2);
    await expectAccessible();

    await userEvent.click(button('Put it here'));
    await expect.element(page.getByText('Camera 1 is placed. 2 are not placed yet.')).toBeVisible();
    const [item, place] = onplace.mock.calls[0]!;
    expect(item).toMatchObject({ thing: 'c1', name: 'Camera 1' });
    expect(place?.sheet).toBe('first');
    expect((place?.x ?? 0) / 10_000).toBeCloseTo(x!, 2);
    await userEvent.click(button('Done'));
    // the new pin is the one that is shown, and the two are one
    await expect.poll(() => given.at).toBe(item.key);
    expect(pins()).toEqual(['Camera 1, pin 2 of 2']);
    expect(text('.t-plan-line strong')).toBe('5 entries, 1 further pin');
    expect(active()).toBe('Move');
  });

  it('begins as many times as large as the plan was, and one that has no place yet still with the whole sheet', async () => {
    render();
    await userEvent.click(button('Zoom in'));
    await userEvent.click(button('Zoom in'));
    const wide = () => document.querySelector<HTMLElement>('.t-placing-sheet')!.offsetWidth;
    await userEvent.click(button('Another place for Camera 1'));
    await expect.poll(title).toBe('Another place for Camera 1');
    const close = wide();
    await userEvent.keyboard('0');
    await expect.poll(() => close / wide()).toBeCloseTo(1.5 * 1.5, 1);
    const whole = wide();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(heading('Not placed yet'));
    await userEvent.click(button('Place Door 1'));
    await expect.poll(title).toBe('Place Door 1');
    expect(wide()).toBe(whole);
  });

  it('that isn’t taken leads back to the button it came from', async () => {
    const given = render();
    await userEvent.click(button('Another place for Camera 1'));
    await expect.poll(title).toBe('Another place for Camera 1');
    await userEvent.keyboard('{Escape}');
    await expect.poll(active).toBe('Another place');
    expect(given.at).toBe('c1:a');
    expect(text('.t-plan-line strong')).toBe('5 entries');
    expect(onplace).not.toHaveBeenCalled();
  });

  it('isn’t put on the thing’s own pin, where the cross begins after it was chosen, before somebody has chosen a spot', async () => {
    render();
    await userEvent.click(button(/^Camera 1/).first());
    await userEvent.click(card('Camera 1').getByRole('button', { name: 'Another place' }));
    const view = page.getByRole('application');
    await expect.element(view).toHaveFocus();
    await expect.element(view).toHaveAccessibleDescription(/Camera 1 stands here already\. Choose another spot/);
    await expect.element(button('Put it here')).toHaveAttribute('aria-disabled', 'true');
    await expectAccessible();
    await userEvent.click(button('Put it here'), { force: true });
    view.element().focus();
    await userEvent.keyboard('{Enter}');
    // nor beside it, as long as the two would be one bubble, by zooming alone
    await userEvent.keyboard('{+}{Enter}');
    expect(onplace).not.toHaveBeenCalled();
    // the smallest step is a choice
    await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await expect.element(view).not.toHaveAccessibleDescription(/stands here already/);
    await userEvent.keyboard('{Enter}');
    await expect.element(page.getByText(/Camera 1 is placed/)).toBeVisible();
    expect(onplace.mock.calls[0]?.[1]?.x).toBeGreaterThan(1000);
  });

  it('a tap counts there all the same, and so does a start beside every pin of the thing', async () => {
    render({ at: 'c1:a' });
    await userEvent.click(button('Another place'));
    await userEvent.click(page.getByRole('application'));
    await expect.element(page.getByText(/Camera 1 is placed/)).toBeVisible();
    await unmount(app!);
    // near another thing, and beside its own
    render({ at: 'c2' });
    await userEvent.click(button('Close'));
    await userEvent.click(button('Another place for Camera 1'));
    await expect.element(button('Put it here')).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(button('Put it here'));
    expect(onplace.mock.calls[0]?.[1]).toEqual({ sheet: 'ground', x: 5000, y: 2000 });
  });

  it('stands beside its source among the others, and the cross stays where it is for the next one', async () => {
    // before the application has read it: from then on its own order counts
    render({ at: 'c2' }, { read: () => undefined });
    await userEvent.click(button('Another place'));
    await userEvent.click(page.getByRole('combobox', { name: 'Same spot as' }));
    await expect.element(page.getByRole('option', { name: 'Camera 2, The ground floor' })).toBeVisible();
    await userEvent.keyboard('{Escape}');
    page.getByRole('application').element().focus();
    await elsewhere();
    const left = page.getByLabelText('From the left, %');
    const there = (left.element() as HTMLInputElement).value;
    await userEvent.click(button('Put it here'));
    await userEvent.click(button('Next: Door 2'));
    await expect.element(left).toHaveValue(Number(there));
    expect(Number(there)).toBeGreaterThan(50);
  });

  it('“Same spot as” says which pin of a thing it is', async () => {
    const one = { key: 'c1:b', thing: 'c1', name: 'Camera 1', ...on(3000) };
    render({ items: [...items, one], at: 'c2' });
    await userEvent.click(button('Move'));
    await userEvent.click(page.getByRole('combobox', { name: 'Same spot as' }));
    await expect.element(page.getByRole('option', { name: 'Camera 1, pin 2 of 2, The ground floor' })).toBeVisible();
  });

  it('under the key of one that has a place is an error, for that one would be moved', () => {
    const given: Given = $state({ label: 'Building 2', sheets, items, onplace, further: (i: PlanItem) => i });
    expect(() => {
      app = mount(Plan, { target: document.body, props: { given } });
      flushSync();
    }).toThrow('PlanView: further gave a key that has a place "c1:a"');
  });

  it('can be undone at once: it goes, which is nobody else’s change, and can be put again', async () => {
    const given = render({ at: 'c1:a' });
    await userEvent.click(button('Another place'));
    await elsewhere();
    await userEvent.click(button('Put it here'));
    await userEvent.click(button('Undo'));
    await expect.element(page.getByText('Camera 1 is taken off. 2 are not placed yet.')).toBeVisible();
    await expect.element(page.getByText(/Somebody else/)).not.toBeInTheDocument();
    // the one after it, not the first of all
    await expect.element(button('Next: Door 1')).toBeVisible();
    await userEvent.click(button('Place'));
    expect(title()).toBe('Another place for Camera 1');
    await userEvent.click(button('Put it here'));
    await expect.element(page.getByText(/Camera 1 is placed/)).toBeVisible();
    expect(new Set(onplace.mock.calls.map(([i]) => i.key)).size).toBe(1);
    await userEvent.click(button('Undo'));
    await userEvent.click(button('Done'));
    await expect.poll(() => given.at).toBe('c1:a');
    await expect.poll(active).toBe('Another place');
  });

  it('keeps the spot when it is refused', async () => {
    let says: string | undefined = 'Place.NotHere';
    render({ at: 'c1:a' }, { answer: () => says });
    await userEvent.click(button('Another place'));
    await elsewhere();
    await userEvent.click(button('Put it here'));
    await expect.element(page.getByRole('alert')).toHaveTextContent('Not saved. It no longer belongs on this plan.');
    expect(title()).toBe('Another place for Camera 1');
    says = undefined;
    await userEvent.click(button('Put it here'));
    await expect.element(page.getByText(/Camera 1 is placed/)).toBeVisible();
  });

  it('shows the new one only once the application has read it, and its source until then', async () => {
    let then: () => void = () => undefined;
    const given = render({ at: 'c1:a' }, { read: (t) => (then = t) });
    await userEvent.click(button('Another place'));
    await elsewhere();
    await userEvent.click(button('Put it here'));
    await expect.element(page.getByText(/Camera 1 is placed/)).toBeVisible();
    await userEvent.click(button('Done'));
    await expect.poll(() => given.at).toBe('c1:a');
    then();
    flushSync();
    expect(pins()).toEqual(['Camera 1, pin 1 of 2', 'Camera 1, pin 2 of 2']);
  });

  for (const theme of ['light', 'dark'] as const)
    it(`fits a phone and has no axe violation, in German, ${theme}`, async () => {
      await page.viewport(360, 740);
      render({ at: 'c1:a', onopen: () => undefined }, { locale: 'de', theme });
      await expect.element(button('Weitere Stelle')).toBeVisible();
      await userEvent.click(button('Liste'));
      await expect.element(button('Weitere Stelle für Camera 1')).toBeVisible();
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
      await expectAccessible();
      await userEvent.click(button('Weitere Stelle'));
      await expect.poll(title).toBe('Weitere Stelle für Camera 1');
      await expect.element(page.getByText(/^Camera 1 steht hier schon\./)).toBeVisible();
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
      await expectAccessible();
    });
});

describe('an entry that goes while it is placed', () => {
  const both: PlanItem[] = [items[0]!, { key: 'c1:b', thing: 'c1', name: 'Camera 1', ...on(3000) }, ...items.slice(1)];
  it('was taken off: undone it is back, and who leaves is at another pin of the thing', async () => {
    const given = render({ items: both, at: 'c1:b' });
    await userEvent.click(button('Move'));
    await userEvent.click(button('Take off'));
    await expect.element(page.getByText('Camera 1 is taken off. 2 are not placed yet.')).toBeVisible();
    await expect.element(button('Next: Door 1')).toBeVisible();
    await userEvent.click(button('Undo'));
    await expect.element(page.getByText('Camera 1 is back where it was. 2 are not placed yet.')).toBeVisible();
    expect(onplace.mock.lastCall).toEqual([expect.objectContaining({ key: 'c1:b' }), both[1]!.place]);
    await userEvent.click(button('Move'));
    await userEvent.click(button('Take off'));
    expect(alerts()).toEqual([]);
    await userEvent.click(button('Done'));
    await expect.poll(() => given.at).toBe('c1:a');
    await expect.element(card('Camera 1')).toBeVisible();
    await expect.element(page.getByText('The entry you were looking for is not among these.')).not.toBeInTheDocument();
  });

  it('was the last place of its thing: it is counted among those without one, and isn’t the next itself', async () => {
    const given = render({ at: 'c1:a' });
    await userEvent.click(button('Move'));
    await userEvent.click(button('Take off'));
    await expect.element(page.getByText('Camera 1 is taken off. 3 are not placed yet.')).toBeVisible();
    await expect.element(button('Next: Door 1')).toBeVisible();
    await userEvent.click(button('Done'));
    await expect.poll(() => given.at).toBe('c1');
  });

  it('is never offered as the next itself', async () => {
    render({ items: [items[0]!, items[2]!], at: 'c1:a' });
    await userEvent.click(button('Move'));
    await userEvent.click(button('Take off'));
    await expect.element(page.getByText('Camera 1 is taken off. 1 is not placed yet.')).toBeVisible();
    await expect.element(button(/^Next/)).not.toBeInTheDocument();
  });

  it('is said of one that somebody else took off while it is moved, and putting it again is a choice', async () => {
    const given = $state<Given>({ label: 'Building 2', sheets, items: both, onplace, at: 'c1:b' });
    onplace.mockReset();
    onplace.mockResolvedValue(ok);
    app = mount(Plan, { target: document.body, props: { given } });
    flushSync();
    await userEvent.click(button('Move'));
    await expect.poll(title).toBe('Move Camera 1, pin 2 of 2');
    given.items = both.filter((i) => i.key !== 'c1:b');
    flushSync();
    expect(alerts()).toEqual([
      'Somebody else has taken Camera 1 off in the meantime. The spot is kept, so you can put it there again.',
    ]);
    // it is said as long as it holds, also when the others are read again
    given.items = [...given.items];
    flushSync();
    expect(alerts().length).toBe(1);
    given.items = both;
    flushSync();
    expect(alerts()).toEqual([]);
    given.items = both.filter((i) => i.key !== 'c1:b');
    flushSync();
    await userEvent.click(button('Put it here'));
    await expect.element(page.getByText(/Camera 1 is placed/)).toBeVisible();
    expect(onplace.mock.lastCall?.[1]).toEqual(both[1]!.place);
    expect(alerts()).toEqual([]);
  });

  it('is said too when it stays as an entry without a place, and not of one on another plan', () => {
    const given = alone('c2');
    given.items = items.map((i) => (i.key === 'c2' ? { ...i, place: undefined } : i));
    flushSync();
    expect(alerts().length).toBe(1);
    // one that is on another plan now wasn’t taken off
    given.items = items;
    flushSync();
    given.items = items.map((i) => (i.key === 'c2' ? { ...i, place: undefined, placed: true } : i));
    flushSync();
    expect(alerts()).toEqual([]);
  });

  it('is said of a further one too, once it was among the entries', async () => {
    const given = $state<Given>({
      label: 'Building 2',
      sheets,
      items,
      at: 'c1:a',
      further: (i) => ({ key: crypto.randomUUID(), thing: i.thing, name: i.name }),
      onplace: (i, place) => {
        given.items = [...items, { ...i, place }];
        return Promise.resolve(ok);
      },
    });
    app = mount(Plan, { target: document.body, props: { given } });
    flushSync();
    await userEvent.click(button('Another place'));
    await elsewhere();
    await userEvent.click(button('Put it here'));
    await userEvent.click(button('Move'));
    given.items = items;
    flushSync();
    expect(alerts().join()).toContain('Somebody else has taken Camera 1 off');
  });

  /** PlanPlacing alone, whose application takes entries out. */
  function alone(item: string, change: Partial<Alone> = {}) {
    const given = $state<Alone>({
      sheets,
      items,
      item,
      onplace: () => Promise.resolve(ok),
      onclose: () => undefined,
      ...change,
    });
    app = mount(Plan, { target: document.body, props: { placing: given } });
    flushSync();
    return given;
  }

  it('by somebody else is kept without a place, where the cross is, and its spot can be saved', async () => {
    const save = vi.fn<SavePlace>(() => Promise.resolve(ok));
    const given = alone('c2', { onplace: save });
    await expect.element(page.getByText('Move Camera 2')).toBeVisible();
    given.items = items.filter((i) => i.key !== 'c2');
    flushSync();
    expect(title()).toBe('Place Camera 2');
    await expect.element(button('Take off')).not.toBeInTheDocument();
    expect(alerts().length).toBe(1);
    await userEvent.click(button('Put it here'));
    expect(save.mock.calls[0]?.[0]).toMatchObject({ key: 'c2', place: undefined });
    expect(save.mock.calls[0]?.[1]).toEqual({ sheet: 'ground', x: 5000, y: 2000 });
    // it isn't read yet, and stands where it was put all the same
    await expect.element(page.getByText('Camera 2 is placed. 2 are not placed yet.')).toBeVisible();
    // it is at its old place among the others
    await expect.element(button('Next: Door 2')).toBeVisible();
    expect(document.querySelectorAll('.t-placing-own').length).toBe(1);
    // and once it is read, and somebody else takes it away, that is their change
    given.items = items;
    flushSync();
    await expect.element(page.getByText(/Camera 2 is placed/)).toBeVisible();
    given.items = items.filter((i) => i.key !== 'c2');
    flushSync();
    await expect
      .element(page.getByText('Somebody else has changed Camera 2 in the meantime. 2 are not placed yet.'))
      .toBeVisible();
  });

  it('is forgotten once another one is placed; one that never was there is said to be unknown', () => {
    const given = alone('c2');
    given.items = items.filter((i) => i.key !== 'c2');
    flushSync();
    given.item = 'd1';
    flushSync();
    expect(title()).toBe('Place Door 1');
    given.item = 'c2';
    flushSync();
    expect(title()).toBeUndefined();
    expect(text('.t-placing p')).toBe('The entry you were looking for is not among these.');
  });

  it('isn’t called somebody else’s doing if it was taken off here, whenever the application reads it', async () => {
    let answer: () => void = () => undefined;
    const given = alone('c2', {
      onplace: () =>
        new Promise((done) => {
          answer = () => {
            done(ok);
          };
        }),
    });
    const without = items.filter((i) => i.key !== 'c2');
    // before the answer
    await userEvent.click(button('Take off'));
    given.items = without;
    flushSync();
    expect(alerts()).toEqual([]);
    answer();
    await expect.element(page.getByText(/Camera 2 is taken off/)).toBeVisible();
    await userEvent.click(button('Undo'));
    answer();
    await expect.element(page.getByText(/Camera 2 is back/)).toBeVisible();
    given.items = items;
    flushSync();
    // and long after it, when it is being placed again
    await userEvent.click(button('Move'));
    await userEvent.click(button('Take off'));
    answer();
    await userEvent.click(button('Place'));
    given.items = without;
    flushSync();
    expect(title()).toBe('Place Camera 2');
    expect(alerts()).toEqual([]);
  });

  it('asks of each entry whether it can be taken off', () => {
    const given = alone('c2', { takeOff: (i) => i.key !== 'c2' });
    expect(text('.t-placing-actions')).toBe('Put it here Cancel');
    given.item = 'c1:a';
    flushSync();
    expect(text('.t-placing-actions')).toBe('Put it here Cancel Take off');
  });
});
