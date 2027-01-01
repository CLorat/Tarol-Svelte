import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EditorOptions } from '../../src/lib/editor.js';
import { limits } from '../../src/lib/form/check.js';
import type { Part } from '../../src/lib/form/types.js';
import type { Picture, Sending, Upload } from '../../src/lib/pictures.js';
import { sizeOf, toolsOf } from '../../src/lib/pictures/shrink.js';
import { counted } from '../../src/lib/view/view.js';
import { click, keys, settled, spot } from './hand.js';
import { show, type Shown } from './page.js';

let shown: Shown | undefined;
afterEach(() => shown?.end());

const p = (id: string, text = ''): Part => ({ id, kind: 'paragraph', runs: text ? [{ text }] : [] });
const image = (id: string, more: Partial<Part> = {}): Part => ({ id, kind: 'image', image: 'pic1', ...more });
/** A picture: of one colour, or of noise, which no format makes small. */
async function picture(
  width: number,
  height: number,
  { type = 'image/png', name = 'one', noise = false, clear = false } = {},
): Promise<File> {
  const canvas = new OffscreenCanvas(width, height);
  const draw = canvas.getContext('2d')!;
  if (noise) {
    const pixels = draw.createImageData(width, height);
    const { data } = pixels;
    for (let i = 0; i < data.length; i += 65536) crypto.getRandomValues(data.subarray(i, i + 65536));
    if (!clear) for (let i = 3; i < data.length; i += 4) data[i] = 255;
    draw.putImageData(pixels, 0, 0);
  } else {
    draw.fillStyle = '#4080c0';
    draw.fillRect(0, 0, width, height);
  }
  if (clear) draw.clearRect(0, 0, width / 2, height / 2);
  return new File([await canvas.convertToBlob({ type, quality: 0.95 })], name, { type });
}

interface Sent {
  readonly file: Blob;
  readonly how: Sending;
  readonly done: (id: string) => Promise<void>;
  readonly failed: (e: Error) => Promise<void>;
}
interface Played extends Shown {
  readonly sent: Sent[];
  /** Waits until so many are being sent. */
  readonly sending: (n: number) => Promise<void>;
  readonly boxes: () => HTMLElement[];
}
function open(parts: readonly Part[], o: Partial<EditorOptions> = {}): Played {
  const sent: Sent[] = [];
  shown = show(
    { v: 1, parts },
    {
      upload: (file, how) =>
        new Promise((done, failed) => {
          const after = async (what: () => void): Promise<void> => {
            what();
            await settled();
          };
          sent.push({
            file,
            how,
            done: (id) =>
              after(() => {
                done(id);
              }),
            failed: (e) =>
              after(() => {
                failed(e);
              }),
          });
        }),
      ...o,
    },
  );
  const { root } = shown;
  shown.editor.focus();
  return {
    ...shown,
    sent,
    sending: async (n) => {
      await expect.poll(() => sent.length).toBe(n);
    },
    boxes: () => Array.from(root.querySelectorAll<HTMLElement>('[data-upload]')),
  };
}
const order = (root: Element): string[] =>
  Array.from(root.querySelectorAll<HTMLElement>('[data-part],[data-upload]'), (e) => e.dataset['part'] ?? '*');

