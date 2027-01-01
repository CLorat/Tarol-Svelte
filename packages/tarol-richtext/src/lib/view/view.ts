import { blockOf, isNewer, type Kinds } from '../form/check.js';
import type { Drawing, Drawn, Draws } from '../extension.js';
import { isOwn, levelOf, outline, type OutlineItem, type OutlineList, type OutlineNode } from '../form/lists.js';
import type { Cell, Column, Data, Line, Names, Part, Row, Run } from '../form/types.js';
import { nameOf, sayObject } from '../form/words.js';
import { rangeOf } from '../model/change.js';
import { cellsOf, isCaret, samePlace, samePoint, type Place, type Point, type TextSelection } from '../model/point.js';
import { lengthOfRuns, runAt } from '../model/runs.js';
import type { Picture } from '../pictures.js';
import { drawLine, looksRight, offsetAt, placeAt, type Things } from './line.js';

/** When a picture that didn't come is asked for again. */
const first = 2000;
const count = { parts: 0, lines: 0 };
/** How many parts and lines were drawn since the last call, in all editors of a page: for a test. */
export function counted(): { readonly parts: number; readonly lines: number } {
  const now = { ...count };
  Object.assign(count, { parts: 0, lines: 0 });
  return now;
}

/** What a view asks for. */
export interface ViewOptions {
  readonly draws: Draws;
  readonly kinds: Kinds;
  names(): Names;
  editing(): boolean;
  image?(id: string): Promise<Picture> | undefined;
  /** What a picture looks like that came just now: it is shown until `image` has an answer. */
  look?: (id: string) => Picture | undefined;
  /** Writes the data of an own block, or of the own inline at a place of its line. */
  write(place: Place, at: number | undefined, data: Data | null, alt: string | undefined): void;
  error(e: unknown): void;
}

/** A target or an own inline in the page. */
interface ThingSeen {
  run: Run;
  readonly el: HTMLElement;
  readonly drawing?: Drawing | undefined;
}

/** What stands in a list, or could. */
interface Standing {
  readonly el: HTMLElement;
  /** The item of the list that it is. */
  li: HTMLLIElement | undefined;
}

/** A line that can be written in: of a part, or of a cell. */
interface LineSeen extends Standing {
  /** The part that it stands in, and the cell if that is a table. */
  readonly of: Seen;
  readonly cell?: CellSeen | undefined;
  line: Line;
  things: ThingSeen[];
  /** Whether the page may show something else than the line. */
  stale: boolean;
}

/** A cell in the page. */
interface CellSeen {
  readonly row: string;
  readonly column: string;
  readonly head: boolean;
  readonly el: HTMLTableCellElement;
  cell: Cell | undefined;
  lines: LineSeen[];
}
interface RowSeen {
  row: Row | undefined;
  readonly el: HTMLTableRowElement;
  cells: CellSeen[];
  /** Whether the page may show something else than the row: after a letter nobody looks into the cells of the others. */
  stale: boolean;
}

/** A part in the page. */
interface Seen extends Standing {
  part: Part;
  sort: string;
  /** The line that can be written in, if it has one. */
  line: LineSeen | undefined;
  /** The rows of a table. */
  rows: Map<string, RowSeen>;
  drawing: Drawing | undefined;
  /** Whether the page may show something else than the part. */
  stale: boolean;
}

/** Something that isn't of the text but stands between its parts: a picture on its way. */
export interface Extra {
  readonly el: HTMLElement;
  /** The part, and whether it stands above or below. */
  readonly point: Point;
}

const sortOf = (p: Part, kinds: Kinds): string => {
  if (isNewer(p, kinds)) return 'newer';
  if (p.kind === 'heading') return `h${String(Math.min(3, Math.max(1, p.level ?? 1)) + 1)}`;
  return ['paragraph', 'bullet', 'number'].includes(p.kind) ? 'p' : p.kind;
};
/** What decides where a part stands: only if it changes do lists have to be looked at. */
const shapeOf = (p: Part): string => `${p.kind} ${String(levelOf(p))} ${String(p.start ?? '')}`;

