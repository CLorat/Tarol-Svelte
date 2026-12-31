import type { PasteRule } from '../extension.js';
import { isAddress, limits, type TextRules } from '../form/check.js';
import { clean } from '../form/letters.js';
import { isItem, levelOf, without } from '../form/lists.js';
import { normalRuns } from '../form/normal.js';
import type { Cell, Line, Part, Run } from '../form/types.js';
import { linesOfTable, nothingLost } from '../model/allowed.js';
import { blocks, has, says, wordsOf, type Html, type Tag } from './read-html.js';
import { inOrder, readTyped, type Found } from './read-order.js';
import { isColour, points, Styles, type Style } from './read-style.js';
import { gridOf, type Spot } from './read-table.js';
import { raise, readable, signOf, signsOf } from './read-word.js';

/** Which program wrote it. */
export type Program = 'word' | 'excel' | 'google' | 'office' | 'web';

/** An item of a list that has begun, while its line hasn't. */
interface Item {
  readonly part: Found;
  /** What stands before its words: the box of a list of things to tick. */
  readonly sign?: string;
  begun: boolean;
  /** Pictures that came before its words. */
  waiting: Found[];
}

interface List {
  readonly kind: 'bullet' | 'number';
  readonly level: number;
  /** The number of its next item, if it is said. */
  count: number | undefined;
}

/** An item that others can stand under. */
interface Step {
  /** How deep it is, also below what can be stored. */
  readonly level: number;
  /** How far in it stands, in points. */
  readonly from: number;
  /** Its list in Word, and how deep it is in that. */
  readonly list?: string;
  readonly deep?: number;
}

/** What counts at a place of the page. */
interface Here {
  readonly bold?: boolean;
  /** Bold, whatever is said within: a heading that can't be one. */
  readonly strong?: boolean;
  readonly italic?: boolean;
  /** A text style. */
  readonly look?: string;
  readonly link?: string | undefined;
  /** Colours and lines under the words of a link are nobody's choice. */
  readonly inLink?: boolean;
  /** `all` blanks and line breaks count, or only the `breaks`. */
  readonly blanks?: 'all' | 'breaks' | undefined;
  /** Lines of a program: an empty one doesn't end the paragraph. */
  readonly code?: boolean;
  readonly raised?: 'up' | 'down' | undefined;
  readonly signs?: ReadonlyMap<string, string> | undefined;
  readonly colour?: string;
  readonly back?: string;
  /** Underlined or struck through; that was counted. */
  readonly marked?: boolean;
  /** How deep what stands here belongs to an item. */
  readonly level: number;
  readonly item?: Item | undefined;
  readonly list?: List | undefined;
  readonly rank?: number | undefined;
  readonly style?: string | undefined;
  readonly caption?: boolean;
  readonly cell?: boolean;
  /** Word puts shapes into tables only to get them into their places. */
  readonly layout?: boolean;
  /** Within an element that begins a line. */
  readonly block?: boolean;
}

interface Open {
  readonly part: Found;
  readonly runs: Run[];
  readonly after: Found[];
  readonly item: Item | undefined;
}

const names = (all: string): ReadonlySet<string> => new Set(all.split(' '));
/** Nothing a writer wrote stands in these, or nothing that can be read. */
const gone = names('noscript template xml object select option optgroup datalist script style textarea title iframe');
const shown = names('canvas video audio embed iframe object');
const bolds = names('b strong dt th');
const italics = names('i em cite var dfn');

/** Whether both are words that look the same. */
const sameLook = (a: Run, b: Run): boolean =>
  a.text !== undefined &&
  b.text !== undefined &&
  a.bold === b.bold &&
  a.italic === b.italic &&
  a.style === b.style &&
  a.link === b.link;

/** Many a program writes a run for each word. Put together here at once, not one by one: it may be 100,000. */
function joined(runs: readonly Run[]): Run[] {
  const out: Run[] = [];
  let first: Run | undefined;
  let texts: string[] = [];
  const end = (): void => {
    if (first) out.push(texts.length > 1 ? { ...first, text: texts.join('') } : first);
  };
  for (const run of runs) {
    if (first && sameLook(first, run)) texts.push(run.text ?? '');
    else {
      end();
      first = run;
      texts = [run.text ?? ''];
    }
  }
  end();
  return out;
}

const isImage = (what: Tag | string): boolean => typeof what !== 'string' && what.name === 'img';

/** Something in `Lost` that can be counted here. */
type Lost = ReturnType<typeof nothingLost>;

