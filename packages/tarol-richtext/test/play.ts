import { readOutside } from '../src/lib/clipboard/in.js';
import { pasteSlice, pasteText, sliceOf, type Slice } from '../src/lib/clipboard/slice.js';
import type { FormattedText, Names } from '../src/lib/form/types.js';
import { nothingLost } from '../src/lib/model/allowed.js';
import { keys } from '../src/lib/model/keys.js';
import { nextPlace, textOfRuns, lengthOfRuns } from '../src/lib/model/runs.js';
import { isCaret, type TextSelection } from '../src/lib/model/point.js';
import { Session } from '../src/lib/model/session.js';
import type { TextRules } from '../src/lib/form/check.js';
import { demo } from './demo.js';

/** One thing that somebody does, as the samples write it. */
export type Doing =
  | { readonly key: string; readonly times?: number }
  | { readonly type: string }
  | { readonly run: string; readonly arg?: unknown }
  | { readonly paste: string | Record<string, string> };

/** The names that the lab knows. */
export const names: Names = {
  asset: { a1: 'Dock 3' },
  role: { r1: 'Driver', 'warehouse-manager': 'Warehouse manager' },
};

/** What a key needs that only a browser knows: lines on a screen, a mouse. */
export class NeedsPage extends Error {}

/** Writes in a text without a page: what the keys come to, without the browser. */
export class Player {
  readonly session: Session;
  time = 0;
  private board: Slice | undefined;
  private wasCut = false;

  constructor(text: FormattedText, rules: TextRules, selection?: TextSelection | null) {
    this.session = new Session({ text, rules, kinds: demo, names, now: () => this.time });
    if (selection) this.session.select(selection);
  }

  do(what: Doing): void {
    if ('key' in what) for (let i = 0; i < (what.times ?? 1); i++) this.press(what.key);
    else if ('type' in what) for (const c of what.type) this.type(c);
    else if ('run' in what) this.session.run(what.run, what.arg);
    else {
      const data: Partial<Record<string, string>> =
        typeof what.paste === 'string' ? { 'text/plain': what.paste } : what.paste;
      const [text = '', html = '', rtf = ''] = [data['text/plain'], data['text/html'], data['text/rtf']];
      const { state } = this.session;
      // as the page does, but for pictures, which are sent
      const read = readOutside({ html, text, rtf, files: [] }, { rules: state.setting.rules, paste: [] });
      const lost = nothingLost();
      const change = read ? pasteSlice(state, read.slice, false, lost) : pasteText(state, text, lost);
      if (change) this.session.commit(change);
    }
  }

  type(c: string): void {
    this.time += 10;
    if (c === '\n') this.press('Enter');
    else {
      this.session.run('insertText', { text: c });
      this.session.afterTyped(c);
    }
  }

  private arrow(back: boolean): void {
    const { state } = this.session;
    const { selection } = state;
    if (!isCaret(selection)) throw new NeedsPage('an arrow with a selection');
    const { part, at } = selection.head;
    const i = state.parts.findIndex((p) => p.id === part);
    const line = textOfRuns(state.parts[i]?.runs ?? []);
    if (/\p{Script=Hebrew}|\p{Script=Arabic}/u.test(line)) throw new NeedsPage('an arrow in a line from the right');
    const to = nextPlace(line, at, 'letter', back);
    if (to !== at) this.session.select({ kind: 'text', anchor: { part, at: to }, head: { part, at: to } });
    else {
      const next = state.parts[i + (back ? -1 : 1)];
      if (!next?.runs) throw new NeedsPage('an arrow to an object');
      const point = { part: next.id, at: back ? lengthOfRuns(next.runs) : 0 };
      this.session.select({ kind: 'text', anchor: point, head: point });
    }
  }

  press(key: string): void {
    this.time += 10;
    const { session } = this;
    const name = key
      .replace('Control', 'Mod')
      .replace('Digit', '')
      .replace(/\+([A-Z])$/, (_, c: string) => `+${c.toLowerCase()}`);
    const own = keys[name];
    if (own) {
      session.run(...own);
      return;
    }
    switch (name) {
      case 'Enter':
        if (session.run('enter')) session.afterTyped('\n');
        return;
      case 'Shift+Enter':
        if (session.run('lineBreak')) session.afterTyped('\n');
        return;
      case 'Backspace':
        session.run('backspace');
        return;
      case 'Delete':
        session.run('forward');
        return;
      case 'Mod+Backspace':
      case 'Mod+Delete':
        session.run('delete', { unit: 'word', back: name === 'Mod+Backspace' });
        return;
      case 'ArrowLeft':
      case 'ArrowRight':
        this.arrow(name === 'ArrowLeft');
        return;
      case 'Mod+End': {
        const last = session.state.parts.at(-1);
        if (!last?.runs) throw new NeedsPage(key);
        const point = { part: last.id, at: lengthOfRuns(last.runs) };
        session.select({ kind: 'text', anchor: point, head: point });
        return;
      }
      case 'End': {
        const { selection, parts } = session.state;
        if (selection.kind !== 'text') throw new NeedsPage(key);
        const point = {
          part: selection.head.part,
          at: lengthOfRuns(parts.find((p) => p.id === selection.head.part)?.runs ?? []),
        };
        session.select({ kind: 'text', anchor: point, head: point });
        return;
      }
      case 'Mod+c':
      case 'Mod+x': {
        const slice = sliceOf(session.state);
        if (!slice) return;
        this.board = slice;
        this.wasCut = name === 'Mod+x';
        if (this.wasCut) session.run('backspace');
        return;
      }
      case 'Mod+v': {
        const change = this.board && pasteSlice(session.state, this.board, this.wasCut, nothingLost());
        if (change) session.commit(change);
        return;
      }
      default:
        throw new NeedsPage(key);
    }
  }
}
