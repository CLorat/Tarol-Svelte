// What a case or the monkey does. Plain JSON, so that a failure can be printed, shortened and played again.
import type { Point, Rules, TextSelection } from './lab.ts';

/** A place on the screen: some words of the text, and where in them. "of" says which one when they stand there more than once. */
export interface Where {
  words: string;
  side?: 'start' | 'middle' | 'end';
  of?: number;
}
/** `direct` composes nothing: every letter is an `insertText` of its own, as one real phone was seen to do. */
export type Keyboard = 'gboard' | 'samsung' | 'swiftkey' | 'direct';
/** A picture that the page makes for a test. */
export interface Pic {
  width?: number;
  height?: number;
  type?: string;
  name?: string;
}
/** What another program or the system hands over, by a paste or a drop. */
export interface Outside {
  html?: string;
  text?: string;
  rtf?: string;
  files?: Pic[];
}
/** A cell by its row and column, counted from 1, of the first table. */
export type Cell = readonly [row: number, column: number];
export type Action =
  | { key: string; times?: number }
  | { type: string }
  | { run: string; arg?: unknown }
  | { select: TextSelection }
  | { rules: Rules }
  | { click: Where; count?: number; mods?: string[] }
  | { drag: Where; to: Where }
  | { tap: Where }
  | { hold: Where }
  | { selectByHandles: Where; to: Where }
  /** an input method on a desktop: what it shows one after the other, then what it leaves there ("" when it is given up) */
  | { compose: string[]; commit: string }
  /** a phone's keyboard, key by key; see phone.ts */
  | { phone: Keyboard; keys: PhoneKey[] }
  | { paste: Record<string, string>; plain?: boolean }
  /** another program changes the page: see others.ts */
  | { other: string; words?: string; by?: string }
  /** how long each picture takes from now on, and whether it fails: `true` for the connection, or a code */
  | { takes: number; fails?: boolean | string }
  /** pictures as the button of the toolbar gives them */
  | { send: Pic[]; at?: Point; replace?: string }
  /** the nth picture on its way */
  | { retry: number }
  | { cancel: number }
  /** until no picture is on its way any more */
  | { arrive: true }
  /** a paste that is made in the page: for files and RTF, which no other page can put on the clipboard */
  | { outside: Outside }
  | { drop: Outside; at: Point; over?: boolean; copy?: boolean }
  /** the mouse takes what is selected by some of its words, or a picture, and carries it */
  | { carry: Where | { part: string }; to: Where; copy?: boolean }
  | { cell: Cell; mods?: string[] }
  | { cells: Cell; to: Cell }
  | { readOnly: boolean }
  | { saved: true }
  | { focus: 'before' | 'after' | 'text' }
  | { wait: number };
export type PhoneKey =
  | { letters: string }
  | 'space'
  | 'backspace'
  | 'enter'
  /** Enter while the word is still composed, as one of the keys that are only "229" */
  | 'enterInside'
  /** the second blank of two: the first goes, ". " comes */
  | 'fullStop'
  /** Enter with a correction */
  | { enterWith: string }
  /** several lines from the keyboard's own clipboard */
  | { lines: string }
  /** the blank bar with a correction: what was typed becomes this word */
  | { correct: string }
  /** a tap on a suggestion */
  | { suggestion: string }
  /** Backspace that is held down: as many, one right behind the other */
  | { held: number }
  | { swipe: string }
  | { voice: string[] }
  /** the caret was put into a word: the keyboard marks it as composed and leaves it as it is */
  | 'touchWord'
  /** the keyboard goes: what is composed stays */
  | 'done';

export const press = (key: string, times?: number): Action => ({ key, ...(times ? { times } : {}) });
export const type = (text: string): Action => ({ type: text });
export const run = (name: string, arg?: unknown): Action => ({ run: name, ...(arg === undefined ? {} : { arg }) });
export const compose = (shown: string[], commit = shown.at(-1)!): Action => ({ compose: shown, commit });
export const gboard = (...keys: PhoneKey[]): Action => ({ phone: 'gboard', keys });
export const samsung = (...keys: PhoneKey[]): Action => ({ phone: 'samsung', keys });
export const swiftkey = (...keys: PhoneKey[]): Action => ({ phone: 'swiftkey', keys });
export const direct = (...keys: PhoneKey[]): Action => ({ phone: 'direct', keys });
export const paste = (data: Record<string, string> | string, plain = false): Action => ({
  paste: typeof data === 'string' ? { 'text/plain': data } : data,
  ...(plain ? { plain } : {}),
});
export const click = (words: string, side: Where['side'] = 'middle', count = 1, mods: string[] = []): Action => ({
  click: { words, side },
  count,
  mods,
});
export const letters = (text: string): PhoneKey => ({ letters: text });
