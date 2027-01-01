// The field for a plan's sheets: real pictures, made by the browser, in a form that saves (docs/migration/plans-2.md).
import type { ChangeRequest, Result } from '@clorat/tarol-client';
import { de, en } from '@clorat/tarol-design';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import {
  placingEn,
  plansEn,
  sheetsDe,
  sheetsEn,
  type PlanItem,
  type PlanSheets,
  type StoredPlanSheet,
} from '../src/lib/plans/index.js';
import { limits } from '../src/lib/plans/drawing.js';
import { expectAccessible } from './axe.js';
import { fakeClient } from './fake.js';
import Sheets from './fixtures/Sheets.svelte';

type Drawn = 'image/png' | 'image/jpeg' | 'image/webp';
/** A picture whose left half is red and whose right half is white. */
async function drawn(name: string, width: number, height: number, type: Drawn = 'image/png'): Promise<File> {
  const canvas = new OffscreenCanvas(width, height);
  const on = canvas.getContext('2d')!;
  on.fillStyle = 'white';
  on.fillRect(0, 0, width, height);
  on.fillStyle = 'red';
  on.fillRect(0, 0, width / 2, height);
  return new File([await canvas.convertToBlob({ type })], name, { type });
}
/** The same JPEG with what a camera writes that was held upright: it has to be turned by a quarter. */
async function turned(jpeg: File, orientation = 6): Promise<File> {
  const bytes = new Uint8Array(await jpeg.arrayBuffer());
  const tiff = [0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0];
  const exif = Array.from('Exif', (c) => c.charCodeAt(0));
  const app1 = [0xff, 0xe1, 0, 2 + 6 + tiff.length, ...exif, 0, 0, ...tiff];
  return new File([bytes.slice(0, 2), new Uint8Array(app1), bytes.slice(2)], jpeg.name, { type: jpeg.type });
}
async function pixels(blob: Blob): Promise<{ width: number; height: number; at: (x: number, y: number) => string }> {
  const bitmap = await createImageBitmap(blob);
  const { width, height } = bitmap;
  const canvas = new OffscreenCanvas(width, height);
  const on = canvas.getContext('2d')!;
  on.drawImage(bitmap, 0, 0);
  const at = (x: number, y: number) => {
    const [r = 0, g = 0] = on.getImageData(x * (width - 1), y * (height - 1), 1, 1).data;
    return r > 200 && g < 60 ? 'red' : r > 200 && g > 200 ? 'white' : `${String(r)}/${String(g)}`;
  };
  return { width, height, at };
}

const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ground: StoredPlanSheet = {
  id: uuid(1),
  name: 'Ground floor',
  picture: { id: uuid(11), width: 4000, height: 2000, small: uuid(12) },
};
const upper: StoredPlanSheet = { id: uuid(2), name: 'First floor', picture: { id: uuid(21), width: 300, height: 200 } };
const roof: StoredPlanSheet = { id: uuid(3), name: 'Roof', picture: { id: uuid(31), width: 300, height: 200 } };
const on = (key: string, sheet: string): PlanItem => ({ key, name: key, place: { sheet, x: 2500, y: 1000 } });

