// The keyboards of Android phones, as Chromium hears them: nearly everything is a composition, a key is only ever "229", and the keyboard goes
// back into words that are already there. Chromium's debugging protocol runs the same code as the phone from the renderer's side on
// (ImeSetComposition with a replaced range, ImeCommitText). What each keyboard sends is written from what is known of them [unverified on a phone]:
// see docs/migration/richtext.md, "Recording a real phone".
// "direct" is written from such a recording (one phone, WebView 159): no compositions at all. A letter is keydown 229 and insertText. A correction is one
// deletion of the word, with its range, and then an insertText of the other word and a blank, with nothing between them. Backspace and Enter are real keys.
import type { CDPSession, Page } from '@playwright/test';
import type { Keyboard, PhoneKey } from './actions.ts';

/** Milliseconds between two keys. None is harder than any person; 80 is a fast one. */
export const pace = Number(process.env['RICHTEXT_PACE'] ?? 0);
const letter = /[\p{L}\p{M}\p{N}'’]/u;

export class Phone {
  /** what is composed now, and where the caret is in it */
  private word = '';
  private at = 0;
  /** where the word that is there already begins, until it is composed */
  private range: { from: number; to: number } | undefined;

  constructor(
    private readonly page: Page,
    private readonly cdp: CDPSession,
    private readonly testId: string,
  ) {}

  async press(keyboard: Keyboard, keys: readonly PhoneKey[]): Promise<void> {
    if (keyboard === 'direct') {
      await this.direct(keys);
      return;
    }
    if (this.word) await this.lookAgain();
    for (const k of keys) {
      if (pace) await this.page.waitForTimeout(pace);
      if (k === 'space') await this.space(keyboard, this.word);
      else if (k === 'backspace') await this.backspace(keyboard);
      else if (k === 'enter') await this.enter();
      else if (k === 'enterInside') {
        // no letters behind it: the protocol can't end the composition the way a keyboard then does
        this.word = '';
        this.at = 0;
        await this.command('InsertNewline');
      } else if (k === 'fullStop') {
        await this.command('DeleteBackward');
        await this.cdp.send('Input.insertText', { text: '. ' });
      } else if (k === 'done') await this.leave();
      else if (k === 'touchWord') await this.touchWord();
      else if ('letters' in k)
        for (const c of k.letters) await (c === ' ' ? this.space(keyboard, this.word) : this.letter(c, keyboard));
      else if ('held' in k) for (let i = 0; i < k.held; i++) await this.backspace(keyboard);
      else if ('correct' in k) await this.space(keyboard, k.correct);
      else if ('suggestion' in k) await this.suggestion(k.suggestion);
      else if ('enterWith' in k) {
        await this.commit(k.enterWith);
        await this.enter();
      } else if ('lines' in k) {
        await this.leave();
        await this.cdp.send('Input.insertText', { text: k.lines });
      } else if ('swipe' in k) await this.swipe(k.swipe, keyboard);
      else await this.voice(k.voice);
    }
  }

  /** A keyboard that composes nothing. What another one keeps to itself until the word is done is in the text at once here. */
  private async direct(keys: readonly PhoneKey[]): Promise<void> {
    const write = (text: string) => this.key229(() => this.cdp.send('Input.insertText', { text }));
    // what a composing keyboard left open is done
    if (this.word) await this.lookAgain();
    const only = (word: string, behind = '') =>
      this.instead(async () => (await this.wordBefore()).length, word + behind);
    for (const k of keys) {
      if (pace) await this.page.waitForTimeout(pace);
      if (k === 'space') await write(' ');
      else if (k === 'backspace') await this.page.keyboard.press('Backspace');
      else if (k === 'enter' || k === 'enterInside') await this.page.keyboard.press('Enter');
      else if (k === 'fullStop') await this.instead(() => 1, '. ');
      else if (k === 'done' || k === 'touchWord') continue;
      else if ('held' in k) {
        // the keys of a held one don't wait for the page
        const one = { key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 };
        await Promise.all(
          Array.from({ length: k.held }, (_, i) => [
            this.cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...one, autoRepeat: i > 0 }),
            this.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...one }),
          ]).flat(),
        );
      } else if ('letters' in k)
        for (const c of k.letters) {
          if (pace) await this.page.waitForTimeout(pace);
          await write(c);
        }
      else if ('correct' in k) await only(k.correct, ' ');
      else if ('suggestion' in k) await only(k.suggestion, ' ');
      else if ('enterWith' in k) {
        await only(k.enterWith);
        await this.page.keyboard.press('Enter');
      } else if ('lines' in k) await write(k.lines);
      else if ('swipe' in k) {
        const { before } = await this.around();
        await write(/[\p{L}\p{N},.!?]$/u.test(before) ? ` ${k.swipe}` : k.swipe);
      } else {
        // what it heard so far goes and the longer one comes
        let was = '';
        for (const heard of k.voice) {
          await this.instead(() => was.length, heard);
          was = heard;
        }
      }
    }
  }

  private async wordBefore(): Promise<string> {
    await this.settle();
    const { before, selected } = await this.around();
    return selected ? '' : /[\p{L}\p{M}\p{N}'’]*$/u.exec(before)![0];
  }

  /** Some letters before the caret go in one deletion, and the text comes: four events of the keyboard right behind each other. */
  private async instead(letters: () => number | Promise<number>, text: string): Promise<void> {
    const key = { windowsVirtualKeyCode: 229, key: 'Unidentified', code: '' };
    const many = await letters();
    const sent: Promise<unknown>[] = [];
    if (many) {
      // Android's keyboard asks for the deletion of a range. The protocol has only the key, so the range is selected behind the page's own listeners.
      await this.page.evaluate((many) => {
        window.addEventListener(
          'keydown',
          () => {
            const s = document.getSelection()!;
            const to = s.toString().length + many;
            while (s.toString().length < to) {
              const was = s.toString().length;
              s.modify('extend', 'backward', 'character');
              if (s.toString().length === was) break;
            }
          },
          { once: true },
        );
      }, many);
      sent.push(
        this.cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...key, commands: ['DeleteBackward'] }),
        this.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key }),
      );
    }
    sent.push(
      this.cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...key }),
      this.cdp.send('Input.insertText', { text }),
      this.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key }),
    );
    await Promise.all(sent);
  }

  /** A keyboard hears where the selection is. If it isn't in the word any more, the word is finished, and the selection stays where it is. */
  private async lookAgain(): Promise<void> {
    await this.settle();
    const { before, selected } = await this.around();
    // the page may have ended it: the keyboard then hears that nothing is composed ('' stands for that, see Robot.open)
    const ended = await this.page.evaluate(() => document.body.dataset['composing'] === '');
    if (!ended && !selected && before.endsWith(this.word.slice(0, this.at))) return;
    const composed = await this.page.evaluate(() => {
      const s = document.getSelection()!;
      if (!document.body.dataset['composing'] || !s.anchorNode || !s.focusNode) return false;
      const was = [s.anchorNode, s.anchorOffset, s.focusNode, s.focusOffset] as const;
      const stands = (n: Node, at: number) =>
        n.isConnected && at <= (n instanceof Text ? n.length : n.childNodes.length);
      const back = () => {
        if (stands(was[0], was[1]) && stands(was[2], was[3])) s.setBaseAndExtent(...was);
      };
      const ended = () => setTimeout(back);
      document.addEventListener('compositionend', ended, { once: true, capture: true });
      // Chromium may have dropped the composition already: then the next one that ends is another one
      setTimeout(() => {
        document.removeEventListener('compositionend', ended, true);
      }, 200);
      return true;
    });
    if (composed) {
      await this.commit(this.word);
      await this.page.waitForTimeout(210);
    }
    this.word = '';
    this.at = 0;
    this.range = undefined;
    await this.settle();
  }

  private async key229<T>(what: () => Promise<T>): Promise<T> {
    const key = { windowsVirtualKeyCode: 229, key: 'Unidentified', code: '' };
    await this.cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...key });
    const done = await what();
    await this.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
    return done;
  }

  private async show(): Promise<void> {
    const range = this.range;
    this.range = undefined;
    await this.cdp.send('Input.imeSetComposition', {
      text: this.word,
      selectionStart: this.at,
      selectionEnd: this.at,
      ...(range ? { replacementStart: range.from, replacementEnd: range.to } : {}),
    });
  }

  private async commit(text: string): Promise<void> {
    if (this.range) {
      // a word that is there already is only replaced through a composition over it
      this.word = text;
      this.at = text.length;
      await this.show();
    }
    this.word = '';
    this.at = 0;
    if (text) await this.cdp.send('Input.insertText', { text });
  }

  /** What stands before and behind the caret, as the keyboard sees the text: the browser's own plain text, so that its offsets fit. */
  private async around(): Promise<{ before: string; behind: string; selected: boolean; objects: number }> {
    return this.page.evaluate((id) => {
      const host = document.querySelector(`[data-testid="${id}"]`)!;
      const root = host.matches('[contenteditable]') ? host : (host.querySelector('[contenteditable]') ?? host);
      const s = document.getSelection()!;
      if (!s.focusNode || !root.contains(s.focusNode)) return { before: '', behind: '', selected: false, objects: 0 };
      // Read from a copy in a frame of its own: a selection in the text itself is cut at what can't be edited, and the editor would hear of it.
      let frame = document.querySelector<HTMLIFrameElement>('iframe[data-robot]');
      if (!frame) {
        frame = document.createElement('iframe');
        frame.setAttribute('data-robot', '');
        frame.setAttribute('aria-hidden', 'true');
        frame.tabIndex = -1;
        Object.assign(frame.style, {
          position: 'fixed',
          top: '0',
          left: '-2000px',
          width: '900px',
          height: '600px',
          border: '0',
        });
        document.body.append(frame);
      }
      const doc = frame.contentDocument!;
      const copy = doc.importNode(root, true) as HTMLElement;
      for (const e of [copy, ...copy.querySelectorAll('[contenteditable]')]) e.removeAttribute('contenteditable');
      // a page without a doctype doesn't hand this on to a table, and a blank at the end of a cell would be missing
      for (const e of [copy, ...copy.querySelectorAll('table')]) e.style.whiteSpace = 'pre-wrap';
      doc.body.replaceChildren(copy);
      const way: number[] = [];
      for (let n: Node = s.focusNode; n !== root; n = n.parentNode!)
        way.unshift(Array.from(n.parentNode!.childNodes).indexOf(n as ChildNode));
      const node = way.reduce<Node>((n, i) => n.childNodes[i]!, copy);
      const read = (from: Node, a: number, to: Node, b: number) => {
        const there = doc.getSelection()!;
        there.setBaseAndExtent(from, a, to, b);
        return there.toString();
      };
      const range = doc.createRange();
      range.setStart(copy, 0);
      range.setEnd(node, s.focusOffset);
      return {
        before: read(copy, 0, node, s.focusOffset),
        behind: read(node, s.focusOffset, copy, copy.childNodes.length),
        selected: !s.isCollapsed,
        // a picture and a box to tick are one character to the keyboard, and none in a selection's text
        objects: range.cloneContents().querySelectorAll('img,input').length,
      };
    }, this.testId);
  }

  /** The keyboard takes the word around the caret as composed. True if there is one. */
  private async takeWord(): Promise<boolean> {
    if (this.word) return true;
    const { before, behind, selected, objects } = await this.around();
    if (selected) return false;
    let from = before.length;
    while (from && letter.test(before[from - 1]!)) from--;
    let to = 0;
    while (to < behind.length && letter.test(behind[to]!)) to++;
    const left = before.slice(from);
    if (!left && !to) return false;
    this.word = left + behind.slice(0, to);
    this.at = left.length;
    this.range = { from: from + objects, to: before.length + to + objects };
    return true;
  }

  private async letter(c: string, keyboard: Keyboard): Promise<void> {
    if (pace) await this.page.waitForTimeout(pace);
    if (!letter.test(c)) {
      await this.leave();
      await this.key229(() => this.cdp.send('Input.insertText', { text: c }));
      return;
    }
    await this.settle();
    if (!this.word && keyboard !== 'swiftkey') await this.takeWord();
    this.word = this.word.slice(0, this.at) + c + this.word.slice(this.at);
    this.at++;
    await this.key229(() => this.show());
  }

  private async space(keyboard: Keyboard, word: string): Promise<void> {
    await this.key229(async () => {
      // in the middle of a word: that is done as it is, and the blank comes where the caret is
      if (this.at < this.word.length && word === this.word) {
        await this.leave();
        await this.cdp.send('Input.insertText', { text: ' ' });
      } else if (keyboard === 'swiftkey') await this.commit(`${word} `);
      else {
        if (word) await this.commit(word);
        await this.cdp.send('Input.insertText', { text: ' ' });
      }
    });
  }

  private async backspace(keyboard: Keyboard): Promise<void> {
    if (this.word && this.at) {
      this.word = this.word.slice(0, this.at - 1) + this.word.slice(this.at);
      this.at--;
      await this.key229(() => this.show());
      return;
    }
    // at the start of what is composed: that ends, and the letter before it goes
    if (this.word) await this.leave();
    await this.settle();
    const { before, selected } = await this.around();
    // Samsung's goes back into the word by composing the shorter one over it
    if (keyboard === 'samsung' && !selected && /[\p{L}\p{N}]{2}$/u.test(before) && (await this.takeWord()) && this.at)
      return this.backspace(keyboard);
    if (selected || !before) await this.page.keyboard.press('Backspace');
    else await this.command('DeleteBackward');
  }

  /** A key that the page hears only as "229", and what the browser does for it. */
  private async command(name: string): Promise<void> {
    const key = { windowsVirtualKeyCode: 229, key: 'Unidentified', code: '' };
    await this.cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...key, commands: [name] });
    await this.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
  }

  private async enter(): Promise<void> {
    await this.leave();
    // Chromium for Android makes a key out of the line break that a keyboard sends
    await this.page.keyboard.press('Enter');
  }

  private async suggestion(word: string): Promise<void> {
    if (!this.word) await this.takeWord();
    await this.commit(word);
    await this.cdp.send('Input.insertText', { text: ' ' });
  }

  private async swipe(word: string, keyboard: Keyboard): Promise<void> {
    if (this.word) await this.leave();
    await this.settle();
    const { before } = await this.around();
    if (/[\p{L}\p{N},.!?]$/u.test(before)) await this.cdp.send('Input.insertText', { text: ' ' });
    this.word = word;
    this.at = word.length;
    await this.key229(() => (keyboard === 'swiftkey' ? this.commit(word) : this.show()));
  }

  private async voice(heard: readonly string[]): Promise<void> {
    await this.leave();
    for (const h of heard) {
      this.word = h;
      this.at = h.length;
      await this.show();
    }
    await this.commit(heard.at(-1)!);
  }

  private async touchWord(): Promise<void> {
    if (!(await this.takeWord())) return;
    await this.show();
  }

  /** What is composed stays as it is, and so does the caret. The protocol can only put the word in once more, with the caret behind it. */
  private async leave(): Promise<void> {
    const back = this.word.length - this.at;
    if (this.word) await this.commit(this.word);
    this.range = undefined;
    if (!back) return;
    await this.settle();
    await this.page.evaluate((n) => {
      for (let i = 0; i < n; i++) document.getSelection()!.modify('move', 'backward', 'character');
    }, back);
  }

  /** The selection a keyboard hears of is the one after the page has answered. */
  private async settle(): Promise<void> {
    await this.page.evaluate(() => new Promise((done) => setTimeout(done)));
  }
}
