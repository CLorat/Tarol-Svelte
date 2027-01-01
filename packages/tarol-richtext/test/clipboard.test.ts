import { describe, expect, it } from 'vitest';
import { htmlOf } from '../src/lib/clipboard/html.js';
import { pasteSlice, pasteText, sliceOf } from '../src/lib/clipboard/slice.js';
import type { Part, Run } from '../src/lib/form/types.js';
import { check, type TextRules } from '../src/lib/form/check.js';
import { readParts } from '../src/lib/form/read.js';
import { nothingLost } from '../src/lib/model/allowed.js';
import { changeOf } from '../src/lib/model/change.js';
import { Session } from '../src/lib/model/session.js';
import { demo } from './demo.js';
import { grid } from './grid.js';
import { names } from './play.js';
import { Dice, randomParts, randomRules } from './random.js';

const all: TextRules = {
  headings: [1, 2, 3],
  lists: true,
  tables: true,
  images: true,
  bold: true,
  italic: true,
  webLinks: true,
  targets: ['asset', 'role'],
  blocks: ['demo.check', 'demo.assets'],
};
const part = (id: string, kind: string, text: string | readonly Run[], more: Partial<Part> = {}): Part => ({
  id,
  kind,
  runs: typeof text === 'string' ? (text ? [{ text }] : []) : text,
  ...more,
});
const session = (parts: readonly Part[], rules = all): Session =>
  new Session({ text: { v: 1, parts }, rules, kinds: demo, names });
const select = (s: Session, a: string, from: number, b = a, to = from): void => {
  s.select({ kind: 'text', anchor: { part: a, at: from }, head: { part: b, at: to } });
};
const short = (parts: readonly Part[]): string[] =>
  parts.map((p) => `${p.kind}${String(p.level ?? '')} ${(p.runs ?? []).map((r) => r.text ?? '*').join('')}`);

describe('a piece of a text', () => {
  it('of a line goes into another line and takes its look along, not the kind of its line', () => {
    const s = session([
      part('a', 'heading', [{ text: 'bold', bold: true }], { level: 1 }),
      part('b', 'bullet', 'xy', { level: 1 }),
    ]);
    select(s, 'a', 1, 'a', 3);
    const slice = sliceOf(s.state);
    select(s, 'b', 1);
    const change = slice && pasteSlice(s.state, slice, false, nothingLost());
    expect(change?.parts[1]?.runs).toEqual([{ text: 'x' }, { text: 'ol', bold: true }, { text: 'y' }]);
    expect(change?.selection).toMatchObject({ head: { part: 'b', at: 3 } });
  });

  it('of several lines goes on in the line above and in the one below', () => {
    const s = session([
      part('a', 'paragraph', 'one'),
      part('b', 'bullet', 'two', { level: 1 }),
      part('c', 'paragraph', 'xy'),
    ]);
    select(s, 'a', 1, 'b', 2);
    const slice = sliceOf(s.state);
    expect(slice?.open).toEqual([true, true]);
    select(s, 'c', 1);
    const change = slice && pasteSlice(s.state, slice, false, nothingLost());
    expect(short(change?.parts ?? [])).toEqual(['paragraph one', 'bullet1 two', 'paragraph xne', 'bullet1 twy']);
  });

  it('that a field doesn’t allow loses what isn’t allowed, keeps its words and says how much', () => {
    const s = session([part('t', 'paragraph', '')], { bold: true });
    const lost = nothingLost();
    const change = pasteSlice(
      s.state,
      {
        parts: [
          part('a', 'heading', [{ text: 'T' }, { target: 'role', id: 'r1' }], { level: 1 }),
          part('b', 'number', [{ text: 'site', link: 'https://a.example', bold: true }], { level: 1 }),
          { id: 'c', kind: 'image', image: 'pic1' },
        ],
        open: [false, false],
      },
      false,
      lost,
    );
    s.commit(change!, lost);
    expect(s.stored().parts.map((p) => [p.kind, p.runs])).toEqual([
      ['paragraph', [{ text: 'TDriver' }]],
      ['paragraph', [{ text: 'site', bold: true }]],
    ]);
    expect(lost).toMatchObject({ pictures: 1 });
    expect(Object.values(lost).reduce((a, b) => a + b, 0)).toBeGreaterThan(3);
  });

  it('of a newer version can be moved, not doubled', () => {
    const later = { id: 'n', kind: 'later.block', alt: 'New' } as Part;
    const s = session([later, part('a', 'paragraph', 'x')]);
    const slice = { parts: [later], open: [false, false] as const };
    select(s, 'a', 1);
    const lost = nothingLost();
    expect(pasteSlice(s.state, slice, true, lost)).toBeUndefined();
    expect(lost.newer).toBe(1);
    s.select({ kind: 'part', part: 'n' });
    s.run('backspace');
    select(s, 'a', 1);
    expect(pasteSlice(s.state, slice, true, nothingLost())?.parts.map((p) => p.id)).toEqual(['a', 'n']);
  });
});

