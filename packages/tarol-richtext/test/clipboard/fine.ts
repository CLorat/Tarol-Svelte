import { expect } from 'vitest';
import type { Outside } from '../../src/lib/clipboard/in.js';
import { pasteSlice } from '../../src/lib/clipboard/slice.js';
import { check, limits, type TextRules } from '../../src/lib/form/check.js';
import { toJson } from '../../src/lib/form/normal.js';
import { read } from '../../src/lib/form/read.js';
import type { Cell, Line, Part } from '../../src/lib/form/types.js';
import { nothingLost } from '../../src/lib/model/allowed.js';
import type { TextSelection } from '../../src/lib/model/point.js';
import { Session } from '../../src/lib/model/session.js';
import { readIn } from './written.js';

const para = (id: string, text: string, kind = 'paragraph', level?: number): Part => ({
  id,
  kind,
  ...(level ? { level } : {}),
  runs: text ? [{ text }] : [],
});

/** Where something can go in: an empty text, a line, items, a heading, more than one part. */
const places = (rules: TextRules): [string, Part[], TextSelection][] => {
  const at = (part: string, a: number, to = part, b = a): TextSelection => ({
    kind: 'text',
    anchor: { part, at: a },
    head: { part: to, at: b },
  });
  const out: [string, Part[], TextSelection][] = [
    ['an empty text', [para('aaaaa1', '')], at('aaaaa1', 0)],
    ['the middle of a line', [para('aaaaa1', 'before after')], at('aaaaa1', 7)],
    [
      'several parts',
      [para('aaaaa1', 'one'), para('aaaaa2', 'two'), para('aaaaa3', 'three')],
      at('aaaaa1', 1, 'aaaaa3', 2),
    ],
  ];
  if (rules.lists)
    out.push(
      ['an item', [para('aaaaa1', 'one', 'number', 1), para('aaaaa2', 'two', 'bullet', 2)], at('aaaaa2', 1)],
      ['an empty item', [para('aaaaa1', 'one', 'number', 1), para('aaaaa2', '', 'number', 1)], at('aaaaa2', 0)],
    );
  if (rules.headings?.includes(2)) out.push(['a heading', [para('aaaaa1', 'About it', 'heading', 2)], at('aaaaa1', 5)]);
  if (rules.tables) {
    const cell = (text: string): Cell => ({
      lines: [{ kind: 'paragraph', runs: text ? [{ text }] : [] }],
    });
    const table: Part = {
      id: 'aaaaa1',
      kind: 'table',
      columns: [{ id: 'co0001' }, { id: 'co0002' }],
      rows: [
        { id: 'ro0001', cells: [cell('one'), cell('')] },
        { id: 'ro0002', cells: [cell('three'), cell('four')] },
      ],
    };
    const spot = { part: 'aaaaa1', row: 'ro0001', column: 'co0001', line: 0, at: 1 };
    out.push(
      ['the words of a cell', [table], { kind: 'text', anchor: spot, head: spot }],
      [
        'selected cells',
        [table],
        {
          kind: 'cells',
          part: 'aaaaa1',
          anchor: { row: 'ro0001', column: 'co0002' },
          head: { row: 'ro0002', column: 'co0002' },
        },
      ],
    );
  }
  return out;
};

const rest = { ...nothingLost(), tables: undefined, headings: undefined };

/** Pastes it into every place: what comes out passes the check, is in its normal form, and one undo takes it all back. */
export function pastedAnywhere(from: Partial<Outside>, rules: TextRules): void {
  const got = readIn(from, rules);
  if (!got) return;
  // the pictures are sent before they get here
  const parts = got.slice.parts.map((p) => (p.image ? { ...p, image: 'pic1' } : p));
  const images = got.slice.parts.flatMap((p) => p.image ?? []);
  expect(images.filter((i) => i !== '~')).toEqual(got.pictures.map((_, i) => `~${String(i)}`));
  // one that didn't come along is said, and its place is marked
  expect(images.length - got.pictures.length).toBeLessThanOrEqual(got.lost.pictures ?? 0);
  for (const n of Object.values(got.lost)) expect(n).toBeGreaterThan(0);
  if (!parts.length) return;
  for (const [place, before, selection] of places(rules)) {
    const session = new Session({ text: { v: 1, parts: before }, rules, kinds: {}, names: {} });
    session.select(selection);
    const lost = nothingLost();
    const change = pasteSlice(session.state, { ...got.slice, parts }, false, lost);
    if (!change) throw new Error(`nothing goes into ${place}`);
    session.commit(change, lost);
    // what the editor itself takes away of it was not read well; a cell has only lines, and says what isn't one
    const inCell = place.includes('cell') && !(parts.length === 1 && parts[0]?.rows);
    const { tables, headings } = lost;
    const others = { ...lost, tables: undefined, headings: undefined };
    expect([others, ...(inCell ? [] : [tables, headings])], place).toEqual([rest, ...(inCell ? [] : [0, 0])]);
    if (inCell)
      for (const words of wordsOfEach(parts)) expect(wordsOfParts(session.state.parts), place).toContain(words);
    const text = session.stored();
    expect(check(rules, text), place).toEqual([]);
    expect(toJson(read(toJson(text))), place).toBe(toJson(text));
    session.run('undo');
    expect(session.state.parts, place).toEqual(before);
  }
  expect(parts.length).toBeLessThanOrEqual(limits.parts);
}

const wordsOfLine = (line: Line): string =>
  (line.runs ?? []).map((r) => r.text ?? (r.id === 'r1' ? 'Driver' : 'x')).join('');

/** The words of each line, as `wordsOfParts` has them. */
const wordsOfEach = (parts: readonly Part[]): string[] => parts.map((p) => wordsOfParts([p])).filter(Boolean);

/** All words, without the signs of items and the blanks between them. */
export const wordsOfParts = (parts: readonly Part[]): string =>
  parts
    .flatMap((p) =>
      p.rows ? p.rows.flatMap((r) => r.cells.flatMap((c) => c.lines.map(wordsOfLine))) : [wordsOfLine(p)],
    )
    .map((words) => words.replace(/(^|\s)(\d+[.)]|[-•\u00b7]) /g, '$1'))
    .join('')
    .replace(/\s+/g, '');
