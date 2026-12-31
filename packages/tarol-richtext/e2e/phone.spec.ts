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
});