describe('plain text', () => {
  it('becomes a part for each line, and items in a list', () => {
    const s = session([part('a', 'number', 'x', { level: 2 })]);
    select(s, 'a', 1);
    const change = pasteText(s.state, 'one\r\ntwo\n', nothingLost());
    expect(short(change?.parts ?? [])).toEqual(['number2 xone', 'number2 two']);
  });
  it('is cleaned of signs that a text can’t have', () => {
    const s = session([part('a', 'paragraph', '')]);
    expect(pasteText(s.state, 'a\u0000\u200bb', nothingLost())?.parts[0]?.runs).toEqual([{ text: 'ab' }]);
    expect(pasteText(s.state, '', nothingLost())).toBeUndefined();
  });
  it.each<[string, string, boolean]>([
    ['1,500 lines', 'x\n'.repeat(1500), true],
    ['1,501 lines', 'x\n'.repeat(1501), false],
    ['1,501 items', '- x\n'.repeat(1501), false],
    ['one line of 200 kB', 'ä'.repeat(99_000), true],
    ['one line above it', 'ä'.repeat(100_001), false],
    ['a hundred lines above it', `${'x'.repeat(2001)}\n`.repeat(100), false],
  ])('of %s is taken as a whole, or not at all', (_, text, taken) => {
    const s = session([part('a', 'paragraph', 'here')]);
    const lost = nothingLost();
    expect(pasteText(s.state, text, lost) !== undefined).toBe(taken);
    expect(lost).toEqual({ ...nothingLost(), tooLong: taken ? 0 : 1 });
  });
});

describe('HTML for other programs', () => {
  it('has real lists, the names of targets, and nothing that could run', () => {
    const html = htmlOf(
      {
        parts: [
          part('a', 'number', '<b>&', { level: 1, start: 3 }),
          part('b', 'bullet', [{ target: 'role', id: 'r1', bold: true }], { level: 2 }),
          part('c', 'paragraph', [{ text: 'a  b\nc', link: 'https://a.example/?x=1&y=2' }], { style: 'note' }),
        ],
        open: [false, false],
      },
      names,
    );
    expect(html).toBe(
      '<ol start="3"><li><p>&lt;b&gt;&amp;</p><ul><li><p><strong><span data-target="role:r1">Driver</span></strong></p></li></ul></li></ol>' +
        '<p data-style="note"><a href="https://a.example/?x=1&amp;y=2">a \u00a0b<br>c</a></p>',
    );
  });
  it('numbers of a deeper level are letters and small roman ones, as in the editor', () => {
    const step = (id: string, level: number): Part => part(id, 'number', id, { level });
    expect(htmlOf({ parts: [step('a', 1), step('b', 2), step('c', 3), step('d', 4)], open: [false, false] })).toBe(
      '<ol><li><p>a</p><ol type="a"><li><p>b</p><ol type="i"><li><p>c</p><ol><li><p>d</p></li></ol></li></ol></li></ol></li></ol>',
    );
  });
  it('has no link with an address that is none', () => {
    // eslint-disable-next-line no-script-url -- it must be left out
    const runs = [{ text: 'here', link: 'javascript:alert(1)' }];
    expect(htmlOf({ parts: [part('a', 'paragraph', runs)], open: [true, true] })).toBe('here');
  });
  it('of a piece of one line has no paragraph around it', () => {
    expect(htmlOf({ parts: [part('a', 'heading', 'x', { level: 1 })], open: [true, true] })).toBe('x');
  });
});

