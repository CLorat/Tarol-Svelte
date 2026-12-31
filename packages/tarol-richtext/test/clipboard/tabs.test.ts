import { describe, expect, it } from 'vitest';
import { readTabs } from '../../src/lib/clipboard/tabs.js';
import { pasteText } from '../../src/lib/clipboard/slice.js';
import { check, limits } from '../../src/lib/form/check.js';
import { nothingLost } from '../../src/lib/model/allowed.js';
import { Session } from '../../src/lib/model/session.js';
import { all, readIn, written } from './written.js';

const read = (text: string): string[] | undefined => {
  const table = readTabs(text.split('\n'));
  return table && written([table]);
};

describe('a table that comes as words', () => {
  it('has the same number of tabs in each of its lines', () => {
    expect(read('Load\tStraps\nPallet\t2\nDrums\t')).toEqual([
      'table',
      '  Load | Straps',
      '  Pallet | 2',
      '  Drums | ',
    ]);
    expect(read('Load\tStraps\nPallet')).toBeUndefined();
    expect(read('Load\tStraps')).toBeUndefined();
    expect(read('one\ntwo')).toBeUndefined();
  });

  it('may have line breaks and tabs in cells that stand in quotes, as Excel writes them', () => {
    expect(read('"one\ntwo ""x"""\t2\n3\t"4\t5"')).toEqual(['table', '  one\\ntwo "x" | 2', '  3 | 4\t5']);
    expect(read('"in quotes"\t2\n3\t4"')).toEqual(['table', '  "in quotes" | 2', '  3 | 4"']);
    expect(read('"never closed\t2\n3\t4')).toEqual(['table', '  "never closed | 2', '  3 | 4']);
  });

  it('is none where the tabs only set lines in or stand behind the sign of an item', () => {
    expect(read('\tone\n\ttwo')).toBeUndefined();
    expect(read('1.\tone\n2.\ttwo')).toBeUndefined();
    expect(read('•\tone\n•\ttwo')).toBeUndefined();
    expect(read('1\tone\n2\ttwo')).toEqual(['table', '  1 | one', '  2 | two']);
  });

  it('is cut at what a table can have, and that is said', () => {
    const lost = nothingLost();
    const table = readTabs(
      Array.from({ length: limits.rows + 5 }, () => 'a\t'.repeat(limits.columns + 1)),
      lost,
    );
    expect(table?.rows).toHaveLength(limits.rows);
    expect(table?.columns).toHaveLength(limits.columns);
    expect(lost.cut).toBe(5 + 2);
  });

  it('goes into a text from the clipboard of a keyboard', () => {
    const session = new Session({
      text: { v: 1, parts: [{ id: 'aaaaa1', kind: 'paragraph', runs: [] }] },
      rules: all,
      kinds: {},
      names: {},
    });
    const change = pasteText(session.state, 'Load\tStraps\nPallet\t2\n', nothingLost());
    if (change) session.commit(change);
    expect(written(session.stored().parts).slice(0, 3)).toEqual(['table', '  Load | Straps', '  Pallet | 2']);
    expect(check(all, session.stored())).toEqual([]);
  });

  it('comes from plain text that is too long otherwise, as far as it goes', () => {
    const got = readIn({ text: 'Load\tStraps, a net and two people\r\n'.repeat(20_000) });
    expect(got?.slice.parts[0]?.rows).toHaveLength(limits.rows);
    expect(got?.lost).toEqual({ cut: 20_000 - limits.rows });
    expect(readIn({ text: 'words '.repeat(100_000) })).toMatchObject({ slice: { parts: [] }, lost: { tooLong: 1 } });
  });
});
