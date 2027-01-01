import { newId } from '../form/ids.js';
import type { Part } from '../form/types.js';
import { nothingLost, type Lost } from '../model/allowed.js';
import { changeOf, type Change } from '../model/change.js';
import { gapOf, putIn, type Gap } from '../model/objects.js';
import { allowsKind, limits } from '../form/check.js';
import { caret, indexOf, type Point } from '../model/point.js';
import { lengthOfRuns } from '../model/runs.js';
import type { Hold, Session } from '../model/session.js';
import type { Picture, SendPicture, Upload } from '../pictures.js';

/** What is done with a picture before it is sent. Only a browser can. */
export interface PictureTools {
  /** How large it is, and where it can be seen. Refused if the browser can't show it. */
  look(file: Blob): Promise<Picture>;
  /** Draws it anew, not larger than it may be. */
  shrink(file: Blob, size: Picture): Promise<Blob>;
  /** The picture isn't shown any more. */
  forget(shown: Picture): void;
}

/** A picture that isn't there yet, such as one of another place that has to be read first. */
export interface Coming {
  readonly name: string;
  /** `null`: it didn't come along. Its place is marked until somebody gives the picture, or takes the mark away. */
  readonly file: Blob | (() => Promise<Blob>) | null;
  /** What the part has besides the picture. */
  readonly more?: Pick<Part, 'alt' | 'width'>;
}

/** Where pictures come to: a gap in the text, or in the place of another picture. */
export type Where = Gap | { readonly replace: string };

interface Item {
  readonly id: string;
  /** Who was first is above. */
  readonly order: number;
  from: Coming;
  file: Blob | undefined;
  hold: Hold;
  above: boolean;
  instead: boolean;
  readonly replace: boolean;
  /** What stood in the text when it came: if undo and redo bring that back, it isn't new. */
  readonly there: ReadonlySet<string>;
  /** What was put between it and its part since: a line that was pasted there. */
  readonly between: Set<string>;
  state: Upload['state'];
  progress: number | undefined;
  code: string | undefined;
  preview: Picture | undefined;
  /** What is sent, when it is as small as it has to be. */
  small: Blob | undefined;
  /** The id it is stored under, when it only waits for the text. */
  stored: string | undefined;
  abort: AbortController;
  /** What the application was told, until something changes. */
  told: Upload | undefined;
}

/** How many are sent at once. One is made smaller at a time: that takes memory and the processor. */
const lanes = 2;
const refused = 'File.TypeNotAllowed';
const missing = 'File.Missing';

/**
 * How wide a picture is that somebody puts in, in percent of the text. An upright photo is as wide as leaves it lower than the text
 * is wide, so it can be seen at once and fits on half a page. Nothing for all others.
 */
function widthOf({ width, height }: Picture): number | undefined {
  const fits = (percent: number): boolean => (height / width) * percent <= 90;
  return height <= 600 || fits(100) ? undefined : ([75, 50].find(fits) ?? 25);
}

/**
 * Pictures on their way into a text. Their places follow all changes, and the text hears of a picture only when it is stored:
 * so it can be saved while one is on its way, and undo never meets one that isn't there.
 */
export class Uploads {
  private items: Item[] = [];
  /** Those whose place was taken out: undo may bring it back, and them with it. */
  private away: Item[] = [];
  /** The parts that came here, by who was first: another one that comes to the same place has to know. */
  private readonly came = new Map<string, number>();
  /** What is shown of the pictures that came, until the application shows its own. */
  private readonly shown = new Map<string, Picture>();
  private count = 0;
  private storing = false;

  constructor(
    private readonly session: Session,
    private readonly o: {
      /** Asked each time: an application may give it later. */
      readonly send: () => SendPicture | undefined;
      readonly tools: PictureTools;
      /** Something about them is another thing now. */
      readonly changed: () => void;
      /** Whether the text cannot take one just now, such as in the middle of a word: `wake` says when it can. */
      readonly waits: () => boolean;
      /** A picture is in the text now. */
      readonly stored: () => void;
      readonly lost: (lost: Lost) => void;
      readonly failed: (e: unknown) => void;
    },
  ) {}

  /** All of them, in their order. */
  get all(): readonly Upload[] {
    return this.items.map((i) => this.say(i));
  }

