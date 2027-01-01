import { beforeEach, describe, expect, test, vi } from 'vitest';
import { check, limits, type TextRules } from '../src/lib/form/check.js';
import type { Part } from '../src/lib/form/types.js';
import { nothingLost } from '../src/lib/model/allowed.js';
import { changeOf } from '../src/lib/model/change.js';
import { caret, type TextSelection } from '../src/lib/model/point.js';
import { Session } from '../src/lib/model/session.js';
import type { SendPicture } from '../src/lib/pictures.js';
import { Uploads, type Coming, type PictureTools } from '../src/lib/pictures/uploads.js';
import { demo } from './demo.js';
import { grid } from './grid.js';
import { Dice, randomCommand, randomParts, randomSelection } from './random.js';

const p = (id: string, text = '', more: Partial<Part> = {}): Part => ({
  id,
  kind: 'paragraph',
  runs: text ? [{ text }] : [],
  ...more,
});
const image = (id: string, more: Partial<Part> = {}): Part => ({ id, kind: 'image', image: `pic-${id}`, ...more });
const file = (name: string): Coming => ({ name, file: new Blob([name]) });
const at = (part: string, letter: number): TextSelection => caret({ part, at: letter });

/** How each step of a picture ends is said by the test, in its own order. */
class Clock {
  private readonly open = new Map<string, { done: (value: never) => void; failed: (e: unknown) => void }>();
  readonly begun: string[] = [];
  wait<T>(name: string): Promise<T> {
    this.begun.push(name);
    return new Promise<T>((done, failed) => this.open.set(name, { done, failed }));
  }
  async end(name: string, value: unknown): Promise<void> {
    const one = this.open.get(name);
    if (!one) throw new Error(`${name} never began: ${this.begun.join()}`);
    this.open.delete(name);
    one.done(value as never);
    await vi.waitFor(() => undefined);
  }
  async fail(name: string, e: unknown): Promise<void> {
    this.open.get(name)?.failed(e);
    this.open.delete(name);
    await vi.waitFor(() => undefined);
  }
}
const size = { url: 'blob:x', width: 40, height: 20 };

interface Played {
  readonly s: Session;
  readonly up: Uploads;
  readonly clock: Clock;
  readonly lost: ReturnType<typeof vi.fn>;
  readonly forgotten: string[];
  readonly tell: { waits: boolean };
  /** Puts pictures in where the caret is. */
  readonly add: (...names: string[]) => void;
  /** All the way: read, made smaller, sent. */
  readonly arrive: (name: string, id?: string) => Promise<void>;
  /** The text in short: the words of lines, `[id]` for a picture. */
  readonly now: () => string;
  /** The states of the pictures on their way. */
  readonly states: () => string[];
}
const all: TextRules = { lists: true, tables: true, images: true };

/** `waiting`: every step waits until the test ends it; else only sending does. */
function play(
  parts: readonly Part[],
  selection: TextSelection,
  { rules = all, waiting = false, send = true }: { rules?: TextRules; waiting?: boolean; send?: boolean } = {},
): Played {
  const clock = new Clock();
  const lost = vi.fn();
  const forgotten: string[] = [];
  const tell = { waits: false };
  const nameOf = async (blob: Blob): Promise<string> => blob.text();
  const tools: PictureTools = {
    look: async (blob) => {
      const name = await nameOf(blob);
      const url = { ...size, url: `blob:${name}` };
      return waiting ? clock.wait(`look ${name}`) : url;
    },
    shrink: async (blob) => (waiting ? clock.wait(`shrink ${await nameOf(blob)}`) : blob),
    forget: ({ url }) => forgotten.push(url),
  };
  const sending: SendPicture = (_, o) => {
    o.signal.addEventListener('abort', () => clock.begun.push(`abort ${o.name}`));
    progress.set(o.name, o.progress);
    return clock.wait(`send ${o.name}`);
  };
  const s: Session = new Session({
    text: { v: 1, parts },
    rules,
    kinds: demo,
    names: {},
    now: () => 0,
    onChange: (change) => {
      up.follow(change);
    },
  });
  const up: Uploads = new Uploads(s, {
    send: () => (send ? sending : undefined),
    tools,
    changed: () => undefined,
    stored: () => undefined,
    waits: () => s.readOnly || tell.waits,
    lost,
    failed: (e) => {
      throw e;
    },
  });
  s.select(selection);
  return {
    s,
    up,
    clock,
    lost,
    forgotten,
    tell,
    add: (...names) => {
      up.add(names.map(file), up.gap());
    },
    arrive: async (name, id = name) => {
      await vi.waitFor(() => {
        expect(clock.begun).toContain(`send ${name}`);
      });
      await clock.end(`send ${name}`, id);
    },
    now: () =>
      s.state.parts
        .map(
          (x) =>
            `${'>'.repeat(x.level ?? 0)}${x.rows ? 'table' : x.runs ? x.runs.map((r) => r.text).join('') : `[${x.image ?? ''}]`}`,
        )
        .join('|'),
    states: () => up.all.map((u) => [u.name, u.state, u.code].filter(Boolean).join(' ')),
  };
}
const progress = new Map<string, (part: number) => void>();
beforeEach(() => {
  progress.clear();
});
const settled = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
  await new Promise((done) => setTimeout(done, 0));
};

