/** An element of pasted HTML. It is only data: the page never gets it. */
export interface Tag {
  /** Its name, in small letters: `p`, `o:p`. */
  readonly name: string;
  /** Its attributes, the names in small letters. */
  readonly attributes: ReadonlyMap<string, string>;
  /** What stands in it. */
  readonly inner: (Tag | string)[];
}

/** What was read of a page. */
export interface Html {
  readonly body: Tag;
  /** What stands in its `<style>`. */
  readonly css: string;
  /** What is written as data in the addresses of pictures. In the elements stands `data:0`, `data:1`, … */
  readonly data: readonly string[];
  /** How many comments stand in it. LibreOffice writes the ones of its readers like this. */
  readonly comments: number;
}

/** Above it the time and the memory would be somebody else's to decide. */
const most = { letters: 5_000_000, elements: 300_000, depth: 200, data: 40_000_000 };

const set = (names: string): ReadonlySet<string> => new Set(names.split(' '));
const empty = set('area base br col embed hr img input link meta param source track wbr');
/** What stands in these is no HTML. */
const raw = set('iframe noembed noframes script style textarea title xmp');
const looks = set('a b big code em font i nobr s small strike strong tt u');
/** Elements that begin a line of their own. */
export const blocks = set(
  'address article aside blockquote body caption center dd details dialog dir div dl dt fieldset figcaption figure footer form ' +
    'h1 h2 h3 h4 h5 h6 header hgroup hr li main menu nav ol p pre search section summary table tbody td tfoot th thead tr ul',
);
/** What an element ends when it begins, and what it doesn't look beyond. */
const ends = new Map<string, readonly [ends: ReadonlySet<string>, within: ReadonlySet<string>]>([
  ['li', [set('li'), set('ul ol menu dir td th table')]],
  ['dt', [set('dt dd'), set('dl td th table')]],
  ['dd', [set('dt dd'), set('dl td th table')]],
  ['tr', [set('tr'), set('table')]],
  ['td', [set('td th'), set('tr table')]],
  ['th', [set('td th'), set('tr table')]],
  ['thead', [set('thead tbody tfoot'), set('table')]],
  ['tbody', [set('thead tbody tfoot'), set('table')]],
  ['tfoot', [set('thead tbody tfoot'), set('table')]],
  ['a', [set('a'), set('td th table')]],
]);
const line = [set('p'), set('td th table li')] as const;

