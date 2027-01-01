import { check, type TextError, type TextRules } from './form/check.js';
import { drawsOf, guarded, kindsOf, type Extension } from './extension.js';
import type { FormattedText, Names, Part, Run } from './form/types.js';
import { nothingLost, type Lost } from './model/allowed.js';
import { isLine, type Change } from './model/change.js';
import type { commands } from './model/commands.js';
import { type On } from './model/commands.js';
import { keys, type KeyCommand } from './model/keys.js';
import { caret, isCaret, lineAt, samePlace, sameSelection, type Point, type TextSelection } from './model/point.js';
import { textOfRuns } from './model/runs.js';
import { Session, type Hold } from './model/session.js';
import { toolsOf } from './pictures/shrink.js';
import { Uploads } from './pictures/uploads.js';
import { Page } from './view/page.js';
import { style, type Styles } from './view/style.js';
import type { AskedKey, BoxOf, CommandArgs, Opened } from './model/args.js';
import type { DrawUpload, Picture, PictureLimits, SendPicture, Upload } from './pictures.js';

export type { Drawing, Drawn, Draw, BlockKind, InlineKind, Extension, PasteRule, ToolbarEntry } from './extension.js';
export type { TextError, TextRules, KindCheck } from './form/check.js';
export type { Cell, Column, Data, FormattedText, Json, Line, Look, Names, Part, Row, Run } from './form/types.js';
export type { Lost } from './model/allowed.js';
export { Change, changeOf, type Block, type Origin, type TextRange, type Setting, type State } from './model/change.js';
export type { Kinds } from './form/check.js';
export type { Command, On } from './model/commands.js';
export type { KeyCommand } from './model/keys.js';
export type { CellPlace, Place, Point, TextSelection } from './model/point.js';
export type { InputRule } from './model/rules.js';
export type { Hold } from './model/session.js';
export type {
  ColumnCells,
  LinesStep,
  Members,
  MoveStep,
  PartsStep,
  SetStep,
  SplitStep,
  Step,
  TableMoveStep,
  TableStep,
  TextStep,
} from './model/steps.js';
export type { Styles } from './view/style.js';
export type { AskedKey, BoxOf, CommandArgs, Opened, TableOp } from './model/args.js';
export type { DrawUpload, Picture, PictureLimits, SendPicture, Sending, Upload, UploadDrawing } from './pictures.js';

/**
 * What an editor needs, and whom it tells. Functions, `scope` and `pictures` are read when they are needed, so a getter may give
 * another one later; all else is read once, or has a setter at the editor.
 */
export interface EditorOptions {
  /** The text as it is stored. */
  readonly text: FormattedText;
  /** What the field allows. */
  readonly rules: TextRules;
  /** The name of the field for a screen reader. */
  readonly label: string;
  /** What targets are called, and as `image` the pictures that have no description. */
  readonly names?: Names;
  /** Own kinds, commands and keys of the application. */
  readonly extensions?: readonly Extension[];
  /** What the styles of paragraphs and of text look like, by their key. */
  readonly styles?: Styles;
  /** The language of the text, for the spelling. */
  readonly lang?: string | undefined;
  /** Whether it can only be read now, for example while it is saved. */
  readonly readOnly?: boolean;
  /** Where the ids of pictures count: a picture isn't pasted into an editor of another scope. */
  readonly scope?: string | undefined;
  /** Where a picture is. */
  readonly image?: ((id: string) => Promise<Picture>) | undefined;
  /** Stores a picture. Without it no picture can come in, only move and go. */
  readonly upload?: SendPicture | undefined;
  /** How large a picture may be when it is sent. */
  readonly pictures?: PictureLimits | undefined;
  /** The picture itself of an id from another `scope`: it is pasted from there, and is stored here anew. Without it it is left out. */
  readonly pictureOf?: ((id: string, scope: string) => Promise<Blob>) | undefined;
  /** Draws a picture on its way. Without it there is only a bar. */
  readonly drawUpload?: DrawUpload | undefined;
  /** The text changed. */
  readonly onChange?: () => void;
  /** Something else is selected, or the look for what is typed next is another one. */
  readonly onSelect?: () => void;
  /** An object, such as a picture, was selected or went. For a screen reader: the page itself says neither. */
  readonly onObject?: (what: 'selected' | 'removed', part: Part) => void;
  /** Something wasn't allowed here and was left out of a paste, or of what undo brings back into a text that was saved since. */
  readonly onLost?: (lost: Lost) => void;
  /** Something failed: an own kind that throws, a picture that isn't there. The text is whole. */
  readonly onError?: (error: unknown) => void;
  /** Ctrl+click on a target or a link. Without it a link opens in a new tab. */
  readonly onFollow?: ((run: Run) => void) | undefined;
  /** A picture on its way came, went on, failed, was stored or went. */
  readonly onUploads?: () => void;
  /** Somebody typed `@`, went on, or is done with it: then `null`. */
  readonly onAsked?: (asked: Asked | null) => void;
  /** A key while a question is open. True if it was used, for the list of what was found. */
  readonly onAskedKey?: (key: AskedKey) => boolean;
  /** Somebody asks by a key for the toolbar (Alt+F10), an address (Ctrl+K), or what a picture or a table has (F2). */
  readonly onOpen?: (what: Opened) => void;
  /** The page shows what the text is: what stands beside parts of it may have to move. */
  readonly onDrawn?: () => void;
  /** How many pixels of the window something else covers, such as a toolbar: the caret isn't left there. */
  readonly covered?: () => { readonly above: number; readonly below: number };
}