describe('where a picture comes', () => {
  test.each<[string, readonly Part[], TextSelection, string]>([
    ['in the place of an empty paragraph', [p('a', 'a'), p('b'), p('c', 'c')], at('b', 0), 'a|[x]|c'],
    ['above a line whose start the caret is at', [p('a', 'a'), p('b', 'b')], at('b', 0), 'a|[x]|b'],
    ['below the whole line', [p('a', 'one'), p('b', 'b')], at('a', 1), 'one|[x]|b'],
    ['below an empty step, which stays', [p('a', '', { kind: 'number', level: 1 })], at('a', 0), '>|>[x]'],
    ['at the end of the text', [p('a', 'one')], at('a', 3), 'one|[x]'],
    [
      'below an empty item, which stays',
      [p('a', '', { kind: 'bullet', level: 1 }), p('b', 'b')],
      at('a', 0),
      '>|>[x]|b',
    ],
    ['as deep as its item', [p('a', 'a', { kind: 'bullet', level: 2 }), p('b', 'b')], at('a', 1), '>a|>[x]|b'],
    [
      'below a table from one of its cells',
      [{ ...grid('q ¦ r'), id: 't' }, p('b', 'b')],
      caret({ part: 't', row: 'row00000', column: 'col00001', line: 0, at: 0 }),
      'table|[x]|b',
    ],
    ['below a selected object', [image('i'), p('b', 'b')], { kind: 'part', part: 'i' }, '[pic-i]|[x]|b'],
  ])('%s', async (_, parts, selection, now) => {
    const { add, arrive, now: text } = play(parts, selection);
    add('x');
    await arrive('x');
    expect(text()).toBe(now);
  });
  test('several keep their order, whoever comes first', async () => {
    for (const letter of [0, 1]) {
      const { add, arrive, now } = play([p('a', 'a'), p('b', 'b'), p('c', 'c')], at('b', letter));
      add('x', 'y');
      add('z');
      await arrive('y');
      await arrive('x');
      expect(now()).toBe(letter ? 'a|b|[x]|[y]|c' : 'a|[x]|[y]|b|c');
      await arrive('z');
      expect(now()).toBe(letter ? 'a|b|[x]|[y]|[z]|c' : 'a|[x]|[y]|[z]|b|c');
    }
  });
  test('several in the place of one empty paragraph', async () => {
    const { add, arrive, now } = play([p('a', 'a'), p('b'), p('c', 'c')], at('b', 0));
    add('x', 'y', 'z');
    await arrive('y');
    await arrive('x');
    await arrive('z');
    expect(now()).toBe('a|[x]|[y]|[z]|c');
  });
});

