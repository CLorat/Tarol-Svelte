import { phone } from './cases/phone.ts';
import { gboard, letters, run } from './lib/actions.ts';
import { expect, play, test } from './lib/test.ts';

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
});
