import { htmlOf } from '../clipboard/html.js';
import { readOutside } from '../clipboard/in.js';
import { depthOf, drop, isGap, isWhole, type Spot } from '../clipboard/drag.js';
import { pasteSlice, pasteText, sliceOf, type Slice } from '../clipboard/slice.js';
import type { PasteRule } from '../extension.js';
import { newId } from '../form/ids.js';
import { clean } from '../form/letters.js';
import { readParts } from '../form/read.js';
import type { Names, Part, Run } from '../form/types.js';
import { levelOf } from '../form/lists.js';
import { plain } from '../form/words.js';
import { nothingLost, type Lost } from '../model/allowed.js';
import { changeOf, isLine, isTable, rangeOf, type Change, type State } from '../model/change.js';
import { goOn, makeRoom, takeOut } from '../model/commands.js';
import type { AskedKey, BoxOf, Opened } from '../model/args.js';
import { nameOfKey, type KeyCommand } from '../model/keys.js';
import {
  caret,
  cellAt,
  cornersOf,
  placeOf,
  indexOf,
  isCaret,
  lineAt,
  samePlace,
  samePoint,
  sameSelection,
  type CellPlace,
  type Place,
  type Point,
  type TextSelection,
} from '../model/point.js';
import { atom, lengthOfRuns, lookForText, nextPlace, runAt, sliceRuns, textOfRuns } from '../model/runs.js';
import { sameCell, within } from '../model/cells.js';
import { cellBeside } from '../model/table.js';
import type { Session } from '../model/session.js';
import type { DrawUpload } from '../pictures.js';
import type { Coming, Uploads } from '../pictures/uploads.js';
import { differ, helper, offsetAt, openPlace, readLine } from './line.js';
import { Boxes } from './boxes.js';
import { Layer, type Corner } from './layer.js';
import { View, type ViewOptions } from './view.js';

/** What the page asks the editor. */
export interface PageOptions extends Omit<ViewOptions, 'names' | 'editing' | 'write'> {
  readonly session: Session;
  /** The pictures on their way. */
  readonly uploads: Uploads;
  /** What draws them. */
  readonly drawUpload?: DrawUpload | undefined;
  /** The picture of an id from another scope. */
  readonly pictureOf?: ((id: string, scope: string) => Promise<Blob>) | undefined;
  readonly label: string;
  readonly lang?: string | undefined;
  /** Where the ids of pictures count. */
  readonly scope?: string | undefined;
  /** The command of a key. */
  key(name: string): KeyCommand | undefined;
  /** Runs a command. */
  run(name: string, arg?: unknown): boolean;
  /** Something changed and is drawn. */
  done(): void;
  /** What a paste left out. */
  lost(lost: Lost): void;
  /** Escape was pressed. True if it ended something. */
  escape(): boolean;
  /** A key for the list of an open question. True if it was used. */
  askedKey(key: AskedKey): boolean;
  /** Somebody asks by a key for something beside the text. True if there is an answer. */
  open(what: Opened): boolean;
  /** The text is drawn. */
  drawn(): void;
  /** What covers the window above and below. */
  readonly covered?: (() => { readonly above: number; readonly below: number }) | undefined;
  /** How an application reads elements of pasted HTML. */
  readonly paste: readonly PasteRule[];
  /** Somebody wants to go where a link or a target leads. */
  follow(run: Run): void;
}

const mime = 'application/x-tarol-richtext+json';

/** What an event of input is about to do, for the case that it can't be stopped. */
interface Intent {
  readonly command: KeyCommand | undefined;
  readonly selection: TextSelection;
}

const deletes: Readonly<Record<string, KeyCommand>> = {
  deleteContentBackward: ['delete', { unit: 'letter', back: true }],
  deleteContentForward: ['delete', { unit: 'letter' }],
  deleteContent: ['delete', { unit: 'letter', back: true }],
  deleteWordBackward: ['delete', { unit: 'word', back: true }],
  deleteWordForward: ['delete', { unit: 'word' }],
  deleteSoftLineBackward: ['delete', { unit: 'line', back: true }],
  deleteSoftLineForward: ['delete', { unit: 'line' }],
  deleteHardLineBackward: ['delete', { unit: 'line', back: true }],
  deleteHardLineForward: ['delete', { unit: 'line' }],
};
const askedKeys: ReadonlySet<string> = new Set<AskedKey>(['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape']);
const isAskedKey = (key: string): key is AskedKey => askedKeys.has(key);
/** What the menus of browsers and phones ask for. */
const others: Readonly<Record<string, KeyCommand>> = {
  insertParagraph: ['enter'],
  insertLineBreak: ['lineBreak'],
  formatBold: ['bold'],
  formatItalic: ['italic'],
  formatIndent: ['indent'],
  formatOutdent: ['outdent'],
  insertOrderedList: ['kind', { kind: 'number' }],
  insertUnorderedList: ['kind', { kind: 'bullet' }],
  historyUndo: ['undo'],
  historyRedo: ['redo'],
};
/**
 * An element that only another program can have made while somebody composes. Chromium makes some too, when it carries on the
 * look of deleted letters, but with an attribute that says which look.
 */
const another = 'font:not([color],[face],[size])';
const composes = new Set([
  'insertCompositionText',
  'deleteCompositionText',
  'insertFromComposition',
  'deleteByComposition',
]);

/**
 * The text in the page while somebody writes. Within one line the browser writes and the line is read back; everything that
 * changes more than that is stopped and done by a command. So typing, composing, autocorrection and dictation take one way.
 */
export class Page {
  /** The element that is written in. */
  readonly root: HTMLElement;
  /** What draws the text. */
  readonly view: View;
  private readonly layer: Layer;
  private readonly boxes: Boxes;
  /** Whether a finger selects: then cells have handles. */
  private touch: boolean;
  private readonly session: Session;
  private readonly doc: Document;
  private readonly watch: MutationObserver;
  private readonly stop = new AbortController();
  private intent: Intent | undefined;
  /** The letters that somebody took out last: when, and how they looked. */
  private gone: { readonly time: number; readonly like: ReturnType<typeof lookForText> } | undefined;
  /** Whether a keyboard is at a word. */
  composing = false;
  /** The sign that was composed last. */
  private last = '';
  private pointer = false;
  /** Somebody is still selecting, by mouse or by the handles of a phone: the selection of the page is let alone. */
  private loose: ReturnType<typeof setTimeout> | undefined;
  /** Where the caret stood before it went into an object, for the way out. */
  private goal: number | undefined;
  private readonly repairs = new Map<string, number[]>();
  private readonly given = new Map<string, Place>();
  private cut: string | undefined;
  /** What was copied here last: a phone's keyboard brings only its words back, as if they were typed. */
  private copied: { readonly words: string; readonly own: string } | undefined;
  private readonly mac: boolean;
  private readonly phone: boolean;

  constructor(
    host: HTMLElement,
    private readonly o: PageOptions,
  ) {
    const { session } = o;
    this.session = session;
    this.doc = host.ownerDocument;
    const { userAgent = '' } = this.doc.defaultView?.navigator ?? {};
    this.mac = /Mac|iP(hone|ad)/.test(userAgent);
    this.phone = userAgent.includes('Android');
    this.root = this.doc.createElement('div');
    const { root } = this;
    root.setAttribute('role', 'textbox');
    root.setAttribute('aria-multiline', 'true');
    root.setAttribute('aria-label', o.label);
    root.setAttribute('translate', 'no');
    root.setAttribute('data-richtext', newId());
    root.spellcheck = true;
    root.tabIndex = 0;
    if (o.lang !== undefined) root.lang = o.lang;
    this.view = new View(root, {
      draws: o.draws,
      kinds: o.kinds,
      image: (id) => o.image?.(id),
      look: (id) => o.uploads.look(id),
      names: (): Names => session.state.setting.names,
      editing: () => !session.readOnly,
      write: (place, at, data, alt) => void o.run('data', { ...place, at, data, alt }),
      error: (e) => {
        o.error(e);
      },
    });
    this.boxes = new Boxes(this.doc, o.drawUpload, (e) => {
      o.error(e);
    });
    this.watch = new MutationObserver((records) => {
      this.changed(records);
    });
    this.editable();
    host.append(root);
    this.layer = new Layer(root);
    this.layer.onMove(
      (corner, x, y) => {
        this.moveCorner(corner, x, y);
      },
      () => {
        this.corner = undefined;
      },
    );
    this.touch = this.doc.defaultView?.matchMedia('(pointer: coarse)').matches ?? false;
    this.watch.observe(root, { childList: true, characterData: true, subtree: true });
    this.listen();
    this.render();
  }