/** Puts elements into another one, in this order and no others. What stands there already isn't touched. */
function fill(parent: Node, children: readonly Node[]): boolean {
  if (children.length === parent.childNodes.length && children.every((c, i) => c === parent.childNodes[i]))
    return false;
  let changed = false;
  const stay = new Set(children);
  let next = parent.firstChild;
  const skip = (): void => {
    while (next && !stay.has(next)) {
      const gone = next;
      next = next.nextSibling;
      parent.removeChild(gone);
      changed = true;
    }
  };
  for (const child of children) {
    skip();
    if (child === next) next = next.nextSibling;
    else {
      parent.insertBefore(child, next);
      changed = true;
    }
  }
  skip();
  return changed;
}

/** The text in the page. It draws what changed and nothing else, and says where a point of the text is in the page. */
export class View {
  /** Which run an element stands for. */
  readonly things: Things = new WeakMap();
  /** What was drawn since somebody asked: parts and lines. */
  /** The line that somebody composes in: neither it nor an element around it is touched. */
  composing: Place | undefined;
  private parts: readonly Part[] = [];
  private readonly seen = new Map<string, Seen>();
  private readonly byElement = new WeakMap<Node, Seen>();
  private readonly lines = new WeakMap<Node, LineSeen>();
  private ghosts: readonly { readonly el: HTMLElement; readonly point: Point }[] = [];
  private extras: readonly Extra[] = [];
  private selected = new Set<Element>();
  /** What has a new element: it has to be put where it belongs. */
  private readonly made = new Set<Seen>();

  constructor(
    private readonly root: HTMLElement,
    private readonly o: ViewOptions,
  ) {}

  private get doc(): Document {
    return this.root.ownerDocument;
  }

  /** The element of a part. */
  element(id: string): HTMLElement | undefined {
    return this.seen.get(id)?.el;
  }

  /** The line at a place, if there is one that can be written in. */
  line(place: Place): HTMLElement | undefined {
    return this.seenLine(place)?.el;
  }
  private seenLine(place: Place): LineSeen | undefined {
    const seen = this.seen.get(place.part);
    return place.row === undefined ? seen?.line : this.seenCell(place)?.lines[place.line ?? 0];
  }
  private seenCell({ part, row = '', column }: Place): CellSeen | undefined {
    return this.seen
      .get(part)
      ?.rows.get(row)
      ?.cells.find((c) => c.column === column);
  }

  /** A row, or a cell. */
  cell(place: Place): HTMLElement | undefined {
    if (place.column === undefined) return this.seen.get(place.part)?.rows.get(place.row ?? '')?.el;
    return this.seenCell(place)?.el;
  }

  /** The part that a node stands in, and the line if it stands in one. */
  partAt(node: Node): { readonly id: string; readonly line: Place | undefined } | undefined {
    const seen = this.seenAt(node);
    const line = this.lineAt(node);
    return seen && { id: seen.part.id, line: line && this.placeOf(line) };
  }

  /** The cell that a node stands in. */
  cellAt(node: Node): Required<Omit<Place, 'line'>> | undefined {
    const el = (node.nodeType === 1 ? (node as Element) : node.parentElement)?.closest('[data-cell]');
    const seen = el && this.seenAt(el);
    const [row = '', column = ''] = el?.getAttribute('data-cell')?.split('/') ?? [];
    return seen && this.seenCell({ part: seen.part.id, row, column })?.el === el
      ? { part: seen.part.id, row, column }
      : undefined;
  }

  private placeOf(line: LineSeen): Place {
    const { of, cell } = line;
    const part = of.part.id;
    return cell ? { part, row: cell.row, column: cell.column, line: cell.lines.indexOf(line) } : { part };
  }

  private up<T>(node: Node, map: WeakMap<Node, T>): T | undefined {
    for (let n: Node | null = node; n && n !== this.root; n = n.parentNode) {
      const found = map.get(n);
      if (found) return found;
    }
    return undefined;
  }
  private seenAt(node: Node): Seen | undefined {
    return this.up(node, this.byElement);
  }
  private lineAt(node: Node): LineSeen | undefined {
    return this.up(node, this.lines);
  }

  /** Brings the page to where the text is. While somebody composes, what would touch the line waits: then it is false. */
  draw(parts: readonly Part[]): boolean {
    const was = this.parts;
    const shape = parts.length !== was.length || parts.some((p, i) => p !== was[i] && !sameShape(p, was[i]));
    if (shape && this.composing !== undefined) return false;
    this.parts = parts;
    this.made.clear();
    parts.forEach((p, i) => {
      if (p !== was[i] || this.seen.get(p.id)?.stale) this.part(p);
    });
    if (shape || this.made.size) this.arrange();
    return true;
  }

