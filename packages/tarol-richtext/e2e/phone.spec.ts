import { phone, without } from './cases/phone.ts';
import { gboard, letters, run } from './lib/actions.ts';
import type { Case } from './lib/case.ts';
import { expect, play, test } from './lib/test.ts';

/** The same cases on a keyboard that composes nothing: what a person wants is the same. Those of the three keyboards become one. */
const alone = new Map<string, Case>();
for (const c of phone)
  if (c.do.some((a) => 'phone' in a)) {
    const same = { ...c, do: c.do.map((a) => ('phone' in a ? { ...a, phone: 'direct' as const } : a)) };
    const key = JSON.stringify([same.from, same.do]);
    if (!alone.has(key)) alone.set(key, same);
  }

test.describe('a keyboard without compositions', () => {
  play([...alone.values(), ...without]);
});
test.describe('phone', () => {
  play(phone);
  test('bold from the toolbar is seen while the word is composed', async ({ robot }) => {
    await robot.load('p a |');
    await robot.do(run('bold'));
    await robot.do(gboard(letters('word')));
    expect(await robot.page.evaluate(() => document.querySelector('[data-part] strong')?.textContent)).toBe('word');
  });
  test('the keyboard comes up: the caret stays above it, also while writing', async ({ robot }) => {
    await robot.load(`${'p line\n'.repeat(60)}p end|`);
    const size = robot.page.viewportSize()!;
    try {
      // what `interactive-widget=resizes-content` does; Chromium's own way (only the visual viewport shrinks) can't be played here
      await robot.page.setViewportSize({ width: size.width, height: Math.round(size.height / 2) });
      await robot.do(gboard(letters('one '), 'enter', letters('two '), 'enter', 'enter', letters('three '), 'done'));
      const { bottom, height } = await robot.page.evaluate(() => {
        const word = document.createRange();
        word.selectNodeContents(document.getSelection()!.focusNode!);
        return { bottom: word.getBoundingClientRect().bottom, height: innerHeight };
      });
      expect(bottom).toBeLessThanOrEqual(height);
      expect(bottom).toBeGreaterThan(0);
    } finally {
      await robot.page.setViewportSize(size);
    }
  });
  test('Backspace within a line is left to the browser: a keyboard whose key is refused lets go of it', async ({
    robot,
  }) => {
    await robot.load('p one|\np two');
    const refused = await robot.page.evaluate(() => {
      const text = document.querySelector('[data-testid=text]')!;
      const node = document.querySelector('[data-part]')!.firstChild!;
      const ask = (from: number, to: number, inputType: string): boolean => {
        const targetRanges = [
          new StaticRange({ startContainer: node, startOffset: from, endContainer: node, endOffset: to }),
        ];
        const e = new InputEvent('beforeinput', { inputType, targetRanges, bubbles: true, cancelable: true });
        return !text.dispatchEvent(e);
      };
      return [ask(2, 3, 'deleteContentBackward'), ask(0, 3, 'deleteContentBackward'), ask(0, 3, 'deleteWordBackward')];
    });
    // the last letters of a line, and more than one, are taken out by a command
    expect(refused).toEqual([false, true, true]);
  });
  test('while somebody drags the handles, the selection stays where the browser has it', async ({ robot }) => {
    await robot.load('p on|e\nimg pic1 "Hall"\np two');
    const ends = () =>
      robot.page.evaluate(() => {
        const { anchorNode, focusNode, focusOffset } = getSelection()!;
        return [
          anchorNode?.nodeName,
          focusNode?.nodeName,
          focusOffset,
          document.querySelector('[data-part] img') !== null,
        ];
      });
    await robot.page.evaluate(() => {
      const one = document.querySelector('[data-part]')!.firstChild!;
      const picture = document.querySelector('[data-part] img')!.closest('[data-part]')!;
      const { parentNode } = picture;
      getSelection()!.setBaseAndExtent(one, 1, parentNode!, [...parentNode!.childNodes].indexOf(picture) + 1);
    });
    await robot.page.waitForTimeout(100);
    const dragged = await ends();
    expect(dragged.slice(0, 2)).toEqual(['#text', 'DIV']);
    await robot.page.waitForTimeout(500);
    // nobody drags any more: it ends in the hidden line behind the picture, where a letter can be written
    expect((await ends())[1]).not.toBe('DIV');
    expect(await robot.wrong()).toEqual([]);
  });
});