  private listen(): void {
    const { root, doc } = this;
    const { signal } = this.stop;
    const on = <K extends keyof HTMLElementEventMap>(name: K, what: (e: HTMLElementEventMap[K]) => void): void => {
      root.addEventListener(
        name,
        (e) => {
          // what happens in an own kind belongs to the application, but for a press, and what drops there if nobody takes it
          const ours = /^(focus|blur|mousedown|drag(enter|over|leave)|drop)$/.test(name) && !e.defaultPrevented;
          if (ours || !this.view.isOwn(e.target as Node)) what(e);
        },
        { signal },
      );
    };
    on('beforeinput', (e) => {
      this.beforeInput(e);
    });
    on('input', () => {
      // also when no letter is another one: a word taken up by the keyboard selects itself on the way, and nobody says when it ends
      this.selected();
      this.intent = undefined;
    });
    on('compositionstart', () => {
      this.compose();
    });
    on('compositionend', () => {
      this.composed();
    });
    on('keydown', (e) => {
      this.key(e);
    });
    root.addEventListener(
      'keydown',
      (e) => {
        this.keyInOwn(e);
      },
      { signal },
    );
    on('mousedown', (e) => {
      this.press(e);
    });
    on('click', (e) => {
      this.click(e);
    });
    on('mouseup', (e) => {
      this.released(e);
    });
    on('copy', (e) => {
      this.copy(e, false);
    });
    on('cut', (e) => {
      this.copy(e, true);
    });
    on('paste', (e) => {
      this.paste(e);
    });
    on('dragstart', (e) => {
      this.dragStart(e);
    });
    for (const name of ['dragenter', 'dragover'] as const)
      on(name, (e) => {
        this.dragOver(e);
      });
    on('dragleave', (e) => {
      if (!root.contains(e.relatedTarget as Node | null)) this.show(undefined);
    });
    on('drop', (e) => {
      this.drop(e);
    });
    const dropped = (): void => {
      this.dragged = false;
      this.show(undefined);
      this.letGo();
    };
    // nobody hears of the end if what was dragged was drawn anew meanwhile; but while something is dragged there is no mouse and no key
    for (const name of ['pointerdown', 'mousemove', 'keydown'] as const)
      doc.addEventListener(
        name,
        () => {
          if (this.dragged) dropped();
        },
        { signal, capture: true },
      );
    doc.addEventListener('dragend', dropped, { signal, capture: true });
    on('focus', () => {
      if (!this.pointer) this.write(true);
    });
    on('blur', () => {
      this.left();
    });
    doc.addEventListener(
      'selectionchange',
      () => {
        this.selected();
      },
      { signal },
    );
    doc.addEventListener(
      'pointerdown',
      (e) => {
        this.pointer = true;
        this.leaves = false;
        this.touch = e.pointerType !== 'mouse';
        // a press can come before the end of the last one was dealt with: only this one counts
        clearTimeout(this.release);
        this.grip = undefined;
      },
      { signal, capture: true },
    );
    const again = (): void => {
      this.handles();
    };
    root.addEventListener('scroll', again, { signal, capture: true });
    doc.defaultView?.addEventListener('resize', again, { signal });
    for (const name of ['pointerup', 'pointercancel'] as const)
      doc.addEventListener(
        name,
        () => {
          this.pointer = false;
          // only behind this does the browser put its caret where the button was let go
          if (this.grip)
            this.release = setTimeout(() => {
              this.letGo();
            }, 0);
        },
        { signal, capture: true },
      );
  }

  /** Whether somebody may write now. */
  editable(): void {
    const { readOnly, foreign } = this.session;
    const off = readOnly || foreign;
    this.root.contentEditable = off ? 'false' : 'true';
    if (off) this.root.setAttribute('aria-readonly', 'true');
    else this.root.removeAttribute('aria-readonly');
    this.view.refresh();
    this.watch.takeRecords();
  }

  /** Whether the text has the focus. */
  get focused(): boolean {
    return this.doc.activeElement === this.root;
  }

  /** Takes the focus back from something in the text. */
  back(): void {
    if (!this.focused && this.root.contains(this.doc.activeElement)) this.focus();
  }

  /** Takes the focus, with the selection there was. */
  focus(): void {
    this.root.focus({ preventScroll: true });
    this.write(true);
  }

  private part(id: string): Part | undefined {
    const { parts } = this.session.state;
    return parts[indexOf(parts, id)];
  }
  /** The text of a line, if somebody can write in it. */
  private runs(place: Place): readonly Run[] | undefined {
    const { parts, setting } = this.session.state;
    const part = this.part(place.part);
    if (place.row === undefined) return isLine(part, setting) ? part.runs : undefined;
    const line = isTable(part, setting) ? lineAt(parts, place) : undefined;
    return line && (line.runs ?? []);
  }
  /** The cell in which the selection has its head, if it is in a table. */
  private get cell(): (CellPlace & { readonly part: string }) | undefined {
    const { selection } = this.session.state;
    if (selection.kind === 'cells') return { part: selection.part, ...selection.head };
    if (selection.kind !== 'text') return undefined;
    const { part, row, column } = selection.head;
    return row === undefined || column === undefined ? undefined : { part, row, column };
  }

  // --- drawing

  /** Brings the page to where the text is, and the selection with it. */
  render(scroll = false): void {
    const { state } = this.session;
    this.view.draw(state.parts);
    this.uploads();
    if (!this.composing) {
      const { selection } = state;
      this.view.mark(selection, state.parts);
      this.handles();
      if (this.loose) {
        this.end();
        return;
      }
      // Chromium writes nothing beside an object that is selected as a range, or in the wrong line, and a phone's keyboard takes
      // the words of the object up: so the selection of the page ends in a hidden line beside it
      this.view.haunt(
        selection.kind === 'cells' ? this.ends() : this.ends().filter((p) => !this.runs(p)),
        selection.kind !== 'text',
      );
      this.write();
      if (scroll) this.reveal();
    }
    this.end();
  }
  /** Shows the pictures on their way. */
  uploads(): void {
    const { uploads } = this.o;
    const { all } = uploads;
    const replaced = new Set<string>();
    const boxes = this.boxes.show(all, (id) => {
      const spot = uploads.spot(id);
      if (!spot) return undefined;
      const { part, replace } = spot;
      // one that failed leaves the old one where it is, and says so below it
      if (replace && all.some((u) => u.id === id && u.state !== 'failed')) replaced.add(part);
      return spot;
    });
    this.view.replaced(replaced);
    this.view.stand(boxes);
    this.watch.takeRecords();
  }

  private end(): void {
    this.watch.takeRecords();
    this.o.done();
    this.o.drawn();
  }

  /** Puts the handles of selected cells at their corners. */
  private handles(): void {
    const { selection } = this.session.state;
    this.layer.corners(selection.kind === 'cells' && this.touch ? this.box('selection') : undefined);
  }
  /** The corner that stays while the other one is moved. */
  private corner: CellPlace | undefined;
  private moveCorner(corner: Corner, x: number, y: number): void {
    const { selection } = this.session.state;
    const table = selection.kind === 'text' ? undefined : this.part(selection.part);
    if (selection.kind !== 'cells' || !table) return;
    const { rows, columns } = cornersOf(table, selection);
    const [i, j] = corner === 'from' ? [rows[1] - 1, columns[1] - 1] : [rows[0], columns[0]];
    this.corner ??= { row: table.rows?.[i]?.id ?? '', column: table.columns?.[j]?.id ?? '' };
    const under = this.doc.elementsFromPoint(x, y).find((e) => this.root.contains(e));
    const cell = under && this.view.cellAt(under);
    if (cell?.part !== selection.part) return;
    this.session.select({ ...selection, anchor: this.corner, head: { row: cell.row, column: cell.column } });
    this.render(true);
  }

  /** Whether the page has its caret in the hidden line that stands for what is selected as a whole. */
  private isQuiet(node: Node): boolean {
    const ghost = this.view.inGhost(node);
    return !!ghost && this.ends().some((end) => samePoint(end, ghost));
  }

  /** The ends of the selection of the page: for what is selected as a whole the hidden line there, and one for a caret. */
  private ends(): readonly Point[] {
    const { selection } = this.session.state;
    if (selection.kind === 'part') return [{ part: selection.part, at: 1 }];
    if (selection.kind === 'cells') return [{ part: selection.part, ...selection.head, line: 0, at: 0 }];
    const { anchor, head } = selection;
    return isCaret(selection) ? [head] : [anchor, head];
  }

  /** Writes the selection into the page, if it isn't there. */
  private write(always = false): void {
    if (!this.focused || this.composing) return;
    const now = this.doc.getSelection();
    const [anchor, head = anchor] = this.ends();
    if (!now || !anchor || !head) return;
    if (
      !always &&
      this.isThere(now.anchorNode, now.anchorOffset, anchor) &&
      this.isThere(now.focusNode, now.focusOffset, head)
    )
      return;
    const a = this.view.placeAt(anchor);
    const b = this.view.placeAt(head);
    if (a && b) now.setBaseAndExtent(...a, ...b);
  }
  private isThere(node: Node | null, offset: number, point: Point): boolean {
    // within a target nobody can write
    if (!node || this.view.isThing(node)) return false;
    const line = this.view.line(point);
    // the hidden line of a selected cell has the same place as the first letter in it, and only one of them is meant
    if (line?.contains(node) && this.session.state.selection.kind === 'text')
      return offsetAt(line, this.view.things, node, offset) === point.at;
    const place = this.view.placeAt(point);
    return place?.[0] === node && place[1] === offset;
  }