  /** The page may show something else than the text in this part or line, whatever it is: it is drawn from the text. */
  spoil(place: Place, whole = false): void {
    const seen = this.seen.get(place.part);
    if (!seen) return;
    seen.stale = true;
    const line = this.seenLine(place);
    if (line) this.spoilt(line);
    else for (const row of seen.rows.values()) row.stale = true;
    // its own frame is broken: it is made anew
    if (whole) seen.sort = '';
  }

  private spoilt(line: LineSeen): void {
    line.stale = line.of.stale = true;
    const row = line.cell && line.of.rows.get(line.cell.row);
    if (row) row.stale = true;
  }

  /** Whether a node is a target or an own inline, or stands in one. */
  isThing(node: Node): boolean {
    for (let n: Node | null = node; n && n !== this.root; n = n.parentNode) if (this.things.has(n)) return true;
    return false;
  }

  /** Whether something in the page is of an application: what happens there is not for the editor. */
  isOwn(node: Node): boolean {
    const e = node.nodeType === 1 ? (node as Element) : node.parentElement;
    const own = e?.closest('[data-host],[data-inline],[data-upload],[data-kind][contenteditable=false]');
    return !!own && this.root.contains(own);
  }

  /** Own kinds draw themselves again: whether they can be changed is another thing now. */
  refresh(): void {
    for (const seen of this.seen.values()) {
      if (seen.drawing) this.own(seen, seen.part);
    }
    for (const line of this.allLines())
      for (const t of line.things) this.guard(() => t.drawing?.update(this.drawnThing(line, t.el, t.run)));
  }

  private *allLines(): Iterable<LineSeen> {
    for (const { line, rows } of this.seen.values()) {
      if (line) yield line;
      for (const { cells } of rows.values()) for (const cell of cells) yield* cell.lines;
    }
  }

  /** Puts the focus into the own kind that is selected, or that a caret's line is. False if there is none that takes it. */
  enter(selection: TextSelection): boolean {
    const { from, to } = rangeOf(this.parts, selection);
    let drawing = from.row === undefined ? this.seen.get(from.part)?.drawing : undefined;
    const line = this.seenLine(from);
    if (line && samePlace(from, to) && to.at - from.at === 1) {
      // a sign within the line that is selected alone
      const { runs = [] } = line.line;
      const run = runAt(runs, from.at);
      if (run?.inline !== undefined)
        drawing = line.things[runs.filter((r) => r.text === undefined).indexOf(run)]?.drawing;
    }
    if (!drawing?.focus) return false;
    this.guard(() => drawing.focus?.());
    return this.root !== this.doc.activeElement && this.root.contains(this.doc.activeElement);
  }

  /** Draws every line anew that names something, because the names are others now. */
  renamed(): void {
    for (const seen of this.seen.values()) if (seen.sort === 'image') seen.stale = true;
    for (const line of this.allLines()) if (line.things.length) this.spoilt(line);
    this.draw(this.parts);
  }

  private part(p: Part): void {
    const sort = sortOf(p, this.o.kinds);
    let seen = this.seen.get(p.id);
    if (seen?.sort !== sort) {
      const li = seen?.li;
      if (seen) this.forget(seen);
      seen = this.make(p, sort);
      seen.li = li;
    } else if (seen.part === p && !seen.stale) return;
    const was = seen.part;
    seen.part = p;
    this.dress(seen.el, p, was);
    if (seen.line) {
      if (!this.words(seen.line, p)) {
        seen.stale = true;
        return;
      }
      if (seen.sort !== 'p' && isOwn(p.kind)) this.own(seen, p);
    } else this.object(seen, p);
    // a line of a table that somebody composes in is still another one
    seen.stale = this.composing?.part === p.id;
  }

  private dress(el: HTMLElement, now: Line, was: Line): void {
    if (now.style !== undefined) el.setAttribute('data-style', now.style);
    else if (was.style !== undefined) el.removeAttribute('data-style');
  }

  /** Draws a line as it is now. False while somebody composes in it. */
  private words(line: LineSeen, now: Line): boolean {
    const was = line.line;
    line.line = now;
    if (this.composing && samePlace(this.placeOf(line), this.composing)) {
      this.spoilt(line);
      return false;
    }
    if (line.stale || now.runs !== was.runs) this.drawRuns(line, now.runs ?? [], line.stale);
    line.stale = false;
    return true;
  }