describe('while it is on its way', () => {
  test('its place says where it stands in the page, and follows', () => {
    const { add, up, s } = play([p('a', 'a'), p('b', 'b')], at('a', 1));
    add('x');
    const id = up.all[0]?.id ?? '';
    expect(up.spot(id)).toEqual({ part: 'a', above: false, replace: false });
    expect(up.spot('no')).toBeUndefined();
    s.run('enter');
    expect(up.spot(id)?.part).toBe(s.state.parts[1]?.id);
  });
  test('the text can be written in, and it stays below the line', async () => {
    const { add, arrive, now, s } = play([p('a', 'a'), p('b', 'b')], at('a', 1));
    add('x');
    s.run('insertText', { text: 'bc' });
    s.run('enter');
    s.run('insertText', { text: 'd' });
    await arrive('x');
    expect(now()).toBe('abc|d|[x]|b');
    expect(s.state.selection).toMatchObject({ kind: 'text', head: { at: 1 } });
  });
  test('its line moves, and it goes along', async () => {
    const { add, arrive, now, s } = play([p('a', 'a'), p('b', 'b'), p('c', 'c')], at('a', 1));
    add('x');
    s.run('move', { by: 1 });
    s.run('move', { by: 1 });
    await arrive('x');
    expect(now()).toBe('b|c|a|[x]');
  });
  test('parts that come below its line stand above it, until they go again', async () => {
    const { add, arrive, now, s, up } = play([p('a', 'a'), p('b', 'b')], at('a', 1));
    add('x');
    s.run('insertTable', { rows: 1, columns: 1 });
    expect(now()).toBe('a|table|b');
    expect(up.spot(up.all[0]?.id ?? '')?.part).toBe(s.state.parts[1]?.id);
    s.run('undo');
    expect(up.all).toHaveLength(1);
    s.run('redo');
    await arrive('x');
    expect(now()).toBe('a|table|[x]|b');
  });
  test('its line is removed: it is given up, and nothing appears', async () => {
    const { add, now, s, up, clock, forgotten } = play([p('a', 'a'), p('b', 'b'), p('c', 'c')], at('b', 1));
    add('x');
    await settled();
    s.select({ kind: 'text', anchor: { part: 'a', at: 1 }, head: { part: 'c', at: 0 } });
    s.run('backspace');
    expect(up.all).toEqual([]);
    expect(clock.begun).toContain('abort x');
    await clock.end('send x', 'x');
    expect(now()).toBe('ac');
    expect(up.busy).toBe(false);
    // undo may still bring its line back
    expect(forgotten).toEqual([]);
    up.clear();
    expect(forgotten).toEqual(['blob:x']);
  });
  test('its line is removed and comes back: it is sent again, and comes where it stood', async () => {
    const { add, now, s, up, clock, lost } = play([p('a', 'a'), p('b', 'b'), p('c', 'c')], at('b', 1));
    add('x');
    await settled();
    s.select({ kind: 'text', anchor: { part: 'a', at: 1 }, head: { part: 'c', at: 0 } });
    s.run('backspace');
    clock.begun.length = 0;
    s.run('undo');
    await settled();
    expect(up.all).toHaveLength(1);
    expect(clock.begun).toEqual(['send x']);
    await clock.end('send x', 'x');
    expect(now()).toBe('a|b|[x]|c');
    expect(lost).not.toHaveBeenCalled();
  });
  test('that was taken away by somebody doesn’t come back with its line', async () => {
    const { add, now, s, up } = play([p('a', 'a'), p('b', 'b')], at('b', 1));
    add('x');
    await settled();
    up.all[0]?.cancel();
    s.run('backspace');
    s.run('undo');
    await settled();
    expect(up.all).toEqual([]);
    expect(now()).toBe('a|b');
  });
  test('undo and redo of what stands around them leaves each in its place', async () => {
    const { s, up, arrive, now } = play([p('a', 'a'), p('z', 'z')], at('a', 1));
    const change = changeOf(s.state).insert('a', [p('b', 'b'), p('c', 'c')]);
    s.commit(change);
    up.add([file('x')], { part: 'a', above: false, instead: false });
    up.add([file('y')], { part: 'b', above: false, instead: false });
    s.run('undo');
    expect(now()).toBe('a|z');
    s.run('redo');
    await settled();
    await arrive('y');
    await arrive('x');
    expect(now()).toBe('a|[x]|b|[y]|c|z');
  });
  test('undo takes back what was written, not the picture', async () => {
    const { add, arrive, now, s } = play([p('a', 'a')], at('a', 1));
    s.run('insertText', { text: 'b' });
    add('x');
    s.run('undo');
    expect(now()).toBe('a');
    await arrive('x');
    expect(now()).toBe('a|[x]');
    s.run('undo');
    expect(now()).toBe('a');
    s.run('redo');
    expect(now()).toBe('a|[x]');
  });
  test('somebody writes in the empty paragraph that it stood for: that stays', async () => {
    const { add, arrive, now, s } = play([p('a')], at('a', 0));
    add('x');
    s.run('insertText', { text: 'b' });
    await arrive('x');
    expect(now()).toBe('b|[x]');
  });
  test('nobody may write: it waits, and comes when somebody may', async () => {
    const { add, arrive, now, s, up, states } = play([p('a', 'a')], at('a', 1));
    add('x');
    s.readOnly = true;
    await arrive('x');
    expect(now()).toBe('a');
    expect(up.all[0]).toMatchObject({ state: 'sending', progress: 1 });
    expect(up.busy).toBe(true);
    s.readOnly = false;
    up.wake();
    expect(now()).toBe('a|[x]');
    expect(states()).toEqual([]);
  });
  test('a word is composed: they wait and come in their order', async () => {
    const { add, arrive, now, tell, up } = play([p('a', 'a')], at('a', 1));
    add('x', 'y');
    tell.waits = true;
    await arrive('y');
    await arrive('x');
    expect(now()).toBe('a');
    up.wake();
    expect(now()).toBe('a');
    tell.waits = false;
    up.wake();
    expect(now()).toBe('a|[x]|[y]');
  });
  test('its line goes while it waits for the text: it doesn’t come', async () => {
    const { add, arrive, now, tell, up, s } = play([p('a', 'a'), p('b', 'b'), p('c', 'c')], at('b', 1));
    add('x');
    tell.waits = true;
    await arrive('x');
    s.select({ kind: 'text', anchor: { part: 'a', at: 0 }, head: { part: 'c', at: 1 } });
    s.run('backspace');
    tell.waits = false;
    up.wake();
    expect(now()).toBe('');
    expect(up.all).toEqual([]);
  });
  test('another text is loaded, or the editor closed: all are given up', async () => {
    const { add, up, clock, now, forgotten } = play([p('a', 'a')], at('a', 1));
    add('x', 'y', 'z');
    await settled();
    up.clear();
    expect(up.all).toEqual([]);
    expect(clock.begun).toEqual(['send x', 'send y', 'abort x', 'abort y']);
    expect(forgotten.toSorted()).toEqual(['blob:x', 'blob:y', 'blob:z']);
    await clock.end('send x', 'x');
    await clock.fail('send y', new Error());
    expect(now()).toBe('a');
    expect(up.all).toEqual([]);
  });
});