/** An open question: somebody typed `@` and looks for a target. */
export interface Asked {
  /** The kinds of targets that the field allows. */
  readonly targets: readonly string[];
  /** What was typed behind the `@`. */
  readonly words: string;
}

/** A command of the editor with what it takes, or one of the application's own. */
export interface Commanded {
  /** One of the editor's own. */
  <K extends keyof CommandArgs>(
    name: K,
    ...arg: undefined extends CommandArgs[K] ? [arg?: CommandArgs[K]] : [arg: CommandArgs[K]]
  ): boolean;
  /** One of an extension: whether its argument is right is for it to say. */
  <K extends string>(name: K extends keyof CommandArgs ? never : K, arg?: unknown): boolean;
}

/** A text that can be written in. */
export interface Editor {
  /** Puts the text into an element. Gives what takes it out again. */
  mount(host: HTMLElement): () => void;
  /** The text as it would be stored now: in normal form, without empty paragraphs at the end. */
  stored(): FormattedText;
  /** The parts as they are while somebody writes. */
  parts(): readonly Part[];
  /** What is selected. */
  selection(): TextSelection;
  /** Does a command. False if it can't be done here. */
  readonly run: Commanded;
  /** Whether a command can be done here. */
  readonly can: Commanded;
  /** Whether a command is on for what is selected, `mixed` if for a part of it. */
  on(name: string, arg?: unknown): On;
  /** Begins with another text. The history of the old one goes. */
  load(text: FormattedText): void;
  /** The text is stored now, and what it has may stay from here on. The history stays. */
  saved(text: FormattedText): void;
  /** A place that follows all changes, for something that comes later. */
  hold(point: Point): Hold;
  /** What would keep the text from being saved. What was stored already may stay, although the field no longer allows it. */
  errors(): TextError[];
  /**
   * All that the field doesn't allow, also what was stored like that: a list for somebody who has the time, never a refusal.
   * Without what a newer version wrote, about which nobody can do anything here.
   */
  toDos(): TextError[];
  /** The open question of `@`. */
  asked(): Asked | null;
  /** Ends the question of `@`. What was typed stays. */
  closeAsked(): void;
  /**
   * Sends pictures, and puts them at a place, or where the caret is; or one in the place of another, which may be one on its way
   * that failed.
   */
  upload(files: readonly Blob[], where?: { readonly at?: Point } | { readonly replace: string }): readonly Upload[];
  /** The pictures on their way, those that failed among them. */
  readonly uploads: readonly Upload[];
  /** Whether a picture is on its way. One that failed isn't. */
  readonly busy: boolean;
  /** Where what somebody drags over the text would come to. */
  marker(): Point | null;
  /** Where something is in the window. */
  box(of: BoxOf): DOMRect | undefined;
  /** The element with the text, for attributes that say what belongs to it. Its content is the editor's. */
  readonly element: HTMLElement | undefined;
  /** Whether it can only be read now. */
  readOnly: boolean;
  /** What the field allows. */
  rules: TextRules;
  /** What targets are called. */
  names: Names;
  /** What the styles look like. */
  styles: Styles;
  /** Puts the caret where it was. */
  focus(): void;
  /** Brings the caret into view if somebody writes, for when something covers it now: a list, or a phone's keyboard. */
  reveal(): void;
  /** Shows the part or the cell of an error, and puts the caret there. */
  goTo(path: string): void;
  /** Reads what the page has and nobody read yet. Commands and `stored` do it themselves. */
  flush(): void;
  /** Lets everything go. */
  destroy(): void;
}