  private newLine(of: Seen, el: HTMLElement, line: Line, cell?: CellSeen): LineSeen {
    el.setAttribute('dir', 'auto');
    const made: LineSeen = { of, cell, el, line, li: undefined, things: [], stale: true };
    this.lines.set(el, made);
    return made;
  }

  private make(p: Part, sort: string): Seen {
    count.parts++;
    const own = blockOf(this.o.kinds, p)?.place === 'line' && sort !== 'newer';
    const text = own || sort === 'p' || /^h\d$/.test(sort);
    const el = this.doc.createElement(text && !own ? sort : sort === 'image' ? 'figure' : 'div');
    el.setAttribute('data-part', p.id);
    let line: HTMLElement | undefined;
    if (own) {
      el.setAttribute('data-kind', p.kind);
      const host = this.doc.createElement('span');
      host.contentEditable = 'false';
      host.setAttribute('data-host', '');
      line = this.doc.createElement('p');
      el.append(host, line);
    } else if (text) line = el;
    else {
      if (sort !== 'table') el.contentEditable = 'false';
      if (isOwn(p.kind)) el.setAttribute('data-kind', p.kind);
    }
    const seen: Seen = {
      part: p,
      sort,
      el,
      line: undefined,
      rows: new Map(),
      li: undefined,
      drawing: undefined,
      stale: true,
    };
    if (line) seen.line = this.newLine(seen, line, p);
    this.seen.set(p.id, seen);
    this.byElement.set(el, seen);
    this.made.add(seen);
    return seen;
  }

  private forget(seen: Seen): void {
    this.drop(seen, ...(seen.line?.things ?? []));
    for (const row of seen.rows.values()) this.forgetCells(row.cells);
    this.seen.delete(seen.part.id);
    this.byElement.delete(seen.el);
  }

  // --- lines

  private drawRuns(seen: LineSeen, runs: readonly Run[], anew: boolean): void {
    if (looksRight(seen.el, runs, this.things) && !(anew && seen.things.some((t) => this.isOld(t)))) return;
    count.lines++;
    const old = [...seen.things];
    seen.things = [];
    drawLine(seen.el, runs, (run) => {
      const json = JSON.stringify(run);
      let i = old.findIndex((t) => JSON.stringify(t.run) === json);
      if (i < 0) i = old.findIndex((t) => t.run.inline !== undefined && t.run.inline === run.inline);
      const [same] = i < 0 ? [] : old.splice(i, 1);
      const thing = same ?? this.makeThing(seen, run);
      seen.things.push(thing);
      if (same && JSON.stringify(same.run) !== json) {
        same.run = run;
        this.guard(() => same.drawing?.update(this.drawnThing(seen, same.el, run)));
      }
      if (this.isOld(thing)) thing.el.textContent = nameOf(this.o.names(), run);
      this.things.set(thing.el, run);
      return thing.el;
    });
    this.drop(...old);
  }
  private isOld(t: ThingSeen): boolean {
    return t.run.target !== undefined && t.el.textContent !== nameOf(this.o.names(), t.run);
  }

  private makeThing(seen: LineSeen, run: Run): ThingSeen {
    const el = this.doc.createElement('span');
    el.contentEditable = 'false';
    if (run.inline === undefined) {
      el.setAttribute('data-target', `${run.target ?? ''}:${run.id ?? ''}`);
      return { run, el };
    }
    el.setAttribute('data-inline', run.inline);
    return {
      run,
      el,
      drawing: this.start(this.o.draws.inlines.get(run.inline), el, run.alt ?? '', () =>
        this.drawnThing(seen, el, run),
      ),
    };
  }

  private drawnThing(seen: LineSeen, el: HTMLElement, run: Run): Drawn {
    return {
      data: run.data ?? {},
      alt: run.alt ?? '',
      part: seen.of.part.id,
      editing: this.o.editing(),
      set: (data, alt) => {
        const { el: line } = seen;
        if (!line.contains(el) || !el.parentNode) return;
        const at = offsetAt(
          line,
          this.things,
          el.parentNode,
          Array.prototype.indexOf.call(el.parentNode.childNodes, el),
        );
        this.o.write(this.placeOf(seen), at, data, alt);
      },
    };
  }

  // --- own kinds and objects