describe('the way of a picture', () => {
  test('it is read, made smaller, sent, and says so', async () => {
    const { add, clock, states, up } = play([p('a', 'a')], at('a', 1), { waiting: true });
    add('x');
    expect(states()).toEqual(['x waiting']);
    expect(up.all[0]).not.toHaveProperty('preview');
    await settled();
    await clock.end('look x', size);
    await settled();
    expect(states()).toEqual(['x shrinking']);
    expect(up.all[0]?.preview).toBe(size);
    await clock.end('shrink x', new Blob());
    await settled();
    expect(states()).toEqual(['x sending']);
    expect(up.all[0]).not.toHaveProperty('progress');
    progress.get('x')?.(0.25);
    expect(up.all[0]?.progress).toBe(0.25);
    progress.get('x')?.(7);
    expect(up.all[0]?.progress).toBe(1);
    const before = up.all[0];
    expect(up.all[0], 'the same until something is another thing').toBe(before);
  });
  test('one is made smaller at a time, two are sent at once, and not more than two wait for that', async () => {
    const { add, clock, states } = play([p('a', 'a')], at('a', 1), { waiting: true });
    add('1', '2', '3', '4', '5', '6');
    await settled();
    for (const n of [1, 2, 3, 4, 5, 6]) await clock.end(`look ${String(n)}`, size);
    await settled();
    expect(states().filter((x) => x.endsWith('shrinking'))).toEqual(['1 shrinking']);
    for (const n of [1, 2, 3, 4]) {
      await clock.end(`shrink ${String(n)}`, new Blob());
      await settled();
    }
    expect(states()).toEqual(['1 sending', '2 sending', '3 waiting', '4 waiting', '5 waiting', '6 waiting']);
    expect(clock.begun).not.toContain('shrink 5');
    await clock.end('send 1', 'one');
    await settled();
    expect(states()).toEqual(['2 sending', '3 sending', '4 waiting', '5 shrinking', '6 waiting']);
  });
  test.each<[string, unknown, string]>([
    ['the connection is gone', new TypeError('failed to fetch'), 'Network'],
    ['the application says why', { code: 'File.TooLarge' }, 'File.TooLarge'],
    ['the application says nothing', undefined, 'Network'],
    ['a code that is none', { code: 7 }, 'Network'],
  ])('%s: it stays, and can be sent again', async (_, e, code) => {
    const { add, arrive, clock, states, up, now } = play([p('a', 'a')], at('a', 1));
    add('x');
    await settled();
    await clock.fail('send x', e);
    await settled();
    expect(states()).toEqual([`x failed ${code}`]);
    expect(up.busy, 'who waits for them doesn’t wait for one that failed').toBe(false);
    expect(now()).toBe('a');
    up.all[0]?.retry();
    expect(up.busy).toBe(true);
    expect(up.all[0]).not.toHaveProperty('code');
    up.all[0]?.retry();
    await arrive('x');
    expect(now()).toBe('a|[x]');
    expect(clock.begun.filter((x) => x === 'send x')).toHaveLength(2);
  });
  test('one that nobody can read is never sent, and lets the others go on', async () => {
    const { add, clock, states, now, arrive } = play([p('a', 'a')], at('a', 1), { waiting: true });
    add('x', 'y', 'z');
    await settled();
    await clock.fail('look x', new Error());
    await clock.end('look y', size);
    await clock.end('look z', size);
    await settled();
    await clock.fail('shrink y', new Error());
    await settled();
    await clock.end('shrink z', new Blob());
    await arrive('z');
    expect(states()).toEqual(['x failed File.TypeNotAllowed', 'y failed File.TypeNotAllowed']);
    expect(now()).toBe('a|[z]');
  });
  test('they are sent in the order in which they were chosen, however long looking at one takes', async () => {
    for (const how of ['ends', 'fails', 'is given up']) {
      const { add, clock, up } = play([p('a', 'a')], at('a', 1), { waiting: true });
      add('x', 'y');
      await settled();
      await clock.end('look y', size);
      await settled();
      expect(clock.begun).not.toContain('shrink y');
      if (how === 'ends') await clock.end('look x', size);
      else if (how === 'fails') await clock.fail('look x', new Error());
      else up.all[0]?.cancel();
      await settled();
      expect(clock.begun.at(-1)).toBe(how === 'ends' ? 'shrink x' : 'shrink y');
    }
  });
  test('it is given up at each step, and the next one goes on', async () => {
    for (const step of ['look', 'shrink', 'send']) {
      const { add, clock, up, states, now } = play([p('a', 'a')], at('a', 1), { waiting: true });
      add('x');
      for (const [name, value] of [
        ['look', size],
        ['shrink', new Blob()],
        ['send', 'x'],
      ] as const) {
        await settled();
        if (name === step) up.all[0]?.cancel();
        await clock.end(`${name} x`, value);
        if (name === step) break;
      }
      await settled();
      expect(states(), step).toEqual([]);
      expect(now()).toBe('a');
      expect(clock.begun.at(-1)).toBe(step === 'send' ? 'abort x' : `${step} x`);
    }
  });
  test('one of another place is read there first', async () => {
    const { up, arrive, now, s, clock } = play([p('a', 'a')], at('a', 1));
    const read = vi.fn(() => clock.wait<Blob>('read'));
    up.add([{ name: 'x', file: read, more: { alt: 'Hall', width: 50 } }], up.gap());
    await clock.fail('read', { code: 'NotFound' });
    await settled();
    expect(up.all[0]).toMatchObject({ state: 'failed', code: 'NotFound' });
    up.all[0]?.retry();
    await clock.end('read', new Blob(['x']));
    await arrive('x');
    expect(now()).toBe('a|[x]');
    expect(read).toHaveBeenCalledTimes(2);
    expect(s.state.parts[1]).toMatchObject({ alt: 'Hall', width: 50 });
  });
});

