import { limits, type TextRules } from './check.js';
import { normal, toJson } from './normal.js';
import type { FormattedText } from './types.js';
import { lengthOf } from './words.js';

/** The limit that a text is nearest to. */
export interface TextUsage {
  /** Which one: the bytes or the parts of every text, its pictures, or the most characters of the field. */
  readonly of: 'bytes' | 'parts' | 'images' | 'max';
  /** How much of it is used: 1 is all, above it is too much. */
  readonly part: number;
}

/** How near a text is to its nearest limit, to be said before it can't be saved. It looks at the whole text: not on every letter. */
export function usageOf(rules: TextRules, text: FormattedText): TextUsage {
  const { parts } = normal(text);
  const all: TextUsage[] = [
    { of: 'bytes', part: new TextEncoder().encode(toJson(text)).length / limits.bytes },
    { of: 'parts', part: parts.length / limits.parts },
    { of: 'images', part: parts.filter((p) => p.kind === 'image').length / limits.images },
    ...(rules.max === undefined ? [] : [{ of: 'max' as const, part: lengthOf({ parts }) / rules.max }]),
  ];
  return all.reduce((most, one) => (one.part > most.part ? one : most));
}
