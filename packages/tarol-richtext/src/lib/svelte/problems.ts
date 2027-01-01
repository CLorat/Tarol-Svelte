import type { TextError } from '../form/check.js';
import type { Lost } from '../model/allowed.js';
import type { Say } from './say.js';

const codes = 'pictures tables cut cells hidden deleted comments failed newer tooLong links headings'.split(' ');

/** What is wrong in words, for the person who writes. A code without words says itself. */
export function sayProblem(say: Say, { code, detail = '' }: Pick<TextError, 'code' | 'detail'>): string {
  const [now, most] = detail.split('/').map(Number);
  const large = code === 'Text.TooLarge';
  const counted =
    most === undefined ? {} : { now: large ? Math.ceil((now ?? 0) / 1000) : now, most: large ? most / 1000 : most };
  const [sort = '', level] = detail.split(' ');
  const what = say.has(`what.${sort}`)
    ? say(`what.${sort}`, { level })
    : say('what.own', { name: say.own(sort.includes('.') ? 'kind' : 'target', sort) });
  // a style or a kind is told by the application's name for it
  const name = code === 'Text.StyleNotAllowed' ? say.own('style', detail) : detail;
  return say(say.has(code) ? code : 'Text.other', { code, detail, name, what, ...counted });
}

/** What didn't come along, a sentence for each sort, what weighs most first. `quiet`: only looks were lost, no content. */
export function sayLost(
  say: Say,
  lost: Lost,
  { pictures, most }: { readonly pictures: 'no' | 'full' | 'yes'; readonly most: number },
): { readonly words: readonly string[]; readonly quiet: boolean } {
  const words = codes.flatMap((sort) => {
    const n = lost[sort as keyof Lost];
    if (!n) return [];
    const name = sort !== 'pictures' || pictures === 'yes' ? sort : pictures === 'no' ? 'noPictures' : 'fullPictures';
    return [say(`lost.${name}`, { n, most })];
  });
  const quiet = words.length === 0;
  if (lost.colours && lost.styles) words.push(say('lost.looks'));
  else if (lost.colours) words.push(say('lost.colours'));
  else if (lost.styles) words.push(say('lost.styles'));
  return { words, quiet };
}

/** Why a picture wasn't sent: the application's words for its own codes, else ours. */
export function sayNotSent(say: Say, code: string | undefined, problem?: (code: string) => string | undefined): string {
  const own = code === undefined ? undefined : problem?.(code);
  if (own !== undefined) return own;
  const name = `notSent.${code ?? 'other'}`;
  return say('notSent', { why: say(say.has(name) ? name : 'notSent.other') });
}