  /** Whether one is on its way that may still come. */
  get busy(): boolean {
    return this.items.some((i) => i.state !== 'failed');
  }

  /** Whether a picture can come in at all. */
  get may(): boolean {
    const { session } = this;
    return (
      !session.readOnly &&
      !session.foreign &&
      !!this.o.send() &&
      allowsKind(session.state.setting.rules, { kind: 'image' })
    );
  }

  /** What a stored picture looks like, if it came from here. */
  look(image: string): Picture | undefined {
    return this.shown.get(image);
  }

  /** The gap for pictures that somebody puts in: at a place, or where the caret is. */
  gap(at?: Point): Gap {
    const { state } = this.session;
    return gapOf(at ? { ...state, selection: caret(at) } : state, true);
  }

  /** Takes pictures in. Gives those that are on their way now; what is too much, or can't come in, is said. */
  add(files: readonly Coming[], where: Where, lost = nothingLost()): readonly Upload[] {
    const { session } = this;
    const { parts } = session.state;
    const replace = 'replace' in where;
    const id = replace ? where.replace : where.part;
    const mark = replace && this.may ? this.items.find((i) => i.id === id && i.state === 'failed') : undefined;
    if (mark && files[0]?.file) return [this.give(mark, files[0])];
    const part = parts[indexOf(parts, id)];
    const may = this.may && part && (!replace || part.kind === 'image');
    const there = parts.filter((p) => p.image !== undefined).length + this.items.filter((i) => !i.replace).length;
    const room = !may ? 0 : replace ? 1 : limits.images - there;
    const taken = files.slice(0, Math.max(0, room));
    // one that didn't come along was counted where it was read
    lost.pictures += files.slice(taken.length).filter((f) => f.file).length;
    if (!part) return [];
    const above = !replace && where.above;
    const now = new Set(parts.map((p) => p.id));
    const items = taken.map((from): Item => ({
      id: newId(),
      order: this.count++,
      from,
      file: undefined,
      // at the end of a line, so that it stays below what comes from it; an object has one place on each side
      hold: session.hold({ part: id, at: above || replace ? 0 : part.runs ? lengthOfRuns(part.runs) : 1 }),
      above,
      instead: !replace && where.instead,
      replace,
      there: now,
      between: new Set(),
      state: from.file ? 'waiting' : 'failed',
      progress: undefined,
      code: from.file ? undefined : missing,
      preview: undefined,
      small: undefined,
      stored: undefined,
      abort: new AbortController(),
      told: undefined,
    }));
    this.items.push(...items);
    if (items.length) this.o.changed();
    for (const item of items) void this.begin(item);
    return items.map((i) => this.say(i));
  }

  /** Gives one that failed, or didn't come along, another file. */
  private give(item: Item, { name, file }: Coming): Upload {
    if (item.preview) this.o.tools.forget(item.preview);
    Object.assign(item, { from: { ...item.from, name, file }, file: undefined, small: undefined, preview: undefined });
    this.retry(item);
    return this.say(item);
  }

  /** Where a picture stands that is on its way, above or below which part, and how wide it will be. */
  spot(id: string):
    | {
        readonly part: string;
        readonly above: boolean;
        readonly replace: boolean;
        readonly width: number | undefined;
      }
    | undefined {
    const item = this.items.find((i) => i.id === id);
    if (!item) return undefined;
    const { above, replace } = item;
    const { part } = item.hold.point;
    const { parts } = this.session.state;
    const width = replace ? parts[indexOf(parts, part)]?.width : this.width(item);
    return { part: replace ? part : this.beside(item), above, replace, width };
  }
  private width({ from, preview }: Item): number | undefined {
    return from.more?.width ?? (preview && widthOf(preview));
  }

  /** The part that it comes above or below: past what was put there since, and past pictures that stand before it. */
  private beside({ hold, above, order, between }: Item): string {
    const { parts } = this.session.state;
    let i = indexOf(parts, hold.point.part);
    for (;;) {
      const next = parts[i + (above ? -1 : 1)];
      const came = next && this.came.get(next.id);
      const past = came === undefined ? next && between.has(next.id) : above ? came > order : came < order;
      if (!past) return parts[i]?.id ?? '';
      i += above ? -1 : 1;
    }
  }

