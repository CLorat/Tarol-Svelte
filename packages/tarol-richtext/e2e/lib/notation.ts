// A text and its selection on a few lines, so that a case can be read at a glance and a failure shows what differs.
//
//   h1 Receiving goods          a heading, h1..h3
//   p Ask the {role:r1}.        a paragraph and a target; p1..p4 belongs to the item of that level above; p.note has a style
//   # one                       a numbered item, "##" one deeper; "#@5" begins the list at 5
//   - two                       a bullet, "--" one deeper
//   [ ] open   [x] done         the demo's checklist item; "[[x]]" one deeper
//   img pic1 50% "Hall 2"       a picture, half as wide as the text; img1 belongs to an item
//   tab a ¦ b ‖ c ¦ d           a table of two rows; tabh has a head; "⏎" in a cell begins a new line of it, which may begin as above: "- one⏎# two"
//   tab [a ¦ b ‖ c] ¦ d         selected cells: from the one with "[" to the one with "]", the corners of what is selected (here: a and c)
//   obj All servers             the demo's live table
//   json {…}                    anything else, as it is stored
//
//   *bold*  _italic_  ~term:words~  <words>(https://…)  {asset:a1}  {=a+b}  ⏎ line break (↵ in a cell)  ⇥ tab  ␣ a blank at the end  ⍽ U+00A0  \* a sign as it is
//   |  the caret, or the end of the selection that moves;  ^  its other end.  A selected object has ">" before it.
import type { Line, Part, Point, Run, TextSelection } from './lab.ts';

export const site = 'https://example.org';
const signs = '*_~<>{}|^\\⏎↵⇥¦‖␣⍽';
/** How a line of a cell begins that is more than a plain paragraph. */
const begins = /^(p[1-4]|p(?=\.)|-+|#+)(?:@(\d+))?(?:\.([a-z0-9-]+))?(?: |$)/;
const said: Record<string, string> = { '⏎': '\n', '↵': '\n', '⇥': '\t', '␣': ' ', '⍽': '\u00a0' };

interface Read {
  runs: Run[];
  caret?: number;
  anchor?: number;
}

function readRuns(source: string): Read {
  const out: Read = { runs: [] };
  let at = 0;
  let look: Run = {};
  const put = (text: string) => {
    const last = out.runs.at(-1);
    const { text: was, ...before } = last ?? {};
    if (last && was !== undefined && JSON.stringify(sorted(before)) === JSON.stringify(sorted(look)))
      last.text = was + text;
    else out.runs.push({ text, ...look });
    at += text.length;
  };
  const toggle = (key: 'bold' | 'italic') => {
    const { [key]: on, ...rest } = look;
    look = on ? rest : { ...rest, [key]: true };
  };
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!;
    if (c === '\\') put(source[++i] ?? '');
    else if (c === '*') toggle('bold');
    else if (c === '_') toggle('italic');
    else if (c === '~') {
      if (look.style) {
        const { style: _, ...rest } = look;
        look = rest;
      } else {
        const end = source.indexOf(':', i);
        look = { ...look, style: source.slice(i + 1, end) };
        i = end;
      }
    } else if (c === '<') {
      const address = /^(?:\\.|[^>\\])*>\(([^)]*)\)/.exec(source.slice(i + 1))?.[1];
      look = { ...look, link: address ?? site };
    } else if (c === '>') {
      const { link: _, ...rest } = look;
      look = rest;
      if (source[i + 1] === '(') i = source.indexOf(')', i);
    } else if (c === '{') {
      const end = source.indexOf('}', i);
      const inner = source.slice(i + 1, end);
      const { link: _, ...own } = look;
      if (inner.startsWith('='))
        out.runs.push({ inline: 'demo.formula', data: { source: inner.slice(1) }, alt: inner.slice(1), ...own });
      else
        out.runs.push({ target: inner.slice(0, inner.indexOf(':')), id: inner.slice(inner.indexOf(':') + 1), ...own });
      at++;
      i = end;
    } else if (c === '|') out.caret = at;
    else if (c === '^') out.anchor = at;
    else put(said[c] ?? c);
  }
  return out;
}
const sorted = (o: object) => Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1));

export interface Scene {
  parts: Part[];
  selection: TextSelection | null;
}
/** The nth line has the id p00001, p00002, …; a table's columns are c00001… and its rows r00001… */
export const idOf = (n: number): string => `p${String(n).padStart(5, '0')}`;

function readLine(source: string, place: (r: Read) => Run[]): Line {
  const m = begins.exec(source);
  if (!m) return { kind: 'paragraph', runs: place(readRuns(source)) };
  const sign = m[1]!;
  const level = sign.startsWith('p') ? Number(sign[1] ?? 0) : sign.length;
  return {
    kind: sign.startsWith('p') ? 'paragraph' : sign.startsWith('-') ? 'bullet' : 'number',
    ...(level ? { level } : {}),
    ...(m[2] ? { start: Number(m[2]) } : {}),
    ...(m[3] ? { style: m[3] } : {}),
    runs: place(readRuns(source.slice(m[0].length))),
  };
}