describe('a picture on its way', () => {
  it('stands in the page as large as it will be, not in the text, and nothing jumps when it comes', async () => {
    const { editor, sent, sending, boxes, part, root } = open([p('aaaaaa', 'a'), p('bbbbbb', 'b')]);
    editor.run('select', { kind: 'text', anchor: { part: 'aaaaaa', at: 1 }, head: { part: 'aaaaaa', at: 1 } });
    const [upload] = editor.upload([await picture(300, 200)]);
    expect(editor.busy).toBe(true);
    await sending(1);
    const [box] = boxes();
    expect(box?.dataset['upload']).toBe(upload?.id);
    expect(order(root)).toEqual(['aaaaaa', '*', 'bbbbbb']);
    expect(editor.parts()).toHaveLength(2);
    const { width, height } = box!.getBoundingClientRect();
    expect([width, height].map(Math.round)).toEqual([300, 200]);
    const { top } = part('bbbbbb').getBoundingClientRect();
    await sent[0]!.done('new1');
    expect(order(root)).toEqual(['aaaaaa', editor.parts()[1]?.id, 'bbbbbb']);
    expect(editor.parts()[1]).toMatchObject({ kind: 'image', image: 'new1' });
    expect(Math.abs(part('bbbbbb').getBoundingClientRect().top - top)).toBeLessThan(1);
    // before the application has shown it, it is what somebody chose
    expect(root.querySelector('img')?.src).toMatch(/^blob:/);
    expect(editor.busy).toBe(false);
  });
  it('is smaller than the page, with a level as deep as its item, and half as wide if it takes the place of such a one', async () => {
    const { editor, sending, boxes, part, root } = open([
      { id: 'aaaaaa', kind: 'bullet', level: 1, runs: [{ text: 'a' }] },
      image('iiiiii', { width: 50 }),
    ]);
    root.style.inlineSize = '20rem';
    editor.upload([await picture(4000, 1000)], { at: { part: 'aaaaaa', at: 1 } });
    editor.upload([await picture(400, 400)], { replace: 'iiiiii' });
    await sending(2);
    const [a, b] = boxes().map((x) => x.getBoundingClientRect());
    expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
    expect(a!.width / a!.height).toBeCloseTo(4, 1);
    expect(a!.left).toBeGreaterThan(root.getBoundingClientRect().left + 10);
    expect(Math.round(b!.width / b!.height)).toBe(1);
    expect(b!.width).toBeCloseTo(root.getBoundingClientRect().width / 2, -1);
    expect(getComputedStyle(part('iiiiii')).display, 'the old one is away meanwhile').toBe('none');
  });
  it('has the height of the picture from the start, also where the application draws it', async () => {
    const drawUpload = (): { update: () => void; destroy: () => void } => ({
      update: () => undefined,
      destroy: () => undefined,
    });
    const { editor, sending, boxes } = open([p('aaaaaa', 'a')], { drawUpload });
    editor.upload([await picture(400, 200)]);
    await sending(1);
    const box = boxes()[0]!.getBoundingClientRect();
    expect(box.width / box.height).toBeCloseTo(2, 1);
  });
  it('is nothing that a press selects, and a caret in it stands beside it', async () => {
    const { editor, sending, boxes, part } = open([p('aaaaaa', 'one'), p('bbbbbb', 'two')]);
    editor.upload([await picture(300, 200)], { at: { part: 'aaaaaa', at: 3 } });
    await sending(1);
    const caret = { kind: 'text', anchor: { part: 'bbbbbb', at: 1 }, head: { part: 'bbbbbb', at: 1 } } as const;
    editor.run('select', caret);
    const [box] = boxes();
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    box!.dispatchEvent(down);
    expect(down.defaultPrevented, 'the browser would take the caret away').toBe(true);
    await click(spot(box!));
    expect(editor.selection()).toEqual(caret);
    // what begins in it, as a search of the browser may select it, begins beside it
    document.getSelection()!.setBaseAndExtent(box!, 0, part('bbbbbb').firstChild!, 2);
    await settled();
    expect(editor.selection()).toEqual({
      kind: 'text',
      anchor: { part: 'aaaaaa', at: 1 },
      head: { part: 'bbbbbb', at: 2 },
    });
  });
  it('that fails says why; the old picture is there again', async () => {
    const { editor, sending, sent, boxes, part } = open([p('aaaaaa', 'a'), image('iiiiii')]);
    editor.upload([await picture(40, 40)], { replace: 'iiiiii' });
    await sending(1);
    await sent[0]!.failed(Object.assign(new Error(), { code: 'File.TooLarge' }));
    expect(boxes()[0]?.textContent).toBe('File.TooLarge');
    expect(getComputedStyle(part('iiiiii')).display).not.toBe('none');
    expect(editor.busy).toBe(false);
    editor.uploads[0]?.cancel();
    expect(boxes()).toEqual([]);
  });
  it('can be drawn by the application, which hears of every change', async () => {
    const heard: string[] = [];
    const focus = vi.fn();
    const onUploads = vi.fn();
    const { editor, sent, sending, boxes, root } = open([p('aaaaaa', 'a')], {
      onUploads,
      drawUpload: (host, upload) => {
        const say = ({ state, progress = 0 }: Upload): void => {
          heard.push(`${state} ${String(progress)}`);
        };
        say(upload);
        const button = document.createElement('button');
        button.textContent = 'Cancel';
        button.onclick = () => {
          upload.cancel();
        };
        host.append(button);
        return {
          update: say,
          destroy: () => void heard.push('gone'),
          focus: () => {
            focus();
            button.focus();
          },
        };
      },
    });
    editor.upload([await picture(40, 40)]);
    await sending(1);
    sent[0]!.how.progress(0.5);
    expect(heard).toEqual(['waiting 0', 'waiting 0', 'shrinking 0', 'waiting 0', 'sending 0', 'sending 0.5']);
    expect(onUploads.mock.calls.length).toBeGreaterThanOrEqual(heard.length);
    const [box] = boxes();
    const button = box!.querySelector('button')!;
    await keys('{F2}');
    expect(document.activeElement).toBe(button);
    await keys('{Escape}');
    expect(document.activeElement).toBe(root);
    // beside the button there is nothing to select
    const was = editor.selection();
    await click(spot(box!, 0.9, 0.9));
    expect(editor.selection()).toEqual(was);
    await click(spot(button));
    expect(heard.at(-1)).toBe('gone');
    expect(sent[0]!.how.signal.aborted).toBe(true);
    expect(editor.uploads).toEqual([]);
  });
  it('drawn by an application that fails, is drawn by the engine, and the text goes on', async () => {
    const { editor, sending, boxes, errors, sent, root } = open([p('aaaaaa', 'a')], {
      drawUpload: () => {
        throw new Error('no');
      },
    });
    editor.upload([await picture(40, 40)]);
    await sending(1);
    expect(errors).toHaveLength(1);
    expect(boxes()[0]?.querySelector('progress')).not.toBeNull();
    await sent[0]!.done('new1');
    expect(order(root)).toHaveLength(2);
  });
  it('goes on without a page, and is drawn again in the next one', async () => {
    const destroy = vi.fn();
    const { editor, sending, sent, root } = open([p('aaaaaa', 'a')], {
      drawUpload: () => ({ update: () => undefined, destroy }),
    });
    editor.upload([await picture(40, 40)], { at: { part: 'aaaaaa', at: 1 } });
    await sending(1);
    const host = document.createElement('div');
    document.body.append(host);
    const unmount = editor.mount(host);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(root.isConnected).toBe(false);
    expect(order(host)).toEqual(['aaaaaa', '*']);
    unmount();
    expect(destroy).toHaveBeenCalledTimes(2);
    await sent[0]!.done('new1');
    expect(editor.parts().map((x) => x.image)).toEqual([undefined, 'new1']);
    host.remove();
  });
  it('waits while a word is composed, and comes behind it', async () => {
    const { editor, sent, sending, root } = open([p('aaaaaa', 'a')]);
    editor.run('select', { kind: 'text', anchor: { part: 'aaaaaa', at: 1 }, head: { part: 'aaaaaa', at: 1 } });
    editor.upload([await picture(40, 40)]);
    await sending(1);
    root.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    const line = root.querySelector('p')!;
    const words = line.firstChild!;
    await sent[0]!.done('new1');
    expect(editor.parts()).toHaveLength(1);
    expect(root.querySelector('p')!.firstChild).toBe(words);
    root.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    expect(editor.parts()).toHaveLength(2);
  });
  it('is written around: a letter in the line above it draws one line, and the box stays the same element', async () => {
    const { editor, sending, boxes } = open([p('aaaaaa', 'a'), p('bbbbbb', 'b')]);
    editor.upload([await picture(40, 40)], { at: { part: 'aaaaaa', at: 1 } });
    await sending(1);
    const [box] = boxes();
    counted();
    await keys('x{Enter}y');
    expect(counted().lines).toBeLessThanOrEqual(4);
    expect(boxes()).toEqual([box]);
    // its place is below the first line, and the page shows it there whatever comes and goes
    const beside = (): string | null | undefined => box?.previousElementSibling?.textContent.replaceAll('\ufeff', '');
    expect(beside()).toBe('ya');
    editor.run('move', { by: 1 });
    expect(editor.parts().map((x) => x.runs?.[0]?.text)).toEqual(['x', 'b', 'ya']);
    expect(beside()).toBe('ya');
  });
  it('goes with its text: another one is loaded, or the editor is closed', async () => {
    const { editor, sending, sent, boxes } = open([p('aaaaaa', 'a')]);
    editor.upload([await picture(40, 40)]);
    await sending(1);
    editor.load({ v: 1, parts: [p('bbbbbb', 'b')] });
    expect(boxes()).toEqual([]);
    expect(sent[0]!.how.signal.aborted).toBe(true);
    editor.upload([await picture(40, 40)]);
    await sending(2);
    editor.destroy();
    expect(sent[1]!.how.signal.aborted).toBe(true);
  });
});