  /** Lets an application draw. If it fails, its words are shown, and the text stays whole. */
  private start(
    draw: ((host: HTMLElement, x: Drawn) => Drawing) | undefined,
    host: HTMLElement,
    alt: string,
    drawn: () => Drawn,
  ): Drawing | undefined {
    try {
      const drawing = draw?.(host, drawn());
      if (drawing) return drawing;
    } catch (e) {
      this.o.error(e);
    }
    host.textContent = alt;
    return undefined;
  }
  private drop(...all: readonly { readonly drawing?: Drawing | undefined }[]): void {
    for (const { drawing } of all) this.guard(() => drawing?.destroy());
  }
  private guard(what: () => void): void {
    try {
      what();
    } catch (e) {
      this.o.error(e);
    }
  }

  private drawnPart(p: Part): Drawn {
    return {
      data: p.data ?? {},
      alt: p.alt ?? '',
      part: p.id,
      editing: this.o.editing(),
      set: (data, alt) => {
        this.o.write({ part: p.id }, undefined, data, alt);
      },
    };
  }

  private own(seen: Seen, p: Part): void {
    const host = seen.line ? (seen.el.firstChild as HTMLElement) : seen.el;
    const { drawing } = seen;
    if (drawing)
      this.guard(() => {
        drawing.update(this.drawnPart(p));
      });
    else
      seen.drawing = this.start(this.o.draws.blocks.get(p.kind), host, seen.line ? (p.alt ?? '') : sayObject(p), () =>
        this.drawnPart(p),
      );
  }

  private object(seen: Seen, p: Part): void {
    if (seen.sort === 'image') this.picture(seen, p);
    else if (seen.sort === 'table') this.table(seen, p);
    else if (seen.sort === 'newer')
      seen.el.textContent = `${sayObject(p)}${p.runs ? ' ' : ''}${(p.runs ?? []).map((r) => r.text ?? r.alt ?? '').join('')}`;
    else this.own(seen, p);
  }

  private picture(seen: Seen, p: Part): void {
    const { el } = seen;
    const id = p.image ?? '';
    let img = el.querySelector('img');
    if (!img) {
      img = this.doc.createElement('img');
      el.append(img, this.doc.createElement('figcaption'));
    }
    const caption = el.lastElementChild;
    if (caption) caption.textContent = p.alt ?? '';
    img.alt = p.alt ?? nameOf(this.o.names(), { target: 'image', id });
    if (p.width === undefined) img.removeAttribute('width');
    else img.setAttribute('width', `${String(p.width)}%`);
    if (img.dataset['image'] === id) return;
    img.dataset['image'] = id;
    // not the picture before it under the name of this one
    img.removeAttribute('src');
    const shown = img;
    const show = ({ url, width, height }: Picture): void => {
      if (shown.dataset['image'] !== id) return;
      // its room is there before the picture is, so the text below doesn't jump
      shown.style.aspectRatio = `${String(width)} / ${String(height)}`;
      shown.style.setProperty('--width', `${String(width)}px`);
      shown.src = url;
    };
    const look = this.o.look?.(id);
    if (look) show(look);
    /** In a hall without a network it is asked for again, each time after a longer while. */
    const ask = (wait: number): void => {
      if (shown.dataset['image'] !== id || (wait > first && !shown.isConnected)) return;
      // an application may also throw at once
      void new Promise<Picture | undefined>((done) => {
        done(this.o.image?.(id));
      }).then(
        (picture) => {
          if (picture) show(picture);
        },
        (e: unknown) => {
          if (wait === first) this.o.error(e);
          if (wait < 60_000) setTimeout(ask, wait, wait * 3);
        },
      );
    };
    ask(first);
  }

  // --- tables

  /** A table is drawn by what is another one in it: after a letter that is one line of one cell. */
  private table(seen: Seen, p: Part): void {
    const { doc } = this;
    const { rows = [], columns = [], head } = p;
    const table = seen.el.querySelector('table') ?? doc.createElement('table');
    const old = seen.rows;
    seen.rows = new Map();
    const lines = rows.map((row, y) => {
      const was = old.get(row.id);
      old.delete(row.id);
      const seenRow: RowSeen = was ?? { row: undefined, el: doc.createElement('tr'), cells: [], stale: false };
      seen.rows.set(row.id, seenRow);
      this.row(seen, seenRow, row, columns, !!head && y === 0);
      return seenRow.el;
    });
    for (const { cells } of old.values()) this.forgetCells(cells);
    // a head stands in an element of its own: a printer says it again on every page
    const top = head ? lines.splice(0, 1) : [];
    const part = (name: 'thead' | 'tbody', trs: readonly HTMLElement[]): HTMLElement[] => {
      const there = table.querySelector(name) ?? doc.createElement(name);
      fill(there, trs);
      return trs.length ? [there] : [];
    };
    fill(table, [...part('thead', top), ...part('tbody', lines)]);
    fill(seen.el, [table]);
  }