/** Goes through what was read of a page and makes parts of it. */
export class Reader {
  /** What didn't come along. */
  readonly lost: Lost = nothingLost();
  /** The pictures to send. */
  readonly pictures: File[] = [];
  /** Whether the first line stood within another one where it comes from. */
  inline = false;
  /** Above what can be stored: nobody has to read on. */
  tooLong = false;

  private out: Found[] = [];
  private line: Open | undefined;
  /** Pictures of the cells: they go below their table. */
  private below: Found[] = [];
  private letters = 0;
  /** About how many bytes it would take in store. */
  private size = 0;
  private readonly styles: Styles;
  /** What was coloured, piece by piece, and how long each is. */
  private readonly coloured: { readonly colour: string; readonly back: string; letters: number }[] = [];
  /** How far in the items stand, to find what belongs to them. */
  private steps: Step[] = [];
  private toc = false;
  /** The pictures that RTF has for those that HTML only names. */
  private readonly named = new Map<Tag, File | undefined>();

  constructor(
    private readonly html: Html,
    private readonly program: Program,
    private readonly rules: TextRules,
    private readonly paste: readonly PasteRule[],
    private readonly elements: ReadonlyMap<Tag, Element>,
    /** The pictures of its RTF, in their order; nothing for one that can't be shown. */
    drawn: readonly (File | undefined)[],
  ) {
    this.styles = new Styles(html.css);
    const images: Tag[] = [];
    has(html.body, (t) => typeof t !== 'string' && isImage(t) && !images.push(t));
    const local = images.filter((t) => /^file:/i.test(t.attributes.get('src') ?? ''));
    // only if both have the same number, or a picture would come to a wrong place
    const same = [images, local].find((all) => all.length === drawn.length);
    same?.forEach((t, i) => this.named.set(t, drawn[i]));
  }

  /** Reads all of it. */
  read(): Part[] {
    this.walk(this.html.body, { level: 0 });
    this.flush();
    if (this.program === 'office') this.lost.comments += this.html.comments;
    if (this.tooLong) return [];
    this.colours();
    return this.done(this.out).map((p) => ({ ...p, id: '' }));
  }

  /** Puts the lines of a text or a cell in order. */
  private done(found: Found[]): Found[] {
    const parts = this.rules.lists ? inOrder<Found>(readTyped(found)) : inOrder<Found>(found);
    if (this.rules.lists) return parts;
    // without lists their signs stay as words
    const counts: number[] = [];
    return parts.map((p) => {
      const level = levelOf(p);
      counts.length = Math.min(counts.length, level + 1);
      if (!isItem(p)) return p.kind === 'heading' ? p : without(p, 'level');
      const count = p.kind === 'number' ? (p.start ?? (counts[level] ?? 0) + 1) : 0;
      counts[level] = count;
      const sign = count ? `${String(count)}. ` : '- ';
      const line = without(p, 'level', 'start');
      return { ...line, kind: 'paragraph', runs: normalRuns([{ text: sign }, ...(p.runs ?? [])]) };
    });
  }

  private walk(tag: Tag, here: Here): void {
    for (const inner of tag.inner) {
      if (this.tooLong) return;
      if (typeof inner === 'string') this.text(inner, here);
      else this.tag(inner, here);
    }
  }

  // --- lines

  private text(raw: string, here: Here): void {
    const said = here.signs ? readable(raw, here.signs) : raw;
    let text = clean(said.replace(/\r\n?/g, '\n').normalize('NFC'));
    // what a browser writes for a blank that it would leave out
    if (text === '\xa0') text = ' ';
    if (here.blanks === 'all') {
      if (!here.code && /\n[ \t]*\n/.test(text)) {
        const [first = '', ...rest] = text.split(/\n[ \t]*(?=\n)/);
        this.text(first, here);
        for (const piece of rest) {
          if (this.tooLong) return;
          this.flush();
          this.text(piece, here);
        }
        return;
      }
    } else if (here.blanks) text = text.replace(/[ \t\r\f]+/g, ' ');
    else text = text.replace(/[ \t\n\r\f]+/g, ' ');
    const words = text.trim();
    if (!this.line) {
      if (!words) return;
      const from = text.length - text.trimStart().length;
      text = here.blanks ? text.slice(text.lastIndexOf('\n', from) + 1) : text.slice(from);
    } else if (here.blanks !== 'all' && text.startsWith(' ') && /[ \n]$/.test(this.end())) text = text.slice(1);
    if (!text) return;
    if (here.raised && words) {
      const raised = raise(text, here.raised === 'up');
      if (raised !== undefined) text = raised;
      else if (!words.startsWith('[')) this.lost.styles++; // the number of a note has its brackets
    }
    this.run({ text, ...(here.link === undefined ? {} : { link: here.link }) }, here);
    if (words) this.tint(words.length, here);
  }