  /** The text is another one now. What is put below a line comes above the picture there; who lost their place are given up. */
  follow({ steps, before }: Change): void {
    const { selection } = before;
    const at = selection.kind === 'text' ? selection.head.part : selection.part;
    for (const step of steps)
      if (step.do === 'insert' && !this.storing)
        for (const { hold, above, between, there } of this.items)
          if (above ? at === hold.point.part : step.after === hold.point.part || between.has(step.after ?? ''))
            for (const p of step.parts) if (!there.has(p.id)) between.add(p.id);
    const gone = this.items.filter((i) => i.hold.gone);
    if (gone.length) this.drop(gone, true);
    const back = this.away.filter((i) => !i.hold.gone);
    if (!back.length) return;
    this.away = this.away.filter((i) => i.hold.gone);
    this.items.push(...back);
    for (const item of back) {
      item.abort = new AbortController();
      if (item.state === 'failed' || item.stored !== undefined) continue;
      Object.assign(item, { state: 'waiting', progress: undefined, told: undefined });
      if (!item.preview) void this.begin(item);
    }
    this.o.changed();
    // the change is still being told: a picture that is stored already comes right after it
    void Promise.resolve().then(() => {
      this.wake();
      this.go();
    });
  }

  /** The text can be changed again: what waited for it comes. */
  wake(): void {
    for (const item of [...this.items]) if (item.stored !== undefined) this.store(item, item.stored);
  }

  /** Gives all of them up, and what is remembered of the text they came into. */
  clear(): void {
    this.drop([...this.items, ...this.away.splice(0)]);
    this.came.clear();
    for (const shown of this.shown.values()) this.o.tools.forget(shown);
    this.shown.clear();
  }

  /** Gives some up. `away`: only for now. */
  private drop(items: readonly Item[], away = false): void {
    if (!items.length) return;
    this.items = this.items.filter((i) => !items.includes(i));
    if (away) this.away.push(...items);
    for (const { abort, hold, preview } of items) {
      abort.abort();
      if (away) continue;
      hold.release();
      if (preview) this.o.tools.forget(preview);
    }
    this.o.changed();
    this.go();
  }

  private say(item: Item): Upload {
    const { id, from, state, progress, code, preview } = item;
    return (item.told ??= {
      id,
      name: from.name,
      state,
      ...(progress === undefined ? {} : { progress }),
      ...(code === undefined ? {} : { code }),
      ...(preview ? { preview } : {}),
      retry: () => {
        this.retry(item);
      },
      cancel: () => {
        if (this.items.includes(item)) this.drop([item]);
      },
    });
  }

  private put(item: Item, now: Partial<Pick<Item, 'state' | 'progress' | 'code' | 'preview'>>): void {
    Object.assign(item, now);
    item.told = undefined;
    if (this.items.includes(item)) this.o.changed();
  }

  private retry(item: Item): void {
    if (item.state !== 'failed' || !this.items.includes(item) || !item.from.file) return;
    item.abort = new AbortController();
    this.put(item, { state: 'waiting', code: undefined, progress: undefined });
    if (item.preview) this.go();
    else void this.begin(item);
  }

  /** Something didn't work. Whoever gave the picture up doesn't want to hear of it. */
  private fail(item: Item, code: string, { signal }: AbortController): void {
    if (!signal.aborted) this.put(item, { state: 'failed', code, progress: undefined });
    this.go();
  }

  /** Reads the picture and looks how large it is, so that its box has the right size from the start. */
  private async begin(item: Item): Promise<void> {
    const { from, abort } = item;
    if (!from.file) return;
    try {
      item.file ??= typeof from.file === 'function' ? await from.file() : from.file;
    } catch (e) {
      this.fail(item, codeOf(e), abort);
      return;
    }
    try {
      const preview = await this.o.tools.look(item.file);
      if (abort.signal.aborted) this.o.tools.forget(preview);
      else {
        this.put(item, { preview });
        this.go();
      }
    } catch {
      this.fail(item, refused, abort);
    }
  }

