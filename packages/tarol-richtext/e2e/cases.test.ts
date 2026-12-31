// Before a case is played: that what it says can be read, is a text that could be stored, and is written back as it was read.
import { describe, expect, it } from 'vitest';
import type { Case } from './lib/case.ts';
import { everything } from './lib/lab.ts';
import { read, write } from './lib/notation.ts';
import { check, demo } from './lib/reference.ts';
import { clipboard } from './cases/clipboard.ts';
import { composing } from './cases/composing.ts';
import { deleting } from './cases/deleting.ts';
import { dragging } from './cases/dragging.ts';
import { links } from './cases/links.ts';
import { lists } from './cases/lists.ts';
import { marks } from './cases/marks.ts';
import { phone, without } from './cases/phone.ts';
import { pictures } from './cases/pictures.ts';
import { programs } from './cases/programs.ts';
import { selecting } from './cases/selecting.ts';
import { tables } from './cases/tables.ts';
import { typing } from './cases/typing.ts';
import { undoing } from './cases/undoing.ts';

const all: Record<string, readonly Case[]> = {
  typing,
  deleting,
  lists,
  marks,
  selecting,
  undoing,
  clipboard,
  composing,
  programs,
  phone,
  without,
  tables,
  pictures,
  dragging,
  links,
};
for (const [name, cases] of Object.entries(all))
  describe(`the cases of ${name}`, () => {
    it('are named once', () => {
      expect(cases.map((c) => c.name).filter((n, i, all) => all.indexOf(n) !== i)).toEqual([]);
    });
    it.each(cases.map((c) => [c.name, c] as const))('%s', (_, c) => {
      const before = { v: 1, parts: read(c.from).parts };
      for (const text of [c.from, c.to]) {
        const s = read(text);
        const again = read(write(s.parts, s.selection).replace('\n(no selection)', ''));
        expect(again).toEqual(s);
      }
      const after = { v: 1, parts: read(c.to).parts };
      expect(check(c.rules ?? everything, after, before, undefined, demo)).toEqual([]);
    });
  });

describe('the notation', () => {
  it.each([
    ['a list in a cell', 'tab - a⏎-- b⏎#@3 c ¦ p1 d⏎p.note e|'],
    ['signs in a cell that are no list', 'tab \\- a ¦ \\# b ¦ \\p1 c ¦ \\[d\\]|'],
    ['a line break and a next line', 'tab a↵b⏎c| ¦ d'],
    ['selected cells', 'tab [a ¦ b ‖ c] ¦ d'],
    ['selected cells, backwards', 'tab a] ¦ b ‖ c ¦ [d'],
    ['one selected cell', 'tab a ¦ [b]'],
    ['a picture and its width', '>img2 pic1 50% "Hall 2"'],
  ])('says %s', (_, text) => {
    const s = read(text);
    expect(write(s.parts, s.selection)).toBe(text);
    expect(s.selection).not.toBeNull();
  });
});