  private row(of: Seen, seen: RowSeen, row: Row, columns: readonly Column[], head: boolean): void {
    const same =
      seen.row === row &&
      seen.cells.length === columns.length &&
      columns.every((c, x) => seen.cells[x]?.column === c.id && seen.cells[x].head === head);
    seen.row = row;
    if (same && !seen.stale) return;
    seen.stale = false;
    const old = seen.cells;
    seen.cells = row.cells.map((cell, x) => {
      const column = columns[x]?.id ?? '';
      const was = old.find((c) => c.column === column);
      let now = was;
      if (now?.head !== head) {
        const el = this.doc.createElement(head ? 'th' : 'td');
        if (head) el.scope = 'col';
        el.setAttribute('data-cell', `${row.id}/${column}`);
        now = { row: row.id, column, head, el, cell: undefined, lines: [] };
      }
      this.cellOf(of, now, cell);
      return now;
    });
    this.forgetCells(old.filter((c) => !seen.cells.includes(c)));
    fill(
      seen.el,
      seen.cells.map((c) => c.el),
    );
  }

  private cellOf(of: Seen, seen: CellSeen, { lines }: Cell): void {
    const was = seen.cell?.lines ?? [];
    if (was === lines && !seen.lines.some((l) => l.stale)) return;
    const old = seen.lines;
    // the elements stay with their lines: those before and behind what is another one, and in between one after the other
    const more = lines.length - was.length;
    let behind = 0;
    while (behind < Math.min(was.length, lines.length) && was.at(-1 - behind) === lines.at(-1 - behind)) behind++;
    const kept = new Set<LineSeen>();
    seen.lines = lines.map((line, i) => {
      const there = i >= lines.length - behind ? old[i - more] : i < old.length - behind ? old[i] : undefined;
      const now = there ?? this.newLine(of, this.doc.createElement('p'), line, seen);
      kept.add(now);
      return now;
    });
    this.drop(...old.filter((l) => !kept.has(l)).flatMap((l) => l.things));
    seen.cell = { lines };
    seen.lines.forEach((line, i) => {
      const now = lines[i];
      if (!now) return;
      this.dress(line.el, now, line.line);
      this.words(line, now);
    });
    const nested = this.nest(
      lines,
      (at) => seen.lines[at],
      (line) => [line.el],
    );
    fill(seen.el, nested.nodes);
  }
  private forgetCells(cells: readonly CellSeen[]): void {
    for (const { lines } of cells) for (const { things } of lines) this.drop(...things);
  }

  // --- where the parts stand

  private list(n: OutlineList): HTMLElement {
    const el = this.doc.createElement(n.list === 'number' ? 'ol' : 'ul');
    if (isOwn(n.list)) el.setAttribute('data-kind', n.list);
    if (n.type) el.setAttribute('type', n.type);
    return el;
  }
  private item(item: OutlineItem, old: HTMLLIElement | undefined): HTMLLIElement {
    const li = old ?? this.doc.createElement('li');
    const value = item.number ? String(item.number) : null;
    if (li.getAttribute('value') !== value) {
      if (value === null) li.removeAttribute('value');
      else li.setAttribute('value', value);
    }
    return li;
  }