  /** The last sign of the line. */
  private end(): string {
    return this.line?.runs.at(-1)?.text?.slice(-1) ?? '';
  }

  private run(run: Run, here: Here): void {
    const line = (this.line ??= this.begin(here));
    const bold = here.strong ?? (here.rank ? false : here.bold);
    this.add(line, {
      ...run,
      ...(bold ? { bold: true } : {}),
      ...(here.italic ? { italic: true } : {}),
      ...(here.look === undefined ? {} : { style: here.look }),
    });
  }

  private add({ runs }: Open, run: Run): void {
    const last = runs.at(-1);
    runs.push(run);
    // what each run takes besides its words, at least: {"text":""},
    this.size += (run.text?.length ?? 0) + (last && sameLook(last, run) ? 0 : 12);
    this.letters += run.text?.length ?? 1;
    if (this.size > limits.bytes) this.tooLong = true;
  }

  private begin(here: Here): Open {
    if (!this.out.length) this.inline = !here.block;
    const { item, rank, level, style, caption } = here;
    if (item && !item.begun) {
      item.begun = true;
      return {
        part: { ...item.part, ...(style ? { style } : {}) },
        runs: item.sign ? [{ text: item.sign }] : [],
        after: [],
        item,
      };
    }
    const part: Found = rank
      ? { id: '', kind: 'heading', level: rank }
      : { id: '', kind: 'paragraph', level, ...(style ? { style } : {}), ...(caption ? { caption } : {}) };
    return { part, runs: [], after: [], item: undefined };
  }

  private put(...parts: Found[]): void {
    this.out.push(...parts);
    if (this.out.length > limits.parts) this.tooLong = true;
  }

  /** Ends the line. */
  private flush(): void {
    const { line } = this;
    this.line = undefined;
    if (!line) return;
    const { runs } = line;
    if (this.tooLong) return;
    for (let last = runs.at(-1); last?.text !== undefined; last = runs.at(-1)) {
      runs.pop();
      const text = last.text.trimEnd();
      if (text) {
        runs.push({ ...last, text });
        break;
      }
    }
    this.put({ ...line.part, runs: normalRuns(joined(runs)) }, ...(line.item?.waiting.splice(0) ?? []), ...line.after);
  }

  private break(here: Here): void {
    if (!this.line) return;
    if (this.end() === '\n' && !here.code) this.flush();
    else {
      const last = this.line.runs.at(-1);
      if (last?.text?.endsWith(' ')) this.line.runs.splice(-1, 1, { ...last, text: last.text.slice(0, -1) });
      this.add(this.line, { text: '\n' });
    }
  }

  /** Puts something that is no line: a picture below its line, a table where it stands. */
  private object(part: Found, here: Here): void {
    const { item, level } = here;
    const leveled = { ...part, level };
    if (here.cell) this.below.push(part);
    else if (this.line && part.kind === 'image') this.line.after.push(leveled);
    else if (item && !item.begun && part.kind === 'image') item.waiting.push(leveled);
    else {
      this.flush();
      if (item && !item.begun) this.empty(item);
      this.put(leveled);
    }
  }

  /** An item without words, for what stands under it. */
  private empty(item: Item): void {
    item.begun = true;
    this.put({ ...item.part, runs: item.sign ? [{ text: item.sign.trim() }] : [] }, ...item.waiting.splice(0));
  }

  private item(tag: Tag, here: Here, part: Found, sign = ''): void {
    const item: Item = { part, begun: false, waiting: [], ...(sign ? { sign } : {}) };
    this.flush();
    this.walk(tag, { ...here, item, level: part.level ?? 1, rank: undefined, block: true });
    this.flush();
    if (!item.begun && item.waiting.length) this.empty(item);
  }

  // --- elements

