import { isItem, isOwn, levelOf, numbers } from './lists.js';
import { trim } from './letters.js';
import type { FormattedText, Line, Names, Part, Run } from './types.js';

/** What a target is called for this reader: its name, else its kind in brackets. */
export function nameOf(names: Names | undefined, run: Run): string {
  const kind = run.target ?? '';
  const known = names && Object.hasOwn(names, kind) ? names[kind] : undefined;
  const by = (id: string): string | undefined => (known && Object.hasOwn(known, id) ? known[id] : undefined);
  return by(run.id ?? '') ?? by('') ?? `[${kind}]`;
}

/** Every run of a part, those in the cells of a table too. */
export const runsOf = (p: Part): Run[] => [
  ...(p.runs ?? []),
  ...(p.rows ?? []).flatMap((r) => r.cells.flatMap((c) => c.lines.flatMap((l) => l.runs ?? []))),
];

const words = (line: Line, names: Names | undefined): string =>
  (line.runs ?? []).map((r) => r.text ?? (r.target === undefined ? (r.alt ?? '[…]') : nameOf(names, r))).join('');

/** What stands for a part that has no line: its description, else its kind. */
export const sayObject = (p: Part): string => `[${p.alt ?? p.kind}]`;

/** The text for a clipboard or an export: one line for each part, with the numbers of its lists. */
export function plain(text: Pick<FormattedText, 'parts'>, names?: Names): string {
  const count = numbers(text.parts);
  const lines = text.parts.map((p, i) => {
    const at = levelOf(p);
    if (p.rows)
      return p.rows
        .map((r) =>
          r.cells
            .map((c) =>
              c.lines
                .map((l) => words(l, names))
                .join(' ')
                .replaceAll('\n', ' '),
            )
            .join('\t'),
        )
        .join('\n');
    if (!p.runs) return '   '.repeat(at) + sayObject(p);
    const own = isOwn(p.kind) && p.alt ? `${p.alt} ` : '';
    const sign = p.kind === 'number' ? `${String(count[i])}. ` : own || '- ';
    return (isItem(p) ? '   '.repeat(Math.max(0, at - 1)) + sign : '   '.repeat(at) + own) + words(p, names);
  });
  return trim(lines.join('\n'), /\n/, 'end');
}

/** The words for a search. Without the names of targets: a hit would tell a reader what they may not see. */
export function search(text: FormattedText): string {
  const of = (line: Line): string =>
    (line.runs ?? []).map((r) => r.text ?? (r.target === undefined ? (r.alt ?? '') : '')).join('');
  return text.parts
    .flatMap((p) =>
      p.rows ? p.rows.map((r) => r.cells.flatMap((c) => c.lines.map(of)).join(' ')) : p.runs ? of(p) : (p.alt ?? ''),
    )
    .map((line) => line.replace(/[ \t\n\xa0]+/g, ' ').replace(/^ | $/g, ''))
    .filter((line) => line !== '')
    .join('\n');
}

/** Whether something in the text can be seen. A text of another version is: nobody may take it for an empty one. */
export function filled(text: FormattedText): boolean {
  // the next line, U+0085, is a blank to the server
  const seen = (r: Run): boolean => r.text === undefined || /[^\s\x85]/.test(r.text);
  return text.v !== 1 || text.parts.some((p) => (p.runs || p.rows ? runsOf(p).some(seen) : true));
}

/** How long a text is for a person who counts: characters, and one for everything that isn't text. */
export const lengthOf = (text: Pick<FormattedText, 'parts'>): number =>
  text.parts.reduce(
    (n, p) => n + runsOf(p).reduce((m, r) => m + (r.text === undefined ? 1 : Array.from(r.text).length), 0),
    0,
  );

