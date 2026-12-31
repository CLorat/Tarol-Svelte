// Dragging by a real mouse where the place decides, and what the page shows while something hangs over it.
import { later } from './lib/later.ts';
import type { Robot } from './lib/robot.ts';
import { expect, test } from './lib/test.ts';

const waits = later('engine');
/** Takes a part by its middle and lets it go at another one, at a part of its height. */
async function carry(robot: Robot, from: string, to: string, at: number, x = 0.3): Promise<void> {
  const { page } = robot;
  const a = (await page.locator(from).first().boundingBox())!;
  const b = (await page.locator(to).first().boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 6, a.y + a.height / 2 + 6, { steps: 3 });
  await page.mouse.move(b.x + b.width * x, b.y + b.height * at, { steps: 6 });
  await page.mouse.up();
}
const part = (n: number) => `[data-part="p0000${n}"]`;

test.describe('dragging', () => {
  test.skip(!!waits, waits);

  for (const [name, from, moved, target, at, to] of [
    [
      'a picture to the lower half of a step: into it',
      'img pic1 "Hall"\n# one\n# two',
      1,
      2,
      0.9,
      '# one\nimg1 pic1 "Hall"\n# two',
    ],
    [
      'a picture to the lower half of the last step',
      'img pic1 "Hall"\n# one\n# two',
      1,
      3,
      0.9,
      '# one\n# two\nimg1 pic1 "Hall"',
    ],
    [
      'a picture to the upper half of a paragraph: above it',
      'p one\np two\nimg pic1 "Hall"',
      3,
      1,
      0.1,
      'img pic1 "Hall"\np one\np two',
    ],
    [
      'a picture out of its step, above everything',
      'h1 one\n# two\nimg1 pic1 "Hall"',
      3,
      1,
      0.1,
      'img pic1 "Hall"\nh1 one\n# two',
    ],
    ['a picture onto its own place', 'p one\nimg pic1 "Hall"\np two', 2, 1, 0.9, 'p one\nimg pic1 "Hall"\np two'],
  ] as const)
    test(name, async ({ robot }) => {
      await robot.load(from);
      await robot.page.evaluate(() => document.querySelector('img')!.decode());
      await carry(robot, `${part(moved)} img`, part(target), at);
      expect((await robot.written()).replaceAll(/[>|]|\n\(no selection\)/g, '')).toBe(to);
      expect(await robot.wrong()).toEqual([]);
      expect(await robot.thereAndBack()).toEqual([]);
    });

  test('one undo takes a drag back', async ({ robot }) => {
    await robot.load('p a ^one| b\np two');
    await robot.do({ carry: { words: 'one' }, to: { words: 'two', side: 'end' } });
    await robot.do({ key: 'Control+z' });
    expect((await robot.state()).parts.map((p) => p.runs![0]!.text)).toEqual(['a one b', 'two']);
  });

  test('a marker shows the place while something hangs over the text, and goes with it', async ({ robot }) => {
    await robot.load('p abc|\n# one\nimg1 pic1');
    const marker = () =>
      robot.page.evaluate(() => ({ at: window.lab.marker(), drawn: document.querySelectorAll('[data-drop]').length }));
    expect(await marker()).toEqual({ at: null, drawn: 0 });
    await robot.do({ drop: { text: 'xy' }, at: { part: 'p00001', at: 2 }, over: true });
    const over = await marker();
    expect(over.at).toEqual({ part: 'p00001', at: 2 });
    expect(over.drawn).toBeGreaterThan(0);
    // it leaves the window: nothing says "dragend" to a page that something from outside hung over
    await robot.page.evaluate(() => {
      const text = document.querySelector('[data-testid=text]')!;
      text.dispatchEvent(new DragEvent('dragleave', { bubbles: true, cancelable: true, relatedTarget: null }));
    });
    expect(await marker()).toEqual({ at: null, drawn: 0 });
    expect(await robot.written()).toBe('p abc|\n# one\nimg1 pic1');
    expect(await robot.wrong()).toEqual([]);
  });

  test('Escape gives a drag up: nothing moved, nothing is left on the page', async ({ robot }) => {
    await robot.load('p a ^one| b\np two');
    const { page } = robot;
    const from = await robot.place({ words: 'one' });
    const to = await robot.place({ words: 'two', side: 'end' });
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 8, from.y + 3, { steps: 3 });
    await page.mouse.move(to.x, to.y, { steps: 5 });
    expect(await page.evaluate(() => window.lab.marker())).not.toBeNull();
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await robot.settled();
    expect(await page.evaluate(() => [window.lab.marker(), document.querySelectorAll('[data-drop]').length])).toEqual([
      null,
      0,
    ]);
    expect((await robot.state()).parts.map((p) => p.runs![0]!.text)).toEqual(['a one b', 'two']);
    expect(await robot.wrong()).toEqual([]);
  });

  test('nothing is dropped into the name of a target', async ({ robot }) => {
    await robot.load('p a {role:r1} b|');
    const box = (await robot.page.locator('[data-target]').boundingBox())!;
    for (const x of [0.1, 0.5, 0.9]) {
      await robot.page.evaluate(
        ({ x, y }) => {
          const dataTransfer = new DataTransfer();
          dataTransfer.setData('text/plain', 'x');
          const e = document.elementFromPoint(x, y)!;
          for (const type of ['dragenter', 'dragover', 'drop'])
            e.dispatchEvent(
              new DragEvent(type, { dataTransfer, clientX: x, clientY: y, bubbles: true, cancelable: true }),
            );
        },
        { x: box.x + box.width * x, y: box.y + box.height / 2 },
      );
      expect(await robot.wrong()).toEqual([]);
    }
    const { parts } = await robot.state();
    const runs = parts[0]!.runs!;
    expect(runs.filter((r) => r.target)).toHaveLength(1);
    expect(runs.map((r) => r.text ?? '·').join('')).toMatch(/^a x*·x* b$/);
    expect(
      runs
        .map((r) => r.text ?? '')
        .join('')
        .replaceAll(/[^x]/g, ''),
    ).toBe('xxx');
  });

  test('an item with what is under it, selected as a whole, moves below another step', async ({ robot }) => {
    await robot.load('# ^one\n-- deeper|\n# two\n# three');
    await robot.do({ carry: { words: 'one' }, to: { words: 'three', side: 'end' } });
    const { parts } = await robot.state();
    const words = parts.map((p) => (p.runs ?? []).map((r) => r.text).join(''));
    // where exactly the words of several parts go is told by the marker; here: nothing is lost, nothing is there twice
    expect(
      words
        .join(' ')
        .match(/one|deeper|two|three/g)!
        .toSorted(),
    ).toEqual(['deeper', 'one', 'three', 'two']);
    expect(words.findIndex((w) => w.includes('deeper'))).toBeGreaterThan(words.findIndex((w) => w.includes('two')));
    expect(await robot.wrong()).toEqual([]);
    expect(await robot.thereAndBack()).toEqual([]);
  });
});