  private tag(tag: Tag, here: Here): void {
    const { name, attributes } = tag;
    if (this.own(tag, here)) return;
    if (shown.has(name) && name !== 'audio') this.lost.pictures++;
    if (gone.has(name)) return;
    const style = this.styles.of(tag);
    if (this.unseen(tag, style, here)) return;
    switch (name) {
      case 'br':
        this.break(here);
        return;
      case 'hr':
        this.flush();
        return;
      case 'img':
        this.image(tag, here);
        return;
      case 'svg':
        this.drawing(tag);
        return;
      case 'input':
        if (attributes.get('type') === 'checkbox') this.text(attributes.has('checked') ? '[x] ' : '[ ] ', here);
        return;
      case 'annotation':
      case 'annotation-xml':
        return;
    }
    const target = /^([a-z][a-z\d-]{0,39}):([A-Za-z\d][\w.:-]{0,99})$/.exec(attributes.get('data-target') ?? '');
    if (target?.[1] && target[2]) {
      if (this.rules.targets?.includes(target[1])) {
        this.run({ target: target[1], id: target[2] }, this.look(tag, style, here));
        return;
      }
      this.lost.links++;
    }
    if (style.get('mso-tab-count')) this.text('\t', { ...here, blanks: 'all' });
    else if (style.get('mso-spacerun') || attributes.get('class') === 'Apple-converted-space')
      this.text(wordsOf(tag).replaceAll('\xa0', ' '), { ...here, blanks: 'all' });
    else if (name === 'table') this.table(tag, this.paragraph(tag, style, this.look(tag, style, here)));
    else if (blocks.has(name) || /^(block|flex|grid|list-item|table)/.test(style.get('display') ?? ''))
      this.block(tag, style, this.look(tag, style, here));
    else if (style.get('mso-list') === 'ignore') {
      // the number of a heading says more than the heading alone; an item gets its own
      const sign = wordsOf(tag).trim();
      if (here.rank === undefined && !here.strong) {
        if (!here.item) this.walk(tag, here);
      } else if (signOf(sign, undefined)) this.text(`${sign} `, here);
    } else this.walk(tag, this.look(tag, style, here));
  }

  /** Asks the application. */
  private own(tag: Tag, here: Here): boolean {
    const element = this.elements.get(tag);
    if (element)
      for (const rule of this.paste) {
        let found: ReturnType<PasteRule['read']>;
        try {
          if (element.matches(rule.selector)) found = rule.read(element);
        } catch (e) {
          reportError(e); // the words come all the same
        }
        if (!found) continue;
        if ('kind' in found) {
          const level = found.level ?? (tag.name === 'li' ? (here.list?.level ?? 1) : here.level);
          this.flush();
          if (here.item && !here.item.begun) this.empty(here.item);
          this.put({ ...found, id: '', level });
        } else this.run(found, here);
        return true;
      }
    return false;
  }

  /** What nobody saw where it was copied, or what isn't for a reader: it stays there, and is counted. */
  private unseen(tag: Tag, style: Style, here: Here): boolean {
    const { attributes, name } = tag;
    const classes = attributes.get('class') ?? '';
    const lose = (what: keyof Lost): true => {
      if (says(tag)) this.lost[what]++;
      return true;
    };
    if (name === 'del' || /\bmsoDel\b/.test(classes)) return lose('deleted');
    if (/\bMsoCommentReference\b|\bmsocomanchor\b/.test(classes) || style.get('mso-special-character') === 'comment') {
      this.lost.comments++;
      return true;
    }
    // each of them was counted where it stood
    if (style.get('mso-element') === 'comment-list') return this.lost.comments > 0 || lose('comments');
    const toc = /\bMsoToc/.test(classes);
    if (toc || (this.toc && blocks.has(name) && says(tag))) {
      if (toc && !this.toc) this.lost.hidden++;
      this.toc = toc;
      if (toc) return true;
    }
    if (
      attributes.has('hidden') ||
      style.get('display') === 'none' ||
      style.get('visibility') === 'hidden' ||
      style.get('mso-hide') === 'all'
    )
      return lose('hidden');
    // what is only for a screen reader, or only not for one
    if (/\b(sr-only|visually-hidden)\b/.test(classes)) return true;
    if (attributes.get('aria-hidden') !== 'true' || name === 'img') return false;
    // a formula stands twice in a page: to be seen, and to be read aloud
    if (classes.includes('katex')) return true;
    return !/[\p{L}\d]/u.test(wordsOf(tag)) || here.inLink === true || lose('hidden');
  }