describe('several items, put in', () => {
  const item = (id: string, text: string, level = 1): Part => part(id, 'bullet', text, { level });
  const put = (into: Part[], id: string, at: number, parts: Part[]): string[] => {
    const s = session(into);
    select(s, id, at);
    s.commit(pasteSlice(s.state, { parts, open: [false, false] }, false, nothingLost())!);
    return short(s.state.parts);
  };
  it('at the start of a line leave it the kind it has', () => {
    const parts = [item('m', 'one'), item('n', 'two')];
    expect(put([part('a', 'paragraph', 'x')], 'a', 0, parts)).toEqual(['bullet1 one', 'paragraph twox']);
  });
  const three = [item('m', 'one'), item('n', 'two', 2), item('o', 'z')];
  it('in a deeper item keep the order among themselves', () => {
    expect(put([item('a', 'a'), item('b', 'xy', 2)], 'b', 1, three)).toEqual([
      'bullet1 a',
      'bullet2 xone',
      'bullet3 two',
      'bullet2 zy',
    ]);
  });
  it('in a paragraph are a list of their own', () => {
    expect(put([part('a', 'paragraph', 'xy')], 'a', 1, three)).toEqual(['paragraph xone', 'bullet1 two', 'bullet1 zy']);
  });
});

describe('plain text beside a link', () => {
  it('inside a link belongs to it, at its end not', () => {
    const link = 'https://example.org';
    const s = session([part('a', 'paragraph', [{ text: 'plan', link }])]);
    const paste = (at: number): readonly Run[] | undefined => {
      select(s, 'a', at);
      return pasteText(s.state, 'XY', nothingLost())?.parts[0]?.runs;
    };
    expect(paste(2)).toEqual([{ text: 'plXYan', link }]);
    expect(paste(4)).toEqual([{ text: 'plan', link }, { text: 'XY' }]);
  });
});

describe('what a selection beside pictures copies', () => {
  const image = (id: string): Part => ({ id, kind: 'image', image: 'p1' });
  const parts = [image('p'), part('a', 'paragraph', 'one'), image('q')];
  const copied = (a: string, from: number, b: string, to: number): string[] | undefined => {
    const s = session(parts);
    select(s, a, from, b, to);
    return sliceOf(s.state)?.parts.map((p) => p.id);
  };
  it('has a picture only if it covers it', () => {
    expect(copied('p', 0, 'q', 1)).toEqual(['p', 'a', 'q']);
    expect(copied('p', 1, 'q', 0)).toEqual(['a']);
    expect(copied('p', 1, 'q', 1)).toEqual(['a', 'q']);
    expect(copied('q', 0, 'p', 0)).toEqual(['p', 'a']);
  });
  it('is nothing for a caret, and the picture for a selected one', () => {
    expect(copied('a', 1, 'a', 1)).toBeUndefined();
    expect(copied('p', 0, 'p', 0)).toBeUndefined();
    expect(copied('p', 0, 'p', 1)).toEqual(['p']);
  });
  it('lands below a selected picture, which stays', () => {
    const s = session(parts);
    s.select({ kind: 'part', part: 'p' });
    const change = pasteSlice(
      s.state,
      { parts: [part('x', 'paragraph', 'new')], open: [false, false] },
      true,
      nothingLost(),
    );
    expect(change?.parts.map((p) => p.id)).toEqual(['p', 'x', 'a', 'q']);
    expect(change?.selection).toMatchObject({ head: { part: 'x', at: 3 } });
  });
  it('without own kinds whose data is wrong: they stay out and are counted', () => {
    const s = session([part('a', 'paragraph', '')]);
    const lost = nothingLost();
    const wrong: Part = { id: 'x', kind: 'demo.assets', alt: 'All', data: {} };
    const sign = part('y', 'paragraph', [{ inline: 'demo.formula', alt: '', data: { source: '' } }]);
    expect(pasteSlice(s.state, { parts: [wrong, sign], open: [false, false] }, false, lost)).toBeUndefined();
    expect(lost.newer).toBe(2);
  });
});