const known = new Map(Object.entries({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\xa0' }));
interface Policy {
  createHTML(text: string): string;
}
let policy: Policy | undefined;

/** The signs behind their names: `auml`. The browser knows the 2,000 of them; it gets nothing but the names. */
function named(source: string): ReadonlyMap<string, string> {
  const names = new Set<string>();
  for (const [, name = ''] of source.matchAll(/&([a-z][a-z\d]{1,31});/gi)) {
    if (!known.has(name)) names.add(name);
    if (names.size > 2500) break; // there aren't so many
  }
  if (!names.size || typeof DOMParser === 'undefined') return new Map();
  try {
    const { trustedTypes } = globalThis as { trustedTypes?: { createPolicy(name: string, rules: Policy): Policy } };
    // a second policy of this name may be refused, so there is one
    policy ??= trustedTypes?.createPolicy('tarol-richtext', { createHTML: (text) => text.replaceAll('<', '') });
    const all = [...names];
    const text = all.map((name) => `&${name};`).join('\n');
    const signs = new DOMParser().parseFromString(policy?.createHTML(text) ?? text, 'text/html').body.textContent;
    return new Map(signs.split('\n').map((sign, i) => [all[i] ?? '', sign]));
  } catch {
    return new Map(); // a page that allows no policy: the names stay as they are written
  }
}

/** The sign of a number. 128 to 159 are the ones of Windows, as in every browser. */
function numbered(code: number): string {
  if (code >= 128 && code < 160) return new TextDecoder('windows-1252').decode(Uint8Array.of(code));
  return code > 0 && code < 0x110000 && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : '\ufffd';
}

/**
 * Reads HTML into elements, as far as it matters for what somebody copied. Not with `DOMParser`: a few hundred thousand
 * elements that nobody closes stop it for minutes, and what was read here can't run or load anything. The time it takes
 * grows with the length alone. Nothing if it is too large.
 *
 * If the program marked the piece that was selected, only that counts.
 */
export function readHtml(whole: string): Html | undefined {
  if (whole.length > most.data + most.letters) return undefined;
  const data: string[] = [];
  const source = whole.replace(
    /data:image\/[a-z+.-]+;base64,[a-z\d+/=\r\n]+/gi,
    (url) => `data:${String(data.push(url) - 1)}`,
  );
  if (source.length > most.letters) return undefined;

  const signs = named(source);
  const decode = (text: string): string =>
    text.includes('&')
      ? text.replace(
          /&(?:#(\d+)|#x([\da-f]+)|([a-z][a-z\d]*));?/gi,
          (all, ten?: string, hex?: string, name?: string) =>
            name ? (known.get(name) ?? signs.get(name) ?? all) : numbered(ten ? Number(ten) : parseInt(hex ?? '', 16)),
        )
      : text;

  const start = source.indexOf('<!--StartFragment');
  const end = source.lastIndexOf('<!--EndFragment');
  const selected = (at: number): boolean => start < 0 || end < start || (at > start && at < end);

  const body: Tag = { name: 'body', attributes: new Map(), inner: [] };
  const open: Tag[] = [body];
  /** How many of each name are open: most ends and beginnings have nothing to look for. */
  const counts = new Map<string, number>();
  const count = (name: string, by: number): void => void counts.set(name, (counts.get(name) ?? 0) + by);
  const begin = (tag: Tag): void => {
    open.push(tag);
    count(tag.name, 1);
  };
  const endAll = (from: number): Tag[] => {
    const ended = open.splice(from);
    for (const { name } of ended) count(name, -1);
    return ended;
  };
  /** The elements that were too deep, so that their ends don't end others. */
  const deep = new Map<string, number>();
  let css = '';
  let elements = 0;
  let comments = 0;
  /** The picture in a shape that Word draws in a language of its own. Mostly it follows once more, as an `<img>`. */
  let shape: Tag | undefined;
  const picture = (src = ''): void => {
    shape = { name: 'img', attributes: new Map([['src', src]]), inner: [] };
  };
  const placeShape = (): void => {
    if (shape) top().inner.push(shape);
    shape = undefined;
  };

  const top = (): Tag => open.at(-1) ?? body;
  const put = (what: Tag | string): void => {
    if (typeof what === 'string' ? what.trim() : blocks.has(what.name)) placeShape();
    else if (typeof what !== 'string' && what.name === 'img') shape = undefined;
    top().inner.push(what);
  };
  /** Ends the nearest of these elements that stands within the other ones, and all in it. */
  const close = (names: ReadonlySet<string>, within: ReadonlySet<string>): void => {
    if (![...names].some((name) => counts.get(name))) return;
    for (let i = open.length - 1; i > 0; i--) {
      const name = open[i]?.name ?? '';
      if (names.has(name)) {
        endAll(i);
        return;
      }
      if (within.has(name)) return;
    }
  };
  const ending = (name: string): void => {
    const too = deep.get(name) ?? 0;
    if (too) return void deep.set(name, too - 1);
    if (blocks.has(name)) placeShape();
    if (!counts.get(name)) return;
    const look = looks.has(name);
    const table = /^t(able|r|d|h|head|body|foot)$/.test(name);
    let at = open.length - 1;
    for (; at > 0; at--) {
      const there = open[at]?.name ?? '';
      if (there === name) break;
      // an end that stands in the wrong place doesn't end the paragraph or the cell around it
      if (!table && (there === 'td' || there === 'th' || (!look && !blocks.has(name) && blocks.has(there)))) return;
    }
    if (at < 1) return;
    const within = endAll(at).slice(1);
    // <b>one<i>two</b>three</i>
    if (look && within.every((t) => looks.has(t.name)))
      for (const { name, attributes } of within) {
        const again: Tag = { name, attributes, inner: [] };
        put(again);
        begin(again);
      }
  };

  let at = 0;
  const upTo = (what: string, from: number): number => {
    const found = source.indexOf(what, from);
    return found < 0 ? source.length : found;
  };
  /** One piece at this place, or nothing. */
  const next = (pattern: RegExp): string => {
    pattern.lastIndex = at;
    const [found = ''] = pattern.exec(source) ?? [];
    at += found.length;
    return found;
  };
  const text = (to: number): void => {
    if (to > at && selected(at)) put(decode(source.slice(at, to)));
    at = to;
  };

  while (at < source.length) {
    text(upTo('<', at));
    if (at >= source.length) break;
    const from = at;
    const after = source.slice(at + 1, at + 4);
    if (after === '!--') {
      const to = upTo('-->', at + 2);
      const said = source.slice(at + 4, Math.min(to, at + 40));
      if (/^\[if [^\]]*vml/.test(said) && selected(at)) {
        const src = /<v:imagedata[^<>]*?\ssrc="([^"]*)/.exec(source.slice(at, to))?.[1];
        if (src !== undefined) picture(decode(src));
      } else if (selected(at) && !/^\[|Fragment/.test(said)) comments++;
      at = to + 3;
      continue;
    }
    if (!/^\/?[a-z]/i.test(after)) {
      if (/^[!?/]/.test(after)) at = upTo('>', at) + 1;
      else {
        // "a < b"
        if (++elements > most.elements) return undefined;
        text(at + 1);
      }
      continue;
    }
    at++;
    const isEnd = source[at] === '/';
    if (isEnd) at++;
    const name = next(/[^\s/>]+/y).toLowerCase();
    const attributes = new Map<string, string>();
    let sign: string;
    for (;;) {
      const between = next(/[\s/]+/y);
      sign = source[at] ?? '';
      if (sign === '>' || !sign) {
        // only the names of Office and XML mean it
        sign = between.endsWith('/') && name.includes(':') ? '/' : sign;
        break;
      }
      const key = next(/=?[^\s=/>]*/y).toLowerCase();
      let value = '';
      if (next(/\s*=\s*/y)) {
        const quote = source[at];
        if (quote === '"' || quote === "'") {
          const to = upTo(quote, at + 1);
          value = source.slice(at + 1, to);
          at = to + 1;
        } else value = next(/[^\s>]*/y);
      }
      if (!attributes.has(key)) attributes.set(key, decode(value));
    }
    if (!sign) break; // cut off within an element
    at++;
    if (isEnd) {
      ending(name);
      continue;
    }
    if (raw.has(name)) {
      const pattern = new RegExp(`</${name}[\\s/>]`, 'gi');
      pattern.lastIndex = at;
      const to = pattern.exec(source)?.index ?? source.length;
      if (name === 'style') css += source.slice(at, to);
      at = to;
      if (name !== 'iframe') continue;
    }
    if (name.startsWith('v:')) {
      if (name === 'v:imagedata' && selected(from)) picture(attributes.get('src'));
      continue;
    }
    if (name === 'html' || name === 'head' || name === 'body') continue;
    const [closes, within] = ends.get(name) ?? (blocks.has(name) && name !== 'table' ? line : []);
    if (closes && within) close(closes, within);
    if (++elements > most.elements) return undefined;
    const tag: Tag = { name, attributes, inner: [] };
    if (empty.has(name) || sign === '/' || raw.has(name)) {
      if (selected(from)) put(tag);
    } else if (open.length <= most.depth) {
      put(tag);
      begin(tag);
    } else {
      deep.set(name, (deep.get(name) ?? 0) + 1);
      if (blocks.has(name)) put({ name: 'br', attributes: new Map(), inner: [] });
    }
  }
  placeShape();
  return { body, css, data, comments };
}

/** Whether something in an element, however deep, is what is looked for. */
export function has(tag: Tag, wanted: (what: Tag | string) => boolean): boolean {
  const open: [Tag, number][] = [[tag, 0]];
  for (let last = open.at(-1); last; last = open.at(-1)) {
    const inner = last[0].inner[last[1]++];
    if (inner === undefined) open.pop();
    else if (wanted(inner)) return true;
    else if (typeof inner !== 'string') open.push([inner, 0]);
  }
  return false;
}

/** Whether a word stands in an element. */
export const says = (tag: Tag): boolean => has(tag, (x) => typeof x === 'string' && /[^\s\u200b\ufeff]/.test(x));

/** The words in an element, one behind the other. */
export function wordsOf(tag: Tag): string {
  let words = '';
  has(tag, (x) => {
    if (typeof x === 'string') words += x;
    return false;
  });
  return words;
}
