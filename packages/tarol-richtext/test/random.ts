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
    if (kind === 'image') out.push({ ...base, image: 'pic1', ...(d.chance(0.5) ? { alt: 'Hall' } : {}) });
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
  const line = (): Line => ({ kind: 'paragraph', runs: randomRuns(d) });
  return {
    columns,
    ...(d.chance(0.5) ? { head: true as const } : {}),
    rows: Array.from({ length: 1 + d.below(3) }, () => ({
      id: id(),
      cells: columns.map(() => ({ lines: d.chance(0.3) ? [line(), line()] : [line()] })),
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
export function randomPoint(d: Dice, state: State): Point {
  const part = d.one(state.parts);
  if (!part.runs || part.kind.startsWith('later')) return { part: part.id, at: d.below(2) };
  let at = d.below(lengthOfRuns(part.runs) + 1);
  if (d.chance(0.3)) at = d.chance(0.5) ? 0 : lengthOfRuns(part.runs);
  const text = part.runs.map((r) => r.text ?? '\ufffc').join('');
  if (isHigh(text[at - 1])) at--;
  return { part: part.id, at };
}
export function randomSelection(d: Dice, state: State): TextSelection {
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
  ]);
}
