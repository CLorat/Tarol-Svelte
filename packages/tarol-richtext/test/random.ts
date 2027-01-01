import type { Spot } from '../src/lib/clipboard/drag.js';
import type { TextRules } from '../src/lib/form/check.js';
import type { Line, Part, Run } from '../src/lib/form/types.js';
import type { Point, TextSelection } from '../src/lib/model/point.js';
import { lengthOfRuns } from '../src/lib/model/runs.js';
import type { State } from '../src/lib/model/change.js';

/** The same numbers each time for the same seed (mulberry32), so that a failure can be played again. */
export class Dice {
  constructor(private seed: number) {}
  /** 0 to 1. */
  next(): number {
    this.seed = (this.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** A whole number below n. */
  below(n: number): number {
    return Math.floor(this.next() * n);
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  one<T>(list: readonly T[]): T {
    return list[this.below(list.length)] as T;
  }
}

const pieces = ['a', 'bc', ' ', 'def ', '\n', '👍🏽', 'é', 'x y', '\t', '12.', 'שלום', '👨‍👩‍👧'];
const addresses = ['https://a.example', 'https://b.example', 'mailto:x@a.example'];

export function randomRun(d: Dice): Run {
  const look = {
    ...(d.chance(0.25) ? { bold: true as const } : {}),
    ...(d.chance(0.2) ? { italic: true as const } : {}),
    ...(d.chance(0.15) ? { style: 'term' } : {}),
  };
  if (d.chance(0.15)) return { target: d.one(['asset', 'role']), id: d.one(['a1', 'r1', 'zz']), ...look };
  if (d.chance(0.06)) return { inline: 'demo.formula', data: { source: 'a+b' }, alt: 'a+b', ...look };
  if (d.chance(0.03)) return { inline: 'later.thing', alt: 'something', ...look };
  return { text: d.one(pieces), ...look, ...(d.chance(0.15) ? { link: d.one(addresses) } : {}) };
}
const randomRuns = (d: Dice): Run[] => Array.from({ length: d.below(5) }, () => randomRun(d));

let count = 0;
const id = (): string => `rnd${String(count++).padStart(5, '0')}`;

/** A text that a field may have stored, with everything in it that is possible. */
export function randomParts(d: Dice, most = 7): Part[] {
  const out: Part[] = [];
  let above = 0;
  for (let i = 1 + d.below(most); i > 0; i--) {
    const kind = d.one([
      'paragraph',
      'paragraph',
      'heading',
      'bullet',
      'number',
      'number',
      'number',
      'demo.check',
      'image',
      'table',
      'demo.assets',
      'later.block',
      'later.line',
    ]);
    const item = ['bullet', 'number', 'demo.check', 'later.line'].includes(kind);
    const level = kind === 'heading' ? 1 + d.below(3) : item ? 1 + d.below(Math.min(4, above + 1)) : d.below(above + 1);
    above = kind === 'heading' ? 0 : level;
    const base = { id: id(), kind, ...(level ? { level } : {}) };
    const style = d.chance(0.2) ? { style: d.one(['note', 'warning']) } : {};
    if (kind === 'image')
      out.push({
        ...base,
        image: 'pic1',
        ...(d.chance(0.5) ? { alt: 'Hall' } : {}),
        ...(d.chance(0.3) ? { width: 50 } : {}),
      });
    else if (kind === 'table') out.push({ ...base, ...randomTable(d) });
    else if (kind === 'demo.assets') out.push({ ...base, alt: 'Servers', data: { type: 'server' } });
    else if (kind === 'later.block') out.push({ ...base, alt: 'New', data: { x: [1, { y: 2 }] } });
    else if (kind === 'demo.check')
      out.push({
        ...base,
        ...(d.chance(0.5) ? { data: { done: true }, alt: '[x]' } : { alt: '[ ]' }),
        runs: randomRuns(d),
      });
    else if (kind === 'later.line') out.push({ ...base, alt: 'New', runs: randomRuns(d) });
    else
      out.push({
        ...base,
        ...(kind === 'number' && d.chance(0.25) ? { start: 1 + d.below(9) } : {}),
        ...(kind === 'heading' ? {} : style),
        runs: randomRuns(d),
      });
  }
  return out;
}
function randomTable(d: Dice): Partial<Part> {
  const columns = Array.from({ length: 1 + d.below(3) }, () => ({ id: id() }));
  const lines = (n: number): Line[] => {
    let above = 0;
    return Array.from({ length: n }, () => {
      const kind = d.one(['paragraph', 'paragraph', 'bullet', 'number']);
      const level = kind === 'paragraph' ? d.below(above + 1) : 1 + d.below(Math.min(4, above + 1));
      above = level;
      return {
        kind,
        ...(level ? { level } : {}),
        ...(kind === 'number' && d.chance(0.3) ? { start: 1 + d.below(5) } : {}),
        ...(d.chance(0.1) ? { style: 'note' } : {}),
        runs: randomRuns(d),
      };
    });
  };
  return {
    columns,
    ...(d.chance(0.5) ? { head: true as const } : {}),
    rows: Array.from({ length: 1 + d.below(3) }, () => ({
      id: id(),
      cells: columns.map(() => ({ lines: lines(d.chance(0.3) ? 1 + d.below(4) : 1) })),
    })),
  };
}

const everything: TextRules = {
  headings: [1, 2, 3],
  lists: true,
  tables: true,
  images: true,
  bold: true,
  italic: true,
  webLinks: true,
  targets: ['asset', 'role'],
  paragraphStyles: ['note', 'warning'],
  textStyles: ['term'],
  blocks: ['demo.check', 'demo.assets'],
  inlines: ['demo.formula'],
};
/** Everything, nothing, or some of it. */
export function randomRules(d: Dice): TextRules {
  if (d.chance(0.4)) return everything;
  return Object.fromEntries(Object.entries(everything).filter(() => d.chance(0.5)));
}

const isHigh = (c: string | undefined): boolean => c !== undefined && /^[\ud800-\udbff]$/.test(c);
function randomAt(d: Dice, runs: readonly Run[]): number {
  let at = d.below(lengthOfRuns(runs) + 1);
  if (d.chance(0.3)) at = d.chance(0.5) ? 0 : lengthOfRuns(runs);
  const text = runs.map((r) => r.text ?? '\ufffc').join('');
  if (isHigh(text[at - 1])) at--;
  return at;
}
/** A place in a cell. */
function randomInTable(d: Dice, table: Part): Point {
  const row = d.one(table.rows ?? []);
  const x = d.below(row.cells.length);
  const lines = row.cells[x]?.lines ?? [];
  const line = d.below(lines.length);
  return {
    part: table.id,
    row: row.id,
    column: table.columns?.[x]?.id ?? '',
    line,
    at: randomAt(d, lines[line]?.runs ?? []),
  };
}
export function randomPoint(d: Dice, state: State): Point {
  const part = d.one(state.parts);
  if (part.rows && d.chance(0.85)) return randomInTable(d, part);
  if (!part.runs || part.kind.startsWith('later')) return { part: part.id, at: d.below(2) };
  return { part: part.id, at: randomAt(d, part.runs) };
}
export function randomSelection(d: Dice, state: State): TextSelection {
  const tables = state.parts.filter((p) => p.rows);
  if (tables.length && d.chance(0.55)) {
    // text in one cell, or cells
    const table = d.one(tables);
    const a = randomInTable(d, table);
    const b = randomInTable(d, table);
    const { row = '', column = '', line = 0 } = a;
    if (d.chance(0.4))
      return {
        kind: 'cells',
        part: table.id,
        anchor: { row, column },
        head: { row: b.row ?? '', column: b.column ?? '' },
      };
    if (d.chance(0.5)) return { kind: 'text', anchor: a, head: a };
    return { kind: 'text', anchor: a, head: { ...a, line: d.below(line + 1), at: 0 } };
  }
  const anchor = randomPoint(d, state);
  if (d.chance(0.1)) return { kind: 'part', part: anchor.part };
  if (d.chance(0.5)) return { kind: 'text', anchor, head: anchor };
  return {
    kind: 'text',
    anchor,
    head: d.chance(0.5)
      ? {
          part: anchor.part,
          at: randomPoint(d, { ...state, parts: state.parts.filter((p) => p.id === anchor.part) }).at,
        }
      : randomPoint(d, state),
  };
}

/** Somewhere to drop something: between letters, or above or below a part. */
export const randomSpot = (d: Dice, state: State, whole = false): Spot =>
  !whole && d.chance(0.7)
    ? randomPoint(d, state)
    : { part: d.one(state.parts).id, above: d.chance(0.5), instead: d.chance(0.3) };

/** A command that somebody could give, or a wrong one. */
export function randomCommand(d: Dice, state: State): readonly [name: string, arg?: unknown] {
  const kinds = [
    { kind: 'paragraph' },
    { kind: 'heading', level: 1 + d.below(3) },
    { kind: 'bullet' },
    { kind: 'number' },
    { kind: 'number', start: 1 + d.below(5) },
    { kind: 'demo.check' },
  ];
  const own = d.one(state.parts);
  const op = { op: d.one(['before', 'after', 'remove', 'back', 'on', 'before', 'after', 'nothing']) };
  if (state.selection.kind === 'cells' || (state.selection.kind === 'text' && state.selection.head.row)) {
    if (d.chance(0.4))
      return d.one<readonly [string, unknown?]>([
        ['row', op],
        ['column', op],
        ['tab', { back: d.chance(0.4) }],
        ['head'],
        ['remove'],
      ]);
  }
  return d.one<readonly [string, unknown?]>([
    ['insertText', { text: d.one(pieces) }],
    ['insertText', { text: d.one(pieces) }],
    ['insertText', { text: d.one(['a\u200bb', '\u0000', ' ', '- ']) }],
    ['enter'],
    ['enter'],
    ['lineBreak'],
    ['backspace'],
    ['backspace'],
    ['backspace'],
    ['forward'],
    ['forward'],
    ['delete', { unit: d.one(['word', 'line']), back: d.chance(0.5) }],
    ['kind', d.one(kinds)],
    ['kind', d.one(kinds)],
    ['indent'],
    ['outdent'],
    ['start', d.chance(0.3) ? null : { at: 1 + d.below(12) }],
    ['move', { by: d.one([-1, 1]) }],
    ['style', d.one(['note', 'warning', null, 'nothing'])],
    ['textStyle', d.one(['term', null, 'nothing'])],
    ['bold'],
    ['italic'],
    ['plain'],
    ['link', d.one([...addresses, null, 'java' + 'script:alert(1)'])],
    ['insertTarget', { target: d.one(['asset', 'role', 'other']), id: d.one(['a1', 'r1']) }],
    ['insertInline', { kind: 'demo.formula', data: { source: 'c' } }],
    ['insertBlock', d.one([{ kind: 'demo.assets', data: { type: 'x' }, alt: 'X' }, { kind: 'demo.check' }])],
    [
      'data',
      { part: own.id, data: own.kind === 'demo.check' ? d.one([{ done: true }, null]) : { type: 'y' }, alt: 'Y' },
    ],
    ['selectAll'],
    ['tab'],
    ['remove'],
    ['head'],
    ['row', op],
    ['column', op],
    ['insertText', { text: d.one(['https://a.example/b ', '(www.a.example)', 'www.a.example. ']) }],
    ['insertTable', { rows: d.below(4), columns: 1 + d.below(3), head: d.chance(0.5) }],
    [
      'insertImage',
      { image: d.one(['pic1', 'pic2', '']), ...(d.chance(0.5) ? { alt: 'A\nhall', width: 5 + d.below(110) } : {}) },
    ],
    ['image', d.one([{ alt: 'New' }, { alt: null }, { width: 40 }, { width: null }, { image: 'pic3' }, {}])],
  ]);
}
