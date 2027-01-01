// A selection that begins or ends at a picture or an own block. The browser has no place to write there, says nothing and
// loses what is typed, unless the editor gives it one.
import { direct, gboard, letters, press, type, type Action } from './lib/actions.ts';
import type { TextSelection } from './lib/lab.ts';
import { expect, test } from './lib/test.ts';

const range = (a: string, from: number, b: string, to: number): TextSelection => ({
  kind: 'text',
  anchor: { part: a, at: from },
  head: { part: b, at: to },
});
const object = (part: string): TextSelection => ({ kind: 'part', part });
// the notation gives the parts the ids p00001, p00002, …
const [a, b, c] = ['p00001', 'p00002', 'p00003'];
const ends: [name: string, text: string, selection: TextSelection, left: (typed: string) => string][] = [
  ['from a picture into a line', 'img pic1\np xyz', range(a, 0, b, 1), (t) => `p ${t}|yz`],
  ['from a line over a picture', 'p xyz\nimg pic1', range(a, 1, b, 1), (t) => `p x${t}|`],
  ['from a picture to a picture', 'img pic1\np x\nobj All', range(a, 0, c, 1), (t) => `p ${t}|`],
  ['the same, backwards', 'img pic1\np x\nobj All', range(c, 1, a, 0), (t) => `p ${t}|`],
  ['nothing but pictures', 'img pic1\nimg pic2', range(a, 0, b, 1), (t) => `p ${t}|`],
  ['from behind a picture', 'img pic1\np xyz', range(a, 1, b, 1), (t) => `img pic1\np ${t}|yz`],
  ['one picture alone, which stays', 'img pic1', object(a), (t) => `img pic1\np ${t}|`],
  ['a picture between lines, which stays', 'p x\nimg pic1\np y', object(b), (t) => `p x\nimg pic1\np ${t}|\np y`],
];
const ways: [name: string, action: Action][] = [
  ['keys', type('one')],
  ['a word that is composed', { compose: ['o', 'on'], commit: 'one' }],
  ['a phone', gboard(letters('one'), 'done')],
  ['a phone without compositions', direct(letters('one'))],
];

test.describe('a selection that ends at an object', () => {
  for (const [name, text, selection, left] of ends)
    for (const [way, action] of ways)
      test(`${name}: ${way}`, async ({ robot }) => {
        await robot.load(text);
        await robot.do({ select: selection });
        await robot.do(action);
        expect(await robot.written()).toBe(left('one'));
        expect(await robot.wrong()).toEqual([]);
        expect(await robot.thereAndBack()).toEqual([]);
      });

  test('everything goes with Ctrl+A and Backspace, also in a text that begins and ends with a picture', async ({
    robot,
  }) => {
    await robot.load('img pic1\np |x\nimg pic2');
    await robot.do(press('Control+a'));
    await robot.do(press('Backspace'));
    expect(await robot.written()).toBe('p |');
    await robot.do(press('Control+z'));
    expect((await robot.state()).parts).toHaveLength(3);
  });

  test('the mouse selects over a picture without a jump, and Delete takes both', async ({ robot }) => {
    await robot.load('p |one two\nimg pic1 "Hall"\np three');
    await robot.do({ drag: { words: 'two', side: 'start' }, to: { words: 'three', side: 'end' } });
    await robot.do(press('Delete'));
    expect(await robot.written()).toBe('p one␣|');
    expect(await robot.wrong()).toEqual([]);
  });
});

test('while the mouse is held over a picture, the selection stays where the browser has it', async ({ robot }) => {
  const { page } = robot;
  await robot.load('p on|e\nimg pic1 "Hall"\np two');
  // how often somebody else than the browser sets it
  await page.evaluate(() => {
    const { prototype } = Selection;
    const set = Reflect.get(prototype, 'setBaseAndExtent') as (...a: unknown[]) => void;
    document.body.dataset['set'] = '0';
    prototype.setBaseAndExtent = function (...a) {
      document.body.dataset['set'] = String(Number(document.body.dataset['set']) + 1);
      set.apply(this, a);
    };
  });
  const times = () => page.evaluate(() => Number(document.body.dataset['set']));
  const one = (await page.locator('[data-part]').first().boundingBox())!;
  const picture = (await page.locator('[data-part] img').boundingBox())!;
  await page.mouse.move(one.x + 5, one.y + one.height / 2);
  await page.mouse.down();
  await page.mouse.move(picture.x + picture.width - 5, picture.y + picture.height - 5, { steps: 5 });
  await page.waitForTimeout(100);
  const before = await times();
  await page.waitForTimeout(700);
  expect(await times()).toBe(before);
  await page.mouse.up();
  await robot.settled();
  expect(await robot.wrong()).toEqual([]);
});
