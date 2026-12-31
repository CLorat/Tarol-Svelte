// What becomes of a picture before it is sent, what the page shows meanwhile, and what the system's own clipboard gives.
import type { Page } from '@playwright/test';
import { press, type } from './lib/actions.ts';
import { later } from './lib/later.ts';
import { expect, test } from './lib/test.ts';

const waits = later('engine');
const sent = (page: Page) =>
  page.evaluate(() =>
    window.lab.sent().map(({ name, type, bytes, width, height }) => ({ name, type, bytes, width, height })),
  );

/** Sends one picture made of noise, which no format makes small, or of one colour. */
async function send(page: Page, width: number, height: number, type: string, noise = false): Promise<void> {
  await page.evaluate(
    async ({ width, height, type, noise }) => {
      const canvas = new OffscreenCanvas(width, height);
      const draw = canvas.getContext('2d')!;
      if (noise) {
        const small = new OffscreenCanvas(width, height);
        const pixels = small.getContext('2d')!.createImageData(width, height);
        let a = 1;
        for (let i = 0; i < pixels.data.length; i++) {
          a = (a * 1103515245 + 12345) & 0x7fffffff;
          pixels.data[i] = i % 4 === 3 ? 255 : (a >> 16) & 255;
        }
        draw.putImageData(pixels, 0, 0);
      } else {
        draw.fillStyle = '#48a';
        draw.fillRect(0, 0, width, height);
      }
      window.lab.send([new File([await canvas.convertToBlob({ type, quality: 0.95 })], 'one', { type })]);
    },
    { width, height, type, noise },
  );
}

