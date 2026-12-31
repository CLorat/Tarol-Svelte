// What isn't there yet. A case that needs it says so with `needs`; it is written, and waits. Whoever joins a part takes its name out of
// this list, and in the end the file: then nothing waits any more. RICHTEXT_NOW=engine,paste runs what waits for these all the same.
export type Builder = 'engine' | 'paste' | 'svelte';

const waiting: readonly Builder[] = ['engine', 'paste', 'svelte'];
const now = (process.env['RICHTEXT_NOW'] ?? '').split(',');

export const there = (part: Builder): boolean => !waiting.includes(part) || now.includes(part);
/** Why a case can't run yet; nothing if it can. */
export const later = (...needs: readonly Builder[]): string | undefined => {
  const missing = needs.filter((n) => !there(n));
  return missing.length ? `waits for part 2 of ${missing.join(' and ')}` : undefined;
};
