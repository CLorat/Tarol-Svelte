// Reference for contract.md sections 1.6 to 1.9: normal form, numbers, plain, search, Markdown. Written to test the samples, not to be shipped.
export const builtin = ['heading', 'paragraph', 'bullet', 'number', 'image', 'table'];
export const members = {
  text: ['v', 'parts'],
  part: ['id', 'kind', 'level', 'start', 'style', 'runs', 'image', 'alt', 'width', 'columns', 'head', 'rows', 'data'],
  column: ['id'],
  row: ['id', 'cells'],
  cell: ['lines'],
  line: ['kind', 'level', 'start', 'style', 'runs'],
  run: ['text', 'target', 'id', 'inline', 'data', 'alt', 'bold', 'italic', 'style', 'link'],
};
const isObject = (x) => typeof x === 'object' && x !== null && !Array.isArray(x);
/** A plain object puts keys like "7" first, so the writer goes over sorted keys itself. */
export function write(x) {
  if (Array.isArray(x)) return `[${x.map(write).join(',')}]`;
  if (x instanceof Map) return `{${[...x].map(([k, v]) => `${JSON.stringify(k)}:${write(v)}`).join(',')}}`;
  if (isObject(x))
    return `{${Object.keys(x)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${write(x[k])}`)
      .join(',')}}`;
  return JSON.stringify(x);
}
const drop = { bold: false, italic: false, head: false, alt: '', level: 0 };
function level(o, name) {
  const out = new Map();
  for (const k of members[name]) if (o[k] != null && drop[k] !== o[k]) out.set(k, o[k]);
  for (const k of Object.keys(o)
    .filter((k) => !members[name].includes(k))
    .sort())
    out.set(k, o[k]);
  if (out.has('data')) {
    if (Object.keys(o.data).length) out.set('data', o.data);
    else out.delete('data');
  }
  return out;
}
export const unknown = (o, name) =>
  Object.keys(o)
    .filter((k) => !members[name].includes(k))
    .sort()[0];
function runs(list) {
  const out = [];
  for (const r of list) {
    const m = level(r, 'run');
    if (m.get('text') === '' && !unknown(r, 'run')) continue;
    const last = out.at(-1),
      look = (x) => write(new Map([...x].filter(([k]) => k !== 'text')));
    if (last?.has('text') && m.has('text') && look(last) === look(m))
      last.set('text', last.get('text') + m.get('text'));
    else out.push(m);
  }
  return out;
}
const line = (l) => {
  const m = level(l, 'line');
  if (m.has('runs')) m.set('runs', runs(l.runs));
  return m;
};
function part(p) {
  const m = level(p, 'part');
  if (p.kind === 'image' && p.width === 100) m.delete('width');
  if (m.has('runs')) m.set('runs', runs(p.runs));
  if (m.has('columns'))
    m.set(
      'columns',
      p.columns.map((c) => level(c, 'column')),
    );
  if (m.has('rows'))
    m.set(
      'rows',
      p.rows.map((r) => {
        const w = level(r, 'row');
        w.set(
          'cells',
          r.cells.map((c) => {
            const x = level(c, 'cell');
            x.set(
              'lines',
              c.lines.length
                ? c.lines.map(line)
                : [
                    new Map([
                      ['kind', 'paragraph'],
                      ['runs', []],
                    ]),
                  ],
            );
            return x;
          }),
        );
        return w;
      }),
    );
  return m;
}
/** The normal form as JSON text. */
export function json(t) {
  if (t.v !== 1)
    return `{"v":${JSON.stringify(t.v)}${Object.keys(t)
      .filter((k) => k !== 'v')
      .sort()
      .map((k) => `,${JSON.stringify(k)}:${write(t[k])}`)
      .join('')}}`;
  const parts = t.parts.map(part);
  const empty = (m) => m.size === 3 && m.get('kind') === 'paragraph' && m.has('id') && m.get('runs')?.length === 0;
  while (parts.length && empty(parts.at(-1))) parts.pop();
  const m = level(t, 'text');
  m.set('parts', parts);
  return write(m);
}
export const normal = (t) => JSON.parse(json(t));
export const partJson = (p) => write(part(p));

// ---- reading: what is no such JSON at all ----
export function read(textJson) {
  const t = JSON.parse(textJson),
    bad = (why) => {
      throw new TypeError(why);
    };
  const deep = (x, d = 0) => {
    if (d > 24) bad('depth');
    if (typeof x === 'object' && x) for (const v of Object.values(x)) deep(v, d + 1);
  };
  deep(t, 1);
  const has = (o, k, ok, need) => {
    if (o[k] == null ? need : !ok(o[k])) bad(k);
  };
  const str = (x) => typeof x === 'string',
    int = Number.isInteger,
    yes = (x) => typeof x === 'boolean',
    list = (x) => Array.isArray(x) && x.every(isObject);
  if (!isObject(t) || !int(t.v)) bad('v');
  if (t.v !== 1) return t;
  has(t, 'parts', list, true);
  const line = (p, need) => {
    has(p, 'kind', str, true);
    has(p, 'level', int);
    has(p, 'start', int);
    has(p, 'style', str);
    has(p, 'runs', list, need);
    for (const r of p.runs ?? []) {
      for (const k of ['text', 'target', 'id', 'inline', 'alt', 'style', 'link']) has(r, k, str);
      has(r, 'bold', yes);
      has(r, 'italic', yes);
      has(r, 'data', isObject);
    }
  };
  for (const p of t.parts) {
    p.id ??= '';
    line(p);
    has(p, 'id', str);
    has(p, 'image', str);
    has(p, 'alt', str);
    has(p, 'width', int);
    has(p, 'head', yes);
    has(p, 'data', isObject);
    has(p, 'columns', list);
    has(p, 'rows', list);
    for (const c of p.columns ?? []) {
      c.id ??= '';
      has(c, 'id', str);
    }
    for (const r of p.rows ?? []) {
      r.id ??= '';
      has(r, 'id', str);
      has(r, 'cells', list, true);
      for (const c of r.cells) {
        has(c, 'lines', list, true);
        for (const l of c.lines) line(l, true);
      }
    }
  }
  return t;
}

// ---- lists ----
export const isOwn = (kind) => /^[a-z][a-z0-9-]{0,19}\.[a-z][a-z0-9-]{0,39}$/.test(kind);
export const isItem = (p) =>
  p.kind === 'bullet' || p.kind === 'number' || (isOwn(p.kind) && p.runs != null && !!p.level);
export const levelOf = (p) => (p.kind === 'heading' ? 0 : Math.min(4, Math.max(0, p.level ?? 0)));
export function numbers(parts) {
  const counts = [0, 0, 0, 0, 0];
  return parts.map((p) => {
    const at = levelOf(p);
    counts.fill(0, at + 1);
    if (p.kind === 'number') return (counts[at] = p.start ?? counts[at] + 1);
    if (isItem(p) || at === 0) counts[at] = 0;
    return 0;
  });
}

// ---- words ----
export const nameOf = (names, r) =>
  Object.hasOwn(names?.[r.target] ?? {}, r.id) ? names[r.target][r.id] : `[${r.target}]`;
const words = (list, names) =>
  (list ?? []).map((r) => r.text ?? (r.target ? nameOf(names, r) : (r.alt ?? '[\u2026]'))).join('');
const shown = (p) => `[${p.alt ?? p.kind}]`;
export function plain(t, names) {
  const n = numbers(t.parts);
  return t.parts
    .map((p, i) => {
      const at = levelOf(p);
      if (p.rows)
        return p.rows
          .map((r) =>
            r.cells
              .map((c) =>
                c.lines
                  .map((l) => words(l.runs, names))
                  .join(' ')
                  .replaceAll('\n', ' '),
              )
              .join('\t'),
          )
          .join('\n');
      if (!p.runs) return '   '.repeat(at) + shown(p);
      const own = isOwn(p.kind) && p.alt ? p.alt + ' ' : '';
      return (
        (isItem(p)
          ? '   '.repeat(at - 1) + (p.kind === 'number' ? `${n[i]}. ` : own || '- ')
          : '   '.repeat(at) + own) + words(p.runs, names)
      );
    })
    .join('\n')
    .replace(/\n+$/, '');
}
export function search(t) {
  const of = (list) => (list ?? []).map((r) => r.text ?? (r.target ? '' : (r.alt ?? ''))).join('');
  return t.parts
    .flatMap((p) =>
      p.rows
        ? p.rows.map((r) =>
            r.cells
              .flatMap((c) => c.lines)
              .map((l) => of(l.runs))
              .join(' '),
          )
        : [p.runs ? of(p.runs) : (p.alt ?? '')],
    )
    .map((s) => s.replace(/[ \t\n\u00a0]+/g, ' ').replace(/^ | $/g, ''))
    .filter(Boolean)
    .join('\n');
}
const escape = (s) => s.replace(/[\\`*_[\]<>|#]/g, '\\$&');
const first = (s) => s.replace(/^(\s*\d+)([.)])(?=\s|$)/, '$1\\$2').replace(/^(\s*)([-+])(?=\s|$)/, '$1\\$2');
export function markdown(t, names) {
  const n = numbers(t.parts),
    out = [];
  const marked = (list) =>
    first(
      (list ?? [])
        .map((r) => {
          if (r.target) return `[${escape(nameOf(names, r)).replaceAll('\n', ' ')}](${r.target}:${r.id})`;
          if (r.inline) return `[${escape(r.alt ?? r.inline).replaceAll('\n', ' ')}](${r.inline})`;
          if (r.text == null) return '\\[\u2026\\]';
          let s = escape(r.text);
          if (r.bold || r.italic)
            s = s.replace(/^([ \t\n]*)([^]*?)([ \t\n]*)$/, (_, a, core, z) =>
              core
                ? a +
                  (r.bold ? '**' : '') +
                  (r.italic ? '*' : '') +
                  core +
                  (r.italic ? '*' : '') +
                  (r.bold ? '**' : '') +
                  z
                : a + z,
            );
          s = s.replaceAll('\n', '<br>');
          return r.link ? `[${s}](<${r.link}>)` : s;
        })
        .join(''),
    );
  t.parts.forEach((p, i) => {
    const at = levelOf(p),
      item = isItem(p),
      pad = '    '.repeat(item ? at - 1 : at);
    if (i && !(item && isItem(t.parts[i - 1]))) out.push('');
    const styled = (p.style ? `[${p.style}] ` : '') + marked(p.runs);
    if (p.kind === 'heading') out.push(`${'#'.repeat(p.level)} ${marked(p.runs)}`);
    else if (p.kind === 'bullet') out.push(`${pad}- ${styled}`);
    else if (p.kind === 'number') out.push(`${pad}${n[i]}. ${styled}`);
    else if (p.kind === 'paragraph') out.push(pad + styled);
    else if (p.kind === 'image') out.push(`${pad}![${escape(p.alt ?? '')}](image:${p.image})`);
    else if (p.kind === 'table') {
      const sign = (l, k) => (l.kind === 'bullet' ? '\u2022 ' : l.kind === 'number' ? `${k}. ` : '');
      const rows = p.rows.map(
        (r) =>
          `| ${r.cells
            .map((c) => {
              const k = numbers(c.lines);
              return c.lines
                .map((l, y) => sign(l, k[y]) + (l.style ? `[${l.style}] ` : '') + marked(l.runs))
                .join('<br>');
            })
            .join(' | ')} |`,
      );
      if (!p.head) rows.unshift('|' + '  |'.repeat(p.columns.length));
      rows.splice(1, 0, '|' + ' --- |'.repeat(p.columns.length));
      out.push(...rows.map((r) => pad + r));
    } else if (isOwn(p.kind) && !p.runs) out.push(`${pad}[${escape(p.alt ?? p.kind)}](${p.kind})`);
    else
      out.push(
        `${pad}${item ? '- ' : ''}[${p.kind}] ${p.alt ? escape(p.alt) + (p.runs ? ' ' : '') : ''}${marked(p.runs)}`.trimEnd(),
      );
  });
  return out.join('\n');
}
/** Whether something can be seen. */
export const filled = (t) =>
  t.parts.some((p) =>
    (p.rows
      ? p.rows
          .flatMap((r) => r.cells)
          .flatMap((c) => c.lines)
          .flatMap((l) => l.runs)
      : (p.runs ?? [{}])
    ).some((r) => r.text == null || /\S/.test(r.text)),
  );
export const runsOf = (p) => [
  ...(p.runs ?? []),
  ...(p.rows ?? [])
    .flatMap((r) => r.cells)
    .flatMap((c) => c.lines)
    .flatMap((l) => l.runs),
];
/** Characters as a person counts them written: code points, and one for each thing that isn't text. */
export const lengthOf = (p) => runsOf(p).reduce((n, r) => n + (r.text == null ? 1 : [...r.text].length), 0);
export async function mark(t) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(json(t))));
  return [...h.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