describe('another picture in the place of one', () => {
  test('keeps what was said of it, and is one step of its own', async () => {
    const { up, arrive, s } = play([p('a', 'a'), image('i', { alt: 'Hall', width: 50 })], at('a', 1));
    up.add([file('x'), file('y')], { replace: 'i' });
    expect(up.all).toHaveLength(1);
    expect(up.spot(up.all[0]?.id ?? '')).toEqual({ part: 'i', above: false, replace: true, width: 50 });
    await arrive('x');
    expect(s.state.parts[1]).toEqual(image('i', { image: 'x', alt: 'Hall', width: 50 }));
    s.run('undo');
    expect(s.state.parts[1]?.image).toBe('pic-i');
  });
  test('that fails leaves the old one', async () => {
    const { up, clock, now } = play([image('i')], { kind: 'part', part: 'i' });
    up.add([file('x')], { replace: 'i' });
    await settled();
    await clock.fail('send x', new Error());
    expect(now()).toBe('[pic-i]');
  });
  test('whose old one is removed doesn’t come', () => {
    const { up, s } = play([p('a', 'a'), image('i')], { kind: 'part', part: 'i' });
    up.add([file('x')], { replace: 'i' });
    s.run('remove');
    expect(up.all).toEqual([]);
  });
  test('comes only in the place of a picture', () => {
    const { up } = play([p('a', 'a')], at('a', 1));
    expect(up.add([file('x')], { replace: 'a' })).toEqual([]);
    expect(up.add([file('x')], { replace: 'no' })).toEqual([]);
  });
});

