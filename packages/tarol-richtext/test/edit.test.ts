import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { TextRules } from '../src/lib/form/check.js';
import type { FormattedText, Part } from '../src/lib/form/types.js';
import type { TextSelection } from '../src/lib/model/point.js';
import { NeedsPage, Player, type Doing } from './play.js';

interface Case {
  readonly name: string;
  readonly text: FormattedText;
  readonly selection: TextSelection;
  readonly rules?: TextRules;
  readonly do: readonly Doing[];
  readonly parts: readonly Part[];
  readonly after: TextSelection;
}
const samples = JSON.parse(readFileSync(new URL('./corpus/edit.json', import.meta.url), 'utf8')) as {
  readonly rules: TextRules;
  readonly edit: readonly Case[];
};

/** A new id is another one each time: `*` in the samples. */
export function starred<T>(value: T, known: ReadonlySet<string>): T {
  return JSON.parse(
    JSON.stringify(value, (key, x: unknown) =>
      (key === 'id' || key === 'part') && typeof x === 'string' && !known.has(x) ? '*' : x,
    ),
  ) as T;
}

describe('the samples of editing, without a page', () => {
  for (const c of samples.edit)
    it(c.name, ({ skip }) => {
      const player = new Player(c.text, c.rules ?? samples.rules, c.selection);
      try {
        for (const what of c.do) player.do(what);
      } catch (e) {
        if (e instanceof NeedsPage) skip(`only a page knows "${e.message}"`);
        throw e;
      }
      const { parts, selection } = player.session.state;
      // the lab tests' ids are given by hand, so a target's id isn't taken for one
      const known = new Set(
        JSON.stringify(c.text)
          .match(/"id":"[^"]*"/g)
          ?.map((x) => x.slice(6, -1)),
      );
      expect({ parts: starred(parts, known), after: starred(selection, known) }).toEqual({
        parts: c.parts,
        after: c.after,
      });
    });
});