  /** What an element makes of the look around it. */
  private look(tag: Tag, style: Style, here: Here): Here {
    const { name, attributes } = tag;
    const weight = style.get('font-weight') ?? '';
    const slant = style.get('font-style') ?? '';
    const space = style.get('white-space') ?? '';
    const raised = name === 'sup' ? 'super' : name === 'sub' ? 'sub' : (style.get('vertical-align') ?? '');
    const font = style.get('font-family') ?? attributes.get('face')?.toLowerCase();
    let next: Here = {
      ...here,
      ...(weight && weight !== 'inherit'
        ? { bold: /^(bold|[6-9]\d\d)/.test(weight) }
        : bolds.has(name)
          ? { bold: true }
          : {}),
      ...(slant && slant !== 'inherit'
        ? { italic: /^(italic|oblique)/.test(slant) }
        : italics.has(name)
          ? { italic: true }
          : {}),
      ...(raised === 'super' ? { raised: 'up' as const } : raised === 'sub' ? { raised: 'down' as const } : {}),
      ...(raised === 'baseline' ? { raised: undefined } : {}),
      ...(font ? { signs: signsOf(font) } : {}),
    };
    if (style.get('mso-ignore') === 'vglayout') next = { ...next, layout: true };
    if (name === 'pre' || name === 'listing') next = { ...next, blanks: 'all', code: true };
    if (/^(pre$|pre-wrap|break-spaces)/.test(space)) next = { ...next, blanks: 'all' };
    else if (space === 'pre-line') next = { ...next, blanks: 'breaks' };
    else if (/^(normal|nowrap)/.test(space)) next = { ...next, blanks: undefined };

    if (name === 'a' && attributes.has('href')) return this.link(tag, next);
    if (next.inLink) return next;
    const lines = `${style.get('text-decoration') ?? ''} ${style.get('text-decoration-line') ?? ''}`;
    if (!next.marked && (/^(u|s|strike)$/.test(name) || /underline|line-through/.test(lines))) {
      const [only, more] = tag.inner;
      if (more !== undefined || typeof only === 'string' || only?.name !== 'a') {
        if (says(tag)) this.lost.styles++;
        next = { ...next, marked: true };
      }
    }
    const colour = style.get('color') ?? (name === 'font' ? attributes.get('color') : undefined);
    if (colour && colour !== 'inherit') next = { ...next, colour: isColour(colour) ? colour : '' };
    const back =
      style.get('mso-highlight') ??
      style.get('background-color') ??
      style.get('background') ??
      attributes.get('bgcolor') ??
      '';
    if (back && !/^(transparent|none|inherit|initial|unset)/.test(back))
      next = { ...next, back: isColour(back) ? back : '' };
    if (!blocks.has(name)) {
      const own = attributes.get('data-style') ?? this.styleOf(tag, this.rules.textStyles);
      if (own !== undefined && this.rules.textStyles?.includes(own)) next = { ...next, look: own };
      else if (own !== undefined) this.lost.styles++;
    }
    return next;
  }

