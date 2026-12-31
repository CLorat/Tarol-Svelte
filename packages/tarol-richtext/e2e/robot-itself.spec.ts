// The robot's own eyes: the interface or the page is broken on purpose, and it has to notice. A check that was never seen to fail proves nothing.
import { type } from './lib/actions.ts';
import type { Part } from './lib/lab.ts';
import { engine } from './lib/robot.ts';
import { expect, test } from './lib/test.ts';

const text = 'h1 Title\n# one\n-- t*w*o\ntab a ¦ b\np three {role:r1}|';
/** Changes what parts() says, and stored() with it. */
const parts = (change: (p: Part[]) => void) => ({ change });
const breaks: [name: string, what: { change: (p: Part[]) => void } | (() => void), seen: RegExp][] = [
  ['another text', parts((p) => (p[0]!.runs![0]!.text = 'Titel')), /page: p00001 shows/],
  ['another look', parts((p) => (p[1]!.runs![0]!.bold = true)), /page: p00002 shows/],
  ['another target', parts((p) => (p[4]!.runs![1]!.id = 'r2')), /page: p00005 shows/],
  [
    'another cell',
    parts((p) => (p[3]!.rows![0]!.cells[1]!.lines[0]!.runs[0]!.text = 'x')),
    /page: the table p00004 shows/,
  ],
  ['a heading of another level', parts((p) => (p[0]!.level = 2)), /page: p00001, heading 2, is a H2/],
  ['another kind', parts((p) => (p[4]!.kind = 'heading')), /page: p00005, heading .*, is a P/],
  ['another list', parts((p) => (p[2]!.kind = 'number')), /page: p00003, number, stands in a UL/],
  ['another paragraph style', parts((p) => (p[4]!.style = 'note')), /page: p00005 has the style undefined, not note/],
  ['another level', parts((p) => (p[2]!.level = 1)), /page: p00003 stands 2 lists deep, not 1/],
  ['another number', parts((p) => (p[1]!.start = 4)), /page: p00002 has the number 1, not 4/],
  ['another order', parts((p) => p.push(p.shift()!)), /page: the parts are/],
  [
    'a part that is not on the page',
    parts((p) => p.push({ id: 'p00009', kind: 'paragraph', runs: [{ text: 'x' }] })),
    /page: the parts are/,
  ],
  ['a character that nobody sees', parts((p) => (p[4]!.runs![0]!.text = 'three\u200b ')), /check: .*Text\.Character/],
  ['an id twice', parts((p) => (p[4]!.id = 'p00001')), /check: .*Text\.PartTwice/],
  ['a level too deep', parts((p) => (p[2]!.level = 4)), /check: .*Text\.Level/],
  ['stored() differs from parts()', () => (window.lab.stored = () => ({ v: 1, parts: [] })), /isn't parts\(\)/],
  [
    'stored() is not normal',
    () => {
      const was = window.lab.stored();
      window.lab.stored = () => ({ parts: was.parts, v: 1 });
    },
    /isn't in normal form/,
  ],
  [
    'the caret elsewhere',
    () =>
      ((p) => (window.lab.selection = () => p))({
        kind: 'text',
        anchor: { part: 'p00005', at: 2 },
        head: { part: 'p00005', at: 2 },
      } as const),
    /page: the head is at/,
  ],
  [
    'the caret behind the end',
    () =>
      ((p) => (window.lab.selection = () => p))({
        kind: 'text',
        anchor: { part: 'p00005', at: 99 },
        head: { part: 'p00005', at: 99 },
      } as const),
    /the selection is at 99/,
  ],
  [
    'the caret in a part that is gone',
    () => ((p) => (window.lab.selection = () => p))({ kind: 'part', part: 'p00077' } as const),
    /isn't there/,
  ],
  ['a problem', () => (window.lab.problems = () => ['x']), /problem: x/],
  [
    'an exception',
    () =>
      void setTimeout(() => {
        throw new Error('on purpose');
      }),
    /exception: on purpose/,
  ],
  [
    'a message on the console',
    () => {
      console.error('on purpose');
    },
    /console: on purpose/,
  ],
  [
    'a style that the policy refuses',
    () => {
      const e = document.createElement('p');
      e.setAttribute('style', 'color: red');
      document.body.append(e);
    },
    /console: .*Content Security Policy/i,
  ],
];
test.describe('the robot itself', () => {
  test.skip(engine !== 'own');
  for (const [name, what, seen] of breaks)
    test(`sees: ${name}`, async ({ robot }) => {
      await robot.load(text);
      expect(await robot.wrong()).toEqual([]);
      if (typeof what === 'function') await robot.page.evaluate(what);
      else {
        const { parts } = await robot.state();
        what.change(parts);
        await robot.page.evaluate((p) => {
          window.lab.parts = () => p;
          window.lab.stored = () => ({ v: 1, parts: p });
        }, parts);
      }
      await robot.page.waitForTimeout(30);
      expect((await robot.wrong()).join('\n')).toMatch(seen);
    });
  test('sees: an undo that does not reach the start', async ({ robot }) => {
    await robot.load(text);
    await robot.do(type('x'));
    await robot.page.evaluate(() => {
      const run = window.lab.run.bind(window.lab);
      window.lab.run = (c, a) => (c === 'undo' ? false : run(c, a));
    });
    expect((await robot.thereAndBack()).join('\n')).toMatch(/undo \(0 times\)/);
  });
});