describe('how many', () => {
  const some = (n: number): Part[] => [p('a', 'a'), ...Array.from({ length: n }, (_, i) => image(`i${String(i)}`))];
  test('as many as the limit says, with those on their way; what is too much is said', async () => {
    const { up, add, lost, arrive, now } = play(some(limits.images - 3), at('a', 1));
    add('x');
    const said = nothingLost();
    expect(up.add([file('y'), file('z'), file('q')], up.gap(), said)).toHaveLength(2);
    expect(said.pictures).toBe(1);
    // one that takes the place of another one is none more
    expect(up.add([file('r')], { replace: 'i0' })).toHaveLength(1);
    await arrive('x');
    expect(now().match(/\[/g)).toHaveLength(limits.images - 2);
    expect(lost).not.toHaveBeenCalled();
  });
  test('one that has no room any more when it is stored is said, too', async () => {
    const { add, lost, arrive, now, s } = play(some(limits.images - 1), at('a', 1));
    add('x');
    s.run('insertImage', { image: 'other' });
    await arrive('x');
    expect(now()).not.toContain('[x]');
    expect(lost).toHaveBeenCalledWith({ ...nothingLost(), pictures: 1 });
  });
  test.each<[string, Parameters<typeof play>[2]]>([
    ['a field without pictures', { rules: { lists: true } }],
    ['an application that stores none', { send: false }],
  ])('none in %s', (_, o) => {
    const { up } = play([p('a', 'a')], at('a', 1), o);
    const said = nothingLost();
    expect(up.add([file('x')], up.gap(), said)).toEqual([]);
    expect(said.pictures).toBe(1);
  });
  test('none while nobody may write, and that is said', () => {
    const { up, s } = play([p('a', 'a')], at('a', 1));
    s.readOnly = true;
    const said = nothingLost();
    expect(up.add([file('x')], up.gap(), said)).toEqual([]);
    expect(said.pictures).toBe(1);
  });
});

describe('the place of a picture that didn’t come along', () => {
  const missing = (name = ''): Coming => ({ name, file: null, more: { alt: 'Hall' } });
  test('is marked until somebody gives the picture', async () => {
    const { up, states, arrive, now, s } = play([p('a', 'a'), p('b', 'b')], at('a', 1));
    const said = nothingLost();
    up.add([missing(), file('y')], up.gap(), said);
    await settled();
    expect(states()).toEqual(['failed File.Missing', 'y sending']);
    expect([up.busy, said.pictures]).toEqual([true, 0]);
    up.all[0]?.retry();
    expect(states()[0]).toBe('failed File.Missing');
    await arrive('y');
    expect([now(), up.busy]).toEqual(['a|[y]|b', false]);
    expect(s.stored().parts).toHaveLength(3);
    up.add([file('x')], { replace: up.all[0]?.id ?? '' });
    await arrive('x');
    expect(now()).toBe('a|[x]|[y]|b');
    expect(s.state.parts[1]?.alt).toBe('Hall');
    expect(up.all).toEqual([]);
  });
  test('goes when somebody takes it away', () => {
    const { up } = play([p('a', 'a')], at('a', 1));
    up.add([missing()], up.gap());
    up.all[0]?.cancel();
    expect(up.all).toEqual([]);
  });
  test('comes back with its line as it was: there is still nothing to send', async () => {
    const { up, states, s } = play([p('a', 'a'), p('b', 'b'), p('c', 'c')], at('b', 1));
    up.add([missing()], up.gap());
    s.select({ kind: 'text', anchor: { part: 'a', at: 1 }, head: { part: 'c', at: 0 } });
    s.run('backspace');
    expect(up.all).toEqual([]);
    s.run('undo');
    await settled();
    expect([states(), up.busy]).toEqual([['failed File.Missing'], false]);
  });
  test('isn’t marked where no picture can come in, and isn’t said twice', () => {
    const { up } = play([p('a', 'a')], at('a', 1), { send: false });
    const said = nothingLost();
    expect(up.add([missing()], up.gap(), said)).toEqual([]);
    expect(said.pictures).toBe(0);
  });
});

test('another file for one that failed is sent in its place', async () => {
  const { add, up, clock, arrive, now, forgotten, states } = play([p('a', 'a')], at('a', 1));
  add('x', 'y');
  await settled();
  await clock.fail('send x', { code: 'File.TooLarge' });
  up.add([file('z')], { replace: up.all[0]?.id ?? '' });
  await settled();
  expect(states()).toEqual(['z sending', 'y sending']);
  expect(forgotten).toEqual(['blob:x']);
  await arrive('y');
  await arrive('z');
  expect(now()).toBe('a|[z]|[y]');
});

describe('what is shown of pictures is let go', () => {
  test.each<[string, (played: Played) => Promise<void>]>([
    [
      'when the same picture came twice',
      async ({ add, arrive }) => {
        add('x', 'y');
        await arrive('x', 'same');
        await arrive('y', 'same');
      },
    ],
    [
      'when there is no room for it any more',
      async ({ add, arrive, s }) => {
        add('x');
        for (let i = 0; i < limits.images; i++) s.run('insertImage', { image: `other${String(i)}` });
        await arrive('x');
      },
    ],
  ])('%s', async (_, what) => {
    const played = play([p('a', 'a')], at('a', 1));
    await what(played);
    await settled();
    expect(played.forgotten).toHaveLength(1);
  });
});

describe('how wide a picture comes', () => {
  test.each<[string, number, number, number | undefined]>([
    ['a photo across', 2000, 1500, undefined],
    ['a square', 1200, 1200, 75],
    ['an upright photo', 1500, 2000, 50],
    ['a screen of a phone', 900, 2000, 25],
    ['a small one', 300, 600, undefined],
  ])('%s', async (_, width, height, percent) => {
    const { add, arrive, s, clock, up } = play([p('a', 'a')], at('a', 1), { waiting: true });
    add('x');
    await settled();
    await clock.end('look x', { url: '', width, height });
    expect(up.spot(up.all[0]?.id ?? '')?.width).toBe(percent);
    await settled();
    await clock.end('shrink x', new Blob(['x']));
    await arrive('x');
    expect(s.state.parts[1]?.width).toBe(percent);
  });
  test('as somebody said it, if it was said: all of it is no width', async () => {
    const { up, arrive, s, clock } = play([p('a', 'a')], at('a', 1), { waiting: true });
    up.add([{ ...file('x'), more: { width: 100 } }], up.gap());
    await settled();
    await clock.end('look x', { url: '', width: 1000, height: 2000 });
    await settled();
    await clock.end('shrink x', new Blob(['x']));
    await arrive('x');
    expect(s.state.parts[1]).not.toHaveProperty('width');
  });
});

test('a picture that can’t be made small enough says so', async () => {
  const { add, clock, states } = play([p('a', 'a')], at('a', 1), { waiting: true });
  add('x');
  await settled();
  await clock.end('look x', size);
  await settled();
  await clock.fail('shrink x', { code: 'File.TooLarge' });
  expect(states()).toEqual(['x failed File.TooLarge']);
});
test('a picture that came can be seen before the application shows it, until the text is another one', async () => {
  const { add, arrive, up, forgotten } = play([p('a', 'a')], at('a', 1));
  add('x');
  await arrive('x', 'stored');
  expect(up.look('stored')).toMatchObject({ url: 'blob:x' });
  expect(forgotten).toEqual([]);
  up.clear();
  expect(up.look('stored')).toBeUndefined();
  expect(forgotten).toEqual(['blob:x']);
});

describe('pictures that come at any time', () => {
  const rounds = Number(process.env['ROUNDS'] ?? 1500) / 10;
  test('come once, to a place that is there, whatever is done meanwhile', { timeout: 280_000 }, async () => {
    for (let seed = 1; seed <= rounds; seed++) {
      const d = new Dice(seed);
      const text = randomParts(d);
      const rules: TextRules = {
        ...all,
        bold: true,
        italic: true,
        headings: [1, 2, 3],
        webLinks: true,
        targets: ['role'],
      };
      const { s, up, clock, lost } = play(text, at(text[0]?.id ?? '', 0), { rules });
      const did: unknown[] = [];
      let made = 0;
      const open: string[] = [];
      const stored = s.stored();
      const ours = (): string[] => s.state.parts.flatMap((x) => (x.image?.startsWith('new') ? [x.image] : []));
      try {
        const answer = async (): Promise<void> => {
          const name = d.one(open);
          open.splice(open.indexOf(name), 1);
          if (d.chance(0.15)) {
            did.push(['fail', name]);
            await clock.fail(`send ${name}`, new Error());
          } else {
            did.push(['arrive', name]);
            const waits = s.readOnly;
            const said = lost.mock.calls.length;
            const wanted = up.all.some((u) => u.name === name);
            await clock.end(`send ${name}`, `new${name}`);
            await settled();
            if (wanted && !waits && lost.mock.calls.length === said) expect(ours(), 'it came').toContain(`new${name}`);
          }
          await settled();
        };
        const sending = async (): Promise<void> => {
          await settled();
          for (const what of clock.begun.splice(0)) if (what.startsWith('send ')) open.push(what.slice(5));
        };
        for (let n = 6 + d.below(14); n > 0; n--) {
          if (d.chance(0.5)) s.select(randomSelection(d, s.state));
          if (d.chance(0.2)) {
            const names = Array.from({ length: 1 + d.below(3) }, () => String(made++));
            did.push(['add', names, s.state.selection]);
            up.add(names.map(file), up.gap());
          } else if (open.length && d.chance(0.3)) await answer();
          else if (up.all.length && d.chance(0.1)) {
            const one = d.one(up.all);
            did.push(['cancel or again', one.name, one.state]);
            if (one.state === 'failed') one.retry();
            else one.cancel();
          } else if (d.chance(0.05)) {
            s.readOnly = !s.readOnly;
            did.push(['readOnly', s.readOnly]);
            up.wake();
          } else if (d.chance(0.15)) s.run(d.one(['undo', 'redo']));
          else {
            const command = randomCommand(d, s.state);
            did.push(command);
            s.run(...command);
          }
          await sending();
          expect(new Set(ours()).size, 'each is there once').toBe(ours().length);
          for (const u of up.all)
            expect(
              s.state.parts.some((x) => x.id === up.spot(u.id)?.part),
              'its place is there',
            ).toBe(true);
          expect(check(rules, s.stored(), { stored, kinds: demo }), 'the check').toEqual([]);
        }
        s.readOnly = false;
        up.wake();
        await sending();
        while (open.length) {
          await answer();
          await sending();
        }
        expect(
          up.all.every((u) => u.state === 'failed'),
          'nothing waits for ever',
        ).toBe(true);
      } catch (e) {
        throw new Error(
          `seed ${String(seed)}: ${JSON.stringify(text)}\n${did.map((x) => JSON.stringify(x)).join('\n')}`,
          {
            cause: e,
          },
        );
      }
    }
  });
});
