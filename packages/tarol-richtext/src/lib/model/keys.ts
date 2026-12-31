/** A key that was pressed, as an event of the browser tells it. */
export interface Key {
  /** What it types. */
  readonly key: string;
  /** Which key it is, on every keyboard the same. */
  readonly code: string;
  /** Ctrl. */
  readonly ctrlKey: boolean;
  /** Cmd on a Mac. */
  readonly metaKey: boolean;
  /** Alt. */
  readonly altKey: boolean;
  /** Shift. */
  readonly shiftKey: boolean;
}

/** What a key does: a command and its argument. */
export type KeyCommand = readonly [command: string, arg?: unknown];

const heading = (level: number): KeyCommand => ['kind', { kind: 'heading', level }];

/** The keys of the editor. `Mod` is Cmd on a Mac and Ctrl elsewhere. */
export const keys: Readonly<Record<string, KeyCommand>> = {
  'Mod+b': ['bold'],
  'Mod+i': ['italic'],
  'Mod+z': ['undo'],
  'Mod+Shift+z': ['redo'],
  'Mod+y': ['redo'],
  'Mod+a': ['selectAll'],
  'Mod+Shift+7': ['kind', { kind: 'number' }],
  'Mod+Shift+8': ['kind', { kind: 'bullet' }],
  'Alt+0': ['kind', { kind: 'paragraph' }],
  'Alt+1': heading(1),
  'Alt+2': heading(2),
  'Alt+3': heading(3),
  'Alt+ArrowUp': ['move', { by: -1 }],
  'Alt+ArrowDown': ['move', { by: 1 }],
  Tab: ['tab'],
  'Shift+Tab': ['tab', { back: true }],
};

/** What a key is called in the table. A digit is the key it stands on, a letter is what it types. */
export function nameOfKey(e: Key, mac = false): string {
  const digit = /^Digit(\d)$/.exec(e.code)?.[1];
  // a keyboard without Latin letters: the key where they would be
  const latin = /^[a-z]$/i.test(e.key)
    ? e.key.toLowerCase()
    : /^Key[A-Z]$/.test(e.code)
      ? e.code.slice(3).toLowerCase()
      : '';
  const mod = mac ? e.metaKey : e.ctrlKey;
  // the other one of the two, and AltGr, which is Ctrl and Alt: not ours
  if ((mac ? e.ctrlKey : e.metaKey) || (e.ctrlKey && e.altKey)) return '';
  const name = digit ?? (latin || e.key);
  return `${mod ? 'Mod+' : ''}${e.altKey ? 'Alt+' : ''}${e.shiftKey ? 'Shift+' : ''}${name}`;
}