  /**
   * Nests lines as the lists want it. Elements that are there are moved, not made anew, and only where they have to.
   * `changed` if something in a list didn't stand where it should.
   */
  private nest<T extends Standing>(
    lines: readonly Line[],
    seen: (at: number) => T | undefined,
    show: (seen: T) => HTMLElement[],
  ): { readonly nodes: HTMLElement[]; readonly changed: boolean } {
    let changed = false;
    const used = new Set<Element>();
    const list = (n: OutlineList): HTMLElement => {
      const first = seen(n.items[0]?.at ?? -1)?.li?.parentElement;
      let el = this.list(n);
      if (
        first?.nodeName === el.nodeName &&
        first.getAttribute('data-kind') === el.getAttribute('data-kind') &&
        first.getAttribute('type') === el.getAttribute('type') &&
        !used.has(first)
      )
        el = first;
      used.add(el);
      const items = n.items.map((item) => {
        const there = seen(item.at);
        const li = this.item(item, there?.li);
        if (there) there.li = li;
        if (fill(li, [...(item.at < 0 ? [] : place(item.at)), ...item.under.flatMap(place)])) changed = true;
        return li;
      });
      if (fill(el, items)) changed = true;
      return el;
    };
    const place = (n: OutlineNode): HTMLElement[] => {
      if (typeof n !== 'number') return [list(n)];
      const there = seen(n);
      return there ? show(there) : [];
    };
    return { nodes: outline(lines).flatMap(place), changed };
  }

  /** Puts all parts where they belong. True if something didn't stand where it should. */
  arrange(): boolean {
    const { parts } = this;
    const stay = new Set(parts.map((p) => p.id));
    for (const [id, seen] of this.seen) if (!stay.has(id)) this.forget(seen);
    const { nodes, changed } = this.nest(
      parts,
      (at) => this.seen.get(parts[at]?.id ?? ''),
      (seen) => {
        const beside = (all: readonly Extra[], at: number): HTMLElement[] =>
          all.flatMap(({ el, point: p }) =>
            p.part === seen.part.id && p.row === undefined && !!p.at === !!at ? [el] : [],
          );
        const { ghosts, extras } = this;
        return [...beside(extras, 0), ...beside(ghosts, 0), seen.el, ...beside(ghosts, 1), ...beside(extras, 1)];
      },
    );
    return fill(this.root, nodes) || changed;
  }

  /** Puts something between the parts that isn't of the text. */
  stand(extras: readonly Extra[]): void {
    const old = this.extras;
    if (
      old.length === extras.length &&
      old.every(
        (x, i) => x.el === extras[i]?.el && x.point.part === extras[i].point.part && x.point.at === extras[i].point.at,
      )
    )
      return;
    this.extras = extras;
    this.arrange();
  }

  // --- the selection

  /** Hides pictures while another one that takes their place is on its way. */
  replaced(ids: ReadonlySet<string>): void {
    for (const [id, { el, sort }] of this.seen) if (sort === 'image') el.toggleAttribute('data-replaced', ids.has(id));
  }

  /** Shows what is selected as a whole: a part, cells, or within a selected text the things that the browser doesn't show so. */
  mark(selection: TextSelection, parts: readonly Part[] = []): void {
    const now = new Set<Element | undefined>();
    if (selection.kind === 'part') now.add(this.element(selection.part));
    if (selection.kind === 'text' && !isCaret(selection)) for (const el of this.covered(parts, selection)) now.add(el);
    const table = selection.kind === 'cells' ? this.seen.get(selection.part)?.part : undefined;
    if (table && selection.kind === 'cells') for (const c of cellsOf(table, selection)) now.add(this.cell(c));
    this.root.toggleAttribute('data-cells', !!table);
    const was = this.selected;
    this.selected = new Set([...now].filter((el) => el !== undefined));
    for (const el of was) if (!now.has(el)) el.removeAttribute('data-selected');
    for (const el of this.selected) if (!was.has(el)) el.setAttribute('data-selected', '');
  }

  /** The names and own inlines in a selected text, and the objects that it goes over. */
  private covered(parts: readonly Part[], selection: TextSelection): readonly Element[] {
    const { from, to } = rangeOf(parts, selection);
    const [a, b] = [this.placeAt(from), this.placeAt(to)];
    if (!a || !b) return [];
    const range = this.doc.createRange();
    range.setStart(...a);
    range.setEnd(...b);
    return Array.from(this.root.querySelectorAll('[data-target],[data-inline],[data-part]')).filter((el) => {
      const seen = this.byElement.get(el);
      const whole = seen ? !seen.line : this.things.has(el);
      // a table with letters selected in one of its cells isn't
      return whole && range.intersectsNode(el) && !el.contains(range.commonAncestorContainer);
    });
  }

