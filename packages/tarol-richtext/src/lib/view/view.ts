import { blockOf, isNewer, type Kinds } from '../form/check.js';
import type { Drawing, Drawn, Draws } from '../extension.js';
import { isOwn, levelOf, outline, type OutlineItem, type OutlineList, type OutlineNode } from '../form/lists.js';
import type { Data, Line, Names, Part, Run } from '../form/types.js';
import { nameOf, sayObject } from '../form/words.js';
import type { Point, TextSelection } from '../model/point.js';
import { lengthOfRuns, runAt } from '../model/runs.js';
import { drawLine, looksRight, offsetAt, placeAt, type Things } from './line.js';

/** A picture that can be shown. */
export interface Picture {
  /** Where it is. */
  readonly url: string;
  /** Its width in pixels. */
  readonly width: number;
  /** Its height in pixels. */
  readonly height: number;
}

/** What a view asks for. */
export interface ViewOptions {
  readonly draws: Draws;
  readonly kinds: Kinds;
  names(): Names;
  editing(): boolean;
  image?: ((id: string) => Promise<Picture>) | undefined;
  /** Writes the data of an own block, or of the own inline at a place of its line. */
  write(part: string, at: number | undefined, data: Data | null, alt: string | undefined): void;
  error(e: unknown): void;
}

/** A target or an own inline in the page. */
interface ThingSeen {
  run: Run;
  readonly el: HTMLElement;
  readonly drawing?: Drawing | undefined;
}

/** A part in the page. */
interface Seen {
  part: Part;
  sort: string;
  readonly el: HTMLElement;
  /** The line that can be written in, if it has one. */
  readonly line: HTMLElement | undefined;
  /** The item of the list that it is. */
  li: HTMLLIElement | undefined;
  drawing: Drawing | undefined;
  things: ThingSeen[];
  /** Whether the page may show something else than the part. */
  stale: boolean;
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
  readonly count = { parts: 0, lines: 0 };
  /** The part that somebody composes in: neither its line nor an element around it is touched. */
  composing: string | undefined;
  private parts: readonly Part[] = [];
  private readonly seen = new Map<string, Seen>();
  private readonly byElement = new WeakMap<Node, Seen>();
  private ghosts: readonly { readonly el: HTMLElement; readonly point: Point }[] = [];
  private selected: Element | undefined;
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

  /** The line of a part, if it has one that can be written in. */
  line(id: string): HTMLElement | undefined {
    return this.seen.get(id)?.line;
  }

  /** The part that a node stands in, and whether it stands in its line. */
  partAt(node: Node): { readonly id: string; readonly inLine: boolean } | undefined {
    const seen = this.seenAt(node);
    return seen && { id: seen.part.id, inLine: !!seen.line?.contains(node) };
  }

