// A second opinion on the stored form: the contract's reference, written apart from this package. The robot never asks the package itself whether its
// text is right.
import * as c from './reference-check.mjs';
import * as f from './reference-form.mjs';
import type { FormattedText, Part, Rules } from './lab.ts';

export const json = f.json as unknown as (t: FormattedText) => string;
export const numbers = f.numbers as unknown as (parts: readonly Part[]) => number[];
export const demo: unknown = c.demo;
export const check = c.check as unknown as (
  rules: Rules,
  text: FormattedText,
  stored: FormattedText | undefined,
  known: Set<string> | undefined,
  kinds: unknown,
) => { path: string; code: string; detail?: string }[];
