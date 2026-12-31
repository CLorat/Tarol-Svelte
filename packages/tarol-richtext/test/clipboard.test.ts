import { describe, expect, it } from 'vitest';
import { htmlOf } from '../src/lib/clipboard/html.js';
import { pasteSlice, pasteText, sliceOf } from '../src/lib/clipboard/slice.js';
import type { Part, Run } from '../src/lib/form/types.js';
import { nothingLost } from '../src/lib/model/allowed.js';
import { Session } from '../src/lib/model/session.js';
import type { TextRules } from '../src/lib/form/check.js';
import { demo } from './demo.js';
import { names } from './play.js';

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
});

describe('HTML for other programs', () => {
  it('has real lists, the names of targets, and nothing that could run', () => {
    const html = htmlOf(
      {
        parts: [
          part('a', 'number', '<b>&', { level: 1, start: 3 }),
          part('b', 'bullet', [{ target: 'role', id: 'r1', bold: true }], { level: 2 }),
          part('c', 'paragraph', [{ text: 'a  b\nc', link: 'https://a.example/?x="1"' }], { style: 'note' }),
        ],
        open: [false, false],
      },
      names,
    );
    expect(html).toBe(
      '<ol start="3"><li><p>&lt;b&gt;&amp;</p><ul><li><p><strong><span data-target="role:r1">Driver</span></strong></p></li></ul></li></ol>' +
        '<p data-style="note"><a href="https://a.example/?x=&quot;1&quot;">a \u00a0b<br>c</a></p>',
    );
  });
  it('of a piece of one line has no paragraph around it', () => {
    expect(htmlOf({ parts: [part('a', 'heading', 'x', { level: 1 })], open: [true, true] })).toBe('x');
  });
});