  private seenAt(node: Node): Seen | undefined {
    for (let n: Node | null = node; n && n !== this.root; n = n.parentNode) {
      const seen = this.byElement.get(n);
      if (seen) return seen;
    }
    return undefined;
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

  /** The page may show something else than the text in this part, whatever it is: it is drawn from the text. */
  spoil(id: string, whole = false): void {
    const seen = this.seen.get(id);
    if (!seen) return;
    seen.stale = true;
    // its own frame is broken: it is made anew
    if (whole) seen.sort = '';
  }

  /** Whether a node is a target or an own inline, or stands in one. */
  isThing(node: Node): boolean {
    for (let n: Node | null = node; n && n !== this.root; n = n.parentNode) if (this.things.has(n)) return true;
    return false;
  }

  /** Whether something in the page is of an application: what happens there is not for the editor. */
  isOwn(node: Node): boolean {
    const e = node.nodeType === 1 ? (node as Element) : node.parentElement;
    const own = e?.closest('[data-host],[data-inline],[data-kind][contenteditable=false]');
    return !!own && this.root.contains(own);
  }

  /** Own kinds draw themselves again: whether they can be changed is another thing now. */
  refresh(): void {
    for (const seen of this.seen.values()) {
      if (seen.drawing) this.own(seen, seen.part);
      for (const t of seen.things) this.guard(() => t.drawing?.update(this.drawnThing(seen, t.el, t.run)));
    }
  }

  /** Puts the focus into the own kind that is selected, or that a caret's line is. False if there is none that takes it. */
  enter(selection: TextSelection): boolean {
    const [a, b] = selection.kind === 'text' ? [selection.anchor, selection.head] : [];
    const seen = this.seen.get(a?.part ?? (selection.kind === 'part' ? selection.part : ''));
    let of: { readonly drawing?: Drawing | undefined } | undefined = seen;
    if (seen?.line && a && b && a.part === b.part && Math.abs(a.at - b.at) === 1) {
      // a sign within the line that is selected alone
      const at = Math.min(a.at, b.at);
      const run = runAt(seen.part.runs ?? [], at);
      const nth = (seen.part.runs ?? []).filter((r) => r.text === undefined).indexOf(run as Run);
      if (run?.inline !== undefined) of = seen.things[nth];
    }
    const drawing = of?.drawing;
    if (!drawing?.focus) return false;
    this.guard(() => drawing.focus?.());
    return this.root !== this.doc.activeElement && this.root.contains(this.doc.activeElement);
  }

  /** Draws every line anew that names something, because the names are others now. */
  renamed(): void {
    for (const seen of this.seen.values()) if (seen.things.length || seen.sort === 'image') seen.stale = true;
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
    const first = seen.stale;
    seen.part = p;
    if (p.style !== undefined) seen.el.setAttribute('data-style', p.style);
    else if (was.style !== undefined) seen.el.removeAttribute('data-style');
    if (seen.line) {
      if (this.composing === p.id) {
        seen.stale = true;
        return;
      }
      if (first || p.runs !== was.runs) this.drawRuns(seen, seen.line, p.runs ?? [], first);
      if (seen.sort !== 'p' && isOwn(p.kind)) this.own(seen, p);
    } else this.object(seen, p);
    seen.stale = false;
  }

  private make(p: Part, sort: string): Seen {
    this.count.parts++;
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
      el.contentEditable = 'false';
      if (isOwn(p.kind)) el.setAttribute('data-kind', p.kind);
    }
    line?.setAttribute('dir', 'auto');
    const seen: Seen = { part: p, sort, el, line, li: undefined, drawing: undefined, things: [], stale: true };
    this.seen.set(p.id, seen);
    this.byElement.set(el, seen);
    this.made.add(seen);
    return seen;
  }

  private forget(seen: Seen): void {
    this.drop(seen, ...seen.things);
    this.seen.delete(seen.part.id);
    this.byElement.delete(seen.el);
  }

  // --- lines

