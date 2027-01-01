import { isAddress } from '../form/check.js';
import { isOwn, outline, type OutlineNode } from '../form/lists.js';
import type { Line, Names, Part, Run } from '../form/types.js';
import { nameOf, sayObject } from '../form/words.js';
import type { Slice } from './slice.js';

const signs: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = (s: string): string => s.replace(/[&<>"]/g, (c) => signs[c] ?? c);
const tag = (name: string, inner: string, attributes: Readonly<Record<string, string | undefined>> = {}): string =>
  `<${name}${Object.entries(attributes)
    .map(([k, v]) => (v === undefined ? '' : ` ${k}="${escape(v)}"`))
    .join('')}>${inner}</${name}>`;

function run(r: Run, names: Names | undefined): string {
  let out = escape(r.text ?? (r.target === undefined ? (r.alt ?? '') : nameOf(names, r)))
    // a program that reads this takes several blanks for one
    .replace(/ {2}/g, ' \u00a0')
    .replaceAll('\n', '<br>');
  if (r.target !== undefined) out = tag('span', out, { 'data-target': `${r.target}:${r.id ?? ''}` });
  if (r.inline !== undefined) out = tag('span', out, { 'data-inline': r.inline });
  if (r.style !== undefined) out = tag('span', out, { 'data-style': r.style });
  if (r.italic) out = tag('em', out);
  if (r.bold) out = tag('strong', out);
  // a stored address may be one that would run something where it is pasted
  return r.link === undefined || !isAddress(r.link) ? out : tag('a', out, { href: r.link });
}

const runs = (line: Line, names: Names | undefined): string => (line.runs ?? []).map((r) => run(r, names)).join('');

function lines(list: readonly Line[], names: Names | undefined): string {
  const say = (node: OutlineNode): string => {
    if (typeof node !== 'number') {
      const items = node.items.map((item) =>
        tag('li', [...(item.at < 0 ? [] : [item.at]), ...item.under].map(say).join('')),
      );
      const start = node.items[0]?.number ?? 0;
      return node.list === 'number'
        ? tag('ol', items.join(''), { type: node.type, start: start === 1 ? undefined : String(start) })
        : tag('ul', items.join(''));
    }
    const p = list[node] as Line & Partial<Part>;
    if (p.rows) {
      const rows = p.rows.map((r, y) =>
        tag('tr', r.cells.map((c) => tag(p.head && y === 0 ? 'th' : 'td', lines(c.lines, names))).join('')),
      );
      return tag('table', tag('tbody', rows.join('')));
    }
    const own = isOwn(p.kind) ? { 'data-kind': p.kind } : {};
    if (!p.runs) return tag('p', escape(sayObject(p as Part)), own);
    const inner = `${own['data-kind'] && p.alt ? `${escape(p.alt)} ` : ''}${runs(p, names)}` || '<br>';
    return tag(p.kind === 'heading' ? `h${String(p.level ?? 1)}` : 'p', inner, { ...own, 'data-style': p.style });
  };
  return outline(list).map(say).join('');
}

/** A piece of a text as HTML for other programs. A piece of one line has no paragraph around it. */
export function htmlOf({ parts, open }: Slice, names?: Names): string {
  const [only] = parts;
  return parts.length === 1 && open[0] && only?.runs ? runs(only, names) : lines(parts, names);
}
