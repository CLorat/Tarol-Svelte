import type { FormattedText, Names, Part } from '../form/types.js';
import type { Kinds, TextRules } from '../form/check.js';
import { newId } from '../form/ids.js';
import { normal, normalPart, partJson } from '../form/normal.js';
import { nothingLost, type Lost } from './allowed.js';
import { changeOf, settingOf, type Change, type Origin, type State } from './change.js';
import { commands as builtin, type Command, type On } from './commands.js';
import { History } from './history.js';
import { finish, mend } from './normalise.js';
import { caret, sameSelection, type Point, type TextSelection } from './point.js';
import { inputRule, linkRule, type InputRule } from './rules.js';
import { sameLook } from './runs.js';
import { map } from './steps.js';

/** A place that follows every change until somebody lets it go. */
export interface Hold {
  /** Where it is now. */
  readonly point: Point;
  /** Whether what it stood in was taken out: it is only the nearest place now. */
  readonly gone: boolean;
  /** Stops following. */
  release(): void;
}

/** What a session needs to know. */
export interface SessionOptions {
  /** The stored text. */
  readonly text: FormattedText;
  /** What the field allows. */
  readonly rules: TextRules;
  /** The own kinds. */
  readonly kinds?: Kinds;
  /** What targets are called. */
  readonly names?: Names;
  /** The commands of an application. */
  readonly commands?: Readonly<Record<string, Command>>;
  /** Signs that a blank turns into something. */
  readonly inputRules?: readonly InputRule[];
  /** The clock, for a test. */
  readonly now?: () => number;
  /** Is called after each change, with what changed. */
  readonly onChange?: (change: Change) => void;
  /** Is called when undo couldn't bring everything back. */
  readonly onLost?: (lost: Lost) => void;
}

/** The parts to begin with: each has an id of its own, and there is one at least. */
function written(text: FormattedText): readonly Part[] {
  const taken = new Set<string>();
  const parts = (text.v === 1 ? text.parts : []).map((p) => {
    const id = p.id && !taken.has(p.id) ? p.id : newId();
    taken.add(id);
    return normalPart(id === p.id ? p : { ...p, id });
  });
  return parts.length ? parts : [normalPart({ id: newId(), kind: 'paragraph', runs: [] })];
}

const free = new Set(['select', 'selectAll']);

/** A text that is being written, without a page: its state, its history and its commands. */
export class Session {
  /** The text and the selection. */
  state: State;
  /** What can be taken back. */
  history = new History();
  /** Whether nothing may be changed. */
  readOnly = false;
  private beside: FormattedText;
  /** Whether the field or the stored text is another one than when the history began. */
  private moved = false;
  private readonly holds = new Set<{ point: Point; gone: boolean; was?: Point | undefined }>();
  private readonly commands: Readonly<Record<string, Command>>;
  private readonly now: () => number;

  constructor(private readonly options: SessionOptions) {
    this.commands = { ...builtin, ...options.commands };
    this.now = options.now ?? ((): number => performance.now());
    [this.beside, this.state] = this.begin(options.text, options);
  }

  private begin(
    text: FormattedText,
    { rules, kinds = {}, names = {} }: Pick<SessionOptions, 'rules' | 'kinds' | 'names'>,
  ): [FormattedText, State] {
    const beside = normal(text);
    const state: State = {
      parts: written(text),
      selection: caret({ part: '', at: 0 }),
      setting: settingOf(rules, kinds, names, beside.parts),
    };
    return [beside, changeOf(state).select(state.selection).after];
  }

  /** Begins with another text: nothing of the old one stays, not its history either. */
  load(text: FormattedText): void {
    [this.beside, this.state] = this.begin(text, this.state.setting);
    this.history = new History();
    this.moved = false;
    for (const hold of this.holds) {
      hold.point = { part: this.state.parts[0]?.id ?? '', at: 0 };
      hold.gone = true;
      hold.was = undefined;
    }
  }

  /** Whether a newer version wrote the text in another form: it can't be changed here, only kept. */
  get foreign(): boolean {
    return this.beside.v !== 1;
  }

  /** The text as it would be stored now. */
  stored(): FormattedText {
    if (this.foreign) return this.beside;
    return normal({ ...this.beside, parts: this.state.parts });
  }

  /** The text that was stored last. */
  get last(): FormattedText {
    return this.beside;
  }

  /** The text is stored now: what it has may stay from here on. The history stays. */
  saved(text: FormattedText): void {
    this.beside = normal(text);
    this.rules(this.state.setting.rules);
  }

  /** The field allows something else now, or targets have other names. */
  rules(rules: TextRules, names: Names = this.state.setting.names): void {
    this.moved = true;
    this.state = { ...this.state, setting: settingOf(rules, this.state.setting.kinds, names, this.beside.parts) };
  }