  private link(tag: Tag, here: Here): Here {
    const next: Here = { ...here, inLink: true, colour: '', back: '', link: undefined };
    // a browser reads an address with a blank in it, too
    const to = (tag.attributes.get('href') ?? '').trim().replace(/[\s"<>\\^`{|}]/g, encodeURIComponent);
    if (!to || to.startsWith('#') || !says(tag)) return next;
    if (this.rules.webLinks && isAddress(to)) return { ...next, link: to };
    this.lost.links++;
    return next;
  }

  /** The style of a writer in Word that is called like one of the field's. */
  private styleOf(tag: Tag, all: readonly string[] | undefined): string | undefined {
    const name = tag.attributes.get('class');
    if (!all?.length || !name || (this.program !== 'word' && this.program !== 'office')) return undefined;
    const plain = (s: string): string => s.toLowerCase().replace(/[^\p{L}\d]/gu, '');
    const said = this.styles.rule(`${tag.name}.${name}`)?.get('mso-style-name');
    return all.find((key) => plain(key) === plain(name) || (said !== undefined && plain(key) === plain(said)));
  }

  /** What a paragraph is besides its words: its style, and what it belongs to by the place where it begins. */
  private paragraph(tag: Tag, style: Style, here: Here): Here {
    let next: Here = { ...here, block: true };
    const said = tag.attributes.get('data-style');
    const own = said ?? this.styleOf(tag, this.rules.paragraphStyles);
    if (own !== undefined && this.rules.paragraphStyles?.includes(own)) next = { ...next, style: own };
    else if (said !== undefined) this.lost.styles++;
    if (/\bMsoCaption\b/.test(tag.attributes.get('class') ?? '') || tag.name === 'figcaption')
      next = { ...next, caption: true };
    // Word gives this class to what stands under an item; its margin may be known only to the page's head
    const inList = /\bMsoListParagraph/.test(tag.attributes.get('class') ?? '');
    const from = points(style.get('margin-left')) ?? (inList ? 36 : undefined);
    if (!here.item && !here.cell && from !== undefined && from > 0 && this.program !== 'web') {
      const above = this.steps.findLast((s) => s.from <= from + 3);
      if (above) next = { ...next, level: Math.max(here.level, Math.min(limits.level, above.level)) };
    }
    return next;
  }

  private block(tag: Tag, style: Style, around: Here): void {
    const { name, attributes } = tag;
    const classes = attributes.get('class') ?? '';
    if (name === 'ul' || name === 'ol' || name === 'menu' || name === 'dir') {
      this.list(tag, around);
      return;
    }
    if (name === 'li') {
      this.listItem(tag, style, around);
      return;
    }
    const here = this.paragraph(tag, style, around);
    const rank =
      /^h([1-6])$/.exec(name)?.[1] ??
      (attributes.get('role') === 'heading' ? (attributes.get('aria-level') ?? '2') : undefined) ??
      (/\bMsoTitle\b/.test(classes) ? '1' : undefined) ??
      /^[1-9]$/.exec(style.get('mso-outline-level') ?? '')?.[0] ??
      (name === 'p' && !this.out.length && this.isTitle(tag) ? '1' : undefined);
    if (rank !== undefined && says(tag)) {
      this.heading(tag, Number(rank), around, here);
      return;
    }
    const list = /\b(l\d+) level(\d)(?: lfo(\d+))?/.exec(style.get('mso-list') ?? '');
    if (list && !here.item && !here.cell) {
      this.wordItem(tag, style, here, list);
      return;
    }
    if (list && here.cell && !here.item) {
      this.wordItem(tag, style, { ...here, level: 0 }, list);
      return;
    }
    this.flush();
    this.walk(tag, here);
    if (name === 'p' && !here.level && (this.line || !has(tag, isImage))) this.steps = [];
    this.flush();
  }

  /** Google and LibreOffice write the title of a document as a paragraph with large letters. */
  private isTitle(tag: Tag): boolean {
    if (this.program !== 'google' && this.program !== 'office') return false;
    return has(tag, (t) => typeof t !== 'string' && (points(this.styles.of(t).get('font-size')) ?? 0) >= 20);
  }

  private heading(tag: Tag, rank: number, around: Here, here: Here): void {
    // the look of the element itself is the one of every heading there
    const plain = { ...here, bold: false, italic: false, colour: '', back: '' };
    this.flush();
    if (this.rules.headings?.includes(rank) && !around.level && !around.cell && !around.item) {
      this.steps = [];
      this.walk(tag, { ...plain, level: 0, rank, inLink: false });
    } else {
      this.lost.headings++;
      this.walk(tag, { ...plain, strong: true });
    }
    this.flush();
  }

  private list(tag: Tag, here: Here): void {
    const level = Math.min(limits.level, (here.list?.level ?? 0) + 1);
    const first = Math.trunc(Number(tag.attributes.get('start') ?? 1));
    const number = tag.name === 'ol';
    const list: List = { kind: number ? 'number' : 'bullet', level, count: number ? first || 1 : undefined };
    this.flush();
    if (here.item && !here.item.begun && here.item.waiting.length) this.empty(here.item);
    // what stands beside the items belongs to the one above
    this.walk(tag, { ...here, list, level, item: undefined, block: true });
    this.flush();
  }

  private listItem(tag: Tag, style: Style, here: Here): void {
    const { attributes } = tag;
    const list = here.list ?? { kind: 'bullet', level: 1, count: undefined };
    // Word in the browser and Google say how deep an item is; the lists around it don't always
    const said = attributes.get('data-aria-level') ?? (this.program === 'google' ? attributes.get('aria-level') : '');
    const level = Math.min(limits.level, Math.max(1, Math.trunc(Number(said)) || list.level));
    const value = Math.trunc(Number(attributes.get('value')));
    const count = value > 0 ? value : list.count;
    list.count = undefined;
    const word = /\blfo\d+/.exec(style.get('mso-list') ?? '')?.[0];
    // nobody says how far in it stands: half an inch for each level is usual, some have less
    this.step({ level, from: 36 * level - 22 });
    const box = attributes.get('role') === 'checkbox';
    this.item(
      tag,
      this.paragraph(tag, style, here),
      { id: '', kind: list.kind, level, ...(count ? { count } : {}), ...(word ? { list: word } : {}) },
      box ? (attributes.get('aria-checked') === 'true' ? '[x] ' : '[ ] ') : '',
    );
  }

  private step(step: Step): void {
    this.steps = [...this.steps.filter((s) => s.level < step.level), step];
  }

  /** Word on the desktop writes an item as a paragraph with its sign as words. */
  private wordItem(tag: Tag, style: Style, here: Here, [, list = '', deep = '1', lfo = '']: readonly string[]): void {
    let sign = '';
    has(tag, (t) => {
      const is = typeof t !== 'string' && this.styles.of(t).get('mso-list') === 'ignore';
      if (is) sign = wordsOf(t).trim();
      return is;
    });
    const own = `${list} ${lfo}`;
    const mine = Number(deep) || 1;
    const from = points(style.get('margin-left')) ?? 36 * mine;
    const last = this.steps.findLast((s) => s.list === own);
    // bullets under a step are mostly a list of their own, which only stands further in
    const above = this.steps.findLast((s) => s.from < from - 6)?.level ?? 0;
    const wanted = last ? last.level + mine - (last.deep ?? 1) : Math.max(mine, above + 1);
    const level = Math.min(limits.level, Math.max(1, wanted));
    this.step({ level: Math.max(1, wanted), from, list: own, deep: mine });
    const count = signOf(sign, this.styles.rule(`@list ${list}:level${deep}`));
    const kind = count ? 'number' : 'bullet';
    this.item(tag, here, { id: '', kind, level, ...(sign && count ? { count } : {}), list: own });
  }

  // --- pictures

  private image(tag: Tag, here: Here): void {
    const { attributes } = tag;
    const src = attributes.get('src') ?? '';
    const { alt } = altOf(tag);
    const size = (name: string): number => parseFloat(attributes.get(name) ?? '') || 100;
    // the box of an item that can be ticked, and what only keeps a place
    if (attributes.get('aria-roledescription') === 'checkbox' || Math.min(size('width'), size('height')) < 3) return;
    if (
      alt &&
      /^(\p{Extended_Pictographic}[\ufe0f\u200d\p{Extended_Pictographic}\p{EMod}]*|:[\w+-]{1,40}:)$/u.test(alt)
    ) {
      this.text(alt, here);
      return;
    }
    const file = this.fileOf(tag, src);
    if (!file || !this.rules.images || this.pictures.length >= limits.images) {
      this.lost.pictures++;
      return;
    }
    this.object(
      { id: '', kind: 'image', image: `~${String(this.pictures.push(file) - 1)}`, ...(alt ? { alt } : {}) },
      here,
    );
  }

  /** The picture itself, if it came along. An address is never asked: its server would learn who reads what. */
  private fileOf(tag: Tag, src: string): File | undefined {
    const data = /^data:(\d+)$/.exec(src)?.[1];
    if (data !== undefined) return pictureOf(this.html.data[Number(data)] ?? '');
    return this.named.get(tag);
  }

  /** A drawing of a page counts when it isn't one of its small signs. */
  private drawing(tag: Tag): void {
    const box = /^[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)/.exec(tag.attributes.get('viewbox') ?? '')?.[1];
    if ((parseFloat(tag.attributes.get('width') ?? box ?? '') || 0) > 64) this.lost.pictures++;
  }

  // --- tables

  private table(tag: Tag, here: Here): void {
    const grid = gridOf(tag, this.styles);
    const { rows, columns } = grid;
    this.lost.hidden += grid.hidden;
    this.flush();
    for (const caption of grid.captions) this.block(caption, this.styles.of(caption), here);
    const nested = has(tag, (t) => typeof t !== 'string' && t.name === 'table');
    if (
      rows.length * columns < 2 ||
      here.layout ||
      tag.attributes.get('role') === 'presentation' ||
      (nested && (rows.length < 2 || columns < 2))
    ) {
      // only there to put things beside each other
      for (const spot of rows.flat())
        if (spot) this.block({ ...spot.tag, name: 'div' }, this.styles.of(spot.tag), here);
      if (rows.length * columns === 1 && this.out.length === 1) this.inline = true;
      return;
    }
    if (
      !rows
        .flat()
        .some((spot) => spot && has(spot.tag, (t) => (typeof t === 'string' ? t.trim() !== '' : t.name === 'img')))
    )
      return;
    const xs = Math.min(columns, limits.columns);
    this.lost.cut += grid.more + columns - xs;
    const outer = { out: this.out, below: this.below, steps: this.steps };
    this.below = [];
    const cells = rows.map((row, y) => row.slice(0, xs).map((spot) => this.cell(spot, y > 0 || !grid.head, here)));
    const below = this.below;
    Object.assign(this, outer);

    const head = grid.head || this.isHead(rows[0] ?? [], cells);
    const part: Part = {
      id: '',
      kind: 'table',
      columns: Array.from({ length: xs }, (_, i) => ({ id: idOf('column', i) })),
      ...(head ? { head } : {}),
      rows: cells.map((row, y) => ({ id: idOf('row', y), cells: head && y === 0 ? row.map(unbold) : row })),
    };
    if (this.rules.tables && !here.cell) this.object(part, here);
    else {
      // its rows stay as lines
      this.lost.tables++;
      if (here.item && !here.item.begun) this.empty(here.item);
      this.put(...linesOfTable(part).map((line) => ({ ...line, level: here.level })));
    }
    for (const picture of below) this.object(picture, here);
  }

  private cell(spot: Spot | undefined, body: boolean, here: Here): Cell {
    this.out = [];
    this.steps = [];
    if (spot) {
      const { tag, merged } = spot;
      if (merged && says(tag)) this.lost.cells++;
      const around = { level: 0, cell: true, block: true, colour: here.colour ?? '', back: here.back ?? '' };
      // a head has bold letters by itself; a name at the start of a row would lose them
      const look = this.look(body ? tag : { ...tag, name: 'td' }, this.styles.of(tag), around);
      this.walk(tag, look);
      this.flush();
    }
    const lines = this.done(this.out).map(({ kind, level, start, style, runs = [] }): Line => ({
      kind,
      ...(level ? { level } : {}),
      ...(start ? { start } : {}),
      ...(style === undefined ? {} : { style }),
      runs,
    }));
    return { lines: lines.length ? lines : [{ kind: 'paragraph', runs: [] }] };
  }

  /** Whether the first row is the head although nobody says so: names in `<th>`, or in bold above rows that aren't. */
  private isHead(first: readonly (Spot | undefined)[], cells: readonly (readonly Cell[])[]): boolean {
    if (cells.length < 2) return false;
    if (first.every((spot) => spot?.tag.name === 'th')) return true;
    const bold = (row: readonly Cell[]): boolean => {
      const runs = row.flatMap((c) => c.lines.flatMap((l) => l.runs ?? [])).filter((r) => r.text?.trim());
      return runs.length > 0 && runs.every((r) => r.bold);
    };
    const [names = [], ...rest] = cells;
    return bold(names) && !rest.every(bold);
  }

  // --- colours

  private tint(letters: number, { colour = '', back = '', rank, strong }: Here): void {
    const plain = rank !== undefined || strong;
    const last = this.coloured.at(-1);
    if (last?.colour === colour && last.back === back) last.letters += letters;
    else this.coloured.push({ colour: plain ? '' : colour, back: plain ? '' : back, letters });
  }

  /** Counts the coloured pieces. In a page the colour of most of its words is the page's, not the writer's. */
  private colours(): void {
    const most = (of: 'colour' | 'back'): string => {
      const all = new Map<string, number>();
      for (const piece of this.coloured) all.set(piece[of], (all.get(piece[of]) ?? 0) + piece.letters);
      const [name = '', letters = 0] = [...all].sort((a, b) => b[1] - a[1])[0] ?? [];
      return this.program === 'web' && letters * 2 > this.letters ? name : '';
    };
    const [colour, back] = [most('colour'), most('back')];
    this.lost.colours = this.coloured.filter(
      (p) => (p.colour && p.colour !== colour) || (p.back && p.back !== back),
    ).length;
  }
}

/** What a picture is said to show. The name of its file says nothing. */
export function altOf(image: Tag): { alt?: string } {
  const said = (image.attributes.get('alt') ?? '').replace(/\s+/g, ' ').trim();
  const alt = clean(said.slice(0, limits.alt), false);
  return alt && !/\.(png|jpe?g|gif|webp|bmp|emf|wmf|tiff?)$|^https?:\S+$/i.test(alt) ? { alt } : {};
}

/** A place in a table: the id only has to be another one than its neighbours'. */
const idOf = (what: 'column' | 'row', i: number): string => `${what}${String(i + 1).padStart(3, '0')}`;

const unbold = (cell: Cell): Cell => ({
  lines: cell.lines.map((l) => ({
    ...l,
    runs: normalRuns((l.runs ?? []).map((run) => without(run, 'bold'))),
  })),
});

const kinds = new Map(['png', 'jpeg', 'gif', 'webp'].map((kind) => [kind, `image/${kind}`]));

/** A picture written as data in its address, if a browser can show it. */
function pictureOf(url: string): File | undefined {
  const [, kind = '', data = ''] = /^data:image\/([a-z+.-]+);base64,([^]*)$/i.exec(url) ?? [];
  const type = kinds.get(kind.toLowerCase().replace('jpg', 'jpeg'));
  if (!type || !data) return undefined;
  try {
    const signs = atob(data);
    const bytes = new Uint8Array(signs.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = signs.charCodeAt(i);
    return new File([bytes], '', { type });
  } catch {
    return undefined;
  }
}