  /** Lets those go on that can. */
  private go(): void {
    const there = this.items.filter((i) => i.state === 'waiting' && i.file);
    // who chose three pictures sees them come in that order: looking at one takes a moment, and not the same for each
    const first = there.findIndex((i) => !i.preview);
    const waiting = first < 0 ? there : there.slice(0, first);
    const ready = waiting.filter((i) => i.small);
    const free = Math.max(0, lanes - this.items.filter((i) => i.state === 'sending').length);
    for (const item of ready.splice(0, free)) void this.send(item);
    const [next] = waiting.filter((i) => !i.small);
    // not more of them in the memory than are sent soon
    if (next && ready.length < lanes && !this.items.some((i) => i.state === 'shrinking')) void this.shrink(next);
  }

  private async shrink(item: Item): Promise<void> {
    const { file, preview, abort } = item;
    if (!preview || !file) return;
    this.put(item, { state: 'shrinking' });
    try {
      item.small = await this.o.tools.shrink(file, preview);
    } catch (e) {
      this.fail(item, codeIn(e) ?? refused, abort);
      return;
    }
    if (abort.signal.aborted) return;
    this.put(item, { state: 'waiting' });
    this.go();
  }

  private async send(item: Item): Promise<void> {
    const { small, abort, from } = item;
    const send = this.o.send();
    if (!small) return;
    if (!send) {
      this.fail(item, 'Network', abort);
      return;
    }
    this.put(item, { state: 'sending' });
    const progress = (part: number): void => {
      if (!abort.signal.aborted && item.state === 'sending')
        this.put(item, { progress: Math.min(1, Math.max(0, part)) });
    };
    let image: string;
    try {
      image = await send(small, { name: from.name, signal: abort.signal, progress });
    } catch (e) {
      this.fail(item, codeOf(e), abort);
      return;
    }
    if (abort.signal.aborted) return;
    item.stored = image;
    this.put(item, { progress: 1 });
    this.store(item, image);
  }

  /** The picture is stored: now it comes into the text, as a step of its own. */
  private store(item: Item, image: string): void {
    // whoever hears of it may do something that calls this again
    if (this.storing || this.o.waits() || !this.items.includes(item)) return;
    if (item.hold.gone) {
      this.drop([item], true);
      return;
    }
    this.storing = true;
    try {
      const { session } = this;
      const { state } = session;
      const { from, small } = item;
      const change = changeOf(state);
      const { selection } = state;
      let part = item.hold.point.part;
      if (item.replace) change.set(part, { image });
      else if (this.hasRoom()) {
        part = newId();
        const gap = { part: this.beside(item), above: item.above, instead: item.instead };
        const width = this.width(item);
        putIn(change, gap, { id: part, kind: 'image', image, ...from.more, ...(width ? { width } : {}) });
        // who writes goes on writing
        if (!gap.instead) change.select(selection);
        this.came.set(part, item.order);
        if (!change.part(gap.part)) this.stay(gap.part, part, item.order);
      } else this.o.lost({ ...nothingLost(), pictures: 1 });
      const { preview } = item;
      item.preview = undefined;
      // the same picture a second time has an address already
      if (small && preview && change.steps.length && !this.shown.has(image)) this.shown.set(image, preview);
      else if (preview) this.o.tools.forget(preview);
      this.items = this.items.filter((i) => i !== item);
      item.hold.release();
      if (change.steps.length) session.commit(change);
    } catch (e) {
      this.o.failed(e);
    } finally {
      this.storing = false;
    }
    this.o.stored();
    this.o.changed();
    this.wake();
    this.go();
  }

  /** An empty paragraph went for the first picture that came. The others that stood for it stand above or below that one now. */
  private stay(gone: string, part: string, order: number): void {
    for (const item of this.items)
      if (item.hold.point.part === gone && item.order !== order) {
        item.hold.release();
        item.above = item.order < order;
        item.instead = false;
        item.hold = this.session.hold({ part, at: item.above ? 0 : 1 });
      }
  }

  private hasRoom(): boolean {
    const { parts, setting } = this.session.state;
    return (
      allowsKind(setting.rules, { kind: 'image' }) && parts.filter((p) => p.image !== undefined).length < limits.images
    );
  }
}

/** The code that an error brings along. */
const codeIn = (e: unknown): string | undefined => {
  const code = typeof e === 'object' && e !== null && 'code' in e ? e.code : undefined;
  return typeof code === 'string' && code ? code : undefined;
};
/** Why an application didn't take it. */
const codeOf = (e: unknown): string => codeIn(e) ?? 'Network';
