import { htmlOf } from '../clipboard/html.js';
import { readOutside } from '../clipboard/in.js';
import { pasteSlice, pasteText, sliceOf } from '../clipboard/slice.js';
import type { PasteRule } from '../extension.js';
import { newId } from '../form/ids.js';
import { clean } from '../form/letters.js';
import { readParts } from '../form/read.js';
import type { Names, Part, Run } from '../form/types.js';
import { plain } from '../form/words.js';
import { nothingLost, type Lost } from '../model/allowed.js';
import { changeOf, isLine, rangeOf, type Change } from '../model/change.js';
import { goOn, makeRoom, takeOut } from '../model/commands.js';
import type { AskedKey, BoxOf, Opened } from '../model/args.js';
import { nameOfKey, type KeyCommand } from '../model/keys.js';
import { caret, indexOf, isCaret, sameSelection, type Point, type TextSelection } from '../model/point.js';
import { atom, lengthOfRuns, lookForText, nextPlace, runAt, textOfRuns } from '../model/runs.js';
import { finish } from '../model/normalise.js';
import type { Session } from '../model/session.js';
import { differ, helper, offsetAt, openPlace, readLine } from './line.js';
import { View, type ViewOptions } from './view.js';

/** What the page asks the editor. */
export interface PageOptions extends Omit<ViewOptions, 'names' | 'editing' | 'write'> {
  readonly session: Session;
  readonly label: string;
  readonly lang?: string | undefined;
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
  private readonly session: Session;
  private readonly doc: Document;
  private readonly watch: MutationObserver;
  private readonly stop = new AbortController();
  private intent: Intent | undefined;
  private composing = false;
  /** Whether what was composed last ends with a blank. */
  private blank = false;
  private pointer = false;
  /** Somebody is still selecting, by mouse or by the handles of a phone: the selection of the page is let alone. */
  private loose: ReturnType<typeof setTimeout> | undefined;
  /** Where the caret stood before it went into an object, for the way out. */
  private goal: number | undefined;
  private readonly repairs = new Map<string, number[]>();
  private readonly given = new Set<string>();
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
      image: o.image,
      names: (): Names => session.state.setting.names,
      editing: () => !session.readOnly,
      write: (part, at, data, alt) => void o.run('data', { part, at, data, alt }),
      error: (e) => {
        o.error(e);
      },
    });
    this.watch = new MutationObserver((records) => {
      this.changed(records);
    });
    this.editable();
    host.append(root);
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
          // what happens in an own kind belongs to the application
          if (name === 'focus' || name === 'blur' || !this.view.isOwn(e.target as Node) || name === 'mousedown')
            what(e);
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
    // moving by the mouse comes with part 2; until then the browser must not do it past the text
    on('dragstart', (e) => {
      e.preventDefault();
    });
    on('drop', (e) => {
      e.preventDefault();
    });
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
    doc.addEventListener('pointerdown', () => (this.pointer = true), { signal, capture: true });
    for (const name of ['pointerup', 'pointercancel'] as const)
      doc.addEventListener(name, () => (this.pointer = false), { signal, capture: true });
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

  // --- drawing

  /** Brings the page to where the text is, and the selection with it. */
  render(scroll = false): void {
    const { state } = this.session;
    this.view.draw(state.parts);
    if (!this.composing) {
      const { selection } = state;
      const object = selection.kind === 'text' ? undefined : selection.part;
      this.view.mark(object);
      if (this.loose) {
        this.end();
        return;
      }
      // Chromium writes nothing beside an object that is selected as a range, or in the wrong line, and a phone's keyboard takes
      // the words of the object up: so the selection of the page ends in a hidden line beside it
      this.view.haunt(
        this.ends().filter((p) => !isLine(this.part(p.part), state.setting)),
        object !== undefined,
      );
      this.write();
      if (scroll && this.focused) this.reveal();
    }
    this.end();
  }
  private end(): void {
    this.watch.takeRecords();
    this.o.done();
    this.o.drawn();
  }

  /** The ends of the selection of the page: for a selected object the place behind it, and one for a caret. */
  private ends(): readonly Point[] {
    const { selection } = this.session.state;
    if (selection.kind !== 'text') return [{ part: selection.part, at: 1 }];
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
    const line = this.view.line(point.part);
    if (line?.contains(node)) return offsetAt(line, this.view.things, node, offset) === point.at;
    const place = this.view.placeAt(point);
    return place?.[0] === node && place[1] === offset;
  }

  /** Scrolls as little as it takes to see the caret, also above the keyboard of a phone. */
  private reveal(): void {
    const box = this.caretBox();
    const view = this.doc.defaultView;
    if (!box || !view) return;
    let { top, bottom } = box;
    for (
      let e: HTMLElement | null = this.root;
      e && e !== this.doc.documentElement && e !== this.doc.body;
      e = e.parentElement
    ) {
      if (e.scrollHeight <= e.clientHeight || !/auto|scroll/.test(view.getComputedStyle(e).overflowY)) continue;
      const r = e.getBoundingClientRect();
      const [over, under] = this.padding(e, e.clientHeight);
      const by =
        top < r.top + over ? top - r.top - over : Math.max(0, bottom - r.top - Math.max(over, e.clientHeight - under));
      e.scrollTop += by;
      top -= by;
      bottom -= by;
    }
    const { offsetTop: above = 0, height = view.innerHeight } = view.visualViewport ?? {};
    const { above: high = 0, below: low = 0 } = this.o.covered?.() ?? {};
    const [padOver, padUnder] = this.padding(this.doc.documentElement, height);
    const [over, under] = [Math.max(padOver, high), Math.max(padUnder, low)];
    if (top < above + over) view.scrollBy(0, top - above - over);
    else if (bottom > above + height - under) view.scrollBy(0, bottom - above - height + under);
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
      if (selection.kind !== 'text') return this.view.element(selection.part)?.getBoundingClientRect();
      return now?.rangeCount && !now.isCollapsed ? now.getRangeAt(0).getBoundingClientRect() : this.caretBox();
    }
    if (!('at' in of)) return this.view.element(of.part)?.getBoundingClientRect();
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
    const now = this.doc.getSelection();
    const { anchorNode, focusNode } = now ?? {};
    // while the focus is in a toolbar, or in a box of an own kind, the browser moves its selection as the page changes
    if (!now || !anchorNode || !focusNode || !this.focused) return;
    if (!this.root.contains(anchorNode) || !this.root.contains(focusNode) || this.view.isOwn(focusNode)) return;
    if (this.session.state.selection.kind !== 'text' && now.isCollapsed && this.view.inGhost(anchorNode)?.at) return;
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
    if (!next || !composing || anchor.part !== head.part) return;
    // it takes up the word that the caret stands at, to go on with it: the look that was chosen for the next letter still counts
    const [a, b] = [rangeOf(parts, was), rangeOf(parts, selection)];
    if (a.from.part === b.from.part && a.to.part === b.to.part && b.from.at <= a.to.at && b.to.at >= a.from.at)
      this.session.state = { ...this.session.state, next };
  }

  /** Ends a composition whose line the caret has left: Chromium goes on with it, and says nothing. */
  private leave(): void {
    const { selection } = this.session.state;
    if (this.composing && !(selection.kind === 'text' && selection.head.part === this.view.composing)) this.finish();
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
      if ((this.pointer || this.phone) && this.ends().length > 1)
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
    const [range] = e.getTargetRanges();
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
        from.part === to.part &&
        isLine(this.part(from.part), state.setting) &&
        !sameSelection(selection, state.selection) &&
        !(isCaret(selection) && !isCaret(state.selection))
      )
        this.session.select(selection);
    }
    this.intent = { command, selection: this.session.state.selection };
    if (!e.cancelable) return;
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
      to &&
      from?.part === to.part &&
      from.at < to.at
    ) {
      // where a word or a line on the screen ends, the browser knows best
      this.finish();
      this.session.commit(takeOut(this.session.state, { kind: 'text', anchor: from, head: to }));
      this.render(true);
      return;
    }
    this.run(command);
    if (text?.endsWith(' ')) this.afterBlank();
  }

  private afterBlank(): void {
    if (this.session.afterTyped(' ')) this.render(true);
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
    const line = at?.inLine ? this.view.line(at.id) : undefined;
    const part = at && this.part(at.id);
    const { selection } = state;
    // with an object selected Chromium would write into the line above it
    if (selection.kind !== 'text' || selection.head.part !== at?.id || selection.anchor.part !== at.id) return false;
    if (!line || !isLine(part, state.setting) || data.includes(helper) || b - a >= data.length || state.next)
      return false;
    const start = offsetAt(line, this.view.things, node, 0);
    const look = lookForText(part.runs, start + a, start + b);
    const there = runAt(part.runs, start);
    return !!there && (['bold', 'italic', 'style', 'link'] as const).every((name) => there[name] === look[name]);
  }
  /** Whether a phone may take out a letter itself: then its keyboard knows without asking what the word is now. */
  private mayDelete({ startContainer: node, startOffset: a, endContainer, endOffset: b }: StaticRange): boolean {
    return (
      node === endContainer &&
      node.nodeType === 3 &&
      a < b &&
      b - a < (node as Text).data.length &&
      !(node as Text).data.includes(helper)
    );
  }

  /** Something in the page is another thing now, and it wasn't drawn by us. */
  private changed(records: readonly MutationRecord[]): void {
    const { view, session } = this;
    const lines = new Set<string>();
    let frame = false;
    for (const { target } of records) {
      if (view.isOwn(target)) continue;
      const at = view.partAt(target);
      if (!at) frame = true;
      else if (at.inLine) lines.add(at.id);
      else view.spoil(at.id, true);
      if (at && !at.inLine) lines.add(at.id);
    }
    const { intent } = this;
    if (view.composing !== undefined && view.line(view.composing)?.querySelector(another)) {
      // a translation in the middle of a word: what stands there isn't what somebody wrote. The word ends as it was
      this.composing = false;
      view.composing = undefined;
      session.history.close();
      for (const id of lines) view.spoil(id);
      view.arrange();
      this.render();
      this.root.blur();
      this.root.focus({ preventScroll: true });
      return;
    }
    if (frame && view.arrange()) {
      // more than one line is another one: nothing of it is read. The text is drawn again, and what was wanted is done
      for (const id of lines) view.spoil(id);
      this.intent = undefined;
      this.render();
      if (intent?.command && !session.readOnly) {
        session.select(intent.selection);
        this.run(intent.command);
      }
      return;
    }
    const typed = intent?.selection.kind === 'text' ? intent.selection.head.part : undefined;
    const wanted = this.composing ? view.composing : typed;
    for (const id of lines) {
      const mine = wanted === undefined ? this.focused && lines.size === 1 && !this.isForeign(id) : id === wanted;
      if (mine && !session.readOnly && view.line(id)) this.readBack(id);
      else this.repair(id);
    }
    this.render();
  }

  /** Whether elements of another program stand in a line: a translation, a mark of a spelling checker. */
  private isForeign(id: string): boolean {
    return !!this.view
      .line(id)
      ?.querySelector(
        ':not(a,strong,em,br,span[data-style],span[data-link],[data-target],[data-inline],[data-inline] *)',
      );
  }

  /** Nobody wrote this: the line is drawn again. Not for ever, or two programs would fight. */
  private repair(id: string): void {
    if (this.given.has(id)) return;
    const now = performance.now();
    const times = (this.repairs.get(id) ?? []).filter((t) => now - t < 1000);
    this.repairs.set(id, [...times, now]);
    if (times.length >= 3) {
      this.given.add(id);
      this.o.error(new Error(`Another program keeps changing the text of "${id}"`));
    } else this.view.spoil(id);
  }

  /** Takes over what the browser wrote into a line. */
  private readBack(id: string): void {
    const { session, view } = this;
    const { state } = session;
    const line = view.line(id);
    const part = this.part(id);
    if (!line || !isLine(part, state.setting)) return;
    const now = readLine(line, view.things);
    const selection = this.doc.getSelection();
    const focus = selection?.focusNode;
    const at = focus && line.contains(focus) ? offsetAt(line, view.things, focus, selection.focusOffset) : undefined;
    const d = differ(textOfRuns(part.runs), now.text, at);
    view.spoil(id);
    if (!d) return;
    // who types doesn't drag a handle any more, so the caret is put where it belongs again
    this.tighten();
    const { style, link, bold, italic } = lookForText(part.runs, d.from, d.to, d.insert ? state.next : undefined);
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
    const change = changeOf(state).text({ part: id }, d.from, d.to, insert);
    change.origin = this.composing ? 'compose' : d.insert ? 'type' : 'delete';
    change.caret(id, at ?? d.from + d.insert.length);
    if (d.insert) change.next = undefined;
    else goOn(change, { kind: 'text', anchor: { part: id, at: d.from }, head: { part: id, at: d.to } });
    session.commit(change);
    if (this.composing) this.blank = d.insert.endsWith(' ');
    else if (d.insert.endsWith(' ')) this.afterBlank();
  }

  // --- composing

  private compose(): void {
    this.flush();
    this.read(true);
    // who writes doesn't drag a handle any more: what goes now has to go from the selection of the page too, or the browser
    // would compose over all that it still holds
    this.tighten();
    const { session } = this;
    if (session.readOnly) return;
    const { state } = session;
    const { first, last } = rangeOf(state.parts, state.selection);
    this.session.history.close();
    if (first !== last || !isLine(state.parts[first], state.setting)) {
      // Chromium would make one element of two: they are one before it begins, and it goes on in there
      session.commit(makeRoom(state));
      this.render();
    }
    const { selection } = session.state;
    this.composing = true;
    this.blank = false;
    if (selection.kind !== 'text') return;
    const { part, at } = selection.head;
    this.view.composing = part;
    const { next } = session.state;
    const line = this.view.line(part);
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
    if (this.blank) this.afterBlank();
    this.blank = false;
  }

  // --- keys

  private key(e: KeyboardEvent): void {
    // what a phone types has no key, and the Enter that ends a composition isn't ours
    if (e.isComposing || e.key === 'Process' || e.key === 'Unidentified') return;
    this.flush();
    this.read();
    this.leave();
    if (isAskedKey(e.key) && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && this.o.askedKey(e.key)) {
      e.preventDefault();
      return;
    }
    if (e.key === 'Escape') {
      if (this.o.escape()) e.preventDefault();
      return;
    }
    if (e.key === 'F2') {
      const { selection } = this.session.state;
      const kind = selection.kind === 'part' ? this.part(selection.part)?.kind : undefined;
      if (kind === 'image' ? this.o.open('picture') : this.view.enter(selection)) e.preventDefault();
      return;
    }
    if (e.key.startsWith('Arrow') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (this.arrow(e.key, e.shiftKey)) {
        e.preventDefault();
        this.render(true);
      }
      return;
    }
    const { parts, selection, setting } = this.session.state;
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
      if (selection.kind === 'text' && isLine(parts[indexOf(parts, selection.head.part)], setting)) return;
      e.preventDefault();
      this.run(['delete', { unit: 'letter', back: e.key === 'Backspace' }]);
      return;
    }
    const command = this.o.key(name);
    if (!command) return;
    // Tab leaves the text if there is nothing to do for it: nobody is caught in it
    if (this.o.run(...command) || !name.endsWith('Tab')) e.preventDefault();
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
    const anchor = extend && selection.kind === 'text' ? selection.anchor : head;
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
    const go = (head: Point): true => this.go(head, extend);
    const upright = key === 'ArrowUp' || key === 'ArrowDown';
    if (selection.kind !== 'text') {
      const i = indexOf(parts, selection.part);
      const forward = upright
        ? key === 'ArrowDown'
        : (key === 'ArrowRight') !== this.isRtl(this.view.element(selection.part));
      if (extend) return go({ part: selection.part, at: forward ? 1 : 0 });
      const next = parts[i + (forward ? 1 : -1)];
      if (!isLine(next, setting)) return go({ part: selection.part, at: forward ? 1 : 0 });
      const goal = upright ? this.under(next.id, forward) : undefined;
      return go(goal ?? { part: next.id, at: forward || upright ? 0 : lengthOfRuns(next.runs) });
    }
    const { head } = selection;
    const i = indexOf(parts, head.part);
    const part = parts[i];
    const line = this.view.line(head.part);
    const forward = upright ? key === 'ArrowDown' : (key === 'ArrowRight') !== this.isRtl(line);
    if (!isLine(part, setting) || !line) {
      // above, below or between objects
      const inside = forward ? head.at === 0 : head.at === 1;
      const next = inside ? part : parts[i + (forward ? 1 : -1)];
      if (!next) return true;
      if (isLine(next, setting)) return go({ part: next.id, at: forward ? 0 : lengthOfRuns(next.runs) });
      if (extend) return go({ part: next.id, at: forward ? 1 : 0 });
      this.session.select({ kind: 'part', part: next.id });
      return true;
    }
    const next = parts[i + (forward ? 1 : -1)];
    const text = textOfRuns(part.runs);
    if (!upright) {
      if (!extend && !isCaret(selection)) return false;
      const to = nextPlace(text, head.at, 'letter', !forward);
      const beside = text[head.at] === atom || text[head.at - 1] === atom;
      if (to !== head.at) return beside && go({ part: part.id, at: to });
      if (isLine(next, setting)) return beside && go({ part: next.id, at: forward ? 0 : lengthOfRuns(next.runs) });
    } else {
      if (!next || isLine(next, setting) || !this.isOutside(line, forward)) return false;
      this.goal = this.caretBox()?.left;
    }
    if (!next) return beside(text, head.at);
    if (extend) return go({ part: next.id, at: forward ? 1 : 0 });
    this.session.select({ kind: 'part', part: next.id });
    return true;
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
  private under(id: string, down: boolean): Point | undefined {
    const box = this.view.line(id)?.getBoundingClientRect();
    if (!box || this.goal === undefined) return undefined;
    const at = this.doc.caretPositionFromPoint(this.goal, down ? box.top + 4 : box.bottom - 4);
    const point = at && this.view.pointAt(at.offsetNode, at.offset, 'caret');
    return point?.part === id ? point : undefined;
  }

  // --- the mouse

  private press(e: MouseEvent): void {
    const { view, root, session } = this;
    const target = e.target as Element;
    if (e.button !== 0) return;
    const select = (selection: TextSelection): void => {
      e.preventDefault();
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
    const follow = e.ctrlKey || e.metaKey;
    const thing = target.closest('[data-target],[data-inline]');
    const run = thing && view.things.get(thing);
    const at = view.partAt(target);
    if (follow) {
      // the click follows it, the caret stays
      if (run?.target !== undefined || target.closest('a[href]')) e.preventDefault();
      return;
    }
    const line = at && view.line(at.id);
    if (at && !line) {
      select({ kind: 'part', part: at.id });
      return;
    }
    if (run && at && line && thing.parentNode) {
      const from = offsetAt(
        line,
        view.things,
        thing.parentNode,
        Array.prototype.indexOf.call(thing.parentNode.childNodes, thing),
      );
      select({ kind: 'text', anchor: { part: at.id, at: from }, head: { part: at.id, at: from + 1 } });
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
    if (e.detail < 3) return;
    this.flush();
    this.read();
    const { parts, selection } = this.session.state;
    const { from, to, first, last } = rangeOf(parts, selection);
    const end = parts[last > first && to.at === 0 ? last - 1 : last];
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
    this.flush();
    if (this.composing) this.composed();
    this.intent = undefined;
    for (const id of this.given) this.view.spoil(id);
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
    const { names } = state.setting;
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
    if (cut && !this.session.readOnly) {
      this.run(['backspace']);
      this.cut = piece;
    }
  }

  private paste(e: ClipboardEvent): void {
    e.preventDefault();
    const data = e.clipboardData;
    if (!data || this.session.readOnly) return;
    this.finish();
    this.flush();
    this.read();
    const lost = nothingLost();
    const { state } = this.session;
    const own = this.pasteOwn(data.getData(mime), lost);
    if (own) this.session.keep(own);
    else {
      const change = this.pasteOutside(data, lost) ?? pasteText(state, data.getData('text/plain'), lost);
      if (change) this.session.commit(change, lost);
    }
    this.render(true);
    this.o.lost(lost);
  }
  /** What another program put there, with its formatting. */
  private pasteOutside(data: DataTransfer, lost: Lost): Change | undefined {
    const { state } = this.session;
    const [html, text, rtf] = ['text/html', 'text/plain', 'text/rtf'].map((type) => data.getData(type));
    const from = { html: html ?? '', text: text ?? '', rtf: rtf ?? '', files: Array.from(data.files) };
    const read = readOutside(from, { rules: state.setting.rules, paste: this.o.paste });
    if (!read) return undefined;
    for (const [what, n] of Object.entries(read.lost)) lost[what as keyof Lost] += n;
    // sending them comes with part 2
    const parts = read.slice.parts.filter((p) => !p.image?.startsWith('~'));
    lost.pictures += read.pictures.length;
    return pasteSlice(state, { ...read.slice, parts }, false, lost);
  }
  /** Whether these are the words that were copied here last; a keyboard may take the blanks at the ends away. */
  private isCopied(text: string): boolean {
    return this.copied?.words === text.replace(/\r\n?/g, '\n').trim();
  }
  private pasteWords(text: string): void {
    this.finish();
    const lost = nothingLost();
    const own = this.isCopied(text) ? this.pasteOwn(this.copied?.own ?? '', lost) : undefined;
    const change = own ?? pasteText(this.session.state, text, lost);
    if (change) this.session.commit(change, lost);
    this.render(true);
    this.o.lost(lost);
  }
  private pasteOwn(json: string, lost: Lost): Change | undefined {
    if (!json) return undefined;
    const left = nothingLost();
    try {
      const { v, piece, scope, open, parts } = JSON.parse(json) as Record<string, unknown>;
      if (v !== 1 || !Array.isArray(open)) return undefined;
      const all = readParts(parts).filter((p) => {
        // an id of a picture means nothing in another store
        const here = p.kind !== 'image' || scope === this.o.scope;
        if (!here) left.pictures++;
        return here;
      });
      // only what was cut out of this very text gets its ids back: anybody can write a piece without a name
      const cut = typeof piece === 'string' && piece === this.cut;
      const slice = { parts: all, open: [open[0] === true, open[1] === true] } as const;
      const change = pasteSlice(this.session.state, slice, cut, left);
      if (change) finish(change, left);
      Object.assign(lost, left);
      return change;
    } catch {
      return undefined; // no piece of ours, whatever it says: its words are still there
    }
  }

  /** Takes the text out of the page. */
  destroy(): void {
    this.tighten();
    this.stop.abort();
    this.watch.disconnect();
    this.view.destroy();
    this.root.remove();
  }
}

/** At the end of the text the browser has nowhere to go, and beside a helper it would still move. */
const beside = (text: string, at: number): boolean => text[at] === atom || text[at - 1] === atom;