describe('pasted pictures', () => {
  const paste = async (root: Element, files: readonly File[], data: Record<string, string> = {}): Promise<void> => {
    const clipboardData = new DataTransfer();
    for (const [type, words] of Object.entries(data)) clipboardData.setData(type, words);
    for (const f of files) clipboardData.items.add(f);
    root.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    await settled();
  };
  const own = 'application/x-tarol-richtext+json';
  it('take the place of selected words', async () => {
    const { root, editor, sending, sent } = open([p('aaaaaa', 'abc')]);
    editor.run('select', { kind: 'text', anchor: { part: 'aaaaaa', at: 1 }, head: { part: 'aaaaaa', at: 2 } });
    await paste(root, [await picture(40, 40), await picture(50, 50, { name: 'two' })]);
    await sending(2);
    await sent[1]!.done('two');
    await sent[0]!.done('one');
    expect(editor.parts().map((x) => x.image ?? x.runs?.[0]?.text)).toEqual(['ac', 'one', 'two']);
  });
  it('of another store are read there, and come where they stood among the words', async () => {
    const pictureOf = vi.fn((id: string) => picture(id === 'far1' ? 30 : 60, 30));
    const { root, editor, sending, sent } = open([p('aaaaaa', 'ab')], { pictureOf });
    editor.run('select', { kind: 'text', anchor: { part: 'aaaaaa', at: 1 }, head: { part: 'aaaaaa', at: 1 } });
    const parts = [
      p('xxxxxx', 'one'),
      image('yyyyyy', { image: 'far1', alt: 'Hall', width: 50 }),
      p('zzzzzz', 'two'),
      image('wwwwww', { image: 'far2' }),
    ];
    await paste(root, [], { [own]: JSON.stringify({ v: 1, scope: 'elsewhere', open: [true, false], parts }) });
    expect(pictureOf.mock.calls).toEqual([
      ['far1', 'elsewhere'],
      ['far2', 'elsewhere'],
    ]);
    expect(editor.parts().map((x) => x.runs?.[0]?.text)).toEqual(['aone', 'two', 'b']);
    await sending(2);
    await sent[1]!.done('here2');
    await sent[0]!.done('here1');
    expect(editor.parts().map((x) => x.image ?? x.runs?.[0]?.text)).toEqual(['aone', 'here1', 'two', 'here2', 'b']);
    expect(editor.parts()[1]).toMatchObject({ alt: 'Hall', width: 50 });
    expect(editor.parts()[3]).not.toHaveProperty('alt');
  });
  it('a piece of ours without anything in it leaves the words beside it', async () => {
    const { root, editor } = open([p('aaaaaa', '')]);
    await paste(root, [], { [own]: JSON.stringify({ v: 1, open: [true, true], parts: [] }), 'text/plain': 'words' });
    expect(editor.parts()[0]?.runs).toEqual([{ text: 'words' }]);
  });
  it('that are too many are said', async () => {
    const onLost = vi.fn();
    const many = Array.from({ length: limits.images - 1 }, (_, i) => image(`iiii${String(i).padStart(2, '0')}`));
    const { root, editor } = open([p('aaaaaa', 'a'), ...many], { onLost });
    await paste(root, [await picture(9, 9), await picture(9, 9), await picture(9, 9)]);
    expect(editor.uploads).toHaveLength(1);
    expect(onLost).toHaveBeenCalledTimes(1);
    expect(onLost.mock.calls[0]?.[0]).toMatchObject({ pictures: 2 });
  });
});