  /** Scrolls as little as it takes to see the caret, also above the keyboard of a phone. */
  reveal(): void {
    if (!this.focused) return;
    const { selection } = this.session.state;
    const cells = selection.kind === 'cells' ? this.cell && this.view.cell(this.cell) : undefined;
    const box = cells?.getBoundingClientRect() ?? this.caretBox();
    const view = this.doc.defaultView;
    if (!box || !view) return;
    let { top, bottom } = box;
    let { above: high = 0, below: low = 0 } = this.o.covered?.() ?? {};
    for (
      let e: HTMLElement | null = this.root;
      e && e !== this.doc.documentElement && e !== this.doc.body;
      e = e.parentElement
    ) {
      if (e.scrollHeight <= e.clientHeight || !/auto|scroll/.test(view.getComputedStyle(e).overflowY)) continue;
      const r = e.getBoundingClientRect();
      const [padOver, padUnder] = this.padding(e, e.clientHeight);
      // what covers the text sticks to the edge of the first box that scrolls: a dialog, or else the window
      const [over, under] = [Math.max(padOver, high), Math.max(padUnder, low)];
      high = low = 0;
      const by =
        top < r.top + over ? top - r.top - over : Math.max(0, bottom - r.top - Math.max(over, e.clientHeight - under));
      e.scrollTop += by;
      top -= by;
      bottom -= by;
    }
    const { offsetTop: above = 0, height = view.innerHeight } = view.visualViewport ?? {};
    const [padOver, padUnder] = this.padding(this.doc.documentElement, height);
    const [over, under] = [Math.max(padOver, high), Math.max(padUnder, low)];
    if (top < above + over) view.scrollBy(0, top - above - over);
    else if (bottom > above + height - under) view.scrollBy(0, bottom - above - height + under);
    const frame = this.cell && this.view.element(this.cell.part);
    const cell = this.cell && this.view.cell(this.cell)?.getBoundingClientRect();
    if (!frame || !cell || frame.scrollWidth <= frame.clientWidth) return;
    // a wide table scrolls in its frame: all of the cell if there is room for it, else the caret
    const { left, right } = frame.getBoundingClientRect();
    const [a, b] = cell.width <= frame.clientWidth ? [cell.left, cell.right] : [box.left, box.right];
    if (a < left) frame.scrollLeft += a - left;
    else if (b > right) frame.scrollLeft += b - right;
  }

  /** What a page keeps free above and below when it scrolls to something, for a toolbar that sticks there. */
  private padding(e: Element, height: number): readonly [above: number, below: number] {
    const { scrollPaddingTop = '', scrollPaddingBottom = '' } = this.doc.defaultView?.getComputedStyle(e) ?? {};
    const of = (value: string): number => (Number.parseFloat(value) || 0) * (value.endsWith('%') ? height / 100 : 1);
    return [of(scrollPaddingTop), of(scrollPaddingBottom)];
  }

  /** Where something is in the window. */
  box(of: BoxOf | undefined): DOMRect | undefined {
    if (of === undefined || of === 'asked') return undefined;
    if (of === 'caret') return this.caretBox();
    if (of === 'selection') {
      const { selection } = this.session.state;
      const now = this.doc.getSelection();
      if (selection.kind === 'part') return this.view.element(selection.part)?.getBoundingClientRect();
      if (selection.kind === 'cells') {
        const { part, anchor, head: to } = selection;
        return around([anchor, to].map((c) => this.view.cell({ part, ...c })?.getBoundingClientRect()));
      }
      return now?.rangeCount && !now.isCollapsed ? now.getRangeAt(0).getBoundingClientRect() : this.caretBox();
    }
    if (!('at' in of)) {
      const { part, row, column } = of;
      if (row !== undefined) return this.view.cell(of)?.getBoundingClientRect();
      if (column === undefined) return this.view.element(part)?.getBoundingClientRect();
      const { rows = [] } = this.part(part) ?? {};
      const ends = [rows[0], rows.at(-1)].map((r) => r && this.view.cell({ part, row: r.id, column }));
      return around(ends.map((e) => e?.getBoundingClientRect()));
    }
    const place = this.view.placeAt(of);
    if (!place) return undefined;
    const range = this.doc.createRange();
    range.setStart(...place);
    return Array.from(range.getClientRects()).at(-1);
  }

  /** Where the caret is on the screen. */
  private caretBox(): DOMRect | undefined {
    const now = this.doc.getSelection();
    if (!now?.focusNode) return undefined;
    const range = this.doc.createRange();
    range.setStart(now.focusNode, now.focusOffset);
    const box = Array.from(range.getClientRects()).at(-1);
    if (box?.height) return box;
    const near = now.focusNode.childNodes[now.focusOffset] ?? now.focusNode;
    return (
      near instanceof (this.doc.defaultView ?? globalThis).Element ? near : near.parentElement
    )?.getBoundingClientRect();
  }

  // --- the selection

  /** Takes over what is selected in the page. `composing`: a keyboard did it, or is about to. */
  read(composing = this.composing): void {
    // while something is pressed or dragged, what is selected is known
    if (this.grip || this.dragged) return;
    const now = this.doc.getSelection();
    const { anchorNode, focusNode } = now ?? {};
    // while the focus is in a toolbar, or in a box of an own kind, the browser moves its selection as the page changes
    if (!now || !anchorNode || !focusNode || !this.focused) return;
    if (!this.root.contains(anchorNode) || !this.root.contains(focusNode) || this.view.isOwn(focusNode)) return;
    if (this.session.state.selection.kind !== 'text' && now.isCollapsed && this.isQuiet(anchorNode)) return;
    let sides: readonly ['start' | 'end' | 'caret', 'start' | 'end' | 'caret'] = ['caret', 'caret'];
    if (!now.isCollapsed) {
      const range = now.getRangeAt(0);
      sides =
        range.startContainer === anchorNode && range.startOffset === now.anchorOffset
          ? ['start', 'end']
          : ['end', 'start'];
    }
    const anchor = this.view.pointAt(anchorNode, now.anchorOffset, sides[0]);
    const head = this.view.pointAt(focusNode, now.focusOffset, sides[1]);
    if (!anchor || !head) return;
    const was = this.session.state.selection;
    const selection: TextSelection = { kind: 'text', anchor, head };
    if (sameSelection(selection, was) || sameSelection(changeOf(this.session.state).select(selection).selection, was))
      return;
    const { next, parts } = this.session.state;
    this.session.select(selection);
    if (!next || !composing || !samePlace(anchor, head)) return;
    // it takes up the word that the caret stands at, to go on with it: the look that was chosen for the next letter still counts
    const [a, b] = [rangeOf(parts, was), rangeOf(parts, selection)];
    if (samePlace(a.from, b.from) && samePlace(a.to, b.to) && b.from.at <= a.to.at && b.to.at >= a.from.at)
      this.session.state = { ...this.session.state, next };
  }

  /** Ends a composition whose line the caret has left: Chromium goes on with it, and says nothing. */
  private leave(): void {
    const { selection } = this.session.state;
    const { composing } = this.view;
    if (this.composing && !(selection.kind === 'text' && composing && samePlace(selection.head, composing)))
      this.finish();
  }

  private selected(): void {
    if (!this.focused) return;
    this.flush();
    const was = this.session.state;
    this.read();
    if (this.session.state === was) return;
    this.leave();
    // the keyboard moves the caret within what it composes: that is known, and nothing is drawn
    if (this.composing) this.o.done();
    else {
      this.tighten();
      // the handles of a phone tell nobody when they are let go
      if ((this.pointer || this.phone) && !this.doc.getSelection()?.isCollapsed)
        this.loose = setTimeout(() => {
          this.settle();
        }, 300);
      this.render();
    }
  }
  private tighten(): void {
    clearTimeout(this.loose);
    this.loose = undefined;
  }
  /** Nobody selects any more: the selection of the page is put where it belongs. */
  private settle(): void {
    if (this.loose === undefined) return;
    this.tighten();
    if (this.pointer)
      this.loose = setTimeout(() => {
        this.settle();
      }, 300);
    else this.render();
  }

  // --- what somebody types

  /** Reads what the browser wrote and nobody heard of yet. */
  flush(): void {
    const records = this.watch.takeRecords();
    if (records.length) this.changed(records);
  }

  /** The end of a composition, before something else happens in the text. */
  finish(): void {
    this.tighten();
    if (!this.composing) return;
    // Chromium ends a composition when the focus goes; what is composed stays
    this.root.blur();
    this.root.focus({ preventScroll: true });
    this.composed();
  }

  private run([name, arg]: KeyCommand): boolean {
    this.tighten();
    const did = this.o.run(name, arg);
    // a phone's keyboard looks at the text again only when the selection is set, so it knows that a new line began
    if (did && this.phone) this.write(true);
    return did;
  }