export function read(source: string): Scene {
  let caret: Point | undefined;
  let anchor: Point | undefined;
  let whole: string | undefined;
  let from: { part: string; row: string; column: string } | undefined;
  let to: typeof from;
  const lines = source
    .replace(/^\n/, '')
    .replace(/\n[ \t]*$/, '')
    .split('\n');
  const indent = Math.min(...lines.map((l) => /^ */.exec(l)![0].length));
  const parts = lines.map((raw, i): Part => {
    let l = raw.slice(indent);
    const id = idOf(i + 1);
    if (l.startsWith('>')) {
      whole = id;
      l = l.slice(1);
    }
    const place = (r: Read, more: Omit<Point, 'at'>) => {
      if (r.caret !== undefined) caret = { ...more, at: r.caret };
      if (r.anchor !== undefined) anchor = { ...more, at: r.anchor };
      return r.runs;
    };
    const cut = l.indexOf(' ');
    const head = cut < 0 ? l : l.slice(0, cut);
    const rest = cut < 0 ? '' : l.slice(cut + 1);
    let m: RegExpExecArray | null;
    if ((m = /^\[+([ x])\]+/.exec(l))) {
      const level = /^\[+/.exec(l)![0].length;
      const done = m[1] === 'x';
      const runs = place(readRuns(l.slice(m[0].length + 1)), { part: id });
      return { id, kind: 'demo.check', level, runs, alt: done ? '[x]' : '[ ]', ...(done ? { data: { done } } : {}) };
    }
    if ((m = /^h([1-3])$/.exec(head)))
      return { id, kind: 'heading', level: Number(m[1]), runs: place(readRuns(rest), { part: id }) };
    if ((m = /^(p([1-4]?)|-+|#+)(?:@(\d+))?(?:\.([a-z0-9-]+))?$/.exec(head))) {
      const paragraph = m[1]!.startsWith('p');
      const level = paragraph ? Number(m[2] ?? 0) : m[1]!.length;
      return {
        id,
        kind: paragraph ? 'paragraph' : m[1]!.startsWith('-') ? 'bullet' : 'number',
        ...(level ? { level } : {}),
        ...(m[3] ? { start: Number(m[3]) } : {}),
        ...(m[4] ? { style: m[4] } : {}),
        runs: place(readRuns(rest), { part: id }),
      };
    }
    if ((m = /^(img|obj)([1-4]?)$/.exec(head))) {
      const level = m[2] ? { level: Number(m[2]) } : {};
      if (m[1] === 'obj') return { id, kind: 'demo.assets', ...level, alt: rest, data: { type: 'server' } };
      const [, image, width, alt] = /^(\S+)(?: (\d+)%)?(?: "(.*)")?$/.exec(rest)!;
      return {
        id,
        kind: 'image',
        ...level,
        image: image!,
        ...(alt ? { alt } : {}),
        ...(width ? { width: Number(width) } : {}),
      };
    }
    if ((m = /^tab(h?)([1-4]?)$/.exec(head))) {
      const rows = rest.split('‖').map((r) => r.split('¦').map((c) => c.trim()));
      const columns = rows[0]!.map((_, x) => ({ id: `c${String(x + 1).padStart(5, '0')}` }));
      return {
        id,
        kind: 'table',
        ...(m[2] ? { level: Number(m[2]) } : {}),
        columns,
        ...(m[1] ? { head: true } : {}),
        rows: rows.map((r, y) => {
          const row = `r${String(y + 1).padStart(5, '0')}`;
          return {
            id: row,
            cells: r.map((c, x) => {
              const cell = { part: id, row, column: columns[x]!.id };
              if (c.startsWith('[')) from = cell;
              if (/(^|[^\\])\]$/.test(c)) to = cell;
              const words = c.slice(from === cell ? 1 : 0, to === cell ? -1 : undefined);
              return { lines: words.split('⏎').map((t, line) => readLine(t, (r) => place(r, { ...cell, line }))) };
            }),
          };
        }),
      };
    }
    if (head === 'json') return { id, ...(JSON.parse(rest) as object) } as Part;
    throw new Error(`"${l}" is no line of a text`);
  });
  if (whole) return { parts, selection: { kind: 'part', part: whole } };
  if (from && to) {
    const { part, ...anchor } = from;
    return { parts, selection: { kind: 'cells', part, anchor, head: { row: to.row, column: to.column } } };
  }
  if (!caret) return { parts, selection: null };
  return { parts, selection: { kind: 'text', anchor: anchor ?? caret, head: caret } };
}

function writeRuns(runs: readonly Run[], caret: number, anchor: number): string {
  let at = 0;
  let out = '';
  const mark = (upTo: number) => {
    // at the same place the anchor comes first
    let s = '';
    if (anchor === upTo && anchor !== caret) s += '^';
    if (caret === upTo) s += '|';
    return s;
  };
  const esc = (c: string) =>
    c === '\n' ? '⏎' : c === '\t' ? '⇥' : c === '\u00a0' ? '⍽' : signs.includes(c) ? `\\${c}` : c;
  runs.forEach((r) => {
    out += mark(at);
    const open = `${r.link ? '<' : ''}${r.bold ? '*' : ''}${r.italic ? '_' : ''}${r.style ? `~${r.style}:` : ''}`;
    const close = `${r.style ? '~' : ''}${r.italic ? '_' : ''}${r.bold ? '*' : ''}${r.link ? (r.link === site ? '>' : `>(${r.link})`) : ''}`;
    let inner = '';
    if (r.text === undefined) {
      inner = r.target
        ? `{${r.target}:${r.id}}`
        : r.inline === 'demo.formula'
          ? `{=${String(r.data?.['source'])}}`
          : `{?${JSON.stringify(r)}}`;
      at++;
    } else
      for (let i = 0; i < r.text.length; i++) {
        if (i) inner += mark(at);
        inner += esc(r.text[i]!);
        at++;
      }
    out += open + inner + close;
  });
  // a blank at the end can't be seen
  return (out + mark(at)).replace(/ (?=[*_~<>|^]*$)/, '␣');
}

export function write(parts: readonly Part[], selection: TextSelection | null): string {
  const text = selection?.kind === 'text' ? selection : null;
  const at = (p: Point | undefined, part: string, row?: string, column?: string, line?: number) =>
    p?.part === part && p.row === row && p.column === column && p.line === line ? p.at : -1;
  const runs = (l: { runs?: Run[] }, part: string, row?: string, column?: string, line?: number) =>
    writeRuns(l.runs ?? [], at(text?.head, part, row, column, line), at(text?.anchor, part, row, column, line));
  /** A cell as it is read: its lines, and whether what is selected begins or ends here. */
  const cell = (lines: readonly Line[], part: string, row: string, column: string) => {
    const at = (p: { row: string; column: string } | undefined) => p?.row === row && p.column === column;
    const cells = selection?.kind === 'cells' && selection.part === part ? selection : undefined;
    const words = lines.map((l, y) => {
      // `runs` has written a backslash as two already
      const text = runs(l, part, row, column, y)
        .replaceAll('⏎', '↵')
        .replace(/^ /, '␣')
        .replace(/[[\]]/g, (sign) => `\\${sign}`);
      const { kind, level = 0, start, style } = l;
      const sign = kind === 'bullet' ? '-'.repeat(level) : kind === 'number' ? '#'.repeat(level) : `p${level || ''}`;
      const head = `${sign}${start ? `@${start}` : ''}${style ? `.${style}` : ''}`;
      if (head !== 'p') return `${head} ${text}`.trimEnd();
      return begins.test(text) ? `\\${text}` : text;
    });
    return `${at(cells?.anchor) ? '[' : ''}${words.join('⏎')}${at(cells?.head) ? ']' : ''}`;
  };
  const out = parts.map((p) => {
    const level = p.level ?? 0;
    const known = 'id kind level start style runs image alt width columns head rows data'.split(' ');
    const line = (head: string) => {
      const words = runs(p, p.id);
      return `${head}${p.start ? `@${p.start}` : ''}${p.style ? `.${p.style}` : ''}${words ? ` ${words}` : ''}`;
    };
    let s: string;
    if (Object.keys(p).some((k) => !known.includes(k))) s = '';
    else if (p.kind === 'heading') s = line(`h${level}`);
    else if (p.kind === 'paragraph') s = line(`p${level || ''}`);
    else if (p.kind === 'bullet') s = line('-'.repeat(level));
    else if (p.kind === 'number') s = line('#'.repeat(level));
    else if (p.kind === 'demo.check')
      s = `${'['.repeat(level)}${p.data?.['done'] ? 'x' : ' '}${']'.repeat(level)} ${runs(p, p.id)}`;
    else if (p.kind === 'demo.assets') s = `obj${level || ''} ${p.alt}`;
    else if (p.kind === 'image')
      s = `img${level || ''} ${p.image}${p.width ? ` ${p.width}%` : ''}${p.alt ? ` "${p.alt}"` : ''}`;
    else if (p.kind === 'table')
      s = `tab${p.head ? 'h' : ''}${level || ''} ${p
        .rows!.map((r) => r.cells.map((c, x) => cell(c.lines, p.id, r.id, p.columns![x]!.id)).join(' ¦ '))
        .join(' ‖ ')}`;
    else s = '';
    if (!s) {
      const { id: _, ...rest } = p;
      s = `json ${JSON.stringify(rest)}`;
    }
    return (selection?.kind === 'part' && selection.part === p.id ? '>' : '') + s.trimEnd();
  });
  // both corners have to be there
  if (selection?.kind === 'cells' && !/\[.*\]|\].*\[/s.test(out.find((_, i) => parts[i]?.id === selection.part) ?? ''))
    out.push(`(no such cells: ${JSON.stringify(selection)})`);
  if (!selection) out.push('(no selection)');
  if (
    selection?.kind === 'text' &&
    ![selection.anchor, selection.head].every((p) => parts.some((q) => q.id === p.part))
  )
    out.push(`(nowhere: ${JSON.stringify(selection)})`);
  return out.join('\n');
}
/** What a case expects, written the way a result is written. */
export const canonical = (source: string): string => {
  const s = read(source);
  return write(s.parts, s.selection);
};
export type { Line };
