import { readdirSync, readFileSync, existsSync } from 'node:fs';
import type { Lost } from '../../src/lib/model/allowed.js';
import { readOutside, type Incoming, type Outside } from '../../src/lib/clipboard/in.js';
import type { TextRules } from '../../src/lib/form/check.js';
import type { Line, Part, Run } from '../../src/lib/form/types.js';

/** A field that allows all that can come from outside. */
export const all: TextRules = {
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
};
/** A field that allows nothing but words. */
export const words: TextRules = {};

const signs = new Map([
  ['paragraph', ''],
  ['heading', '#'],
  ['bullet', '-'],
  ['number', '1.'],
  ['image', 'img'],
  ['table', 'table'],
]);

function writtenRun(run: Run): string {
  let out = run.text ?? (run.target ? `{${run.target}:${run.id ?? ''}}` : `{${run.inline ?? ''}}`);
  out = out.replaceAll('\n', '\\n');
  if (run.link) out = `[${out}](${run.link})`;
  if (run.style) out = `${run.style}(${out})`;
  if (run.italic) out = `_${out}_`;
  return run.bold ? `**${out}**` : out;
}

const writtenLine = (line: Line | Part): string => {
  const p = line as Part;
  const sign = `${signs.get(p.kind) ?? p.kind}${p.level ? String(p.level) : ''}${p.start ? `=${String(p.start)}` : ''}`;
  const more = `${p.style ? `.${p.style}` : ''}${p.head ? ' head' : ''}${p.image ? ` ${p.image}` : ''}`;
  const said = p.runs ? p.runs.map(writtenRun).join('') : (p.alt ?? '');
  return [sign + more, said].filter(Boolean).join(' ');
};

/** Parts as short lines, so that a person can compare them with the sample: `1.1=3 words`, `-2 words`, a row as `a | b`. */
export const written = (parts: readonly Part[]): string[] =>
  parts.flatMap((p) => [
    writtenLine(p),
    ...(p.rows ?? []).map((r) => `  ${r.cells.map((c) => c.lines.map(writtenLine).join(' / ')).join(' | ')}`),
  ]);

/** What a sample should come to. */
export interface Expected {
  readonly parts: readonly string[];
  readonly lost: Partial<Lost>;
  /** The kinds of the pictures to send. */
  readonly pictures?: readonly string[];
}

export interface Sample {
  readonly name: string;
  /** What it says of itself. */
  readonly head: string;
  readonly from: Outside;
  readonly expected: Expected;
}

const folder = new URL('../corpus/clipboard/', import.meta.url);
const fileOf = (name: string): string =>
  existsSync(new URL(name, folder)) ? readFileSync(new URL(name, folder), 'utf8') : '';

/** The samples of what programs put on the clipboard. */
export const samples = (): Sample[] =>
  readdirSync(folder)
    .filter((f) => f.endsWith('.html'))
    .sort()
    .map((f) => {
      const name = f.slice(0, -5);
      const [head = '', html = ''] = /^(<!--\n[^]*?\n-->\n)([^]*)$/.exec(fileOf(f))?.slice(1) ?? [];
      const json = fileOf(`${name}.json`);
      const expected = JSON.parse(json || '{"parts":[],"lost":{}}') as Expected;
      return { name, head, from: { html, text: '', rtf: fileOf(`${name}.rtf`), files: [] }, expected };
    });

export const readIn = (from: Partial<Outside>, rules: TextRules = all): Incoming | undefined =>
  readOutside({ html: '', text: '', rtf: '', files: [], ...from }, { rules, paste: [] });
