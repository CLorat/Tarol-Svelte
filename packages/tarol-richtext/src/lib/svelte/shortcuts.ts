import type { Say } from './say.js';

const mac = (): boolean => /Mac|iP(hone|ad)/.test(navigator.userAgent);
const names: Readonly<Record<string, string>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  Shift: 'shift',
  Alt: 'alt',
  Enter: 'enter',
};

const cap = (key: string): string => (key.length === 1 ? key.toUpperCase() : key);

/** A shortcut as it stands on the keys: `Strg+Umschalt+7`, on a Mac `⌘⇧7`. */
export function keysFor(say: Say, shortcut: string): string {
  const keys = shortcut.split('+');
  if (mac())
    return keys
      .map((k) => ({ Mod: '⌘', Shift: '⇧', Alt: '⌥', ArrowUp: '↑', ArrowDown: '↓', Enter: '↩' })[k] ?? cap(k))
      .join('');
  return keys.map((k) => (k === 'Mod' ? say('key.mod') : names[k] ? say(`key.${names[k]}`) : cap(k))).join('+');
}

/** The same for `aria-keyshortcuts`, which has its own words. */
export const ariaKeys = (shortcut: string): string => shortcut.replace('Mod', mac() ? 'Meta' : 'Control');