  private beforeInput(e: InputEvent): void {
    const { inputType: type } = e;
    if (this.session.readOnly) {
      e.preventDefault();
      return;
    }
    this.flush();
    if (composes.has(type)) return;
    this.read();
    this.leave();
    // where the browser would write is the name itself then
    const [range] = type.startsWith('insert') && this.behind() ? [] : e.getTargetRanges();
    const from = range && this.view.pointAt(range.startContainer, range.startOffset, 'start');
    const to = range && this.view.pointAt(range.endContainer, range.endOffset, 'end');
    const text =
      type === 'insertText' || type === 'insertReplacementText'
        ? (e.data ?? e.dataTransfer?.getData('text/plain') ?? '')
        : undefined;
    if (text !== undefined && e.cancelable && (/[\r\n]/.test(text) || (/\S\s+\S/.test(text) && this.isCopied(text)))) {
      // a phone's keyboard brings what is on its own clipboard as typed text
      e.preventDefault();
      this.pasteWords(text);
      return;
    }
    const typed: KeyCommand | undefined = text === undefined ? undefined : ['insertText', { text }];
    const command = typed ?? deletes[type] ?? others[type];
    if (typed && from && to && !this.composing) {
      // autocorrection and spelling name the word they put another one in for
      const selection: TextSelection = { kind: 'text', anchor: from, head: to };
      const { state } = this.session;
      if (
        samePlace(from, to) &&
        this.runs(from) &&
        !sameSelection(selection, state.selection) &&
        !(isCaret(selection) && !isCaret(state.selection))
      )
        this.session.select(selection);
    }
    this.intent = { command, selection: this.session.state.selection };
    if (deletes[type] && from && to && samePlace(from, to)) {
      const runs = this.runs(from) ?? [];
      const link = runAt(runs, from.at)?.link;
      const linked = link !== undefined && runAt(runs, to.at - 1)?.link === link;
      this.gone = { time: e.timeStamp, like: { ...lookForText(runs, from.at, to.at), ...(linked ? { link } : {}) } };
    }
    if (!e.cancelable) return;
    if (typed && this.gone && this.session.history.canUndo && e.timeStamp - this.gone.time < 50) {
      // without another key between them: a keyboard without compositions puts a word right
      e.preventDefault();
      this.run(['insertText', { text, like: this.gone.like }]);
      this.afterTyped(text ?? '');
      return;
    }
    if (text !== undefined && range && this.mayType(range, text)) return;
    const unit = (deletes[type]?.[1] as { unit?: string } | undefined)?.unit;
    if (unit === 'letter' && range && this.phone && this.mayDelete(range)) return;
    e.preventDefault();
    this.intent = undefined;
    // a phone's keyboard has no key for it
    if (!command || (type === 'insertParagraph' && this.o.askedKey('Enter'))) return;
    if (
      (unit === 'word' || unit === 'line') &&
      isCaret(this.session.state.selection) &&
      from &&
      to &&
      samePlace(from, to) &&
      from.at < to.at
    ) {
      // where a word or a line on the screen ends, the browser knows best
      this.finish();
      this.session.commit(takeOut(this.session.state, { kind: 'text', anchor: from, head: to }));
      this.render(true);
      return;
    }
    this.run(command);
    this.afterTyped(type === 'insertParagraph' || type === 'insertLineBreak' ? '\n' : (text ?? ''));
  }

  /**
   * Who clicked a name or an own inline and goes on writing doesn't want to lose it: the caret goes behind it. Only what takes
   * something out takes it out. Who selected it by the keys or by dragging over it writes in its place, as over words.
   */
  private behind(): boolean {
    const { clicked } = this;
    this.clicked = undefined;
    const { selection } = this.session.state;
    if (!clicked || selection.kind !== 'text' || !sameSelection(selection, clicked)) return false;
    this.session.select(caret(selection.head));
    this.render();
    return true;
  }

  /** The name or the own inline that was clicked last. */
  private clicked: TextSelection | undefined;

  private afterTyped(text: string): void {
    if (text && this.session.afterTyped(text)) this.render(true);
  }

  /** Whether the browser may write letters itself: into one text node, which looks like they should. */
  private mayType(
    { startContainer: node, startOffset: a, endContainer, endOffset: b }: StaticRange,
    text: string,
  ): boolean {
    if (node !== endContainer || node.nodeType !== 3 || clean(text, false) !== text || !text) return false;
    const { data } = node as Text;
    const { state } = this.session;
    const at = this.view.partAt(node);
    const line = at?.line && this.view.line(at.line);
    const runs = at?.line && this.runs(at.line);
    const { selection } = state;
    // with an object selected Chromium would write into the line above it
    if (!at?.line || selection.kind !== 'text') return false;
    if (!samePlace(selection.head, at.line) || !samePlace(selection.anchor, at.line)) return false;
    if (!line || !runs || data.includes(helper) || b - a >= data.length || state.next) return false;
    const start = offsetAt(line, this.view.things, node, 0);
    const look = lookForText(runs, start + a, start + b);
    const there = runAt(runs, start);
    return !!there && (['bold', 'italic', 'style', 'link'] as const).every((name) => there[name] === look[name]);
  }
  /** Whether a phone may take out a letter itself: then its keyboard knows without asking what the word is now. */
  private mayDelete({ startContainer: node, startOffset: a, endContainer, endOffset: b }: StaticRange): boolean {
    return (
      node === endContainer &&
      node.nodeType === 3 &&
      a < b &&
      b - a < (node as Text).data.length &&
      this.session.state.selection.kind === 'text' &&
      !(node as Text).data.includes(helper)
    );
  }

  /** Something in the page is another thing now, and it wasn't drawn by us. */
  private changed(records: readonly MutationRecord[]): void {
    const { view, session } = this;
    const lines = new Map<string, Place>();
    let frame = false;
    let broken = false;
    for (const { target } of records) {
      if (view.isOwn(target)) continue;
      const at = view.partAt(target);
      if (!at) frame = true;
      else if (at.line) lines.set(nameOf(at.line), at.line);
      else {
        // a table has lines in it: what else is another one there is no line that somebody wrote
        view.spoil({ part: at.id }, true);
        if (this.part(at.id)?.rows) broken = true;
        else lines.set(at.id, { part: at.id });
      }
    }
    const { intent } = this;
    if (view.composing !== undefined && view.line(view.composing)?.querySelector(another)) {
      // a translation in the middle of a word: what stands there isn't what somebody wrote. The word ends as it was
      this.composing = false;
      view.composing = undefined;
      session.history.close();
      for (const place of lines.values()) view.spoil(place);
      view.arrange();
      this.render();
      this.root.blur();
      this.root.focus({ preventScroll: true });
      return;
    }
    if ((frame && view.arrange()) || broken) {
      // more than one line is another one: nothing of it is read. The text is drawn again, and what was wanted is done
      for (const place of lines.values()) view.spoil(place);
      this.intent = undefined;
      this.render();
      if (intent?.command && !session.readOnly) {
        session.select(intent.selection);
        this.run(intent.command);
      }
      return;
    }
    const typed = intent?.selection.kind === 'text' ? intent.selection.head : undefined;
    const wanted = this.composing ? view.composing : typed;
    for (const place of lines.values()) {
      const mine =
        wanted === undefined ? this.focused && lines.size === 1 && !this.isForeign(place) : samePlace(place, wanted);
      if (mine && !session.readOnly && view.line(place)) this.readBack(place);
      else this.repair(place);
    }
    this.render();
  }

  /** Whether elements of another program stand in a line: a translation, a mark of a spelling checker. */
  private isForeign(place: Place): boolean {
    return !!this.view
      .line(place)
      ?.querySelector(
        ':not(a,strong,em,br,span[data-style],span[data-link],[data-target],[data-inline],[data-inline] *)',
      );
  }

  /** Nobody wrote this: the line is drawn again. Not for ever, or two programs would fight. */
  private repair(place: Place): void {
    const id = nameOf(place);
    if (this.given.has(id)) return;
    const now = performance.now();
    const times = (this.repairs.get(id) ?? []).filter((t) => now - t < 1000);
    this.repairs.set(id, [...times, now]);
    if (times.length >= 3) {
      this.given.set(id, place);
      this.o.error(new Error(`Another program keeps changing the text of "${id}"`));
    } else this.view.spoil(place);
  }

  /** Takes over what the browser wrote into a line. */
  private readBack(place: Place): void {
    const { session, view } = this;
    const { state } = session;
    const line = view.line(place);
    const runs = this.runs(place);
    if (!line || !runs) return;
    const now = readLine(line, view.things);
    const selection = this.doc.getSelection();
    const focus = selection?.focusNode;
    const at = focus && line.contains(focus) ? offsetAt(line, view.things, focus, selection.focusOffset) : undefined;
    const d = differ(textOfRuns(runs), now.text, at);
    view.spoil(place);
    if (!d) return;
    // who types doesn't drag a handle any more, so the caret is put where it belongs again
    this.tighten();
    const { style, link, bold, italic } = lookForText(runs, d.from, d.to, d.insert ? state.next : undefined);
    const look = {
      ...(bold ? { bold } : {}),
      ...(italic ? { italic } : {}),
      ...(style === undefined ? {} : { style }),
      ...(link === undefined ? {} : { link }),
    };
    let nth = now.text.slice(0, d.from).split(atom).length - 1;
    const insert = d.insert.split(new RegExp(`(${atom})`)).flatMap((piece): Run[] => {
      if (piece === '') return [];
      const thing = piece === atom ? now.things[nth++] : { text: piece, ...look };
      return thing ? [thing] : [];
    });
    const wrote = (inside: State): Change => {
      const change = changeOf(inside);
      const { part: id } = inside.selection.kind === 'text' && place.row !== undefined ? inside.selection.head : place;
      change.text({ part: id }, d.from, d.to, insert);
      change.origin = this.composing ? 'compose' : d.insert ? 'type' : 'delete';
      change.caret(id, at ?? d.from + d.insert.length);
      if (d.insert) change.next = undefined;
      else goOn(change, { kind: 'text', anchor: { part: id, at: d.from }, head: { part: id, at: d.to } });
      return change;
    };
    const change = within(state, wrote, { selection: caret({ ...place, at: 0 }) });
    if (!change) return;
    session.commit(change);
    const last = d.insert.at(-1) ?? '';
    if (this.composing) this.last = last;
    else this.afterTyped(last);
  }

  // --- composing