test.describe('pictures', () => {
  test.skip(!!waits, waits);

  for (const [name, w, h, type, noise, width, height, as] of [
    ['a small drawing stays as large as it is, and PNG', 300, 200, 'image/png', false, 300, 200, /png/],
    ['a wide photo is made smaller', 4000, 1000, 'image/jpeg', false, 2000, 500, /jpeg/],
    ['a tall one, too', 1000, 4000, 'image/jpeg', false, 500, 2000, /jpeg/],
    ['a large PNG of a photo becomes a JPEG', 1600, 1200, 'image/png', true, 1600, 1200, /jpeg/],
    ['WebP stays WebP', 300, 200, 'image/webp', false, 300, 200, /webp/],
  ] as const)
    test(name, async ({ robot }) => {
      await robot.load('p a|');
      await send(robot.page, w, h, type, noise);
      await robot.do({ arrive: true });
      const [one] = await sent(robot.page);
      expect(one).toMatchObject({ width, height });
      expect(one!.type).toMatch(as);
      expect(one!.bytes).toBeLessThanOrEqual(2_000_000);
      expect(one!.bytes).toBeGreaterThan(50);
      expect(await robot.written()).toBe('p a|\nimg up1');
    });

  test('a photo stands upright and doesn’t say where it was taken', async ({ robot }) => {
    await robot.load('p a|');
    const had = await robot.page.evaluate(async () => {
      const canvas = new OffscreenCanvas(400, 200);
      canvas.getContext('2d')!.fillRect(0, 0, 200, 200);
      const jpeg = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg' })).arrayBuffer());
      // what a phone writes into a photo: that it has to be turned, and a word that nobody else may read
      const letters = (s: string) => Array.from(new TextEncoder().encode(s));
      const words = letters('taken at the secret place\0');
      const two = (n: number) => [n & 255, n >> 8];
      const four = (n: number) => [...two(n & 65535), ...two(n >>> 16)];
      const tiff = [
        ...[0x49, 0x49, 42, 0, 8, 0, 0, 0, 2, 0],
        ...[...two(0x010e), ...two(2), ...four(words.length), ...four(38)],
        ...[...two(0x0112), ...two(3), ...four(1), ...four(6)],
        ...four(0),
        ...words,
      ];
      const body = letters('Exif\0\0').concat(tiff);
      const app1 = [0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
      const file = new File([jpeg.slice(0, 2), new Uint8Array(app1), jpeg.slice(2)], 'photo.jpg', {
        type: 'image/jpeg',
      });
      const { width, height } = await createImageBitmap(file);
      window.lab.send([file]);
      return { width, height, secret: (await file.text()).includes('secret') };
    });
    // the browser itself turns it: else this test proves nothing
    expect(had).toEqual({ width: 200, height: 400, secret: true });
    await robot.do({ arrive: true });
    const now = await robot.page.evaluate(async () => {
      const [one] = window.lab.sent();
      const text = await one!.file.text();
      return { width: one!.width, height: one!.height, secret: text.includes('secret'), exif: text.includes('Exif') };
    });
    expect(now).toEqual({ width: 200, height: 400, secret: false, exif: false });
  });

  for (const [name, type, words] of [
    ['a drawing of lines (SVG)', 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'],
    ['a picture that the browser can’t read', 'image/heic', 'ftypheic'],
    ['a broken one', 'image/png', 'not a picture'],
    ['no picture at all', 'application/pdf', '%PDF-1.7'],
  ] as const)
    test(`${name} is never sent, and says why`, async ({ robot }) => {
      await robot.load('p a|');
      await robot.page.evaluate(
        ({ type, words }) => {
          window.lab.send([new File([words], 'one', { type })]);
        },
        { type, words },
      );
      await robot.do({ arrive: true });
      expect(await sent(robot.page)).toEqual([]);
      expect(await robot.left()).toEqual(['one failed File.TypeNotAllowed']);
      expect(await robot.written()).toBe('p a|');
      expect(await robot.wrong()).toEqual([]);
    });

  test('a picture on its way has its final size at once: nothing below it jumps', async ({ robot }) => {
    await robot.load('p a|\np below');
    await robot.do({ takes: 600 });
    await robot.do({ send: [{ width: 300, height: 200, name: 'one.png' }] });
    const below = () => robot.page.evaluate(() => window.lab.box({ part: 'p00002' })!.y);
    await robot.page.waitForTimeout(250);
    const during = await below();
    const box = await robot.page.locator('[data-upload]').boundingBox();
    expect(box!.height).toBeGreaterThan(100);
    await robot.do({ arrive: true });
    await robot.page.waitForTimeout(100);
    expect(Math.abs((await below()) - during)).toBeLessThanOrEqual(2);
  });

  test('how far a picture is, and two at once', async ({ robot }) => {
    await robot.load('p a|');
    await robot.do({ takes: 600 });
    await robot.do({ send: ['one', 'two', 'three', 'four'].map((name) => ({ name })) });
    const seen: string[] = [];
    const progress: number[] = [];
    for (;;) {
      const all = await robot.page.evaluate(() => window.lab.uploads());
      if (!all.length) break;
      const sending = all.filter((u) => u.state === 'sending');
      seen.push(String(sending.length));
      expect(all.filter((u) => u.state === 'shrinking').length).toBeLessThanOrEqual(1);
      const one = all.find((u) => u.name === 'one');
      if (one?.progress !== undefined) progress.push(one.progress);
      await robot.page.waitForTimeout(30);
    }
    expect(Math.max(...seen.map(Number))).toBe(2);
    expect(progress).toEqual(progress.toSorted((a, b) => a - b));
    expect(progress.at(-1)).toBeGreaterThanOrEqual(0.5);
    const { parts } = await robot.state();
    const names = new Map((await robot.page.evaluate(() => window.lab.sent())).map((s) => [s.id, s.name]));
    expect(parts.filter((p) => p.image).map((p) => names.get(p.image!))).toEqual(['one', 'two', 'three', 'four']);
  });

  test('a picture whose text was closed comes nowhere', async ({ robot }) => {
    await robot.load('p a|');
    await robot.do({ takes: 200 });
    await robot.do({ send: [{ name: 'one.png' }] });
    await robot.load('p another|');
    await robot.page.waitForTimeout(500);
    expect(await robot.written()).toBe('p another|');
    expect(await sent(robot.page)).toEqual([]);
    expect(await robot.wrong()).toEqual([]);
  });

  test('a redo doesn’t send again', async ({ robot }) => {
    await robot.load('p a|');
    await robot.do({ send: [{ name: 'one.png' }] });
    await robot.do({ arrive: true });
    for (let i = 0; i < 3; i++) {
      await robot.do(press('Control+z'));
      await robot.do(press('Control+Shift+Z'));
    }
    expect(await sent(robot.page)).toHaveLength(1);
    expect((await robot.state()).parts.map((p) => p.image)).toEqual([undefined, 'up1']);
  });

  test('a picture from the system’s clipboard, by Ctrl+V', async ({ robot }) => {
    await robot.load('# one|\n# two');
    await robot.page.evaluate(async () => {
      const file = await window.lab.picture(120, 80);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]);
    });
    await robot.do(press('Control+v'));
    await robot.do({ arrive: true });
    expect(await robot.written()).toBe('# one|\nimg1 up1\n# two');
    expect(await sent(robot.page)).toMatchObject([{ width: 120, height: 80 }]);
    expect(await robot.wrong()).toEqual([]);
  });

  test('saving isn’t held up by a picture that failed, and its place holds through a save', async ({ robot }) => {
    await robot.load('p a|\np b');
    await robot.do({ takes: 0, fails: true });
    await robot.do({ send: [{ name: 'one.png' }] });
    await robot.do({ arrive: true });
    await robot.do({ saved: true });
    await robot.do(type('x'));
    await robot.do({ takes: 0 });
    await robot.do({ retry: 0 });
    await robot.do({ arrive: true });
    expect(await robot.written()).toBe('p ax|\nimg up1\np b');
    expect(await robot.wrong()).toEqual([]);
  });

  test('who takes a picture out is told, also when it is on its way', async ({ robot }) => {
    await robot.load('p a|\nimg pic1');
    const told = () => robot.page.evaluate(() => window.lab.told());
    await told();
    await robot.do({ select: { kind: 'part', part: 'p00002' } });
    await robot.do(press('Delete'));
    expect(await told()).toEqual(['selected image', 'removed image']);
  });
});
