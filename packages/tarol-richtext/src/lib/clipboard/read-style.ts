import type { Tag } from './read-html.js';

/** What an element looks like: `font-weight` → `bold`. */
export type Style = ReadonlyMap<string, string>;

/** What matters here. The rest isn't kept: a style sheet can be long. */
const wanted = new Set(
  (
    'background background-color color display font-family font-size font-style font-weight height margin-left ' +
    'text-decoration text-decoration-line vertical-align visibility white-space mso-data-placement mso-element ' +
    'mso-hide mso-highlight mso-ignore mso-level-number-format mso-list mso-outline-level mso-spacerun ' +
    'mso-special-character mso-style-name mso-tab-count'
  ).split(' '),
);

/** Reads `color:red;font-weight:bold`. */
function read(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const one of text.split(';')) {
    const at = one.indexOf(':');
    const name = one.slice(0, Math.max(0, at)).trim().toLowerCase();
    const value = one.slice(at + 1).replace('!important', '');
    if (wanted.has(name)) out.set(name, value.trim().toLowerCase());
  }
  return out;
}

/**
 * The simple rules of a style sheet: `p`, `.a`, `p.a` and `@list l0:level1`. The browser's own reader would do it too, but
 * a strict policy leaves the `style` of pasted elements empty, and nobody else knows `mso-list`.
 */
export class Styles {
  private readonly rules = new Map<string, Map<string, string>>();
  private readonly found = new Map<string, Style>();

  constructor(css: string) {
    const text = css
      .split('<!--')
      .join(' ')
      .split('-->')
      .join(' ')
      .split('/*')
      .map((piece, i) => (i ? piece.split('*/', 2)[1] : piece) ?? '')
      .join('');
    let at = 0;
    for (let brace = text.indexOf('{'); brace >= 0; brace = text.indexOf('{', at)) {
      const names = text.slice(at, brace);
      at = text.indexOf('}', brace);
      if (at < 0) return;
      if (/@(media|supports|layer|container)/.test(names)) {
        // rules within rules are for a page that is printed, or narrow
        for (let deep = text.indexOf('{', brace + 1); deep >= 0 && deep < at; deep = text.indexOf('{', deep + 1)) {
          at = text.indexOf('}', at + 1);
          if (at < 0) return;
        }
      } else {
        const says = read(text.slice(brace + 1, at));
        for (const name of names.split(',', 50)) {
          const key = name.trim().replace(/\s+/g, ' ');
          if (/^(?:[a-z][a-z\d]*)?(?:\.[\w-]+)?$|^@list \w+:\w+$/i.test(key))
            this.rules.set(key, new Map([...(this.rules.get(key) ?? []), ...says]));
        }
      }
      at++;
    }
  }

  /** What a rule says. */
  rule(name: string): Style | undefined {
    return this.rules.get(name);
  }

  /** What an element looks like by itself, without what it has from those around it. */
  of(tag: Tag): Style {
    const names = tag.attributes.get('class') ?? '';
    const own = tag.attributes.get('style') ?? '';
    const key = `${tag.name}|${names}|${own}`;
    let style = this.found.get(key);
    if (!style) {
      const all = names.split(/\s+/, 4).filter(Boolean);
      style = new Map(
        [tag.name, ...all.map((n) => `.${n}`), ...all.map((n) => `${tag.name}.${n}`)]
          .flatMap((name) => [...(this.rules.get(name) ?? [])])
          .concat([...read(own)]),
      );
      this.found.set(key, style);
    }
    return style;
  }
}

/** A length in points, or nothing. */
export function points(length = ''): number | undefined {
  const [, n, unit = ''] = /^(-?[\d.]+)\s*(pt|px|cm|mm|in|em|)$/i.exec(length) ?? [];
  const each: Readonly<Record<string, number>> = { pt: 1, px: 0.75, cm: 28.35, mm: 2.835, in: 72, em: 12, '': 0.75 };
  return n === undefined ? undefined : Number(n) * (each[unit.toLowerCase()] ?? 1);
}

/** Whether a colour is one that a writer chose: not black, white, grey or nearly so, and nothing the system chooses. */
export function isColour(colour = ''): boolean {
  const c = colour.toLowerCase();
  const hex = /#([\da-f]{3,8})\b/.exec(c)?.[1];
  let parts: number[] | undefined;
  if (hex) {
    const n = hex.length < 6 ? 1 : 2;
    parts = [0, 1, 2].map((i) => parseInt(hex.slice(i * n, i * n + n).padEnd(2, hex.charAt(i)), 16));
  } else if (c.includes('rgb')) {
    parts = (c.slice(c.indexOf('(')).match(/[\d.]+/g) ?? []).map(Number);
    if (parts[3] === 0) return false;
  }
  if (parts) return Math.max(...parts.slice(0, 3)) - Math.min(...parts.slice(0, 3)) > 40;
  return /\b(red|green|blue|yellow|orange|purple|pink|brown|navy|teal|maroon|olive|lime|aqua|cyan|magenta|fuchsia|gold)\b|(hsl|oklch|lab|lch)\(/.test(
    c,
  );
}
