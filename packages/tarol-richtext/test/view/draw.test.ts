import { afterEach, describe, expect, it, vi } from 'vitest';
import { demo } from '../../lab/demo.js';
import { drawsOf, kindsOf, type Extension } from '../../src/lib/extension.js';
import type { FormattedText, Part } from '../../src/lib/form/types.js';
import { Session } from '../../src/lib/model/session.js';
import { View } from '../../src/lib/view/view.js';
import { names } from '../play.js';
import { Dice, randomCommand, randomParts, randomRules, randomSelection } from '../random.js';
import words from '../corpus/words.json' with { type: 'json' };
import { drawnAnew, lostPlaces, pageOf, show, type Shown } from './page.js';

const rounds = 600;
const draws = drawsOf([demo]);

describe('any commands on any text, in the page', () => {
  it('drawing what changed gives the same page as drawing all of it', { timeout: 120_000 }, () => {
    for (let seed = 1; seed <= rounds; seed++) {
      const d = new Dice(seed);
      const session = new Session({
        text: { v: 1, parts: randomParts(d) },
        rules: randomRules(d),
        kinds: kindsOf([demo]),
        names,
        now: () => 0,
      });
      const root = document.createElement('div');
      const view = new View(root, {
        draws,
        kinds: session.state.setting.kinds,
        names: () => names,
        editing: () => true,
        write: () => undefined,
        error(e) {
          throw e;
        },
      });
      document.body.append(root);
      view.draw(session.state.parts);
      const did: unknown[] = [];
      try {
        for (let n = 8 + d.below(10); n > 0; n--) {
          session.select(randomSelection(d, session.state));
          const [name, arg] = d.chance(0.15) ? [d.one(['undo', 'redo'])] : randomCommand(d, session.state);
          did.push([name, arg]);
          session.run(name, arg);
          view.draw(session.state.parts);
          expect(pageOf(root)).toBe(drawnAnew(session, draws));
          expect(lostPlaces(view, session)).toEqual([]);
        }
      } catch (e) {
        throw new Error(`seed ${String(seed)}: ${JSON.stringify(did)}`, { cause: e });
      }
      view.destroy();
      root.remove();
    }
  });
});