/** The application: it stores pictures and saves the plan. */
class Server {
  v = $state.raw<{ plan: PlanSheets | null }>({ plan: null });
  version = $state(1);
  readonly files: { id: string; blob: Blob; name: string; signal: AbortSignal }[] = [];
  /** How many were sent at the same time. */
  together = 0;
  #now = 0;
  hold: Promise<void> = Promise.resolve();
  fail: (() => Error | undefined) | undefined;
  readonly saves: PlanSheets[] = [];
  answer: Result<unknown> | undefined;
  upload = async (
    blob: Blob,
    how: { name: string; signal: AbortSignal; progress: (n: number) => void },
  ): Promise<string> => {
    this.together = Math.max(this.together, ++this.#now);
    how.progress(0.5);
    try {
      await this.hold;
      const error = this.fail?.();
      if (error) throw error;
      const id = uuid(100 + this.files.length);
      this.files.push({ id, blob, name: how.name, signal: how.signal });
      return id;
    } finally {
      this.#now--;
    }
  };
  save = (r: ChangeRequest): Result<unknown> => {
    this.saves.push(structuredClone(r.body) as PlanSheets);
    return (
      this.answer ?? { ok: true, value: undefined, status: 200, replayed: false, stale: false, notModified: false }
    );
  };
}

interface More {
  plan?: readonly StoredPlanSheet[] | undefined;
  items?: readonly PlanItem[];
  removed?: readonly StoredPlanSheet[];
  max?: number;
  nullable?: boolean;
  locale?: string;
  theme?: 'light' | 'dark';
  stored?: boolean;
  own?: boolean;
}
let app: ReturnType<typeof mount> | undefined;
let held: () => PlanSheets | null;
beforeEach(() => page.viewport(1100, 900));
afterEach(async () => {
  vi.restoreAllMocks();
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  document.documentElement.style.fontSize = '';
});
const svg = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="100%" height="100%" fill="white"/></svg>')}`;
/** The field in a form, and the picture's files as they were asked for. */
async function render(more: More = {}) {
  const server = new Server();
  const { plan = [ground, upper], stored = true, locale = 'en', own = false, ...props } = more;
  server.v = { plan: { sheets: plan } };
  const asked: string[] = [];
  const given = $state({
    client: fakeClient(0, server.save).client,
    server,
    upload: server.upload,
    picture: (id: string) => (asked.push(id), svg),
    ...(stored ? { stored: () => server.v.plan } : {}),
    locale,
    words: own ? {} : locale === 'de' ? de : en,
    shown: true,
    ...props,
  });
  app = mount(Sheets, { target: document.body, props: given });
  held = (app as unknown as { held: typeof held }).held;
  flushSync();
  await expect.element(page.getByRole('group', { name: 'Plan' })).toBeVisible();
  return { server, asked, given };
}
const button = (name: string) => page.getByRole('button', { name, exact: true });
const names = (): string[] => (held()?.sheets ?? []).map((s) => s.name);
const said = (): string => document.querySelector('.t-sheets [role=status]')?.textContent ?? '';
const alerts = (): string[] =>
  [...document.querySelectorAll('.t-sheets [role=alert]')].map((a) => a.textContent.replace(/\s+/g, ' ').trim());
/** Presses the button and chooses files in what it opens. */
async function choose(name: string, ...files: File[]): Promise<HTMLInputElement> {
  const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
  let opened = 0;
  input.click = () => {
    opened++;
    const list = new DataTransfer();
    for (const f of files) list.items.add(f);
    input.files = list.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };
  await userEvent.click(button(name));
  expect(opened).toBe(1);
  return input;
}

describe('new sheets', () => {
  it('sends what the server takes as it is, with a small one, one after the other, and adds each with an id of its own', async () => {
    const { server } = await render({ plan: [] });
    await expect.element(page.getByText('There is no sheet yet.')).toBeVisible();
    const [big, little] = [await drawn('ground_floor.png', 4000, 2000), await drawn('Roof.PNG', 300, 200)];
    const input = await choose('Add sheets', big, little);
    expect(input.multiple).toBe(true);
    await expect.poll(names).toEqual(['ground floor', 'Roof']);
    expect(server.together).toBe(1);
    expect(server.files.map((f) => f.name)).toEqual(['ground_floor.png', 'ground_floor.png', 'Roof.PNG']);
    const [one, small, two] = server.files.map((f) => f.blob) as [Blob, Blob, Blob];
    expect(new Uint8Array(await one.arrayBuffer())).toEqual(new Uint8Array(await big.arrayBuffer()));
    expect(new Uint8Array(await two.arrayBuffer())).toEqual(new Uint8Array(await little.arrayBuffer()));
    const s = await pixels(small);
    expect([s.width, s.height, s.at(0, 0), s.at(1, 1)]).toEqual([1600, 800, 'red', 'white']);
    expect(small.size).toBeLessThanOrEqual(limits.small.bytes);
    const sheets = held()?.sheets ?? [];
    expect(sheets.map((x) => x.picture)).toEqual([
      { id: uuid(100), width: 4000, height: 2000, small: uuid(101) },
      { id: uuid(102), width: 300, height: 200 },
    ]);
    expect(new Set(sheets.map((x) => x.id)).size).toBe(2);
    for (const x of sheets) expect(x.id).toMatch(/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/);
    expect(said()).toBe('Roof is added.');
    await userEvent.click(button('Save'));
    await expect.poll(() => server.saves).toEqual([{ plan: { sheets } }]);
  });

  it('gives each a name that no other one has, whatever its capitals, and no longer than the server takes', async () => {
    await render({ plan: [{ ...ground, name: 'plan' }] });
    const long = `${'x'.repeat(79)}\u{1f600}`;
    await choose(
      'Add sheets',
      await drawn('PLAN.png', 30, 20),
      await drawn('Plan.png', 30, 20),
      await drawn(`${long}.png`, 30, 20),
      await drawn('\u200b.png', 30, 20),
    );
    await expect.poll(names).toEqual(['plan', 'PLAN 2', 'Plan 3', 'x'.repeat(79), 'Plan 4']);
  });

  it('makes one smaller that has too many pixels, and one that has too many bytes', async () => {
    const { server } = await render({ plan: [] });
    await choose('Add sheets', await drawn('large.png', 6000, 4500));
    await expect.poll(names, { timeout: 20_000 }).toEqual(['large']);
    const { width = 0, height = 0 } = held()?.sheets[0]?.picture ?? {};
    expect(width * height).toBeLessThanOrEqual(24_000_000);
    expect(width * height).toBeGreaterThan(23_000_000);
    expect(Math.abs(width * 4500 - height * 6000) * 200).toBeLessThan(width * 4500);
    const sent = await pixels((server.files[0] as { blob: Blob }).blob);
    expect([sent.width, sent.height, sent.at(0, 0)]).toEqual([width, height, 'red']);
    expect(server.files[0]?.blob.type).toBe('image/png');
    // noise can't be packed without loss
    const canvas = new OffscreenCanvas(2400, 1800);
    const on2 = canvas.getContext('2d')!;
    const data = on2.createImageData(2400, 1800);
    for (let i = 0; i < data.data.length; i += 4)
      data.data.set([Math.random() * 256, Math.random() * 256, Math.random() * 256, 255], i);
    on2.putImageData(data, 0, 0);
    const noise = new File([await canvas.convertToBlob({ type: 'image/png' })], 'noise.png');
    expect(noise.size).toBeGreaterThan(limits.bytes);
    await choose('Add sheets', noise);
    await expect.poll(names, { timeout: 20_000 }).toEqual(['large', 'noise']);
    expect(server.files[2]?.blob.size).toBeLessThanOrEqual(limits.bytes);
    expect(server.files[2]?.blob.type).toBe('image/webp');
    expect(server.files[3]?.blob.size).toBeLessThanOrEqual(limits.small.bytes);
  }, 60_000);

  it('turns a photo as the camera was held, and sends nothing that would be turned again', async () => {
    const { server } = await render({ plan: [] });
    const photo = await turned(await drawn('photo.jpg', 2000, 1000, 'image/jpeg'));
    await choose('Add sheets', photo, await turned(await drawn('upright.jpg', 300, 200, 'image/jpeg'), 1));
    await expect.poll(names).toEqual(['photo', 'upright']);
    expect(held()?.sheets[0]?.picture).toMatchObject({ width: 1000, height: 2000 });
    for (const { blob } of server.files.slice(0, 2)) {
      const p = await pixels(blob);
      // a quarter to the right: what was on the left is on top
      expect([p.at(0.5, 0), p.at(0.5, 1)]).toEqual(['red', 'white']);
      const text = new TextDecoder('latin1').decode(await blob.arrayBuffer());
      expect(text.includes('Exif')).toBe(false);
    }
    expect((await pixels((server.files[1] as { blob: Blob }).blob)).height).toBe(1600);
    expect(server.files.length).toBe(3);
    expect(server.files[2]?.blob.size).toBe((await turned(await drawn('u.jpg', 300, 200, 'image/jpeg'), 1)).size);
  });

  it('says what a file is that can’t be a sheet, a PDF above all, and sends none of it', async () => {
    const { server } = await render({ plan: [] });
    const broken = new File([(await drawn('a.png', 30, 20)).slice(0, 40)], 'broken.png');
    await choose(
      'Add sheets',
      new File(['%PDF-1.7 …'], 'named.png', { type: 'image/png' }),
      new File(['x'], 'plan.PDF'),
      new File(['hello'], 'text.png', { type: 'image/png' }),
      new File([], 'empty.png'),
      broken,
    );
    const pdf = 'This is a PDF. Save the page as a picture first (PNG or JPEG, 150 dpi is enough) and choose that.';
    await expect
      .poll(alerts)
      .toEqual([
        `named: ${pdf}`,
        `plan: ${pdf}`,
        'text: Only a JPEG, PNG or WebP picture can be a sheet.',
        'empty: The file is empty.',
        'broken: This picture can’t be read.',
      ]);
    expect(server.files).toEqual([]);
    expect(names()).toEqual([]);
    // the hint says it before, too
    await expect.element(page.getByText('Save a page of a PDF as a picture first', { exact: false })).toBeVisible();
  });

  it('waits with saving while a picture is on its way, and says how far it is', async () => {
    const { server } = await render({ plan: [] });
    let go: () => void = () => undefined;
    server.hold = new Promise((done) => (go = done));
    await choose('Add sheets', await drawn('Roof.png', 30, 20));
    await expect.element(page.getByRole('progressbar', { name: 'Roof' })).toHaveAttribute('value', '0.5');
    await expect.element(button('Save')).toHaveAttribute('aria-disabled', 'true');
    go();
    await expect.poll(names).toEqual(['Roof']);
    await expect.element(button('Save')).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps one that failed, with the reason: again, or without it', async () => {
    const { server } = await render({ plan: [] });
    server.fail = () => Object.assign(new Error(), { code: 'File.TooLarge' });
    await choose('Add sheets', await drawn('Roof.png', 30, 20));
    await expect.poll(alerts).toEqual(['Roof: The file is too large (at most 10 MB).']);
    // one that failed is no reason to wait
    await expect.element(button('Save')).not.toHaveAttribute('aria-disabled', 'true');
    server.fail = () => new TypeError('Failed to fetch');
    await userEvent.click(button('Try again'));
    await expect.poll(alerts).toEqual([`Roof: ${String(en['Network'])}`]);
    server.fail = undefined;
    await userEvent.click(button('Try again'));
    await expect.poll(names).toEqual(['Roof']);
    expect(alerts()).toEqual([]);
    server.fail = () => new Error();
    await choose('Add sheets', await drawn('Attic.png', 30, 20));
    await userEvent.click(button('Leave it out'));
    expect(alerts()).toEqual([]);
    expect(names()).toEqual(['Roof']);
  });

  it('gives up what is on its way when somebody cancels or leaves, and adds nothing afterwards', async () => {
    const { server, given } = await render({ plan: [] });
    let go: () => void = () => undefined;
    server.hold = new Promise((done) => (go = done));
    const signals: AbortSignal[] = [];
    const { upload } = server;
    given.upload = (blob, how) => (signals.push(how.signal), upload(blob, how));
    await choose('Add sheets', await drawn('Roof.png', 30, 20));
    await expect.poll(() => signals.length).toBe(1);
    await userEvent.click(button('Cancel'));
    await expect.element(button('Add sheets')).toHaveFocus();
    expect(signals[0]?.aborted).toBe(true);
    await choose('Add sheets', await drawn('Attic.png', 30, 20));
    go();
    await expect.poll(names).toEqual(['Attic']);
    server.hold = new Promise(() => undefined);
    await choose('Add sheets', await drawn('Cellar.png', 30, 20));
    await expect.poll(() => signals.length).toBe(3);
    given.shown = false;
    flushSync();
    expect(signals[2]?.aborted).toBe(true);
    expect(names()).toEqual(['Attic']);
  });

  it('takes no more sheets than the plan may have', async () => {
    const { server } = await render({ max: 3 });
    await choose('Add sheets', await drawn('A.png', 30, 20), await drawn('B.png', 30, 20));
    await expect.poll(names).toEqual(['Ground floor', 'First floor', 'A']);
    expect(alerts()).toEqual(['A plan has at most 3 sheets.']);
    expect(server.files.length).toBe(1);
    await userEvent.click(button('Remove A'));
    await userEvent.click(button('Put A back'));
    expect(names().length).toBe(3);
  });
});

describe('names, order, out and back', () => {
  it('takes a name as it is typed, without what nobody sees, and says what the server would', async () => {
    await render();
    const box = page.getByRole('textbox', { name: 'Name of the sheet' }).first();
    await userEvent.fill(box, '  Entrance\u200b hall ');
    await expect.element(box).toHaveValue('  Entrance hall ');
    expect(names()).toEqual(['Entrance hall', 'First floor']);
    await userEvent.fill(box, 'FIRST floor');
    await expect.element(box).toHaveAccessibleDescription('Another sheet has this name.');
    // the one that had it before isn't told
    await expect
      .element(page.getByRole('textbox', { name: 'Name of the sheet' }).last())
      .not.toHaveAccessibleDescription();
    await userEvent.fill(box, '');
    await expect.element(box).toHaveAccessibleDescription('The sheet needs a name.');
    await expect.element(box).toHaveAttribute('maxlength', '80');
  });

  it('puts them in order by buttons that keep the focus, and says the new place', async () => {
    await render({ plan: [ground, upper, roof] });
    await expect.element(button('Move Ground floor up')).toHaveAttribute('aria-disabled', 'true');
    button('Move Ground floor down').element().focus();
    await userEvent.keyboard('{Enter}');
    expect(names()).toEqual(['First floor', 'Ground floor', 'Roof']);
    expect(said()).toBe('Ground floor is sheet 2 of 3 now.');
    await expect.element(button('Move Ground floor down')).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('{Enter}');
    expect(names()).toEqual(['First floor', 'Roof', 'Ground floor']);
    await expect.element(button('Move Ground floor down')).toHaveFocus();
    await userEvent.click(button('Move Ground floor up'));
    expect(names()).toEqual(['First floor', 'Ground floor', 'Roof']);
  });

  it('takes one out, says what stands there, and puts it back where it was, as it was', async () => {
    const items = [on('Camera 1', ground.id), on('Camera 2', ground.id), on('Door', upper.id)];
    await render({ plan: [ground, upper, roof], items });
    await userEvent.click(button('Remove Ground floor'));
    expect(names()).toEqual(['First floor', 'Roof']);
    await expect.element(button('Remove First floor')).toHaveFocus();
    await expect.element(page.getByText('2 entries stand on it.', { exact: false })).toBeVisible();
    await userEvent.click(button('Remove First floor'));
    await expect.element(page.getByText('1 entry stands on it.', { exact: false })).toBeVisible();
    await userEvent.click(button('Put First floor back'));
    await userEvent.click(button('Put Ground floor back'));
    await expect.element(button('Remove Ground floor')).toHaveFocus();
    expect(held()).toEqual({ sheets: [ground, upper, roof] });
    await expect.element(page.getByText('Taken out')).not.toBeInTheDocument();
  });

  it('puts back what the plan had once, with its id', async () => {
    await render({ plan: [ground], removed: [roof, ground] });
    await userEvent.click(button('Put Roof back'));
    expect(held()).toEqual({ sheets: [ground, roof] });
  });

  it('is null without a sheet where the field may be', async () => {
    await render({ plan: [ground], nullable: true });
    await userEvent.click(button('Remove Ground floor'));
    expect(held()).toBeNull();
    await userEvent.click(button('Put Ground floor back'));
    expect(held()).toEqual({ sheets: [ground] });
  });
});

describe('a new drawing', () => {
  const items = [on('Camera 1', ground.id), on('Door', upper.id), { ...on('Lamp', ground.id), gone: true }];

  it('asks whether the entries still fit, over the old one, and sends nothing before the answer', async () => {
    const { server, asked } = await render({ items });
    const input = await choose('New drawing for Ground floor', await drawn('new.png', 2000, 1000));
    expect(input.multiple).toBe(false);
    const question = page.getByRole('group', { name: 'Do the entries still fit?' });
    await expect
      .element(question)
      .toHaveAccessibleDescription(
        'The new drawing of Ground floor lies half transparent over the old one. 1 entry that you may see stands there.',
      );
    await expect.element(page.getByText('Do the entries still fit?')).toHaveFocus();
    expect(asked).toContain(ground.picture.id);
    const pins = [...question.element().querySelectorAll<HTMLElement>('[data-drawn]')];
    expect(pins.map((p) => [p.title, p.style.left, p.style.top])).toEqual([['Camera 1', '25%', '20%']]);
    const over = question.element().querySelector('.t-fits-new')!;
    expect(getComputedStyle(over).opacity).toBe('0.5');
    await new Promise((r) => setTimeout(r, 100));
    expect(server.files).toEqual([]);
    await userEvent.click(button('Yes, they fit'));
    await expect.poll(said).toBe('Ground floor has the new drawing.');
    expect(held()?.sheets).toEqual([
      { ...ground, picture: { id: uuid(100), width: 2000, height: 1000, small: uuid(101) } },
      upper,
    ]);
    await expect.element(button('New drawing for Ground floor')).toHaveFocus();
  });

  it('makes it a sheet of its own if they don’t fit, and nothing if nobody answers', async () => {
    const { server } = await render({ items });
    await choose('New drawing for Ground floor', await drawn('new.png', 2000, 1000));
    await userEvent.click(button('Cancel'));
    await choose('New drawing for Ground floor', await drawn('new.png', 2000, 1000));
    await expect.element(page.getByText('Do the entries still fit?')).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await expect.element(page.getByText('Do the entries still fit?')).not.toBeInTheDocument();
    expect(server.files).toEqual([]);
    expect(held()).toEqual({ sheets: [ground, upper] });
    await choose('New drawing for Ground floor', await drawn('new.png', 2000, 1000));
    await userEvent.click(button('No, add it as a new sheet'));
    await expect.poll(names).toEqual(['Ground floor', 'First floor', 'new']);
    expect(held()?.sheets[0]).toEqual(ground);
    expect([ground.id, upper.id]).not.toContain(held()?.sheets[2]?.id);
  });

  it('refuses other proportions with both sizes, compared with what is saved, before anything is sent', async () => {
    const { server } = await render({ items });
    // 0.5 % is the same: 2,010 to 1,000; 2,011 isn't
    await choose('New drawing for Ground floor', await drawn('near.png', 2010, 1000));
    await userEvent.click(button('Yes, they fit'));
    await expect.poll(() => held()?.sheets[0]?.picture.width).toBe(2010);
    const sent = server.files.length;
    await choose('New drawing for Ground floor', await drawn('other.png', 2011, 1000));
    await expect
      .poll(alerts)
      .toEqual([
        'The new drawing has other proportions (2,011 × 1,000) than the old one (4,000 × 2,000): the entries would stand somewhere else. Add it as a new sheet, and place them there.',
      ]);
    expect(server.files.length).toBe(sent);
    await userEvent.click(button('Add it as a new sheet'));
    await expect.poll(names).toEqual(['Ground floor', 'First floor', 'other']);
  });

  it('asks nothing for a sheet that was never saved', async () => {
    const { server } = await render({ plan: [] });
    await choose('Add sheets', await drawn('A.png', 30, 20));
    await expect.poll(names).toEqual(['A']);
    const { id } = held()!.sheets[0]!;
    await choose('New drawing for A', await drawn('B.png', 20, 50));
    await expect
      .poll(() => held()?.sheets)
      .toEqual([{ id, name: 'A', picture: { id: uuid(101), width: 20, height: 50 } }]);
    expect(server.files.length).toBe(2);
  });

  it('takes the last one that was chosen, and gives up the one before', async () => {
    const { server } = await render({ plan: [] });
    await choose('Add sheets', await drawn('A.png', 30, 20));
    await expect.poll(names).toEqual(['A']);
    let go: () => void = () => undefined;
    server.hold = new Promise((done) => (go = done));
    await choose('New drawing for A', await drawn('B.png', 20, 50));
    await expect.element(page.getByRole('progressbar', { name: 'B' })).toBeVisible();
    await choose('New drawing for A', await drawn('C.png', 20, 60));
    await expect.element(page.getByRole('progressbar', { name: 'B' })).not.toBeInTheDocument();
    go();
    await expect.poll(() => held()?.sheets[0]?.picture.height).toBe(60);
    expect(server.files.map((f) => f.signal.aborted)).toEqual([false, true, false]);
  });

  it('asks without `stored` too: what came with the form is saved', async () => {
    const { asked } = await render({ stored: false });
    for (const width of [2000, 1000] as const) {
      await choose('New drawing for Ground floor', await drawn('new.png', width, width / 2));
      await userEvent.click(button('Yes, they fit'));
      await expect.poll(() => held()?.sheets[0]?.picture.width).toBe(width);
    }
    await choose('New drawing for Ground floor', await drawn('other.png', 1000, 1000));
    await expect.poll(() => alerts().join()).toContain('(4,000 × 2,000)');
    // and the saved one is what lies below the new one
    expect(asked).not.toContain(uuid(100));
  });

  it('says at the sheet why a file can’t be its drawing', async () => {
    await render();
    await choose('New drawing for First floor', new File(['%PDF-1.4'], 'plan.pdf'));
    await expect.poll(alerts).toHaveLength(1);
    const row = document.querySelector(`[data-sheet="${upper.id}"] [role=alert]`);
    expect(row?.textContent).toContain('This is a PDF.');
    await choose('New drawing for First floor', await drawn('new.png', 300, 200));
    await expect.element(page.getByText('You see no entry there; others may.', { exact: false })).toBeVisible();
    expect(alerts()).toEqual([]);
  });

  it('can be looked at closely, by keys too', async () => {
    await render({ items });
    await choose('New drawing for Ground floor', await drawn('new.png', 2000, 1000));
    const view = page.getByRole('application', { name: 'Ground floor' });
    await expect.element(view).toBeVisible();
    const sheet = view.element().firstElementChild as HTMLElement;
    const before = sheet.style.width;
    await userEvent.click(button('Zoom in'));
    expect(parseFloat(sheet.style.width)).toBeCloseTo(1.5 * parseFloat(before), 1);
    (view.element() as HTMLElement).focus();
    const at = sheet.style.transform;
    await userEvent.keyboard('{ArrowRight}');
    expect(sheet.style.transform).not.toBe(at);
    await userEvent.keyboard('0');
    expect(sheet.style.width).toBe(before);
  });
});

describe('with the server', () => {
  const refuse = (errors: Record<string, string[]>): Result<unknown> => ({
    ok: false,
    status: 400,
    violation: { kind: 'invalid', errors, details: {} },
  });

  it('shows what it refuses at the sheet, the rest below, until something changes', async () => {
    const { server } = await render();
    server.answer = refuse({
      [`plan.${upper.id}`]: ['Plan.PictureUnknown'],
      [`plan.${uuid(9)}`]: ['Plan.SheetTwice'],
      plan: ['Plan.TooManySheets'],
    });
    await userEvent.fill(page.getByRole('textbox', { name: 'Name of the sheet' }).first(), 'Hall');
    await userEvent.click(button('Save'));
    const last = page.getByRole('textbox', { name: 'Name of the sheet' }).last();
    await expect.element(last).toHaveAccessibleDescription('The picture is no longer there. Choose it again.');
    await expect
      .poll(() => alerts().sort())
      .toEqual(['A plan has at most 50 sheets.', 'This sheet is in the plan twice.']);
    // not above the button too
    expect(document.querySelector('.t-form-error')).toBeNull();
    await userEvent.click(button('Move Hall down'));
    await expect.poll(alerts).toEqual([]);
  });

  it('asks who changed the same plan as somebody else, by the names of the sheets', async () => {
    const { server } = await render();
    await userEvent.fill(page.getByRole('textbox', { name: 'Name of the sheet' }).first(), 'Hall');
    const theirs = { sheets: [{ ...ground, picture: { ...ground.picture, id: uuid(77) } }, upper, roof] };
    server.v = { plan: theirs };
    server.version = 2;
    flushSync();
    const notice = page.getByRole('status').filter({ hasText: 'Ground floor (another drawing), First floor, Roof' });
    await expect.element(notice).toBeVisible();
    await userEvent.click(button('Keep mine'));
    expect(names()).toEqual(['Hall', 'First floor']);
    server.v = { plan: { sheets: [roof] } };
    server.version = 3;
    flushSync();
    await userEvent.click(button('Use the new value'));
    expect(names()).toEqual(['Roof']);
    await expect.element(page.getByRole('textbox', { name: 'Name of the sheet' })).toHaveFocus();
  });
});

describe('for everybody', () => {
  const items = [on('Camera 1', ground.id)];
  it.each(['light', 'dark'] as const)('fits a phone and has no axe violation, in German, %s', async (theme) => {
    await page.viewport(360, 800);
    const { server } = await render({ plan: [ground, upper, roof], items, locale: 'de', theme, own: true });
    const narrow = () => {
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
      for (const el of document.querySelectorAll('.t-sheets button, .t-sheets input:not([type=file])')) {
        const box = el.getBoundingClientRect();
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(360);
      }
    };
    narrow();
    await expectAccessible();
    await userEvent.click(button('Roof entfernen'));
    await userEvent.click(button('Ground floor entfernen'));
    await userEvent.click(button('Ground floor zurückholen'));
    await choose('Neue Zeichnung für Ground floor', await drawn('neu.png', 2000, 1000));
    server.fail = () => new Error();
    await choose('Blätter hinzufügen', await drawn('Dach.png', 30, 20));
    await expect.poll(alerts).toEqual(['Dach: Es gibt keine Verbindung.']);
    await choose('Neue Zeichnung für First floor', new File(['%PDF-'], 'a.pdf'));
    await tick();
    narrow();
    await expectAccessible();
    document.documentElement.style.fontSize = '200%';
    await tick();
    narrow();
    await expectAccessible();
  });

  // the least height of the picture would make it wider than a phone, through its proportions
  it('stays in a container that does not stretch what is in it, with the question too', async () => {
    await page.viewport(360, 800);
    await render({ plan: [ground], items });
    const form = document.querySelector<HTMLElement>('form');
    const around = form?.parentElement;
    if (!form || !around) throw new Error('nothing is shown');
    Object.assign(around.style, { display: 'flex', flexDirection: 'column', alignItems: 'flex-start' });
    await choose(
      'New drawing for Ground floor',
      await drawn('new.png', ground.picture.width ?? 0, ground.picture.height ?? 0),
    );
    await expect.element(button('Yes, they fit')).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
    expect(document.querySelector('.t-fits-view')?.getBoundingClientRect().width).toBeGreaterThan(250);
  });

  it.each(['en', 'de'])('takes its room before it is loaded (%s)', async (locale) => {
    const given = { plan: [ground, upper, roof], locale };
    const server = new Server();
    server.v = { plan: { sheets: given.plan } };
    app = mount(Sheets, {
      target: document.body,
      props: {
        client: fakeClient(0, server.save).client,
        server,
        upload: server.upload,
        picture: () => svg,
        locale,
        words: {},
      },
    });
    flushSync();
    const save = () => button('Save').element().getBoundingClientRect().top;
    const before = save();
    expect(document.querySelector('.t-sheets-wait')).not.toBeNull();
    await expect.element(page.getByRole('group', { name: 'Plan' })).toBeVisible();
    expect(Math.abs(save() - before), `${String(before)} → ${String(save())}`).toBeLessThanOrEqual(1);
  });

  it('has the same words in both languages, and none that the views have', () => {
    expect(Object.keys(sheetsDe)).toEqual(Object.keys(sheetsEn));
    for (const key of Object.keys(sheetsEn)) {
      expect(key in plansEn && plansEn[key], key).toBeFalsy();
      if (key in placingEn) expect(placingEn[key], key).toBe(sheetsEn[key]);
      const holes = (s: string | undefined) => (s?.match(/\{\w+\}/g) ?? []).sort();
      expect(holes(sheetsDe[key]), key).toEqual(holes(sheetsEn[key]));
    }
  });
});