  private changeFor(name: string, arg: unknown, asking = false): Change | undefined {
    if ((this.readOnly || this.foreign) && !free.has(name)) return undefined;
    if (name === 'undo') return this.history.canUndo ? changeOf(this.state) : undefined;
    if (name === 'redo') return this.history.canRedo ? changeOf(this.state) : undefined;
    return Object.hasOwn(this.commands, name) ? this.commands[name]?.run(this.state, arg, asking) : undefined;
  }

  /** Makes the change of a command for a state, without keeping it. */
  make(name: string, arg: unknown, state: State): Change | undefined {
    return Object.hasOwn(this.commands, name) && !this.readOnly && !this.foreign
      ? this.commands[name]?.run(state, arg)
      : undefined;
  }

  /** Whether a command can be done now: it is made, but not kept, so the answer is never another one than `run`'s. */
  can(name: string, arg?: unknown): boolean {
    // what a line gets may be taken back by the field: only then all of them are asked
    for (const asking of [true, false]) {
      const change = this.changeFor(name, arg, asking);
      if (!change) return false;
      if (name === 'undo' || name === 'redo' || free.has(name) || !this.isNothing(finish(change))) return true;
    }
    return false;
  }

  /** Whether a change leaves all as it is, also one that was taken back because the field doesn't allow it. */
  private isNothing(change: Change): boolean {
    const { parts } = this.state;
    return (
      (change.parts === parts ||
        (change.parts.length === parts.length &&
          change.parts.every((p, i) => {
            const was = parts[i];
            return was === p || (was !== undefined && partJson(was) === partJson(p));
          }))) &&
      sameSelection(change.selection, this.state.selection) &&
      sameLook(change.next, this.state.next)
    );
  }

  /** Whether a command is on for what is selected. */
  on(name: string, arg?: unknown): On {
    return (Object.hasOwn(this.commands, name) && this.commands[name]?.on?.(this.state, arg)) ?? false;
  }

  /** Does a command. False if it can't be done here. */
  run(name: string, arg?: unknown, origin?: Origin): boolean {
    if ((this.readOnly || this.foreign) && !free.has(name)) return false;
    if (name === 'undo' || name === 'redo') {
      const lost = nothingLost();
      const change = this.history[name](
        this.state,
        this.moved
          ? (now): void => {
              mend(now, lost);
            }
          : undefined,
      );
      if (!change) return false;
      this.keep(change, false);
      this.options.onLost?.(lost);
      return true;
    }
    const change = this.changeFor(name, arg);
    if (!change) return false;
    if (origin) change.origin = origin;
    const done = !this.isNothing(finish(change)) || free.has(name);
    if (done) this.keep(change);
    return done;
  }

  /** Brings a change to its end and keeps it. */
  commit(change: Change, lost?: Lost): void {
    this.keep(finish(change, lost));
  }

  /**
   * Keeps a change as it is: undo, and what somebody still composes, isn't brought into order. `record`: whether one can take
   * it back.
   */
  keep(change: Change, record = true): void {
    const { before } = change;
    if (change.steps.length === 0 && !sameSelection(change.selection, before.selection)) change.next = undefined;
    for (const hold of this.holds)
      for (const step of change.steps) {
        const { was } = hold;
        if (was && step.do === 'insert' && step.parts.some((p) => p.id === was.part)) {
          // undo brought back what it stood in
          Object.assign(hold, { point: was, gone: false, was: undefined });
          continue;
        }
        const { point, gone } = map(hold.point, step, 1);
        if (gone && !hold.gone && step.do === 'remove') hold.was = hold.point;
        hold.point = point;
        hold.gone ||= gone;
      }
    this.state = change.after;
    if (record) this.history.add(change, this.now());
    this.options.onChange?.(change);
  }

  /**
   * What typed signs make of themselves, called after somebody typed: signs before a blank a list or a heading, an address with
   * something behind it a link. `typed` ends with what came last, a line break for Enter.
   */
  afterTyped(typed: string): boolean {
    const last = typed.at(-1) ?? '';
    const change =
      (last === ' ' ? inputRule(this.state, this.options.inputRules, this.commands) : undefined) ??
      linkRule(this.state, last);
    if (!change) return false;
    this.commit(change);
    return true;
  }

  /** Selects something without asking anybody. */
  select(selection: TextSelection): void {
    this.run('select', selection);
  }

  /** A place that follows all changes. */
  hold(point: Point): Hold {
    const hold = { point, gone: false, was: undefined, release: (): void => void this.holds.delete(hold) };
    this.holds.add(hold);
    return hold;
  }
}