describe('what is drawn', () => {
  let shown: Shown | undefined;
  afterEach(() => shown?.end());

  it('any stored text can be shown and written in, also one that nobody checked', () => {
    const odd: Part[] = [
      { id: 'b', kind: 'bullet', runs: [{ text: 'an item without a level' }] },
      { id: 'c', kind: 'heading', level: 9, runs: [{ text: 'a rank that there is not' }] },
      { id: 'd', kind: 'number', level: -2, runs: [{ text: 'above the top' }] },
    ];
    const texts = [...words.words.map((c) => c.text as unknown as FormattedText), { v: 1, parts: odd }];
    for (const text of texts) {
      shown = show(text);
      expect(shown.errors).toEqual([]);
      const ids = shown.editor.parts().map((x) => x.id);
      for (const id of ids) {
        shown.editor.goTo(id);
        expect(shown.editor.run('insertText', { text: '§' }), id).toBe(true);
      }
      expect(shown.root.textContent.split('§')).toHaveLength(ids.length + 1);
      expect(shown.errors).toEqual([]);
      shown.end();
    }
    shown = show({ v: 1, parts: odd });
    expect(shown.part('c').tagName).toBe('H4');
  });

  it('an address that is none stays in the text, and never gets into a link', async () => {
    // eslint-disable-next-line no-script-url -- it must not run
    const link = 'javascript:window.pwned=1';
    const parts: Part[] = [
      { id: 'aaaaaa', kind: 'paragraph', runs: [{ text: 'click ' }, { text: 'here', link }, { text: ' now' }] },
    ];
    shown = show({ v: 1, parts });
    expect(shown.root.querySelector('a')).toBeNull();
    const words = shown.root.querySelector<HTMLElement>('[data-link]')!;
    expect(words.textContent).toBe('here');
    expect(getComputedStyle(words).textDecorationLine).toBe('underline');
    words.click();
    await new Promise((r) => setTimeout(r, 20));
    expect('pwned' in window).toBe(false);
    // what is typed beside it doesn't take it out of the stored text
    shown.editor.goTo('aaaaaa');
    shown.editor.run('insertText', { text: 'x' });
    expect(shown.editor.parts()[0]?.runs?.[1]).toEqual({ text: 'here', link });
    expect(shown.editor.errors()).toEqual([]);
    expect(shown.editor.toDos().map((e) => e.code)).toEqual(['Text.Address']);
  });
  const open = (parts: readonly Part[], o?: Parameters<typeof show>[1]): Shown => (shown = show({ v: 1, parts }, o));
  const p = (id: string, text: string, more: Partial<Part> = {}): Part => ({
    id,
    kind: 'paragraph',
    runs: text ? [{ text }] : [],
    ...more,
  });

  it('a list in a list is one in the page, and the number stands at the item', () => {
    const { root } = open([
      p('a', 'one', { kind: 'number', level: 1, start: 4 }),
      p('b', 'two', { kind: 'bullet', level: 2 }),
      p('c', 'three', { kind: 'number', level: 1 }),
    ]);
    expect(root.innerHTML).toBe(
      '<ol><li value="4"><p data-part="a" dir="auto">one</p><ul><li><p data-part="b" dir="auto">two</p></li></ul></li>' +
        '<li value="5"><p data-part="c" dir="auto">three</p></li></ol>',
    );
  });

  it('an element stays when its part moves into a list, or another part comes above it', () => {
    const { editor, part, root } = open([p('a', 'one'), p('b', 'two'), p('c', 'three')]);
    const [a, b] = [part('a'), part('b')];
    editor.run('select', { kind: 'text', anchor: { part: 'a', at: 0 }, head: { part: 'b', at: 1 } });
    editor.run('kind', { kind: 'bullet' });
    expect(editor.run('move', { by: 1 })).toBe(true);
    expect(root.firstElementChild).toBe(part('c'));
    editor.run('undo');
    expect(part('a')).toBe(a);
    expect(part('b')).toBe(b);
    expect(b.closest('li')?.parentElement?.children).toHaveLength(2);
  });

  it('another level of a heading is another element, in the same place', () => {
    const { editor, root } = open([p('a', 'one'), p('b', 'two', { kind: 'heading', level: 1 }), p('c', 'three')]);
    editor.run('select', { kind: 'text', anchor: { part: 'b', at: 1 }, head: { part: 'b', at: 1 } });
    editor.run('kind', { kind: 'heading', level: 2 });
    expect(Array.from(root.children, (e) => e.nodeName)).toEqual(['P', 'H3', 'P']);
  });

  it('a target has the name that the application gives it, also a new one', () => {
    const { editor, part } = open([{ id: 'a', kind: 'paragraph', runs: [{ target: 'role', id: 'r1' }] }]);
    expect(part('a').querySelector('[data-target]')?.textContent).toBe('Driver');
    editor.names = { role: { r1: 'Truck driver' } };
    expect(part('a').querySelector('[data-target]')?.textContent).toBe('Truck driver');
    expect(editor.names).toEqual({ role: { r1: 'Truck driver' } });
  });

  it('a target and an own sign in a cell are the same as in a line: a new name, and an end', () => {
    let alive = 0;
    const counted: Extension = {
      name: 'counted',
      inlines: [
        {
          kind: 'counted.sign',
          draw() {
            alive++;
            return { update: () => undefined, destroy: () => alive-- };
          },
        },
      ],
    };
    const runs = [
      { target: 'role', id: 'r1' },
      { inline: 'counted.sign', alt: 'x' },
    ];
    const table: Part = {
      id: 'a',
      kind: 'table',
      columns: [{ id: 'c' }],
      rows: [{ id: 'r', cells: [{ lines: [{ kind: 'paragraph', runs }] }] }],
    };
    const { editor, part } = open([table, { id: 'b', kind: 'paragraph', runs }], { extensions: [counted] });
    const said = (id: string) => part(id).querySelector('[data-target]')?.textContent;
    expect([said('a'), said('b'), alive]).toEqual(['Driver', 'Driver', 2]);
    editor.names = { role: { r1: 'Truck driver' } };
    expect([said('a'), said('b'), alive]).toEqual(['Truck driver', 'Truck driver', 2]);
    editor.destroy();
    expect(alive).toBe(0);
  });

  it('beside a picture is one place in the page before and one behind it, and its hidden line stays the same one', () => {
    const picture: Part = { id: 'b', kind: 'image', image: 'p1' };
    const parts = [p('a', 'one'), picture, { ...picture, id: 'c' }];
    const session = new Session({ text: { v: 1, parts }, rules: { images: true } });
    const root = document.createElement('div');
    const view = new View(root, {
      draws,
      kinds: {},
      names: () => ({}),
      editing: () => true,
      write: () => undefined,
      error: () => undefined,
    });
    view.draw(session.state.parts);
    for (const part of ['b', 'c'])
      for (const at of [0, 1]) {
        const [node, offset] = view.placeAt({ part, at })!;
        expect(view.pointAt(node, offset, at ? 'end' : 'start')).toEqual({ part, at });
      }
    view.haunt([{ part: 'b', at: 1 }]);
    const [ghost] = root.querySelectorAll('[data-ghost]');
    expect(ghost?.previousElementSibling).toBe(view.element('b'));
    expect(view.placeAt({ part: 'b', at: 1 })).toEqual([ghost, 0]);
    expect(view.pointAt(ghost!, 0, 'caret')).toEqual({ part: 'b', at: 1 });
    view.haunt([{ part: 'b', at: 1 }]);
    expect([...root.querySelectorAll('[data-ghost]')]).toEqual([ghost]);
    view.haunt([{ part: 'b', at: 0 }]);
    expect(root.querySelector('[data-ghost]')?.nextElementSibling).toBe(view.element('b'));
    view.haunt([]);
    expect(root.querySelector('[data-ghost]')).toBeNull();
  });

  it('a part of a newer version says what it is, and nobody can write in it', () => {
    const { part } = open([{ id: 'a', kind: 'columns', alt: 'Two columns' }]);
    expect(part('a').isContentEditable).toBe(false);
    expect(part('a').textContent).toContain('Two columns');
  });

  it('an own kind that fails shows its words, and the text goes on', () => {
    const broken = {
      name: 'broken',
      blocks: [
        {
          kind: 'broken.block',
          place: 'object' as const,
          draw(): never {
            throw new Error('no');
          },
        },
      ],
    };
    const { editor, part, errors } = open([p('a', 'one'), { id: 'b', kind: 'broken.block', alt: 'Its words' }], {
      extensions: [broken],
      rules: { blocks: ['broken.block'] },
    });
    expect(part('b').textContent).toContain('Its words');
    expect(errors).toHaveLength(1);
    editor.run('select', { kind: 'text', anchor: { part: 'a', at: 3 }, head: { part: 'a', at: 3 } });
    expect(editor.run('insertText', { text: '!' })).toBe(true);
    expect(part('a').textContent).toBe('one!');
  });

  it('a picture is shown when its address is there, and what fails is said', async () => {
    const { root, errors } = open(
      [
        { id: 'a', kind: 'image', image: 'pic1', alt: 'Hall', width: 50 },
        { id: 'b', kind: 'image', image: 'gone' },
      ],
      {
        image: (id) =>
          id === 'pic1'
            ? Promise.resolve({ url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', width: 1, height: 1 })
            : Promise.reject(new Error('gone')),
      },
    );
    await expect.poll(() => root.querySelector('img')?.src).toContain('data:');
    expect(root.querySelector('img')?.getAttribute('width')).toBe('50%');
    expect(root.querySelector('figcaption')?.textContent).toBe('Hall');
    expect(errors).toEqual([new Error('gone')]);
  });

  it('styles come from a sheet and only count in their own editor', () => {
    const { part, end } = open([p('a', 'one', { style: 'note' })], { styles: { note: { 'padding-left': '7px' } } });
    const other = show({ v: 1, parts: [p('b', 'one', { style: 'note' })] });
    expect(getComputedStyle(part('a')).paddingLeft).toBe('7px');
    expect(getComputedStyle(other.part('b')).paddingLeft).toBe('0px');
    const before = document.adoptedStyleSheets.length;
    other.end();
    end();
    expect(document.adoptedStyleSheets.length).toBe(before - 2);
  });
});

describe('a picture', () => {
  const pixel = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const text = (image: string) => ({
    v: 1,
    parts: [{ id: 'aaaaaa', kind: 'image', image, alt: 'Hall 2', width: 50 }],
  });
  const settle = () => new Promise((done) => setTimeout(done, 20));

  it('is drawn from where the application says it is, with its words and its width', async () => {
    const asked: string[] = [];
    const shown = show(text('p1'), {
      image: (id) => {
        asked.push(id);
        return Promise.resolve({ url: pixel, width: 4, height: 3 });
      },
    });
    const img = shown.root.querySelector('img')!;
    expect(img.alt).toBe('Hall 2');
    expect(img.hasAttribute('src')).toBe(false);
    await settle();
    expect(img.src).toBe(pixel);
    expect(img.getAttribute('width')).toBe('50%');
    expect(img.style.aspectRatio).toBe('4 / 3');
    expect(shown.root.querySelector('figcaption')!.textContent).toBe('Hall 2');
    // drawn again it isn't asked for again
    shown.editor.run('insertText', { text: 'x' });
    expect(asked).toEqual(['p1']);
    expect(shown.errors).toEqual([]);
    shown.end();
  });
  it("that isn't there shows its words, the application hears of it, and the text is whole", async () => {
    const shown = show(text('gone'), { image: () => Promise.reject(new Error('gone')) });
    await settle();
    expect(shown.root.querySelector('img')!.alt).toBe('Hall 2');
    expect(shown.errors.map(String)).toEqual(['Error: gone']);
    expect(shown.editor.stored()).toEqual(text('gone'));
    shown.end();
  });
  it('that couldn’t be fetched is asked for again until it comes, also if the application throws at once', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      let asked = 0;
      const shown = show(text('p1'), {
        image: () => {
          if (++asked === 1) throw new Error('at once');
          return asked < 3
            ? Promise.reject(new Error('no network'))
            : Promise.resolve({ url: pixel, width: 4, height: 3 });
        },
      });
      await vi.advanceTimersByTimeAsync(1000);
      expect(asked).toBe(1);
      expect(shown.root.querySelector('img')!.hasAttribute('src')).toBe(false);
      await vi.advanceTimersByTimeAsync(20_000);
      expect(asked).toBe(3);
      expect(shown.root.querySelector('img')!.src).toBe(pixel);
      // said once, not each time
      expect(shown.errors.map(String)).toEqual(['Error: at once']);
      shown.end();
    } finally {
      vi.useRealTimers();
    }
  });
  it('isn’t asked for any more when its editor is gone', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const image = vi.fn(() => Promise.reject(new Error('gone')));
      const shown = show(text('p1'), { image });
      await vi.advanceTimersByTimeAsync(10);
      shown.end();
      await vi.advanceTimersByTimeAsync(600_000);
      expect(image).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