// All that could be a sign of Markdown, wherever it stands; an "&" only where it would begin the name of a sign (&copy;).
// "](" is escaped at both: some readers drop the escapes of a link's words and read them again.
const escape = (s: string): string => s.replace(/[\\`*_~[\]<>|#]|&(?=[A-Za-z][A-Za-z0-9]*;)|(?<=\])\(/g, '\\$&');
const broken = (s: string): string => escape(s).replaceAll('\n', '<br>');
const oneLine = (s: string): string => escape(s).replaceAll('\n', ' ');

const isBlank = (sign: string): boolean => /^[\s\x85]$/.test(sign);
/** Whether a sign is part of a word, so that a star behind it could end bold. */
const isLetter = (sign: string): boolean => !/^[\s\x85\p{P}\p{S}]$/u.test(sign);
/** Whether every reader of Markdown sees the end of a word here. For a euro sign or an emoji they differ. */
const parts = (sign: string): boolean => /^(?:[\s\x85]|(?![\u{10000}-\u{10ffff}])\p{P}|(?=[ -~])\p{S})$/u.test(sign);
const firstOf = (s: string): string => String.fromCodePoint(s.codePointAt(0) ?? 0);
const lastOf = (s: string): string => Array.from(s.slice(-2)).at(-1) ?? '';

/** Neighbours that look alike in Markdown as one, without empty ones: bold can't end and begin at one place. */
function joined(runs: readonly Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    if (r.text === '') continue;
    const last = out.at(-1);
    const alike = !!last?.bold === !!r.bold && !!last?.italic === !!r.italic;
    if (last?.text !== undefined && r.text !== undefined && last.link === undefined && r.link === undefined && alike)
      out[out.length - 1] = { ...last, text: last.text + r.text };
    else out.push(r);
  }
  return out;
}

/** A text with its looks. The signs stand at the words: `** x**` is no bold in Markdown. */
function looked(r: Run, before?: Run, after?: Run): string {
  const text = r.text ?? '';
  const core = trim(text, /[\s\x85]/);
  if (!core || !(r.bold || r.italic)) return broken(text);
  const at = text.indexOf(core);
  const [blank, rest] = [text.slice(0, at), text.slice(at + core.length)];
  const beside = (x: Run | undefined): string | undefined => (x?.link === undefined ? x?.text : undefined);
  const [above, below] = [beside(before), beside(after)];
  // nor is `**Stop.**Then`: between a sign and a letter stars say nothing, so it is said as in HTML
  const tags =
    (!blank &&
      above !== undefined &&
      (before?.bold || before?.italic ? !isBlank(lastOf(above)) : !isLetter(firstOf(core)) && !parts(lastOf(above)))) ||
    (!rest &&
      below !== undefined &&
      !after?.bold &&
      !after?.italic &&
      !isLetter(lastOf(core)) &&
      !parts(firstOf(below)));
  const put = (on: boolean | undefined, sign: string, name: string, s: string): string =>
    !on ? s : tags ? `<${name}>${s}</${name}>` : sign + s + sign;
  return broken(blank) + put(r.bold, '**', 'b', put(r.italic, '*', 'i', broken(core))) + broken(rest);
}

function marked(line: Line, names: Names | undefined): string {
  let out = '';
  joined(line.runs ?? []).forEach((r, i, all) => {
    const link =
      r.target !== undefined
        ? `[${oneLine(nameOf(names, r))}](${r.target}:${r.id ?? ''})`
        : r.inline !== undefined
          ? `[${oneLine(r.alt ?? r.inline)}](${r.inline})`
          : r.text !== undefined && r.link !== undefined
            ? `[${looked(r)}](<${r.link}>)`
            : undefined;
    // "Stop!" before a link would make a picture of it, loaded from the writer's address
    if (link && out.endsWith('!')) out = `${out.slice(0, -1)}\\!`;
    out += link ?? (r.text === undefined ? '\\[…\\]' : looked(r, all[i - 1], all[i + 1]));
  });
  // four blanks in front would be code; and what begins with "1." or "-" is no list, "---" no rule
  return trim(out, /[ \t]/)
    .replace(/^(\s*\d+)([.)])(?=\s|$)/, '$1\\$2')
    .replace(/^(\s*)([-+])(?=\s|[-\s]*$)/, '$1\\$2');
}

/** The text as Markdown, made to be read by an assistant: a target is `[Name](asset:id)`. */
export function markdown(text: FormattedText, names?: Names): string {
  const count = numbers(text.parts);
  const out: string[] = [];
  text.parts.forEach((p, i) => {
    const at = levelOf(p);
    const item = isItem(p);
    const pad = '    '.repeat(item ? Math.max(0, at - 1) : at);
    const above = text.parts[i - 1];
    if (above && !(item && isItem(above))) out.push('');
    const styled = (p.style ? `[${p.style}] ` : '') + marked(p, names);
    if (p.kind === 'heading') out.push(`${'#'.repeat(Math.min(6, Math.max(1, p.level ?? 1)))} ${marked(p, names)}`);
    else if (p.kind === 'bullet') out.push(`${pad}- ${styled}`);
    else if (p.kind === 'number') out.push(`${pad}${String(count[i])}. ${styled}`);
    else if (p.kind === 'paragraph') out.push(pad + styled);
    else if (p.kind === 'image') out.push(`${pad}![${escape(p.alt ?? '')}](image:${p.image ?? ''})`);
    else if (p.kind === 'table' && p.columns && p.rows) {
      const cell = (lines: readonly Line[]): string => {
        const n = numbers(lines);
        const sign = (l: Line, k: number): string =>
          l.kind === 'bullet' ? '• ' : l.kind === 'number' ? `${String(n[k])}. ` : '';
        return lines.map((l, k) => sign(l, k) + (l.style ? `[${l.style}] ` : '') + marked(l, names)).join('<br>');
      };
      const rows = p.rows.map((r) => `| ${r.cells.map((c) => cell(c.lines)).join(' | ')} |`);
      const width = p.columns.length;
      if (!p.head) rows.unshift('|' + '  |'.repeat(width));
      rows.splice(1, 0, '|' + ' --- |'.repeat(width));
      out.push(...rows.map((r) => pad + r));
    } else if (isOwn(p.kind) && !p.runs) out.push(`${pad}[${escape(p.alt ?? p.kind)}](${p.kind})`);
    else {
      const alt = p.alt ? escape(p.alt) + (p.runs ? ' ' : '') : '';
      out.push(`${pad}${item ? '- ' : ''}[${p.kind}] ${alt}${marked(p, names)}`.trimEnd());
    }
  });
  return out.join('\n');
}