  private compose(): void {
    this.letGo();
    this.flush();
    this.read(true);
    // who writes doesn't drag a handle any more: what goes now has to go from the selection of the page too, or the browser
    // would compose over all that it still holds
    this.tighten();
    const { session } = this;
    if (session.readOnly) return;
    this.behind();
    const { state } = session;
    const { selection: over } = state;
    this.session.history.close();
    const runs = over.kind === 'text' && samePlace(over.anchor, over.head) ? this.runs(over.head) : undefined;
    const { from, to } = rangeOf(state.parts, over);
    if (!runs || sliceRuns(runs, from.at, to.at).some((r) => r.text === undefined)) {
      // Chromium would make one element of two, or write into the name of a target: they are gone before it begins
      session.commit(makeRoom(state));
      this.render();
    }
    const { selection } = session.state;
    this.composing = true;
    this.last = '';
    if (selection.kind !== 'text') return;
    const { at } = selection.head;
    this.view.composing = placeOf(selection.head);
    const { next } = session.state;
    const line = this.view.line(selection.head);
    if (!next || !line || !isCaret(selection)) return;
    // the look that was chosen for what comes next: the letters are seen in it from the first one on
    const place = openPlace(line, this.view.things, at, next);
    if (place) this.doc.getSelection()?.setBaseAndExtent(place, 0, place, place.data.length);
    this.watch.takeRecords();
  }

  private composed(): void {
    if (!this.composing) return;
    this.flush();
    this.composing = false;
    const { composing } = this.view;
    this.view.composing = undefined;
    if (composing !== undefined) this.view.spoil(composing);
    this.session.history.close();
    this.read();
    this.render();
    this.afterTyped(this.last);
    this.last = '';
    this.o.uploads.wake();
  }

  // --- keys

