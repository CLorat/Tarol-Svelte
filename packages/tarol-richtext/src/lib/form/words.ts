import { isItem, isOwn, levelOf, numbers } from './lists.js';
import type { FormattedText, Line, Names, Part, Run } from './types.js';

/** What a target is called for this reader: its name, else its kind in brackets. */
export function nameOf(names: Names | undefined, run: Run): string {
  const kind = run.target ?? '';
  const known = names && Object.hasOwn(names, kind) ? names[kind] : undefined;
  return (known && Object.hasOwn(known, run.id ?? '') ? known[run.id ?? ''] : undefined) ?? `[${kind}]`;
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
    return (isItem(p) ? '   '.repeat(at - 1) + sign : '   '.repeat(at) + own) + words(p, names);
  });
  return lines.join('\n').replace(/\n+$/, '');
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
  const seen = (r: Run): boolean => r.text === undefined || /\S/.test(r.text);
  return text.v !== 1 || text.parts.some((p) => (p.runs || p.rows ? runsOf(p).some(seen) : true));
}

/** How long a text is for a person who counts: characters, and one for everything that isn't text. */
export const lengthOf = (text: Pick<FormattedText, 'parts'>): number =>
  text.parts.reduce(
    (n, p) => n + runsOf(p).reduce((m, r) => m + (r.text === undefined ? 1 : Array.from(r.text).length), 0),
    0,
  );

const escape = (s: string): string => s.replace(/[\\`*_[\]<>|#]/g, '\\$&');
const first = (s: string): string =>
  s.replace(/^(\s*\d+)([.)])(?=\s|$)/, '$1\\$2').replace(/^(\s*)([-+])(?=\s|$)/, '$1\\$2');

function marked(line: Line, names: Names | undefined): string {
  const runs = (line.runs ?? []).map((r) => {
    if (r.target !== undefined) return `[${escape(nameOf(names, r)).replaceAll('\n', ' ')}](${r.target}:${r.id ?? ''})`;
    if (r.inline !== undefined) return `[${escape(r.alt ?? r.inline).replaceAll('\n', ' ')}](${r.inline})`;
    if (r.text === undefined) return '\\[…\\]';
    const sign = (r.bold ? '**' : '') + (r.italic ? '*' : '');
    const s = escape(r.text)
      .replace(/^([ \t\n]*)([^]*?)([ \t\n]*)$/, (_, a: string, core: string, z: string) =>
        core ? a + sign + core + sign + z : a + z,
      )
      .replaceAll('\n', '<br>');
    return r.link === undefined ? s : `[${s}](<${r.link}>)`;
  });
  return first(runs.join(''));
}

/** The text as Markdown, made to be read by an assistant: a target is `[Name](asset:id)`. */
export function markdown(text: FormattedText, names?: Names): string {
  const count = numbers(text.parts);
  const out: string[] = [];
  text.parts.forEach((p, i) => {
    const at = levelOf(p);
    const item = isItem(p);
    const pad = '    '.repeat(item ? at - 1 : at);
    const above = text.parts[i - 1];
    if (above && !(item && isItem(above))) out.push('');
    const styled = (p.style ? `[${p.style}] ` : '') + marked(p, names);
    if (p.kind === 'heading') out.push(`${'#'.repeat(p.level ?? 1)} ${marked(p, names)}`);
    else if (p.kind === 'bullet') out.push(`${pad}- ${styled}`);
    else if (p.kind === 'number') out.push(`${pad}${String(count[i])}. ${styled}`);
    else if (p.kind === 'paragraph') out.push(pad + styled);
    else if (p.kind === 'image') out.push(`${pad}![${escape(p.alt ?? '')}](image:${p.image ?? ''})`);
    else if (p.kind === 'table') {
      const cell = (lines: readonly Line[]): string => {
        const n = numbers(lines);
        const sign = (l: Line, k: number): string =>
          l.kind === 'bullet' ? '• ' : l.kind === 'number' ? `${String(n[k])}. ` : '';
        return lines.map((l, k) => sign(l, k) + (l.style ? `[${l.style}] ` : '') + marked(l, names)).join('<br>');
      };
      const rows = (p.rows ?? []).map((r) => `| ${r.cells.map((c) => cell(c.lines)).join(' | ')} |`);
      const width = p.columns?.length ?? 0;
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