describe('a piece that no editor of ours wrote', () => {
  const put = (parts: unknown, rules = all): { parts: readonly Part[]; errors: unknown[] } => {
    const s = session([part('aaaaaa', 'paragraph', '')], rules);
    const change = pasteSlice(s.state, { parts: readParts(parts), open: [false, false] }, false, nothingLost());
    if (change) s.commit(change);
    const stored = { v: 1, parts: [part('aaaaaa', 'paragraph', '')] };
    return { parts: s.state.parts, errors: check(rules, s.stored(), { stored, kinds: demo }) };
  };

  it('comes in as its words where it is no part', () => {
    const { parts, errors } = put([
      { id: 'x', kind: 'heading', runs: [{ text: 'no level' }] },
      { id: 'x', kind: 'paragraph', level: -3, runs: [{ text: 'too high' }] },
      { id: 'x', kind: 'paragraph', start: 4, runs: [{ text: 'a number that is none' }] },
      { id: 'x', kind: 'demo.check', data: { done: 'maybe' }, alt: '?', runs: [{ text: 'data that is none' }] },
      { id: 'x', kind: 'demo.check', alt: 'wrong', runs: [{ text: 'another alt' }] },
      { id: 'x', kind: 'image', image: 'not a key', alt: 'gone' },
      {
        id: 'x',
        kind: 'table',
        columns: [{ id: 'c' }, { id: 'c' }],
        rows: [{ id: 'r', cells: [{ lines: [{ kind: 'paragraph', runs: [{ text: 'one cell' }] }] }] }],
      },
    ]);
    expect(errors).toEqual([]);
    expect(short(parts)).toEqual([
      'paragraph no level',
      'paragraph too high',
      'paragraph a number that is none',
      'paragraph data that is none',
      'demo.check another alt',
      'paragraph one cell',
    ]);
  });

  it('never makes a text that the server refuses, whatever it says', () => {
    const odd = [
      -1,
      0,
      3,
      99,
      '',
      'x',
      'https://a.example',
      '\u0007',
      true,
      [],
      {},
      { a: 1e-9 },
      null,
      'demo.check',
      'table',
    ];
    let changed = 0;
    for (let seed = 1; seed <= Number(process.env['PIECES'] ?? 3000); seed++) {
      const d = new Dice(seed);
      const source = JSON.parse(JSON.stringify(randomParts(d))) as unknown[];
      const walk = (value: unknown): void => {
        if (typeof value !== 'object' || value === null) return;
        const of = value as Record<string, unknown>;
        for (const name of Object.keys(of)) {
          if (d.chance(0.04)) of[name] = d.one(odd);
          else if (d.chance(0.02)) Reflect.deleteProperty(of, name);
          else walk(of[name]);
        }
        if (!Array.isArray(value) && d.chance(0.02))
          of[d.one(['level', 'start', 'style', 'alt', 'width', 'image', 'link', 'data', 'later'])] = d.one(odd);
      };
      walk(source);
      const parts: unknown = JSON.parse(JSON.stringify(source));
      try {
        readParts(parts);
      } catch {
        continue; // it isn't even of the right types
      }
      changed++;
      const rules = randomRules(d);
      expect(put(parts, rules).errors, `seed ${String(seed)}: ${JSON.stringify(parts)}`).toEqual([]);
    }
    expect(changed).toBeGreaterThan(800);
  });
});