  private key(e: KeyboardEvent): void {
    // a key can be quicker than the end of a press
    this.letGo();
    // what a phone types has no key, and the Enter that ends a composition isn't ours
    if (e.isComposing || e.key === 'Process' || e.key === 'Unidentified') return;
    this.gone = undefined;
    this.flush();
    this.read();
    this.leave();
    if (isAskedKey(e.key) && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && this.o.askedKey(e.key)) {
      e.preventDefault();
      return;
    }
    const { selection } = this.session.state;
    if (e.key === 'Escape') {
      const to =
        selection.kind === 'part' ? { part: selection.part, at: 1 } : this.cell && { ...this.cell, line: 0, at: 0 };
      if (this.o.escape()) e.preventDefault();
      else if (selection.kind !== 'text' && to) {
        e.preventDefault();
        this.session.select(caret(to));
        this.render(true);
      } else if (this.keepsTab && !this.leaves) {
        // the next Tab leaves the text; a dialog around it closes only with the next Escape
        e.preventDefault();
        this.leaves = true;
      }
      return;
    }
    const leaves = this.leaves && e.key === 'Tab';
    if (!/^(Shift|Control|Alt|Meta)$/.test(e.key)) this.leaves = false;
    if (/^(Arrow|Home|End|Page)/.test(e.key)) this.clicked = undefined;
    if (leaves) return;
    if (e.key === 'F2') {
      const kind = selection.kind === 'part' ? this.part(selection.part)?.kind : undefined;
      const open = kind === 'image' ? 'picture' : this.cell || kind === 'table' ? 'table' : undefined;
      // what stands in a cell and can be written in comes before the table
      if ((kind !== 'image' && this.view.enter(selection)) || (open && this.o.open(open)) || this.enterBox())
        e.preventDefault();
      return;
    }
    const over =
      selection.kind === 'cells' && (e.key.startsWith('Arrow') || (e.shiftKey && /^(Home|End)$/.test(e.key)));
    if (over || (e.key.startsWith('Arrow') && !e.ctrlKey && !e.metaKey && !e.altKey)) {
      if (!e.altKey && (over ? this.arrowInCells(e.key, e.shiftKey) : this.arrow(e.key, e.shiftKey))) {
        e.preventDefault();
        this.render(true);
      }
      if (!e.altKey) return;
    }
    const name = nameOfKey(e, this.mac);
    const opens = name === 'Mod+k' ? 'link' : name === 'Alt+F10' ? 'toolbar' : undefined;
    if (opens && this.o.open(opens)) {
      e.preventDefault();
      return;
    }
    if (this.far(name)) {
      e.preventDefault();
      this.render(true);
      return;
    }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      // Chromium does nothing with an object, and says nothing either
      if (selection.kind === 'text' && this.runs(selection.head)) return;
      e.preventDefault();
      this.run(['delete', { unit: 'letter', back: e.key === 'Backspace' }]);
      return;
    }
    const command = this.o.key(name);
    if (!command) return;
    if (this.o.run(...command) || !name.endsWith('Tab') || this.keepsTab) e.preventDefault();
  }

  /** Whether the next Tab leaves the text, wherever the caret is. */
  private leaves = false;
  /**
   * Whether Tab means something where the caret is: in a list and in a table. There it never leaves the text, also when nothing can
   * go deeper, or who writes would land on a button. Escape before it lets one out.
   */
  private get keepsTab(): boolean {
    const { selection } = this.session.state;
    const { part } = selection.kind === 'text' ? selection.head : selection;
    return !!this.cell || levelOf(this.part(part) ?? { kind: '' }) > 0;
  }

  /** Puts the focus on the picture on its way that stands beside the caret, so that it can be given up by the keys. */
  private enterBox(): boolean {
    const { selection } = this.session.state;
    const { part } = selection.kind === 'text' ? selection.head : selection;
    const { uploads } = this.o;
    const beside = uploads.all.find(({ id }) => uploads.spot(id)?.part === part);
    return !!beside && this.boxes.enter(beside.id);
  }

  /** A key while the focus is on a box of an own kind: only what was done there can be taken back, unless it is a field to write in. */
  private keyInOwn(e: KeyboardEvent): void {
    const target = e.target as HTMLElement;
    if (target === this.root || !this.view.isOwn(target)) return;
    if (e.key === 'Escape' && !e.defaultPrevented) {
      e.preventDefault();
      this.focus();
      return;
    }
    if (target.matches('input:not([type=checkbox],[type=radio],[type=button]),textarea,[contenteditable=true]')) return;
    const command = this.o.key(nameOfKey(e, this.mac));
    if (command?.[0] !== 'undo' && command?.[0] !== 'redo') return;
    e.preventDefault();
    this.o.run(...command);
    if (target.isConnected) target.focus({ preventScroll: true });
  }

  /** Moves the head of the selection, or all of it. */
  private go(head: Point, extend: boolean): true {
    const { selection } = this.session.state;
    const { kind } = selection;
    // of a picture that is selected the far side stays
    const { part } = selection.kind === 'text' ? selection.anchor : selection;
    const { parts } = this.session.state;
    const far = { part, at: indexOf(parts, head.part) > indexOf(parts, part) ? 0 : 1 };
    const anchor = !extend || kind === 'cells' ? head : kind === 'text' ? selection.anchor : far;
    this.session.select({ kind: 'text', anchor, head });
    return true;
  }

  /** To the start or the end of a text that begins or ends with an object: the browser has no place there, and stays. */
  private far(name: string): boolean {
    const [, extend, key = ''] = /^Mod\+(Shift\+)?(Home|End|ArrowUp|ArrowDown)$/.exec(name) ?? [];
    if (!key || (key.startsWith('Arrow') && !this.mac)) return false;
    const { parts, setting } = this.session.state;
    const end = key === 'End' || key === 'ArrowDown';
    const part = parts.at(end ? -1 : 0);
    return !!part && !isLine(part, setting) && this.go({ part: part.id, at: end ? 1 : 0 }, !!extend);
  }

  /** An arrow beside something that isn't text. The browser would stop twice there, or not at all. */
  private arrow(key: string, extend: boolean): boolean {
    const { state } = this.session;
    const { parts, selection, setting } = state;
    const upright = key === 'ArrowUp' || key === 'ArrowDown';
    const go = (head: Point): true => this.go(head, extend);
    const to = (i: number, forward: boolean): true => this.into(parts[i], forward, upright, extend);
    if (selection.kind === 'cells') return false;
    if (selection.kind === 'part') {
      const i = indexOf(parts, selection.part);
      const forward = upright
        ? key === 'ArrowDown'
        : (key === 'ArrowRight') !== this.isRtl(this.view.element(selection.part));
      const next = i + (forward ? 1 : -1);
      if (!extend && !isLine(parts[next], setting)) return go({ part: selection.part, at: forward ? 1 : 0 });
      return to(next, forward);
    }
    const { head } = selection;
    const i = indexOf(parts, head.part);
    const line = this.view.line(head);
    const runs = this.runs(head);
    const forward = upright ? key === 'ArrowDown' : (key === 'ArrowRight') !== this.isRtl(line);
    const next = i + (forward ? 1 : -1);
    if (!runs || !line) {
      // above, below or between objects
      const inside = forward ? head.at === 0 : head.at === 1;
      this.goal = undefined;
      return to(inside ? i : next, forward);
    }
    // what comes next in the same cell, or in the text
    const lines = head.row === undefined ? undefined : cellAt(parts, head);
    const n = (head.line ?? 0) + (forward ? 1 : -1);
    const near = lines ? lines[n]?.runs : isLine(parts[next], setting) ? parts[next].runs : undefined;
    const place = lines ? { ...placeOf(head), line: n } : { part: parts[next]?.id ?? '' };
    const text = textOfRuns(runs);
    if (upright) {
      if (near || (!lines && !parts[next]) || !this.isOutside(line, forward)) return false;
      this.goal = this.caretBox()?.left;
    } else {
      if (!extend && !isCaret(selection)) return false;
      const at = nextPlace(text, head.at, 'letter', !forward);
      if (at !== head.at) return beside(text, head.at) && go({ ...head, at });
      if (near) return beside(text, head.at) && go({ ...place, at: forward ? 0 : lengthOfRuns(near) });
      if (!lines && !parts[next]) return beside(text, head.at);
    }
    return lines ? this.outOfCell(forward, upright, extend) : to(next, forward);
  }

  /** From the end of a cell into the next one, or out of the table. */
  private outOfCell(forward: boolean, upright: boolean, extend: boolean): true {
    const { cell } = this;
    const table = this.part(cell?.part ?? '');
    if (!cell || !table) return true;
    const by = forward ? 1 : -1;
    if (extend) return this.stretch(cell, cell, upright ? 0 : by, upright ? by : 0);
    const row = table.rows?.[(table.rows.findIndex((r) => r.id === cell.row) || 0) + by]?.id;
    const next = upright ? row && { row, column: cell.column } : cellBeside(table, cell, by);
    if (next) return this.go(this.inCell({ part: cell.part, ...next }, forward, upright), false);
    const { parts } = this.session.state;
    const i = indexOf(parts, cell.part);
    // at the end of the text there is still a place behind the table
    if (!parts[i + by]) return this.go({ part: cell.part, at: forward ? 1 : 0 }, false);
    return this.into(parts[i + by], forward, upright, false);
  }

  /** An arrow over selected cells: with Shift one more or one less, else back to writing. */
  private arrowInCells(key: string, extend: boolean): boolean {
    const { selection } = this.session.state;
    if (selection.kind !== 'cells' || !this.cell) return false;
    const { part, anchor, head } = selection;
    const far = this.part(part)?.columns?.length ?? 0;
    const steps: Readonly<Record<string, readonly [number, number]>> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      Home: [-far, 0],
      End: [far, 0],
    };
    const [x, y] = steps[key] ?? [0, 0];
    const rtl = this.isRtl(this.view.element(part));
    if (extend) return this.stretch({ part, ...anchor }, head, key.startsWith('Arrow') && rtl ? -x : x, y);
    return this.go(this.inCell(this.cell, x + y > 0 !== (rtl && y === 0), false), false);
  }

  /** Selects cells from one to the neighbour of another one, as far as the table goes. */
  private stretch(from: CellPlace & { readonly part: string }, to: CellPlace, x: number, y: number): true {
    const { rows = [], columns = [] } = this.part(from.part) ?? {};
    const by = (list: readonly { readonly id: string }[], id: string, n: number): string =>
      list[Math.max(0, Math.min(list.length - 1, list.findIndex((item) => item.id === id) + n))]?.id ?? id;
    const { part, row, column } = from;
    const head = { row: by(rows, to.row, y), column: by(columns, to.column, x) };
    this.session.select({ kind: 'cells', part, anchor: { row, column }, head });
    return true;
  }

  /** The place in a cell where somebody comes in who goes on in a direction. */
  private inCell(cell: CellPlace & { readonly part: string }, forward: boolean, upright: boolean): Point {
    const lines = cellAt(this.session.state.parts, cell);
    const line = forward ? 0 : lines.length - 1;
    const goal = upright ? this.under({ ...cell, line }, forward) : undefined;
    return goal ?? { ...cell, line, at: forward || upright ? 0 : lengthOfRuns(lines[line]?.runs ?? []) };
  }

  /** Goes into the part that comes next: into its text, into the nearest cell, or it is selected. */
  private into(next: Part | undefined, forward: boolean, upright: boolean, extend: boolean): true {
    const { setting } = this.session.state;
    if (!next) return true;
    if (isLine(next, setting)) {
      const goal = upright ? this.under({ part: next.id }, forward) : undefined;
      const at = upright && this.goal !== undefined ? 0 : forward ? 0 : lengthOfRuns(next.runs);
      return this.go(goal ?? { part: next.id, at }, extend);
    }
    if (extend) return this.go({ part: next.id, at: forward ? 1 : 0 }, true);
    if (!isTable(next, setting)) {
      this.session.select({ kind: 'part', part: next.id });
      return true;
    }
    const row = next.rows.at(forward ? 0 : -1)?.id ?? '';
    const cells = next.columns.map((c) => ({ part: next.id, row, column: c.id }));
    const { goal } = this;
    const near = (cell: Place): number => {
      const { left = 0, right = 0 } = this.view.cell(cell)?.getBoundingClientRect() ?? {};
      return goal === undefined ? 0 : Math.max(left - goal, goal - right, 0);
    };
    const [first] = upright ? cells.toSorted((a, b) => near(a) - near(b)) : cells.slice(forward ? 0 : -1);
    return first ? this.go(this.inCell(first, forward, upright), false) : true;
  }
  private isNewer(id: string): boolean {
    return !isTable(this.part(id), this.session.state.setting);
  }
  private isRtl(e: Element | undefined): boolean {
    return !!e && this.doc.defaultView?.getComputedStyle(e).direction === 'rtl';
  }
  /** Whether the caret stands in the last (or the first) line on the screen of a paragraph. */
  private isOutside(line: HTMLElement, last: boolean): boolean {
    const box = this.caretBox();
    if (!box) return true;
    const all = line.getBoundingClientRect();
    return last ? all.bottom - box.bottom < box.height / 2 : box.top - all.top < box.height / 2;
  }
  /** The place in a line that stands under (or over) the one the caret came from. */
  private under(place: Place, down: boolean): Point | undefined {
    const line = this.view.line(place);
    if (!line || this.goal === undefined) return undefined;
    // the browser finds nothing where nobody can see it
    line.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const box = line.getBoundingClientRect();
    const at = this.doc.caretPositionFromPoint(
      Math.min(Math.max(this.goal, box.left + 1), box.right - 1),
      down ? box.top + 4 : box.bottom - 4,
    );
    const point = at && this.view.pointAt(at.offsetNode, at.offset, 'caret');
    return point && samePlace(point, place) ? point : undefined;
  }

  // --- the mouse

  /** What was selected by pressing on it, until the button is let go. */
  private grip: TextSelection | undefined;
  private release: ReturnType<typeof setTimeout> | undefined;
  private letGo(): void {
    if (!this.grip) return;
    this.grip = undefined;
    if (!this.dragged) this.write(true);
  }
  private press(e: MouseEvent): void {
    const { view, root, session } = this;
    const target = e.target as Element;
    if (e.button !== 0) return;
    const select = (selection: TextSelection, drag?: HTMLElement | false): void => {
      if (drag) {
        drag.draggable = true;
        this.grip = selection;
      } else e.preventDefault();
      this.flush();
      this.root.focus({ preventScroll: true });
      session.select(selection);
      this.render();
    };
    // a button or a field of an own kind does what it does
    const live = target.closest('button,input,select,textarea,summary,a[href],[tabindex],[contenteditable=true]');
    // who ticks a box while writing goes on writing: the focus, and the keyboard of a phone, stay
    if (view.isOwn(target) && this.focused && target.matches('[type=checkbox],[type=radio]')) e.preventDefault();
    if (view.isOwn(target) && ((live && live !== root && root.contains(live)) || target.closest('[data-host]'))) return;
    if (target.closest('[data-upload]')) {
      // a picture on its way isn't in the text: there is nothing to select
      e.preventDefault();
      return;
    }
    const follow = e.ctrlKey || e.metaKey;
    const thing = target.closest('[data-target],[data-inline]');
    const run = thing && view.things.get(thing);
    const at = view.partAt(target);
    if (follow) {
      // the click follows it, the caret stays
      if (run?.target !== undefined || target.closest('a[href]')) e.preventDefault();
      return;
    }
    const draggable = !session.readOnly && !this.touch;
    const { selection: was } = session.state;
    const cell = view.cellAt(target);
    if (cell && e.shiftKey && this.cell?.part === cell.part) {
      const { part, row = '', column = '' } = was.kind === 'text' ? was.anchor : this.cell;
      const anchor = was.kind === 'cells' ? was.anchor : { row, column };
      if (was.kind === 'cells' || !sameCell(cell, { part, ...anchor })) {
        select({ kind: 'cells', part: cell.part, anchor, head: { row: cell.row, column: cell.column } });
        return;
      }
    }
    // a line of a cell, or the edge of its table: the browser finds the nearest
    if (at && !at.line && this.part(at.id)?.rows && !this.isNewer(at.id)) return;
    const line = at?.line && view.line(at.line);
    if (at && !line) {
      // the browser may begin to drag it: so it hears of the press, and what it selects meanwhile isn't meant
      select({ kind: 'part', part: at.id }, draggable && view.element(at.id));
      return;
    }
    if (run && at?.line && line && thing.parentNode) {
      const from = offsetAt(
        line,
        view.things,
        thing.parentNode,
        Array.prototype.indexOf.call(thing.parentNode.childNodes, thing),
      );
      this.clicked = { kind: 'text', anchor: { ...at.line, at: from }, head: { ...at.line, at: from + 1 } };
      select(this.clicked, draggable && (thing as HTMLElement));
      return;
    }
    if (at) return;
    // beside the text, under an object or between two: there is no line to click into
    const { parts, setting } = session.state;
    const i = parts.findLastIndex((p) => (view.element(p.id)?.getBoundingClientRect().bottom ?? Infinity) <= e.clientY);
    const above = parts[i];
    const below = parts[i + 1];
    if (
      above &&
      !isLine(above, setting) &&
      !isLine(below, setting) &&
      (!below || (view.element(below.id)?.getBoundingClientRect().top ?? 0) >= e.clientY)
    )
      select(caret({ part: above.id, at: 1 }));
  }

  /**
   * Ctrl and a click follow a link or a target; while the text can only be read, a click alone follows a link. The browser
   * never does it itself: it would leave the page, with everything that isn't stored yet.
   */
  private click(e: MouseEvent): void {
    const target = e.target as Element;
    const thing = target.closest('[data-target]');
    const run = thing && this.view.things.get(thing);
    const link = target.closest('a[href]')?.getAttribute('href');
    if (!link && !run) return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey || (link && this.session.readOnly)) this.o.follow(run ?? { text: '', link: link ?? '' });
  }

  /**
   * A triple click takes the paragraph. Chromium stops at a target in it, and otherwise takes the start of the next one along,
   * which would then change with it.
   */
  private released(e: MouseEvent): void {
    this.settle();
    if (e.detail < 2) return;
    this.flush();
    this.read();
    const { parts, selection } = this.session.state;
    const { line } = this.view.partAt(e.target as Node) ?? {};
    if (e.detail === 2) {
      // right of the last letter there is no word: Chromium takes the end of the line, and a letter would join the two lines
      const { from, to } = rangeOf(parts, selection);
      const runs = this.runs(from);
      if (selection.kind !== 'text' || samePlace(from, to) || to.at > 0 || !runs || from.at < lengthOfRuns(runs))
        return;
      this.session.select(caret(from));
      this.render();
      return;
    }
    if (line?.row !== undefined) {
      const to = { ...line, at: lengthOfRuns(this.runs(line) ?? []) };
      this.session.select({ kind: 'text', anchor: { ...line, at: 0 }, head: to });
      this.render();
      return;
    }
    const { from, to, first, last } = rangeOf(parts, selection);
    // one paragraph, unless somebody went on to others with the button down: what the browser takes along below it isn't meant
    const pressed = line && selection.kind === 'text' && samePlace(selection.anchor, line);
    const end = parts[pressed ? first : last > first && to.at === 0 ? last - 1 : last];
    if (selection.kind !== 'text' || !end) return;
    const start = parts[first]?.runs ? { part: from.part, at: 0 } : from;
    this.session.select({
      kind: 'text',
      anchor: start,
      head: { part: end.id, at: end.runs ? lengthOfRuns(end.runs) : 1 },
    });
    this.render();
  }

  private left(): void {
    this.leaves = false;
    this.flush();
    if (this.composing) this.composed();
    this.intent = undefined;
    for (const place of this.given.values()) this.view.spoil(place);
    this.given.clear();
    this.render();
  }

  // --- the clipboard

  private copy(e: ClipboardEvent, cut: boolean): void {
    this.flush();
    this.read();
    const { state } = this.session;
    const slice = sliceOf(state);
    const data = e.clipboardData;
    // nothing is selected: what is on the clipboard stays
    if (!slice || !data) return;
    e.preventDefault();
    const piece = this.give(slice, data);
    if (cut && !this.session.readOnly) {
      this.run(['backspace']);
      this.cut = piece;
    }
  }

  /** Puts a piece on a clipboard, or gives it to what is dragged. */
  private give(slice: Slice, data: DataTransfer): string {
    const { names } = this.session.state.setting;
    const piece = newId();
    const [only] = slice.parts;
    // one line is its words, without a sign of the list it came from
    const words = slice.parts.length === 1 && only?.runs ? [{ ...only, kind: 'paragraph', level: 0 }] : slice.parts;
    const own = JSON.stringify({ v: 1, piece, scope: this.o.scope, open: slice.open, parts: slice.parts });
    data.setData(mime, own);
    data.setData('text/html', htmlOf(slice, names));
    const said = plain({ parts: words }, names);
    data.setData('text/plain', said);
    this.copied = { words: said.trim(), own };
    return piece;
  }

  private paste(e: ClipboardEvent): void {
    e.preventDefault();
    const data = e.clipboardData;
    if (!data || this.session.readOnly) return;
    this.finish();
    this.flush();
    this.read();
    this.behind();
    this.take(data);
  }

  /** Takes in what is on a clipboard or was dropped: our own form first, then with its formatting, then as words. */
  private take(data: DataTransfer, at?: (whole: boolean) => Spot | undefined): void {
    const lost = nothingLost();
    const [own, html, text, rtf] = [mime, 'text/html', 'text/plain', 'text/rtf'].map((type) => data.getData(type)) as [
      string,
      string,
      string,
      string,
    ];
    if (!this.pasteOwn(own, lost, at)) {
      const { state } = this.session;
      const from = { html, text, rtf, files: Array.from(data.files) };
      const read = readOutside(from, { rules: state.setting.rules, paste: this.o.paste });
      if (read) {
        // an answer counts, also one without parts: then nothing goes in, and what was left out is said
        for (const [what, n] of Object.entries(read.lost)) lost[what as keyof Lost] += n;
        // a place in `pictures` is no id, and a piece that says it is one of ours could have it too
        const coming = new Map<string, Coming>();
        const parts = read.slice.parts.map((p) => {
          const [, n] = /^~(\d*)$/.exec(p.image ?? '') ?? [];
          if (n === undefined) return p;
          const id = newId();
          const file = n ? (read.pictures[Number(n)] ?? null) : null;
          coming.set(id, { name: file?.name ?? p.alt ?? '', file });
          return { ...p, image: id };
        });
        this.pasteSlice({ ...read.slice, parts }, false, lost, (id) => coming.get(id), at);
      } else {
        this.stand(at);
        const change = pasteText(this.session.state, text, lost);
        if (change) this.session.commit(change, lost);
      }
    }
    this.render(true);
    this.o.lost(lost);
  }

  /**
   * Pastes a piece. Pictures that have to be sent first are taken out of it again in the same change, and come to the place where
   * they stood. `coming`: gives such a picture for its id. `at`: it is dropped there, and not pasted at the caret.
   */
  private pasteSlice(
    slice: Slice,
    cut: boolean,
    lost: Lost,
    coming: (id: string) => Coming | undefined,
    at?: (whole: boolean) => Spot | undefined,
  ): boolean {
    const { session } = this;
    const waits = (p: Part): Coming | undefined => (p.image === undefined ? undefined : coming(p.image));
    const files = slice.parts.map(waits).filter((c) => c !== undefined);
    if (files.length && files.length === slice.parts.length) {
      // nothing but pictures: the text stays as it is
      const gap = at?.(true);
      const { selection } = session.state;
      const may = files.some((f) => f.file) && this.o.uploads.may;
      if (may && !at && selection.kind === 'text' && !isCaret(selection))
        session.commit(takeOut(session.state, selection));
      this.o.uploads.add(files, gap && isGap(gap) ? gap : this.o.uploads.gap(), lost);
      return true;
    }
    const gap = slice.parts.some((p) => p.runs) ? undefined : at?.(true);
    if (!gap) this.stand(at);
    const { state } = session;
    const old = new Set(state.parts.map((p) => p.id));
    const change = gap ? drop(state, slice, gap, 'copy', lost) : pasteSlice(state, slice, cut, lost);
    if (!change) return false;
    const all = change.parts.map((p) => p.id);
    const places: [Coming, number][] = [];
    for (const [i, p] of change.parts.entries()) {
      const file = old.has(p.id) ? undefined : waits(p);
      if (!file) continue;
      const more = {
        ...file.more,
        ...(p.alt === undefined ? {} : { alt: p.alt }),
        ...(p.width ? { width: p.width } : {}),
      };
      places.push([{ ...file, more }, i]);
    }
    // whoever writes on does so behind the words that came, not in the line below the pictures
    const { selection } = change;
    const waiting = (i: number): boolean => places.some(([, x]) => x === i);
    const below =
      selection.kind === 'text' && old.has(selection.head.part) ? indexOf(change.parts, selection.head.part) : 0;
    if (selection.kind === 'text' && selection.head.at === 0 && waiting(below - 1)) {
      const above = all.slice(0, below).findLast((_, i) => !waiting(i));
      const line = above === undefined ? undefined : change.part(above);
      if (line?.runs) change.caret(line.id, lengthOfRuns(line.runs));
    }
    for (const [, i] of places) change.remove(indexOf(change.parts, all[i] ?? ''));
    session.commit(change, lost);
    // the end of a change may take a part away that the field doesn't allow
    const stays = new Set(session.state.parts.map((p) => p.id));
    for (const [file, i] of places) {
      const above = all.slice(0, i).findLast((id) => stays.has(id));
      const part = above ?? all.slice(i).find((id) => stays.has(id)) ?? '';
      this.o.uploads.add([file], { part, above: above === undefined, instead: false }, lost);
    }
    return true;
  }
  /** Whether these are the words that were copied here last; a keyboard may take the blanks at the ends away. */
  private isCopied(text: string): boolean {
    return this.copied?.words === text.replace(/\r\n?/g, '\n').trim();
  }
  private pasteWords(text: string): void {
    this.finish();
    const lost = nothingLost();
    if (!this.isCopied(text) || !this.pasteOwn(this.copied?.own ?? '', lost)) {
      const change = pasteText(this.session.state, text, lost);
      if (change) this.session.commit(change, lost);
    }
    this.render(true);
    this.o.lost(lost);
  }
  private pasteOwn(json: string, lost: Lost, at?: (whole: boolean) => Spot | undefined): boolean {
    if (!json) return false;
    const left = nothingLost();
    try {
      const { v, piece, scope, open, parts } = JSON.parse(json) as Record<string, unknown>;
      if (v !== 1 || !Array.isArray(open)) return false;
      const { pictureOf } = this.o;
      const here = scope === this.o.scope;
      const from = typeof scope === 'string' ? scope : undefined;
      const all = readParts(parts).filter((p) => {
        // an id of a picture means nothing in another store: it is read there and stored here, or it stays behind
        const stays = p.kind !== 'image' || here || (pictureOf && from !== undefined);
        if (!stays) left.pictures++;
        return stays;
      });
      // only what was cut out of this very text gets its ids back: anybody can write a piece without a name
      const cut = typeof piece === 'string' && piece === this.cut;
      const slice = { parts: all, open: [open[0] === true, open[1] === true] } as const;
      const coming = (id: string): Coming | undefined =>
        here || !pictureOf || from === undefined
          ? undefined
          : // one without a width was meant to be as wide as the text
            { name: '', file: () => pictureOf(id, from), more: { width: 100 } };
      const did = this.pasteSlice(slice, cut, left, coming, at) || left.pictures > 0;
      if (did) Object.assign(lost, left);
      return did;
    } catch {
      return false; // no piece of ours, whatever it says: its words are still there
    }
  }

  // --- dragging

  /** Something of this text is dragged: what is selected. */
  private dragged = false;
  /** Where it would drop, while something hangs over the text. */
  private over: Spot | undefined;

  private dragStart(e: DragEvent): void {
    const { dataTransfer: data } = e;
    this.flush();
    this.read();
    const slice = sliceOf(this.session.state);
    // a finger moves the page, and a link that isn't selected would go alone
    const element =
      this.grip || e.target === this.root || (e.target as Node).nodeType !== 1 ? undefined : (e.target as Element);
    const alone = element && !this.doc.getSelection()?.containsNode(element, true);
    if (!data || !slice || this.touch || alone) {
      e.preventDefault();
      return;
    }
    this.give(slice, data);
    data.effectAllowed = this.session.readOnly ? 'copy' : 'copyMove';
    this.dragged = true;
  }

  private dragOver(e: DragEvent): void {
    const { dataTransfer: data } = e;
    // the browser must not do it itself: into a text that nobody may change it would open the file
    e.preventDefault();
    if (!data) return;
    const { readOnly, foreign } = this.session;
    const spot = readOnly || foreign ? undefined : this.spotAt(e, this.isWhole(data));
    data.dropEffect = !spot ? 'none' : this.dragged && !this.copies(e) ? 'move' : 'copy';
    this.show(spot);
  }

  private drop(e: DragEvent): void {
    e.preventDefault();
    const { dataTransfer: data } = e;
    const { dragged, session } = this;
    if (!data || session.readOnly || session.foreign) return;
    this.finish();
    this.flush();
    const spot = this.spotAt(e, dragged && this.isWhole(data));
    this.dragged = false;
    this.show(undefined);
    this.root.focus({ preventScroll: true });
    if (!dragged) {
      this.take(data, (whole) => this.spotAt(e, whole));
      return;
    }
    const slice = sliceOf(session.state);
    const lost = nothingLost();
    const change = slice && spot && drop(session.state, slice, spot, this.copies(e) ? 'copy' : 'move', lost);
    if (change) session.commit(change, lost);
    this.render(true);
    this.o.lost(lost);
  }

  private copies(e: DragEvent): boolean {
    return this.mac ? e.altKey : e.ctrlKey;
  }

  /** Whether what is dragged goes between parts. What comes from outside only says of what kinds it is, until it drops. */
  private isWhole(data: DataTransfer): boolean {
    const slice = this.dragged ? sliceOf(this.session.state) : undefined;
    return slice ? isWhole(slice) : data.types.includes('Files') && !data.types.some((t) => t.startsWith('text/'));
  }

  /** The place for the caret of something that drops as words. */
  private stand(at: ((whole: boolean) => Spot | undefined) | undefined): void {
    const spot = at?.(false);
    if (spot && !isGap(spot)) this.session.select(caret(spot));
  }

  /** The box of a line, or of a part that has none. */
  private boxOf(p: Part | undefined): DOMRect | undefined {
    return p && (this.view.line({ part: p.id }) ?? this.view.element(p.id))?.getBoundingClientRect();
  }

  /** The place under the mouse: between two letters, or, for something whole, above or below a part. */
  private spotAt({ clientX: x, clientY: y }: MouseEvent, whole: boolean): Spot | undefined {
    const { view, doc } = this;
    const { parts } = this.session.state;
    const under = doc.elementFromPoint(x, y);
    const hit = under && view.partAt(under);
    const part = (hit && this.part(hit.id)) ?? parts.find((p) => (this.boxOf(p)?.bottom ?? 0) >= y) ?? parts.at(-1);
    const all = this.boxOf(part);
    if (!part || !all) return undefined;
    const { id } = part;
    // the middle counts as below: there a picture goes that is dropped on a line
    // and in a cell a picture goes below the table, which is all of the row for one of a single row
    const above = y < all.top + all.height / 2 - (part.rows ? 8 : 1);
    if (whole) return { part: id, above, instead: part.kind === 'paragraph' && part.runs?.length === 0 };
    const thing = under?.closest('[data-target],[data-inline]');
    let at: Point | undefined;
    if (thing?.parentNode && view.things.has(thing)) {
      // beside a name, never into it
      const name = thing.getBoundingClientRect();
      const behind = x > name.left + name.width / 2 !== this.isRtl(thing);
      const n = Array.prototype.indexOf.call(thing.parentNode.childNodes, thing);
      at = view.pointAt(thing.parentNode, n + (behind ? 1 : 0), 'caret');
    } else if (!under || !view.isOwn(under)) {
      const place = doc.caretPositionFromPoint(x, y);
      at = place ? view.pointAt(place.offsetNode, place.offset, 'caret') : undefined;
    }
    return at ?? { part: id, at: above ? 0 : part.runs ? lengthOfRuns(part.runs) : 1 };
  }

  /** Where it would drop, as a place in the text. */
  get marker(): Point | null {
    const { over } = this;
    if (!over || !isGap(over)) return over ?? null;
    const { runs } = this.part(over.part) ?? {};
    return { part: over.part, at: over.above ? 0 : runs ? lengthOfRuns(runs) : 1 };
  }

  /** Draws the line where it would drop. */
  private show(spot: Spot | undefined): void {
    this.over = spot;
    if (!spot) {
      this.layer.drop(undefined);
      return;
    }
    const { view, root } = this;
    const { parts } = this.session.state;
    const part = this.part(spot.part);
    const all = this.boxOf(part);
    if (!part || !all) return;
    if (!isGap(spot) && (part.runs ?? spot.row !== undefined)) {
      const box = this.box(spot);
      // an empty line has no letter to stand beside
      const { x, top, height } = box?.height ? box : (view.line(spot)?.getBoundingClientRect() ?? all);
      this.layer.drop({ left: x - 1, top, width: 2, height });
      return;
    }
    const above = isGap(spot) ? spot.above : spot.at === 0;
    const depth = depthOf(this.session.state, { part: part.id, above, instead: false });
    // as deep as it will be: what stands there so deep already shows where that is
    const before = parts[indexOf(parts, part.id) - 1];
    const like = [part, before].find((p) => p && levelOf(p) === depth);
    const side = depth ? this.boxOf(like) : undefined;
    const { left, right } = root.getBoundingClientRect();
    const style = getComputedStyle(root);
    let [from, to] = [left + parseFloat(style.paddingLeft), right - parseFloat(style.paddingRight)];
    if (side) [from, to] = this.isRtl(root) ? [from, side.right] : [side.left, to];
    this.layer.drop({ left: from, top: (above ? all.top : all.bottom) - 1, width: to - from, height: 2 });
  }

  /** Takes the text out of the page. */
  destroy(): void {
    this.tighten();
    this.stop.abort();
    this.watch.disconnect();
    this.boxes.destroy();
    this.view.destroy();
    this.layer.destroy();
    this.root.remove();
  }
}

/** A place as a key. */
const nameOf = ({ part, row, column, line }: Place): string =>
  row === undefined ? part : `${part}/${row}/${column ?? ''}/${String(line ?? 0)}`;

/** The box around others. */
function around(boxes: readonly (DOMRect | undefined)[]): DOMRect | undefined {
  const all = boxes.filter((b) => b !== undefined);
  if (!all.length) return undefined;
  const [left, top] = [Math.min(...all.map((b) => b.left)), Math.min(...all.map((b) => b.top))];
  const [right, bottom] = [Math.max(...all.map((b) => b.right)), Math.max(...all.map((b) => b.bottom))];
  return new DOMRect(left, top, right - left, bottom - top);
}

/** At the end of the text the browser has nowhere to go, and beside a helper it would still move. */
const beside = (text: string, at: number): boolean => text[at] === atom || text[at - 1] === atom;