describe('pictures that come with the words of another program', () => {
  const samples = import.meta.glob<string>('../corpus/clipboard/*.{html,rtf,json}', {
    query: '?raw',
    import: 'default',
    eager: true,
  });
  const sample = (name: string): string => samples[`../corpus/clipboard/${name}`] ?? '';
  const put = (root: Element, data: Record<string, string>, files: readonly File[] = []): void => {
    const clipboardData = new DataTransfer();
    for (const [type, words] of Object.entries(data)) if (words) clipboardData.setData(type, words);
    for (const f of files) clipboardData.items.add(f);
    root.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  };
  /** What stands in the page: a line, or a picture on its way, and whether it didn't come along. */
  const seen = (editor: Shown['editor'], root: Element): string[] =>
    Array.from(root.querySelectorAll<HTMLElement>('[data-part],[data-upload]'), (e) => {
      const upload = editor.uploads.find((u) => u.id === e.dataset['upload']);
      return upload ? (upload.code === 'File.Missing' ? 'missing' : 'picture') : 'part';
    });
  const names = Object.keys(samples)
    .filter((path) => path.endsWith('.json'))
    .map((path) => path.replace(/^.*\/|\.json$/g, ''))
    .filter((name) => /"img\d? ~/.test(sample(`${name}.json`)));
  it('there are samples of them', () => {
    expect(names).toContain('word-pictures');
    expect(names.length).toBeGreaterThan(5);
  });
  it.each(names)('%s: each stands where it stood, and the page marks where one is missing', async (name) => {
    const { editor, root, errors } = open([p('aaaaaa')]);
    put(root, { 'text/html': sample(`${name}.html`), 'text/rtf': sample(`${name}.rtf`) });
    await settled();
    const { parts } = JSON.parse(sample(`${name}.json`)) as { parts: string[] };
    // the rows of a table stand below it
    const lines = parts.filter((line) => !/^\s/.test(line));
    const wanted = lines.map((line) =>
      /^img\d? ~\d/.test(line) ? 'picture' : /^img\d? ~/.test(line) ? 'missing' : 'part',
    );
    expect(seen(editor, root)).toEqual(wanted);
    expect(editor.errors()).toEqual([]);
    expect(errors).toEqual([]);
  });
  it('come into the text in their order, whichever is stored first', async () => {
    const data = async (width: number): Promise<string> =>
      `data:image/png;base64,${btoa(String.fromCharCode(...new Uint8Array(await (await picture(width, 30)).arrayBuffer())))}`;
    const html = `<ol><li>one<br><img src="${await data(30)}" alt="First"></li><li>two<br><img src="${await data(60)}"></li></ol><p>three</p>`;
    for (const turn of [0, 1]) {
      const { editor, root, sending, sent, end } = open([p('aaaaaa')]);
      put(root, { 'text/html': html });
      await sending(2);
      for (const i of turn ? [1, 0] : [0, 1]) await sent[i]!.done(`pic-${String(i)}`);
      expect(editor.parts().map((x) => x.image ?? x.runs?.[0]?.text)).toEqual([
        'one',
        'pic-0',
        'two',
        'pic-1',
        'three',
      ]);
      expect(editor.parts()[1]?.alt).toBe('First');
      expect(editor.errors()).toEqual([]);
      end();
    }
  });
  it('a file for a missing one comes into its place', async () => {
    const { editor, root, sending, sent } = open([p('aaaaaa')]);
    put(root, { 'text/html': '<p>one</p><p><img src="file:///C:/a.png" alt="Gate"></p><p>two</p>' });
    await settled();
    const [missing] = editor.uploads;
    expect(missing).toMatchObject({ state: 'failed', code: 'File.Missing', name: 'Gate' });
    editor.upload([await picture(40, 40)], { replace: missing?.id ?? '' });
    await sending(1);
    await sent[0]!.done('gate');
    expect(editor.parts().map((x) => x.image ?? x.runs?.[0]?.text)).toEqual(['one', 'gate', 'two']);
    expect(editor.parts()[1]?.alt).toBe('Gate');
  });
  it('one below something that the field doesn’t allow comes below what stands above that', async () => {
    const own = 'application/x-tarol-richtext+json';
    const { editor, root, sending, sent } = open([p('aaaaaa', 'ab')], {
      rules: { images: true },
      pictureOf: () => picture(30, 30),
    });
    editor.run('select', { kind: 'text', anchor: { part: 'aaaaaa', at: 1 }, head: { part: 'aaaaaa', at: 1 } });
    const parts = [
      p('xxxxxx', 'one'),
      { id: 'cccccc', kind: 'demo.check', data: { items: [] }, alt: 'List' },
      image('yyyyyy', { image: 'far1' }),
      p('zzzzzz', 'two'),
    ];
    put(root, { [own]: JSON.stringify({ v: 1, scope: 'elsewhere', open: [true, true], parts }) });
    await settled();
    expect(editor.uploads).toHaveLength(1);
    await sending(1);
    await sent[0]!.done('here');
    const all = editor.parts().map((x) => x.image ?? x.runs?.map((r) => r.text).join(''));
    expect(all.indexOf('here')).toBeGreaterThan(all.indexOf('aone'));
    expect(all.indexOf('here')).toBeLessThan(all.indexOf('twob'));
  });
  it('a piece that says it is ours can’t ask for a file of the clipboard', async () => {
    const own = 'application/x-tarol-richtext+json';
    const { editor, root } = open([p('aaaaaa', 'a')]);
    put(root, { [own]: JSON.stringify({ v: 1, open: [false, false], parts: [image('yyyyyy', { image: '~0' })] }) }, [
      await picture(9, 9),
    ]);
    await settled();
    expect(editor.parts().every((x) => x.kind !== 'image')).toBe(true);
    expect(editor.errors()).toEqual([]);
  });
});

describe('what a picture is before it is sent', () => {
  const tools = toolsOf(() => document);
  const made = async (file: File, by = tools): Promise<{ type: string; bytes: number; bitmap: ImageBitmap }> => {
    const seen: Picture = await by.look(file);
    const blob = await by.shrink(file, seen);
    by.forget(seen);
    const bitmap = await createImageBitmap(blob);
    expect([bitmap.width, bitmap.height]).toEqual([seen.width, seen.height]);
    return { type: blob.type, bytes: blob.size, bitmap };
  };
  const colour = (bitmap: ImageBitmap, x: number, y: number): number[] => {
    const draw = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
    draw.drawImage(bitmap, 0, 0);
    return Array.from(draw.getImageData(x, y, 1, 1).data);
  };
  it('has at most so many pixels, in its shape', () => {
    expect(sizeOf({ width: 4000, height: 1000 }, 2000)).toEqual([2000, 500]);
    expect(sizeOf({ width: 1000, height: 4000 }, 2000)).toEqual([500, 2000]);
    expect(sizeOf({ width: 300, height: 200 }, 2000)).toEqual([300, 200]);
    expect(sizeOf({ width: 9000, height: 1 }, 2000)).toEqual([2000, 1]);
  });
  it('a drawing stays PNG, and one can see through it', async () => {
    const { type, bitmap } = await made(await picture(300, 200, { clear: true }));
    expect(type).toBe('image/png');
    expect(colour(bitmap, 10, 10)[3]).toBe(0);
    expect(colour(bitmap, 299, 199)).toEqual([64, 128, 192, 255]);
  });
  it('a photo as PNG becomes JPEG, on white', async () => {
    const { type, bytes, bitmap } = await made(await picture(1600, 1200, { noise: true, clear: true }));
    expect(type).toBe('image/jpeg');
    expect(bytes).toBeLessThanOrEqual(2_000_000);
    expect(Math.min(...colour(bitmap, 100, 100))).toBeGreaterThan(240);
  });
  it('one that no size makes small enough says so, and doesn’t go on for ever', { timeout: 60_000 }, async () => {
    const none = toolsOf(
      () => document,
      () => ({ side: 50, bytes: 10 }),
    );
    const file = await picture(50, 20);
    await expect(none.shrink(file, await none.look(file))).rejects.toMatchObject({ code: 'File.TooLarge' });
  });
  // noise is the slowest picture to write, and a busy machine writes it many times
  it('WebP and JPEG stay what they are, as large as an application wants', { timeout: 60_000 }, async () => {
    const small = toolsOf(
      () => document,
      () => ({ side: 100, bytes: 9000 }),
    );
    for (const type of ['image/webp', 'image/jpeg']) {
      const file = await picture(400, 200, { type, noise: true });
      const seen = await small.look(file);
      expect([seen.width, seen.height]).toEqual([100, 50]);
      const blob = await small.shrink(file, seen);
      expect(blob.type).toBe(type);
      expect(blob.size).toBeLessThanOrEqual(9000);
    }
    // not even at the lowest quality small enough: then it gets fewer pixels
    const tiny = toolsOf(
      () => document,
      () => ({ side: 400, bytes: 4000 }),
    );
    const file = await picture(400, 200, { type: 'image/jpeg', noise: true });
    const blob = await tiny.shrink(file, await tiny.look(file));
    expect(blob.size).toBeLessThanOrEqual(4000);
    const { width, height } = await createImageBitmap(blob);
    expect(width).toBeLessThan(400);
    expect(width / height).toBeCloseTo(2, 0);
  });
  it('nothing that is no picture, or a program', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>';
    for (const [words, type] of [
      [svg, 'image/svg+xml'],
      ['no', 'image/png'],
      ['', 'image/jpeg'],
      ['ftypheic', 'image/heic'],
    ] as const)
      await expect(tools.look(new File([words], 'x', { type })), type).rejects.toThrow();
  });
  it('a photo of a phone never holds up the page for long', async () => {
    const file = await picture(4000, 3000, { type: 'image/jpeg', noise: true });
    const seen = await tools.look(file);
    // other work on this machine holds it up, too: the best of a few counts
    const longest: number[] = [];
    while (longest.length < 10 && Math.min(...longest) >= 200) {
      let most = 0;
      let last = performance.now();
      let on = true;
      const watch = (): void => {
        const now = performance.now();
        most = Math.max(most, now - last);
        last = now;
        if (on) setTimeout(watch, 0);
      };
      watch();
      const blob = await tools.shrink(file, seen);
      on = false;
      expect(blob.size).toBeLessThanOrEqual(2_000_000);
      longest.push(most);
    }
    expect(Math.min(...longest)).toBeLessThan(200);
  });
});