  /**
   * Draws lines where there are none: above, below or between objects, and in a cell that is selected as a whole: a keyboard
   * finds no word there that it could go on with. They lie over the text, so nothing jumps. `quiet`: without a caret.
   */
  haunt(points: readonly Point[], quiet = false): void {
    const old = [...this.ghosts];
    this.ghosts = points.flatMap((point) => {
      const cell = point.row === undefined ? undefined : this.cell(point);
      const beside = cell ?? this.element(point.part);
      if (!beside) return [];
      const i = old.findIndex((g) => samePoint(g.point, point));
      const [same] = i < 0 ? [] : old.splice(i, 1);
      const el = same?.el ?? this.doc.createElement('p');
      // behind the last part there is nothing that it could push down, and no room either
      const end = !cell && point.at && point.part === this.parts.at(-1)?.id;
      el.setAttribute('data-ghost', quiet ? 'quiet' : end ? 'end' : '');
      if (!same) el.append(this.doc.createElement('br'));
      // a cell that was drawn again has lost it
      if (!same || (cell && el.parentNode !== cell)) {
        if (cell) cell.append(el);
        else if (point.at) beside.after(el);
        else beside.before(el);
      }
      return [{ el, point }];
    });
    for (const { el } of old) el.remove();
  }

  private edge(node: Node | null, last: boolean): Seen | LineSeen | undefined {
    for (let n = node; n;) {
      const seen = this.lines.get(n) ?? this.byElement.get(n);
      if (seen) return seen;
      n = last ? n.lastChild : n.firstChild;
    }
    return undefined;
  }

  /** The point of a line that isn't one yet, if a node stands in it. */
  inGhost(node: Node): Point | undefined {
    return this.ghosts.find(({ el }) => el.contains(node))?.point;
  }

  private isExtra(node: Node): boolean {
    return [...this.ghosts, ...this.extras].some(({ el }) => el === node);
  }

  /** The point of a place in the page. `side`: which end of a selection it is; beside an object that decides. */
  pointAt(node: Node, offset: number, side: 'start' | 'end' | 'caret'): Point | undefined {
    if (!this.root.contains(node)) return undefined;
    const ghost = this.inGhost(node);
    if (ghost) return ghost;
    const extra = this.extras.find(({ el }) => el.contains(node));
    if (extra) return extra.point;
    const point = (seen: Seen | LineSeen, end: boolean): Point => {
      const line = 'of' in seen ? seen : seen.line;
      if (line) return { ...this.placeOf(line), at: end ? lengthOfRuns(line.line.runs ?? []) : 0 };
      return { part: (seen as Seen).part.id, at: end ? 1 : 0 };
    };
    const line = this.lineAt(node);
    if (line) return { ...this.placeOf(line), at: offsetAt(line.el, this.things, node, offset, side === 'end') };
    const seen = this.seenAt(node);
    if (seen?.line) return point(seen, node === seen.el && offset > 1);
    // a triple click above an object ends at the start of it, and doesn't take it along. In a table there are lines around
    if (seen && (seen.sort !== 'table' || node === seen.el))
      return point(seen, node === seen.el ? offset > 0 : side !== 'start');
    let [n, b]: (ChildNode | null | undefined)[] = [node.childNodes[offset], node.childNodes[offset - 1]];
    while (n && this.isExtra(n)) n = n.nextSibling;
    while (b && this.isExtra(b)) b = b.previousSibling;
    const next = this.edge(n ?? null, false);
    const before = this.edge(b ?? null, true);
    const first = side === 'start' || (side === 'caret' && (isLineSeen(next) || !before));
    if (first) return next ? point(next, false) : before && point(before, true);
    return before ? point(before, true) : next && point(next, false);
  }

  /** The place in the page of a point. */
  placeAt(point: Point): readonly [Node, number] | undefined {
    const ghost = this.ghosts.find((g) => samePoint(g.point, point));
    if (ghost) return [ghost.el, 0];
    const line = this.line(point);
    if (line) return placeAt(line, this.things, point.at);
    const seen = this.seen.get(point.part);
    if (!seen || point.row !== undefined) return undefined;
    const up = seen.el.parentNode;
    return up ? [up, Array.prototype.indexOf.call(up.childNodes, seen.el) + (point.at ? 1 : 0)] : undefined;
  }

  /** Lets everything go. */
  destroy(): void {
    for (const seen of [...this.seen.values()]) this.forget(seen);
    this.root.replaceChildren();
  }
}

const isLineSeen = (seen: Seen | LineSeen | undefined): boolean => !!seen && ('of' in seen || !!seen.line);

const sameShape = (a: Part, b: Part | undefined): boolean => a.id === b?.id && shapeOf(a) === shapeOf(b);
