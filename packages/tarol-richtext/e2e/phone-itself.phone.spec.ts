// The phone's keyboards on a page without an editor: what the browser alone makes of them. A keyboard that is wrong here proves nothing elsewhere.
import { expect, test } from '@playwright/test';
import type { Keyboard, PhoneKey } from './lib/actions.ts';
import { Phone } from './lib/phone.ts';

const word = (letters: string): PhoneKey => ({ letters });
const cases: [name: string, before: string, keyboard: Keyboard, keys: PhoneKey[], after: string][] = [
  ['two words', '|', 'gboard', [word('one two')], 'one two|'],
  ['Backspace into a word', 'three|', 'samsung', ['backspace', 'backspace', word('w'), 'done'], 'thrw|'],
  [
    'Backspace at the start of a composed word',
    'ab|',
    'samsung',
    ['space', word('c'), 'backspace', 'backspace', 'backspace', 'done'],
    'a|',
  ],
  ['into the middle of a word', 'he|o', 'gboard', [word('ll')], 'hell|o'],
  ['at the start of a word', 'a |ello', 'gboard', [word('h')], 'a h|ello'],
  ['a correction', '|', 'gboard', [word('teh'), { correct: 'the' }, word('x')], 'the x|'],
  ['a suggestion for a word that is there', 'a wrod| c', 'gboard', [{ suggestion: 'word' }], 'a word | c'],
  ['swipe two words', '|', 'gboard', [{ swipe: 'one' }, { swipe: 'two' }, 'done'], 'one two|'],
  ['SwiftKey swipes two words', '|', 'swiftkey', [{ swipe: 'one' }, { swipe: 'two' }], 'one two|'],
  ['voice', 'a |', 'gboard', [{ voice: ['b', 'b c'] }], 'a b c|'],
  ['Enter in the middle of a word', 'on|e', 'samsung', [word('x'), 'done'], 'onx|e'],
  ['a blank in the middle of a word', 'on|e', 'gboard', [word('x y'), 'done'], 'onx y|e'],
  ['a caret in a word', 'one t|wo', 'gboard', ['touchWord', 'done'], 'one t|wo'],
  ['no compositions: two words', '|', 'direct', [word('one two')], 'one two|'],
  ['no compositions: a correction', 'a |', 'direct', [word('teh'), { correct: 'the' }, word('x')], 'a the x|'],
  ['no compositions: a suggestion in the middle', 'a wrod| c', 'direct', [{ suggestion: 'word' }], 'a word | c'],
  ['no compositions: a full stop', '|', 'direct', [word('one '), 'fullStop'], 'one. |'],
  ['no compositions: Backspace held', 'one two|', 'direct', [{ held: 5 }], 'on|'],
  ['no compositions: voice', 'a |', 'direct', [{ voice: ['b', 'b c'] }], 'a b c|'],
  ['no compositions: swipe two words', '|', 'direct', [{ swipe: 'one' }, { swipe: 'two' }], 'one two|'],
];
for (const [name, before, keyboard, keys, after] of cases)
  test(name, async ({ page }) => {
    await page.setContent('<div data-testid="text" contenteditable style="white-space:pre-wrap"></div>');
    await page.evaluate((text) => {
      const e = document.querySelector<HTMLElement>('[contenteditable]')!;
      e.focus();
      const at = text.indexOf('|');
      e.textContent = text.slice(0, at) + text.slice(at + 1);
      if (e.firstChild) document.getSelection()!.collapse(e.firstChild, at);
    }, before);
    await new Phone(page, await page.context().newCDPSession(page), 'text').press(keyboard, keys);
    const now = await page.evaluate(() => {
      const s = document.getSelection()!;
      const r = document.createRange();
      r.setStart(document.querySelector('[contenteditable]')!, 0);
      r.setEnd(s.focusNode!, s.focusOffset);
      const all = document.querySelector('[contenteditable]')!.textContent;
      const at = r.toString().length;
      return `${all.slice(0, at)}|${all.slice(at)}`.replaceAll('\u00a0', ' ');
    });
    expect(now).toBe(after);
  });

