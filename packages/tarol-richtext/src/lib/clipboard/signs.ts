import { limits } from '../form/check.js';
import { isItem, levelOf } from '../form/lists.js';
import type { Line, Part } from '../form/types.js';

interface Typed {
  readonly text: string;
  /** How far in it stands, in blanks. */
  readonly indent: number;
  /** The number of a numbered item, 0 for a bullet. */
  readonly sign?: number;
  /** What stands behind the sign, or the line without the blanks before it. */
  readonly words: string;
}

function read(text: string, last: boolean): Typed {
  const blanks = /^[ \t\xa0]*/.exec(text)?.[0] ?? '';
  const indent = blanks.replaceAll('\t', '    ').length;
  const words = text.slice(blanks.length);
  // a keyboard takes the blank away behind an empty item at the very end
  const [all, number, letter, behind = ''] = /^(?:(\d{1,4})[.)]|([a-z])\)|[-–*•◦▪‣·])([ \t\xa0]+|$)/.exec(words) ?? [];
  const sign = letter ? letter.charCodeAt(0) - 96 : Number(number ?? 0);
  if (all === undefined || (!behind && !last) || (number !== undefined && (sign < 1 || sign > limits.start)))
    return { text, indent, words };
  // "a)" stands under "1)", also where nobody set it in
  return { text, indent: indent + (letter ? 0.5 : 0), sign, words: words.slice(all.length) };
}

/**
 * Lines of plain text whose signs say that they are a list: "1. ", "1) ", "a) ", "- ", "• ", deeper by the blanks before them. A
 * number counts as a sign only beside its neighbour or as 1: "31. December" is a date. Nothing if no line is an item.
 *
 * `here` is the line they come to: in a list they go on from its level.
 */
export function readSigns(lines: readonly string[], here?: Line): Part[] | undefined {
  const typed = lines.map((text, i) => read(text, i === lines.length - 1));
  const key = (indent: number, sign: number): string => `${String(indent)} ${String(sign)}`;
  const counted = new Set(typed.flatMap((p) => (p.sign ? [key(p.indent, p.sign)] : [])));
  const beside = ({ indent, sign = 0 }: Typed): boolean =>
    sign < 2 || counted.has(key(indent, sign - 1)) || counted.has(key(indent, sign + 1));
  const items = typed.map((p) => p.sign !== undefined && beside(p));
  if (!items.includes(true)) return undefined;

  const base = here ? levelOf(here) - (isItem(here) ? 1 : 0) : 0;
  const parts: Part[] = [];
  /** How far in the open items stand, and what the last one of each level counted. */
  let open: { readonly indent: number; count: number }[] = [];
  typed.forEach((p, i) => {
    // lists in a mail often have an empty line between their items
    if (!p.words && !items[i] && items[i - 1] && items[i + 1]) return;
    open = open.filter((o) => o.indent < p.indent || (items[i] && o.indent === p.indent));
    if (!items[i]) {
      const level = Math.min(limits.level, base + open.length);
      const words = open.length ? p.words : p.text;
      parts.push({ id: '', kind: 'paragraph', ...(level ? { level } : {}), runs: words ? [{ text: words }] : [] });
      return;
    }
    let item = open.at(-1);
    if (item?.indent !== p.indent) open.push((item = { indent: p.indent, count: 0 }));
    const sign = p.sign ?? 0;
    const start = sign && sign !== item.count + 1 ? { start: sign } : {};
    item.count = sign;
    parts.push({
      id: '',
      kind: sign ? 'number' : 'bullet',
      level: Math.min(limits.level, base + open.length),
      ...start,
      runs: p.words ? [{ text: p.words }] : [],
    });
  });
  return parts;
}
