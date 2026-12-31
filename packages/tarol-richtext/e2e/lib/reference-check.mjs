// Reference for contract.md section 2.
import {
  builtin,
  isItem,
  isOwn,
  json,
  levelOf,
  lengthOf,
  partJson,
  runsOf,
  unknown,
  write,
} from './reference-form.mjs';
export const limits = {
  bytes: 200_000,
  parts: 1_500,
  images: 20,
  targets: 200,
  columns: 12,
  rows: 200,
  level: 4,
  alt: 300,
  address: 500,
  start: 9_999,
  data: 20_000,
  dataDepth: 8,
  errors: 20,
};
const bytes = (s) => new TextEncoder().encode(s).length;
const isId = (s) => /^[a-z0-9]{6,12}$/.test(s);
const isKey = (s) => /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(s);
export const isAddress = (a) =>
  a.length <= limits.address &&
  !/[\s"<>\\^`{|}]/.test(a) &&
  !refused(a, false) &&
  /^(https?:\/\/[^\s/?#@]+([/?#]\S*)?|mailto:[^\s?@]+@[^\s?@]+(\?\S*)?)$/i.test(a);

const never =
  /[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Zl}\p{Zp}\u034f\u115f\u1160\u17b4\u17b5\u180b-\u180f\u2800\u3164\uffa0\ufe00-\ufe0f\ufffc\ufdd0-\ufdef\u{e0000}-\u{e0fff}]/u;
export function refused(text, breaks) {
  let before = 0;
  for (const s of text) {
    const c = s.codePointAt(0);
    if (!(breaks && (s === '\n' || s === '\t')) && (never.test(s) || (c & 0xfffe) === 0xfffe)) {
      const joins = (c === 0x200c || c === 0x200d) && before >= 0x590 && before !== 0x200c && before !== 0x200d;
      const sign =
        (c === 0xfe0e || c === 0xfe0f) &&
        (before >= 0x2000 || /[#*0-9\u00a9\u00ae]/.test(String.fromCodePoint(before))) &&
        before !== 0xfe0e &&
        before !== 0xfe0f;
      if (!joins && !sign) return 'U+' + c.toString(16).toUpperCase().padStart(4, '0');
    }
    before = c;
  }
  return undefined;
}

export function newer(p, kinds) {
  const own = isOwn(p.kind) ? kinds.blocks?.[p.kind] : undefined;
  if (!builtin.includes(p.kind) && !own) return true;
  return unknownIn(p) !== undefined || runsOf(p).some((r) => r.text == null && r.target == null && r.inline == null);
}
export function unknownIn(p) {
  const all = [
    unknown(p, 'part'),
    ...(p.columns ?? []).map((c) => unknown(c, 'column')),
    ...(p.rows ?? []).map((r) => unknown(r, 'row')),
    ...(p.rows ?? []).flatMap((r) => r.cells).map((c) => unknown(c, 'cell')),
    ...(p.rows ?? [])
      .flatMap((r) => r.cells)
      .flatMap((c) => c.lines)
      .map((l) => unknown(l, 'line')),
    ...runsOf(p).map((r) => unknown(r, 'run')),
  ];
  return all.find((x) => x !== undefined);
}
const bare = (r) => write({ inline: r.inline, data: r.data ?? {}, alt: r.alt ?? '' });
/** What a text leads to: "asset:…" for a target, "image:…" for a picture. */
export function leads(t, kinds = {}) {
  const out = new Set();
  for (const p of t?.parts ?? []) {
    if (p.image) out.add(`image:${p.image}`);
    for (const x of kinds.blocks?.[p.kind]?.targets?.(p.data ?? {}) ?? []) out.add(x);
    for (const r of runsOf(p)) {
      if (r.target) out.add(`${r.target}:${r.id}`);
      for (const x of kinds.inlines?.[r.inline]?.targets?.(r.data ?? {}) ?? []) out.add(x);
    }
  }
  return out;
}
export const newLeads = (t, stored, kinds) => {
  const was = leads(stored, kinds);
  return [...leads(t, kinds)].filter((x) => !was.has(x));
};

/** known: a set of "asset:…" and "image:…" that are there and that the writer may see; undefined on the page, which can't know. */
export function check(rules, text, stored, known, kinds = {}) {
  const errors = [],
    add = (path, code, detail) => {
      if (
        errors.length < limits.errors &&
        !errors.some((e) => e.path === path && e.code === code && e.detail === detail)
      )
        errors.push({ path, code, ...(detail === undefined ? {} : { detail }) });
    };
  const cut = (s) => (s.length > 40 ? s.slice(0, 40) : s);
  const one = (code, detail) => [{ path: '', code, ...(detail === undefined ? {} : { detail }) }];
  if (stored && json(text) === json(stored)) return [];
  if (text.v !== 1) return one('Text.Version', `${text.v}`);
  if (stored && stored.v !== 1) return one('Text.Version', `${stored.v}`);
  const beside = (t) => {
    const { v, parts, ...more } = t ?? {};
    return more;
  };
  if (write(beside(text)) !== write(beside(stored)))
    return one(
      'Text.Beside',
      Object.keys({ ...beside(stored), ...beside(text) })
        .sort()
        .find((k) => write(beside(text)[k] ?? null) !== write(beside(stored)[k] ?? null)),
    );
  const size = bytes(json(text));
  if (size > Math.max(limits.bytes, stored ? bytes(json(stored)) : 0))
    return one('Text.TooLarge', `${size}/${limits.bytes}`);
  if (text.parts.length > Math.max(limits.parts, stored?.parts.length ?? 0))
    return one('Text.TooManyParts', `${text.parts.length}/${limits.parts}`);
  const led = leads(stored, kinds),
    fresh = newLeads(text, stored, kinds).length;
  if (fresh > limits.targets) return one('Text.TooManyTargets', `${fresh}/${limits.targets}`);
  const old = new Map((stored?.parts ?? []).map((p) => [p.id, p])),
    oldInline = new Set(
      (stored?.parts ?? [])
        .flatMap(runsOf)
        .filter((r) => r.inline)
        .map(bare),
    );
  const ids = new Set();
  let level = 0;
  text.parts.forEach((p, i) => {
    if (!isId(p.id)) {
      add(`parts[${i}]`, 'Text.PartId');
      level = levelOf(p);
      return;
    }
    if (ids.has(p.id)) add(p.id, 'Text.PartTwice');
    ids.add(p.id);
    const was = old.get(p.id),
      known = builtin.includes(p.kind) || isItem(p) || (isOwn(p.kind) && kinds.blocks?.[p.kind]);
    const l = levels(p, level);
    level = levelOf(p);
    if (known && l) add(p.id, 'Text.Level', l);
    if (was && partJson(was) === partJson(p)) return;
    if (was && newer(was, kinds)) {
      const flat = (x) => {
        const { level: _, ...rest } = x;
        return x.kind === 'heading' ? partJson(x) : partJson(rest);
      };
      if (flat(was) !== flat(p)) add(p.id, 'Text.NewerPart');
      return;
    }
    part(p, was);
  });
  function levels(p, above) {
    const item = isItem(p),
      least = item ? 1 : 0,
      most = item ? Math.min(above + 1, limits.level) : p.kind === 'heading' ? 0 : above,
      own = p.kind === 'heading' ? 0 : (p.level ?? 0);
    return own < least || own > most ? `${least}..${most}` : undefined;
  }
  function part(p, was) {
    const id = p.id,
      more = unknownIn(p);
    const own = isOwn(p.kind) ? kinds.blocks?.[p.kind] : undefined;
    if (!builtin.includes(p.kind) && !own) return add(id, 'Text.UnknownKind', cut(p.kind));
    if (more !== undefined) add(id, 'Text.UnknownMember', cut(more));
    const only = (...names) =>
      Object.keys(p).every((k) => p[k] == null || ['id', 'kind', ...names].includes(k) || unknown({ [k]: 1 }, 'part'));
    const starts = (l) => l.start == null || (l.kind === 'number' && l.start >= 1 && l.start <= limits.start);
    const fits = own
      ? own.line
        ? only('level', 'runs', 'alt', 'data') && p.runs
        : only('level', 'alt', 'data') && p.alt
      : p.kind === 'heading'
        ? only('level', 'runs') && p.runs && p.level >= 1 && p.level <= 3
        : p.kind === 'image'
          ? only('level', 'image', 'alt', 'width') &&
            p.image &&
            isKey(p.image) &&
            (p.width == null || (p.width >= 10 && p.width <= 100))
          : p.kind === 'table'
            ? only('level', 'columns', 'head', 'rows') && p.columns && p.rows
            : only('level', 'start', 'style', 'runs') && p.runs && starts(p);
    if (!fits) return add(id, 'Text.Shape', p.kind);
    const had = history(was);
    const allowed = own
      ? rules.blocks?.includes(p.kind) || was?.kind === p.kind
      : p.kind === 'heading'
        ? rules.headings?.includes(p.level) || (was?.kind === 'heading' && was.level === p.level)
        : p.kind === 'image'
          ? rules.images || was?.kind === 'image'
          : p.kind === 'table'
            ? rules.tables || was?.kind === 'table'
            : p.kind === 'paragraph' || rules.lists || was?.kind === 'bullet' || was?.kind === 'number';
    if (!allowed) add(id, 'Text.NotAllowed', p.kind === 'heading' ? `heading ${p.level}` : p.kind);
    if (p.kind === 'image') {
      lead(id, 'image', p.image, 'Text.ImageUnknown', p.image);
      if (p.alt != null && p.alt !== was?.alt) alt(id, p.alt);
    }
    if (own && !(was?.kind === p.kind && write(was.data ?? {}) === write(p.data ?? {}) && was.alt === p.alt))
      data(id, p, own);
    style(id, p.style, had);
    for (const r of p.runs ?? []) run(id, r, had);
    if (p.kind === 'table') table(p, was, had);
  }
  function lead(path, kind, id, code, detail) {
    const x = `${kind}:${id}`;
    if (known && !led.has(x) && !known.has(x)) add(path, code, detail);
  }
  function alt(path, s) {
    if (s.length > limits.alt) add(path, 'Text.AltTooLong', `${s.length}/${limits.alt}`);
    const c = refused(s, false);
    if (c) add(path, 'Text.Character', c);
  }
  function data(path, x, kind) {
    const d = x.data ?? {};
    const walk = (v, depth) => {
      if (depth > limits.dataDepth) return 'depth';
      if (typeof v === 'number')
        return Number.isSafeInteger(v) ||
          (Number.isFinite(v) && !Number.isInteger(v) && Math.abs(v) >= 1e-6 && Number(v.toPrecision(15)) === v)
          ? undefined
          : 'number';
      if (typeof v === 'string') return refused(v, true) ? 'text' : undefined;
      if (typeof v === 'object' && v)
        for (const [k, w] of Object.entries(v)) {
          const e =
            (Array.isArray(v) ? undefined : refused(k, false) && 'text') ??
            walk(w, typeof w === 'object' && w ? depth + 1 : depth);
          if (e) return e;
        }
      return undefined;
    };
    const e = (bytes(write(d)) > limits.data ? 'size' : undefined) ?? walk(d, 1) ?? kind.check?.(d);
    if (e) return add(path, 'Text.Data', e);
    if (x.alt != null) alt(path, x.alt);
    if (kind.alt && kind.alt(d) !== x.alt) add(path, 'Text.Alt');
    for (const t of kind.targets?.(d) ?? []) {
      const at = t.indexOf(':');
      if (known && !led.has(t) && !known.has(t))
        add(path, 'Text.TargetUnknown', cut(t.slice(0, at + 1) + t.slice(at + 1)));
    }
  }
  function table(p, was, had) {
    const unique = (list) =>
      list.length > 0 && list.every((x) => isId(x.id)) && new Set(list.map((x) => x.id)).size === list.length;
    if (p.columns.length > Math.max(limits.columns, was?.columns?.length ?? 0))
      return add(p.id, 'Text.TooManyColumns', `${p.columns.length}/${limits.columns}`);
    if (p.rows.length > Math.max(limits.rows, was?.rows?.length ?? 0))
      return add(p.id, 'Text.TooManyRows', `${p.rows.length}/${limits.rows}`);
    if (!unique(p.columns)) return add(p.id, 'Text.Table', 'columns');
    if (!unique(p.rows)) return add(p.id, 'Text.Table', 'rows');
    if (p.rows.some((r) => r.cells.length !== p.columns.length)) return add(p.id, 'Text.Table', 'cells');
    for (const r of p.rows) r.cells.forEach((c, x) => cell(`${p.id}/${r.id}/${p.columns[x].id}`, c, had));
    return undefined;
  }
  function cell(path, c, had) {
    let at = 0;
    for (const l of c.lines) {
      if (
        !['paragraph', 'bullet', 'number'].includes(l.kind) ||
        (l.start != null && !(l.kind === 'number' && l.start >= 1 && l.start <= limits.start))
      )
        return add(path, 'Text.Shape', 'line');
      const e = levels(l, at);
      at = levelOf(l);
      if (e) add(path, 'Text.Level', e);
      if (l.kind !== 'paragraph' && !rules.lists && !had.lists) add(path, 'Text.NotAllowed', l.kind);
      style(path, l.style, had);
      for (const r of l.runs) run(path, r, had);
    }
    return undefined;
  }
  function style(path, s, had) {
    if (s != null && !rules.paragraphStyles?.includes(s) && !had.styles.has(s))
      add(path, 'Text.StyleNotAllowed', cut(s));
  }
  function run(path, r, had) {
    const what = ['text', 'target', 'inline'].filter((k) => r[k] != null);
    if (
      what.length !== 1 ||
      (r.target != null) !== (r.id != null) ||
      (r.link != null && r.text == null) ||
      (r.inline == null && (r.data != null || r.alt != null)) ||
      (r.inline != null && !r.alt) ||
      (r.target != null && (!/^[a-z][a-z0-9-]{0,39}$/.test(r.target) || r.target === 'image' || !isKey(r.id)))
    )
      return add(path, 'Text.Shape', 'run');
    if (r.text != null) {
      const c = refused(r.text, true);
      if (c) add(path, 'Text.Character', c);
    }
    if (r.bold && !rules.bold && !had.bold) add(path, 'Text.NotAllowed', 'bold');
    if (r.italic && !rules.italic && !had.italic) add(path, 'Text.NotAllowed', 'italic');
    if (r.style != null && !rules.textStyles?.includes(r.style) && !had.textStyles.has(r.style))
      add(path, 'Text.StyleNotAllowed', cut(r.style));
    if (r.link != null && !had.links.has(r.link)) {
      if (!rules.webLinks) add(path, 'Text.NotAllowed', 'link');
      else if (!isAddress(r.link)) add(path, 'Text.Address', cut(r.link));
    }
    if (r.target != null && !had.targets.has(`${r.target}:${r.id}`)) {
      if (!rules.targets?.includes(r.target)) add(path, 'Text.NotAllowed', r.target);
      else lead(path, r.target, r.id, 'Text.TargetUnknown', cut(`${r.target}:${r.id}`));
    }
    if (r.inline != null) {
      const kind = kinds.inlines?.[r.inline],
        same = oldInline.has(bare(r));
      if (!kind) {
        if (!same) add(path, 'Text.UnknownKind', cut(r.inline));
      } else {
        if (!rules.inlines?.includes(r.inline) && !had.inlines.has(r.inline)) add(path, 'Text.NotAllowed', r.inline);
        if (!same) data(path, r, kind);
      }
    }
    return undefined;
  }
  const images = (t) => t?.parts.filter((p) => p.image != null).length ?? 0;
  if (images(text) > Math.max(limits.images, images(stored)))
    add('', 'Text.TooManyImages', `${images(text)}/${limits.images}`);
  const total = (t) => t?.parts.reduce((n, p) => n + lengthOf(p), 0) ?? 0;
  if (rules.max != null && total(text) > Math.max(rules.max, total(stored)))
    add('', 'Text.TooLong', `${total(text)}/${rules.max}`);
  return errors;
}
function history(p) {
  const runs = p ? runsOf(p) : [],
    lines = (p?.rows ?? []).flatMap((r) => r.cells).flatMap((c) => c.lines),
    set = (f) => new Set(runs.map(f).filter((x) => x != null));
  return {
    lists: lines.some((l) => l.kind !== 'paragraph'),
    bold: runs.some((r) => r.bold),
    italic: runs.some((r) => r.italic),
    styles: new Set([p?.style, ...lines.map((l) => l.style)].filter((x) => x != null)),
    textStyles: set((r) => r.style),
    links: set((r) => r.link),
    targets: set((r) => (r.target ? `${r.target}:${r.id}` : undefined)),
    inlines: set((r) => r.inline),
  };
}
/** The kinds that the samples register. */
export const demo = {
  blocks: {
    'demo.check': {
      line: true,
      check: (d) =>
        Object.keys(d).every((k) => k === 'done') && (d.done === undefined || d.done === true) ? undefined : 'done',
      alt: (d) => (d.done ? '[x]' : '[ ]'),
    },
    'demo.assets': {
      line: false,
      check: (d) =>
        typeof d.type === 'string' && d.type.length <= 40 && Object.keys(d).every((k) => ['type', 'near'].includes(k))
          ? undefined
          : 'type',
      targets: (d) => (typeof d.near === 'string' ? [`asset:${d.near}`] : []),
    },
  },
  inlines: {
    'demo.formula': {
      check: (d) =>
        typeof d.source === 'string' && d.source.length >= 1 && d.source.length <= 200 && Object.keys(d).length === 1
          ? undefined
          : 'source',
      alt: (d) => d.source,
    },
  },
};