describe('a line that becomes another kind', () => {
  const as = (from: Part, members: object): Part | undefined => {
    const s = session([from]);
    s.commit(changeOf(s.state).set(from.id, members));
    expect(check(all, s.stored(), { stored: { v: 1, parts: [from] }, kinds: demo })).toEqual([]);
    return s.state.parts[0];
  };
  it('loses what the new kind cannot have, and says what its data says', () => {
    const checked = { kind: 'demo.check', level: 1 };
    expect(as(part('aaaaaa', 'number', 'x', { level: 1, start: 3 }), checked)).toEqual({
      id: 'aaaaaa',
      kind: 'demo.check',
      level: 1,
      runs: [{ text: 'x' }],
      alt: '[ ]',
    });
    expect(as(part('aaaaaa', 'paragraph', 'x', { style: 'note' }), checked)?.style).toBeUndefined();
    // somebody else stored a heading of a rank that there isn't
    expect(as(part('aaaaaa', 'heading', 'x', { level: 9 }), { level: 8 })?.level).toBe(3);
  });
  it('is never a thing, and a thing never a line', () => {
    const picture: Part = { id: 'aaaaaa', kind: 'image', image: 'pic1' };
    expect(as(picture, { kind: 'demo.check', level: 1 })).toEqual(picture);
    expect(as(part('aaaaaa', 'paragraph', 'x'), { kind: 'image' })?.kind).toBe('paragraph');
    expect(as(part('aaaaaa', 'paragraph', 'x'), { kind: 'demo.assets', alt: 'All' })?.kind).toBe('paragraph');
  });
});

describe('in the words of a step', () => {
  const steps = [
    part('o', 'number', 'outer', { level: 1 }),
    part('a', 'number', 'one', { level: 2 }),
    part('b', 'paragraph', '', { level: 2 }),
    part('c', 'number', 'two', { level: 2 }),
  ];
  const table = grid('a ¦ b', {}, '');
  /** What stands behind the outer step, in short. */
  const put = (id: string, at: number, parts: Part[]): string => {
    const s = session(steps);
    select(s, id, at);
    s.commit(pasteSlice(s.state, { parts, open: [false, false] }, false, nothingLost())!);
    return s.state.parts
      .slice(1)
      .map((p) => `${p.kind}${String(p.level ?? '')}`)
      .join(' ');
  };
  it('a table belongs to the step: between its words, below it, and in the place of an empty line', () => {
    expect(put('a', 1, [table])).toBe('number2 table2 number2 paragraph2 number2');
    expect(put('a', 3, [table])).toBe('number2 table2 paragraph2 number2');
    expect(put('b', 0, [table])).toBe('number2 table2 number2');
  });
  it('paragraphs of a page belong to it too, and so does what of the step stands behind them', () => {
    const page = [part('x', 'paragraph', 'x'), part('y', 'paragraph', 'y'), table, part('z', 'paragraph', 'z')];
    expect(put('a', 1, page)).toBe('number2 paragraph2 table2 paragraph2 paragraph2 number2');
    expect(put('b', 0, [part('x', 'paragraph', 'x', { level: 1 }), table])).toBe('number2 paragraph1 table1 number2');
  });
  it('what comes with steps of its own keeps its depth', () => {
    const own = [part('s', 'number', 's', { level: 1 }), { ...table, level: 1 }, table];
    expect(put('b', 0, own)).toBe('number2 number1 table1 table number1');
  });
  it('a heading behind an item keeps its rank, and what stands under it its place', () => {
    const more = [
      part('s', 'bullet', 's', { level: 1 }),
      { ...table, level: 1 },
      part('h', 'heading', 'H', { level: 2 }),
      table,
    ];
    expect(put('a', 3, more)).toBe('number2 table2 heading2 table paragraph number1');
  });
});