  private drawRuns(seen: Seen, line: HTMLElement, runs: readonly Run[], anew: boolean): void {
    if (looksRight(line, runs, this.things) && !(anew && seen.things.some((t) => this.isOld(t)))) return;
    this.count.lines++;
    const old = [...seen.things];
    seen.things = [];
    drawLine(line, runs, (run) => {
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

  private makeThing(seen: Seen, run: Run): ThingSeen {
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

  private drawnThing(seen: Seen, el: HTMLElement, run: Run): Drawn {
    return {
      data: run.data ?? {},
      alt: run.alt ?? '',
      part: seen.part.id,
      editing: this.o.editing() && !!seen.line,
      set: (data, alt) => {
        const { line } = seen;
        if (!line?.contains(el) || !el.parentNode) return;
        const at = offsetAt(
          line,
          this.things,
          el.parentNode,
          Array.prototype.indexOf.call(el.parentNode.childNodes, el),
        );
        this.o.write(seen.part.id, at, data, alt);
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
        this.o.write(p.id, undefined, data, alt);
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
    void this.o.image?.(id).then(
      ({ url, width, height }) => {
        if (shown.dataset['image'] !== id) return;
        // its room is there before the picture is, so the text below doesn't jump
        shown.style.aspectRatio = `${String(width)} / ${String(height)}`;
        shown.src = url;
      },
      (e: unknown) => {
        this.o.error(e);
      },
    );
  }

  private table(seen: Seen, p: Part): void {
    this.drop(...seen.things);
    seen.things = [];
    const { doc } = this;
    const table = doc.createElement('table');
    const body = table.createTBody();
    p.rows?.forEach((row, y) => {
      const tr = body.insertRow();
      row.cells.forEach((cell, x) => {
        const td = doc.createElement(p.head && y === 0 ? 'th' : 'td');
        td.setAttribute('data-cell', `${row.id}/${p.columns?.[x]?.id ?? ''}`);
        const line = (at: number): HTMLElement => this.cellLine(seen, cell.lines[at]);
        const list = (n: OutlineList): HTMLElement => {
          const el = this.list(n);
          el.append(
            ...n.items.map((item) => {
              const li = this.item(item, undefined);
              li.append(...(item.at < 0 ? [] : [line(item.at)]), ...item.under.map(node));
              return li;
            }),
          );
          return el;
        };
        const node = (n: OutlineNode): HTMLElement => (typeof n === 'number' ? line(n) : list(n));
        td.append(...outline(cell.lines).map(node));
        tr.append(td);
      });
    });
    seen.el.replaceChildren(table);
  }
  private cellLine(seen: Seen, l: Line | undefined): HTMLElement {
    const el = this.doc.createElement('p');
    el.dir = 'auto';
    if (l?.style !== undefined) el.setAttribute('data-style', l.style);
    drawLine(el, l?.runs ?? [], (run) => {
      const thing = this.makeThing(seen, run);
      if (run.target !== undefined) thing.el.textContent = nameOf(this.o.names(), run);
      seen.things.push(thing);
      return thing.el;
    });
    return el;
  }

  // --- where the parts stand

  private list(n: OutlineList): HTMLElement {
    const el = this.doc.createElement(n.list === 'number' ? 'ol' : 'ul');
    if (isOwn(n.list)) el.setAttribute('data-kind', n.list);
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
   * Nests the parts as the lists want it. Elements that are there are moved, not made anew, and only where they have to.
   * True if something didn't stand where it should.
   */
  arrange(): boolean {
    const { parts } = this;
    const stay = new Set(parts.map((p) => p.id));
    for (const [id, seen] of this.seen) if (!stay.has(id)) this.forget(seen);
    let changed = false;
    const used = new Set<Element>();
    const list = (n: OutlineList): HTMLElement => {
      const first = this.seen.get(parts[n.items[0]?.at ?? -1]?.id ?? '')?.li?.parentElement;
      let el = this.list(n);
      if (
        first?.nodeName === el.nodeName &&
        first.getAttribute('data-kind') === el.getAttribute('data-kind') &&
        !used.has(first)
      )
        el = first;
      used.add(el);
      const items = n.items.map((item) => {
        const seen = this.seen.get(parts[item.at]?.id ?? '');
        const li = this.item(item, seen?.li);
        if (seen) seen.li = li;
        if (fill(li, [...(item.at < 0 ? [] : place(item.at)), ...item.under.flatMap(place)])) changed = true;
        return li;
      });
      if (fill(el, items)) changed = true;
      return el;
    };
    const place = (n: OutlineNode): HTMLElement[] => {
      if (typeof n !== 'number') return [list(n)];
      const seen = this.seen.get(parts[n]?.id ?? '');
      if (!seen) return [];
      const beside = (at: number): HTMLElement[] =>
        this.ghosts.flatMap(({ el, point }) => (point.part === seen.part.id && !!point.at === !!at ? [el] : []));
      return [...beside(0), seen.el, ...beside(1)];
    };
    if (fill(this.root, outline(parts).flatMap(place))) changed = true;
    return changed;
  }

  // --- the selection

  /** Shows that a part is selected as a whole. */
  mark(id: string | undefined): void {
    const el = id === undefined ? undefined : this.element(id);
    if (el === this.selected) return;
    this.selected?.removeAttribute('data-selected');
    el?.setAttribute('data-selected', '');
    this.selected = el;
  }

  /**
   * Draws lines where there are none: above, below or between objects. They lie over the text, so nothing jumps. `quiet`:
   * without a caret.
   */
  haunt(points: readonly Point[], quiet = false): void {
    const old = [...this.ghosts];
    this.ghosts = points.flatMap((point) => {
      const beside = this.element(point.part);
      if (!beside) return [];
      const i = old.findIndex((g) => g.point.part === point.part && g.point.at === point.at);
      const [same] = i < 0 ? [] : old.splice(i, 1);
      const el = same?.el ?? this.doc.createElement('p');
      el.setAttribute('data-ghost', quiet ? 'quiet' : '');
      if (!same) {
        el.append(this.doc.createElement('br'));
        if (point.at) beside.after(el);
        else beside.before(el);
      }
      return [{ el, point }];
    });
    for (const { el } of old) el.remove();
  }

  private edge(node: Node | null, last: boolean): Seen | undefined {
    for (let n = node; n;) {
      const seen = this.byElement.get(n);
      if (seen) return seen;
      n = last ? n.lastChild : n.firstChild;
    }
    return undefined;
  }

  /** The point of a line that isn't one yet, if a node stands in it. */
  inGhost(node: Node): Point | undefined {
    return this.ghosts.find(({ el }) => el.contains(node))?.point;
  }

  /** The point of a place in the page. `side`: which end of a selection it is; beside an object that decides. */
  pointAt(node: Node, offset: number, side: 'start' | 'end' | 'caret'): Point | undefined {
    if (!this.root.contains(node)) return undefined;
    const ghost = this.inGhost(node);
    if (ghost) return ghost;
    const point = (seen: Seen, end: boolean): Point => ({
      part: seen.part.id,
      at: !end ? 0 : seen.line ? lengthOfRuns(seen.part.runs ?? []) : 1,
    });
    const seen = this.seenAt(node);
    if (seen?.line) {
      const { line } = seen;
      if (line.contains(node))
        return { part: seen.part.id, at: offsetAt(line, this.things, node, offset, side === 'end') };
      return point(seen, node === seen.el && offset > 1);
    }
    // a triple click above an object ends at the start of it, and doesn't take it along
    if (seen) return point(seen, node === seen.el ? offset > 0 : side !== 'start');
    let [n, b]: (ChildNode | null | undefined)[] = [node.childNodes[offset], node.childNodes[offset - 1]];
    while (n && this.inGhost(n)) n = n.nextSibling;
    while (b && this.inGhost(b)) b = b.previousSibling;
    const next = this.edge(n ?? null, false);
    const before = this.edge(b ?? null, true);
    const first = side === 'start' || (side === 'caret' && (!!next?.line || !before));
    if (first) return next ? point(next, false) : before && point(before, true);
    return before ? point(before, true) : next && point(next, false);
  }

  /** The place in the page of a point. */
  placeAt(point: Point): readonly [Node, number] | undefined {
    const ghost = this.ghosts.find((g) => g.point.part === point.part && g.point.at === point.at);
    if (ghost) return [ghost.el, 0];
    const seen = this.seen.get(point.part);
    if (!seen) return undefined;
    if (seen.line) return placeAt(seen.line, this.things, point.at);
    const up = seen.el.parentNode;
    return up ? [up, Array.prototype.indexOf.call(up.childNodes, seen.el) + (point.at ? 1 : 0)] : undefined;
  }

  /** Lets everything go. */
  destroy(): void {
    for (const seen of [...this.seen.values()]) this.forget(seen);
    this.root.replaceChildren();
  }
}

const sameShape = (a: Part, b: Part | undefined): boolean => a.id === b?.id && shapeOf(a) === shapeOf(b);