test('a keyboard without compositions sends what the real phone was heard to send', async ({ page }) => {
  await page.setContent('<div data-testid="text" contenteditable style="white-space:pre-wrap"></div>');
  await page.evaluate(() => {
    const e = document.querySelector<HTMLElement>('[contenteditable]')!;
    e.focus();
    const heard: string[] = [];
    (window as unknown as { heard: string[] }).heard = heard;
    for (const name of ['keydown', 'compositionstart', 'beforeinput', 'input', 'keyup', 'selectionchange'])
      document.addEventListener(name, (x) => {
        let s = name;
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- "229" is all that a phone says
        if (x instanceof KeyboardEvent) s += ` ${x.key} ${x.keyCode}`;
        if (x instanceof InputEvent) {
          const [r] = x.getTargetRanges();
          s += ` ${x.inputType}${x.data === null ? '' : ` "${x.data}"`}${x.isComposing ? ' composing' : ''}`;
          if (name === 'beforeinput')
            s += `${x.cancelable ? '' : ' for good'}${r && !r.collapsed ? ` ${r.startOffset}-${r.endOffset}` : ''}`;
        }
        heard.push(s);
      });
  });
  const phone = new Phone(page, await page.context().newCDPSession(page), 'text');
  await phone.press('direct', [word('ok')]);
  await phone.press('direct', [{ correct: 'OK' }, 'backspace', 'enter']);
  await page.waitForTimeout(50);
  const heard = await page.evaluate(() => (window as unknown as { heard: string[] }).heard);
  const key = 'keydown Unidentified 229';
  const up = 'keyup Unidentified 229';
  expect(heard.filter((x) => x !== 'selectionchange')).toEqual([
    ...['o', 'k'].flatMap((c) => [key, `beforeinput insertText "${c}"`, `input insertText "${c}"`, up]),
    ...[key, 'beforeinput deleteContentBackward 0-2', 'input deleteContentBackward', up],
    ...[key, 'beforeinput insertText "OK "', 'input insertText "OK "', up],
    ...[
      'keydown Backspace 8',
      'beforeinput deleteContentBackward 2-3',
      'input deleteContentBackward',
      'keyup Backspace 8',
    ],
    ...['keydown Enter 13', 'beforeinput insertParagraph', 'input insertParagraph', 'keyup Enter 13'],
  ]);
});

// what stands above the word mustn't move the place the keyboard writes to
const box = '<ul><li><div><span contenteditable="false"><input type="checkbox"></span><p>b</p></div></li></ul>';
const picture = '<figure contenteditable="false"><img alt="Hall"><figcaption>Hall</figcaption></figure>';
const table =
  '<div contenteditable="false"><table><tbody><tr><td><p>a</p></td><td><p>b</p></td></tr></tbody></table></div>';
for (const [name, above] of Object.entries({
  'a box': box,
  'two boxes': box + box,
  'a picture': picture,
  'a line and a picture': `<p>a</p>${picture}`,
  'a picture and a list': `${picture}<ol><li><p>z</p></li></ol>`,
  'a table': table,
  'an empty line': '<p><br></p>',
  'a target': '<p><span contenteditable="false">Driver</span></p>',
  everything: `${table}<p>a<br>b</p>${picture}${box}<h2>x</h2><p><br></p>`,
}))
  test(`goes back into a word under ${name}`, async ({ page }) => {
    await page.setContent('<div data-testid="text" contenteditable style="white-space:pre-wrap"></div>');
    await page.evaluate((html) => {
      const e = document.querySelector<HTMLElement>('[contenteditable]')!;
      // eslint-disable-next-line no-restricted-properties -- a page of the test, from its own text
      e.innerHTML = `${html}<p id="last">one two three</p>`;
      e.focus();
      document.getSelection()!.collapse(document.getElementById('last')!.firstChild, 7);
    }, above);
    await new Phone(page, await page.context().newCDPSession(page), 'text').press('samsung', ['backspace']);
    expect(await page.evaluate(() => document.getElementById('last')!.textContent)).toBe('one tw three');
  });