const quiet = new Set(['select', 'selectAll']);
const news = new Set(['UnknownKind', 'UnknownMember', 'NewerPart', 'Version'].map((code) => `Text.${code}`));
const isNews = ({ code }: TextError): boolean => news.has(code);

/** Makes an editor. It needs no page until it is mounted. */
export function createEditor(o: EditorOptions): Editor {
  const failed = (e: unknown): void => {
    if (o.onError) o.onError(e);
    else reportError(e);
  };
  const extensions = guarded(o.extensions ?? [], failed);
  let page: Page | undefined;
  let styles = o.styles ?? {};
  let unstyle: (() => void) | undefined;
  let unmount: (() => void) | undefined;
  let question: Hold | undefined;
  let textChanged = false;
  let selected = false;
  let telling = false;
  const objects: ['selected' | 'removed', Part][] = [];

  const tell = (lost: Lost): void => {
    if (Object.values(lost).some((n) => n > 0)) o.onLost?.(lost);
  };
  const session = new Session({
    text: o.text,
    rules: o.rules,
    kinds: kindsOf(extensions),
    names: o.names ?? {},
    commands: Object.assign({}, ...extensions.map((e) => e.commands ?? {})) as typeof commands,
    inputRules: extensions.flatMap((e) => e.inputRules ?? []),
    onChange(change) {
      if (change.steps.length) textChanged = true;
      selected = true;
      const { selection } = change;
      for (const step of change.steps)
        if (step.do === 'remove')
          for (const p of step.parts) if (!p.runs && !change.part(p.id)) objects.push(['removed', p]);
      if (selection.kind === 'part' && !sameSelection(selection, change.before.selection)) {
        const part = change.part(selection.part);
        if (part) objects.push(['selected', part]);
      }
      ask(change);
      uploads.follow(change);
    },
    onLost: tell,
  });
  session.readOnly = o.readOnly ?? false;
  const uploads: Uploads = new Uploads(session, {
    send: () => o.upload,
    tools: toolsOf(
      () => document,
      () => o.pictures,
    ),
    changed() {
      page?.uploads();
      o.onUploads?.();
    },
    stored() {
      finish();
    },
    waits: () => session.readOnly || (page?.composing ?? false),
    lost: tell,
    failed,
  });
  const table: Record<string, KeyCommand> = { ...keys };
  for (const e of extensions)
    for (const [name, what] of Object.entries(e.keys ?? {})) table[name] = typeof what === 'string' ? [what] : what;

  /** Tells who listens. What they do in answer is told once more, not within. */
  const done = (): void => {
    if (telling) return;
    telling = true;
    try {
      while (textChanged || selected) {
        const changed = textChanged;
        textChanged = selected = false;
        if (changed) o.onChange?.();
        tellAsked();
        for (const [what, part] of objects.splice(0)) o.onObject?.(what, part);
        o.onSelect?.();
      }
    } finally {
      telling = false;
    }
  };

  // --- "@"

  const textIn = (parts: readonly Part[], { at, to }: { readonly at: Point; readonly to: Point }): string =>
    textOfRuns(lineAt(parts, at)?.runs ?? []).slice(at.at, to.at);

  const close = (): void => {
    question?.release();
    question = undefined;
  };
  let told: string | undefined;
  const tellAsked = (): void => {
    const now = asked();
    if (now?.words === told) return;
    told = now?.words;
    o.onAsked?.(now);
  };
  /** The place of the sign and what stands behind it up to the caret, if the question is still open. */
  const open = (): { readonly at: Point; readonly to: Point; readonly words: string } | undefined => {
    const { parts, selection } = session.state;
    if (!question) return undefined;
    const at = question.point;
    const text = textOfRuns(lineAt(parts, at)?.runs ?? []);
    if (
      !question.gone &&
      isCaret(selection) &&
      samePlace(selection.head, at) &&
      selection.head.at > at.at &&
      text[at.at] === '@'
    ) {
      const words = text.slice(at.at + 1, selection.head.at);
      if (words.length <= 60 && !/[\n\ufffc]/.test(words)) return { at, to: selection.head, words };
    }
    return undefined;
  };
  const asked = (): Asked | null => {
    const now = open();
    return now ? { targets: session.state.setting.rules.targets ?? [], words: now.words } : null;
  };
  function ask(change: Change): void {
    if (question && !open()) close();
    const last = change.steps.at(-1);
    if (last?.do !== 'text' || !['type', 'compose'].includes(change.origin) || !change.setting.rules.targets?.length)
      return;
    const { selection } = change;
    if (!isCaret(selection)) return;
    const { at } = selection.head;
    const line = textOfRuns(change.runs(selection.head));
    // behind a letter it is an address of mail
    if (
      !textOfRuns(last.insert).endsWith('@') ||
      line[at - 1] !== '@' ||
      /[\p{L}\p{N}._-]$/u.test(line.slice(0, at - 1))
    )
      return;
    close();
    question = session.hold({ ...selection.head, at: at - 1 });
  }

  /** The question for an `@` that a button wrote, also behind a letter or before words. */
  const askHere = (): void => {
    const { parts, selection } = session.state;
    if (!isCaret(selection)) return;
    const { head } = selection;
    const at = textOfRuns(lineAt(parts, head)?.runs ?? []).lastIndexOf('@', head.at - 1);
    close();
    if (at >= 0) question = session.hold({ ...head, at });
  };

  const checked = (stored?: FormattedText): TextError[] => {
    page?.flush();
    const { rules, kinds } = session.state.setting;
    return check(rules, session.stored(), { ...(stored ? { stored } : {}), kinds });
  };

  const prepare = (): void => {
    page?.finish();
    page?.flush();
    // what a key selected right before is told late
    page?.read();
  };
  const finish = (scroll = false): void => {
    if (page) page.render(scroll);
    else done();
  };
  const run = (name: string, arg?: unknown): boolean => {
    page?.flush();
    const asking = name === 'insertTarget' ? open() : undefined;
    prepare();
    // a composition ends when the focus goes for a moment, and who hears of that may close the question
    const { parts } = session.state;
    const answered = asking && textIn(parts, asking) === `@${asking.words}` ? asking : undefined;
    let did: boolean;
    if (answered) {
      const { state } = session;
      const change = session.make(name, arg, {
        ...state,
        selection: { kind: 'text', anchor: answered.at, head: answered.to },
      });
      did = !!change;
      if (change) session.commit(change);
      close();
    } else did = session.run(name, arg);
    if (!did) return false;
    if (name === 'ask') askHere();
    finish(!quiet.has(name));
    // from a toolbar with the focus still on a box in the text: the caret is in the text again. Not for the box itself
    if (name !== 'data') page?.back();
    return true;
  };

  return {
    mount(host) {
      unmount?.();
      const mounted = new Page(host, {
        session,
        uploads,
        drawUpload: o.drawUpload,
        get pictureOf() {
          return o.pictureOf;
        },
        draws: drawsOf(extensions),
        kinds: session.state.setting.kinds,
        label: o.label,
        lang: o.lang,
        get scope() {
          return o.scope;
        },
        image: (id) => o.image?.(id),
        key: (name) => (Object.hasOwn(table, name) ? table[name] : undefined),
        run,
        done,
        lost: tell,
        escape() {
          const was = !!open();
          close();
          if (was) o.onSelect?.();
          tellAsked();
          return was;
        },
        askedKey: (name) => !!o.onAskedKey && !!open() && o.onAskedKey(name),
        open(what) {
          o.onOpen?.(what);
          return !!o.onOpen;
        },
        drawn: () => o.onDrawn?.(),
        covered: o.covered,
        paste: extensions.flatMap((e) => e.paste ?? []),
        follow(what) {
          if (o.onFollow) o.onFollow(what);
          else if (what.link) host.ownerDocument.defaultView?.open(what.link, '_blank', 'noopener,noreferrer');
        },
        error: failed,
      });
      unstyle = style(mounted.root, styles);
      page = mounted;
      unmount = (): void => {
        if (page !== mounted) return;
        mounted.flush();
        mounted.destroy();
        unstyle?.();
        page = undefined;
        unmount = undefined;
      };
      return unmount;
    },
    stored() {
      page?.flush();
      return session.stored();
    },
    parts() {
      page?.flush();
      return session.state.parts;
    },
    selection() {
      page?.flush();
      return session.state.selection;
    },
    run,
    can(name: string, arg?: unknown) {
      page?.flush();
      return session.can(name, arg);
    },
    on(name, arg) {
      page?.flush();
      return session.on(name, arg);
    },
    load(text) {
      prepare();
      close();
      uploads.clear();
      session.load(text);
      page?.editable();
      selected = true;
      finish();
    },
    saved: (text) => {
      session.saved(text);
    },
    hold: (point) => session.hold(point),
    errors: () => checked(session.last),
    // what a newer version wrote isn't for anybody here to do
    toDos: () => [...checked(session.last).filter(isNews), ...checked().filter((e) => !isNews(e))],
    asked() {
      page?.flush();
      return asked();
    },
    closeAsked() {
      close();
      tellAsked();
    },
    upload(files, where = {}) {
      prepare();
      const lost = nothingLost();
      const to = 'replace' in where ? where : uploads.gap('at' in where ? where.at : undefined);
      const all = files.map((file) => ({ name: 'name' in file ? String(file.name) : '', file }));
      const began = uploads.add(all, to, lost);
      tell(lost);
      return began;
    },
    get uploads() {
      return uploads.all;
    },
    get busy() {
      return uploads.busy;
    },
    marker: () => page?.marker ?? null,
    box: (of) => page?.box(of === 'asked' ? open()?.at : of),
    get element() {
      return page?.root;
    },
    get readOnly() {
      return session.readOnly;
    },
    set readOnly(yes) {
      if (yes === session.readOnly) return;
      prepare();
      session.readOnly = yes;
      page?.editable();
      uploads.wake();
    },
    get rules() {
      return session.state.setting.rules;
    },
    set rules(rules) {
      page?.flush();
      session.rules(rules);
      selected = true;
      finish();
    },
    get names() {
      return session.state.setting.names;
    },
    set names(names) {
      page?.flush();
      session.rules(session.state.setting.rules, names);
      page?.view.renamed();
      finish();
    },
    get styles() {
      return styles;
    },
    set styles(now) {
      styles = now;
      if (!page) return;
      unstyle?.();
      unstyle = style(page.root, styles);
    },
    focus: () => page?.focus(),
    reveal: () => page?.reveal(),
    goTo(path) {
      const [part = '', row, column] = path.split('/');
      const place = row !== undefined && column !== undefined ? { part, row, column, line: 0 } : { part };
      const { parts, setting } = session.state;
      const there = parts.find((p) => p.id === part);
      // a picture, or a table as a whole, is selected: there is nowhere in it to write
      const whole = row === undefined && there && !isLine(there, setting);
      if (!run('select', whole ? { kind: 'part', part } : caret({ ...place, at: 0 }))) return;
      page?.focus();
      (page?.view.line(place) ?? page?.view.element(part))?.scrollIntoView({ block: 'center', inline: 'nearest' });
    },
    flush() {
      page?.flush();
      page?.read();
      finish();
    },

    destroy() {
      uploads.clear();
      unmount?.();
      close();
    },
  };
}
