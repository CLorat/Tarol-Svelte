import type { Look } from '../form/types.js';
import type { Change, Origin, State } from './change.js';
import { changeOf } from './change.js';
import { caret, isCaret, samePlace, sameSelection, type TextSelection } from './point.js';
import { textOfRuns } from './runs.js';
import { invert, type Step } from './steps.js';

/** Changes that one undo takes back together. */
interface Group {
  steps: Step[];
  before: TextSelection;
  after: TextSelection;
  readonly nextBefore: Look | undefined;
  readonly origin: Origin;
  /** When its last change was made. */
  time: number;
  /** How many letters were typed. */
  letters: number;
  /** Whether nothing more goes into it. */
  closed: boolean;
}

const most = 200;
const pause = 1000;
const long = 20;

/** The steps that take others back. */
const back = (steps: readonly Step[]): Step[] => steps.map(invert).reverse();

/** What was done, and what was taken back. */
export class History {
  private undone: Group[] = [];
  private done: Group[] = [];
  /** What had to be put right behind the last undo or redo: it isn't in any group, and goes first when the next one comes. */
  private mended: Step[] = [];

  /** Whether there is something to take back. */
  get canUndo(): boolean {
    return this.done.length > 0;
  }

  /** Whether there is something to do again. */
  get canRedo(): boolean {
    return this.undone.length > 0;
  }

  /** Remembers a change. Typing goes on in one group while it stays in a line, without a jump and without a pause. */
  add(change: Change, time: number): void {
    if (change.steps.length === 0) return;
    this.undone = [];
    const last = this.done.at(-1);
    const steps = [...this.mended, ...change.steps];
    this.mended = [];
    const step = change.steps.at(-1);
    const typed = step?.do === 'text' ? textOfRuns(step.insert) : '';
    if (last && this.goesOn(last, change, time)) {
      last.steps.push(...steps);
      last.after = change.selection;
      last.time = time;
      last.letters += typed.length;
      // a word that a keyboard put right: undo gives back the one there was, and the caret behind it, not selected
      const { before } = last;
      if (typed && change.origin === 'delete' && before.kind === 'text')
        last.before = caret(before.anchor.at > before.head.at ? before.anchor : before.head);
    } else {
      if (last) last.closed = true;
      this.done.push({
        steps,
        before: change.before.selection,
        after: change.selection,
        nextBefore: change.before.next,
        origin: change.origin,
        time,
        letters: typed.length,
        closed: false,
      });
      if (this.done.length > most) this.done.shift();
    }
    const group = this.done.at(-1);
    if (group?.origin === 'type' && group.letters >= long && /\s$/.test(typed)) group.closed = true;
  }

  private goesOn(last: Group, change: Change, time: number): boolean {
    if (last.closed || last.origin !== change.origin) return false;
    // a composition is one, however long it takes: its end closes the group
    if (change.origin === 'compose') return true;
    if (change.origin !== 'type' && change.origin !== 'delete') return false;
    const { selection } = change.before;
    return (
      time - last.time < pause &&
      sameSelection(selection, last.after) &&
      isCaret(selection) &&
      change.steps.every((s) => s.do === 'text' && samePlace(s, selection.head)) &&
      last.steps.every((s) => s.do === 'text')
    );
  }

  /** Nothing more goes into the last group. */
  close(): void {
    const last = this.done.at(-1);
    if (last) last.closed = true;
  }

  /** Takes the last group back. */
  undo(state: State, mend?: (change: Change) => void): Change | undefined {
    const group = this.done.at(-1);
    const change = group && this.go(state, back(group.steps), group.before, group.nextBefore, mend);
    if (group && change) {
      this.done.pop();
      this.undone.push(group);
    }
    return change;
  }

  /** Does the last undone group again. */
  redo(state: State, mend?: (change: Change) => void): Change | undefined {
    const group = this.undone.at(-1);
    const change = group && this.go(state, group.steps, group.after, undefined, mend);
    if (group && change) {
      group.closed = true;
      this.undone.pop();
      this.done.push(group);
    }
    return change;
  }

  /** `mend` brings what comes back into order. If a step doesn't fit, this throws and nothing has happened. */
  private go(
    state: State,
    steps: readonly Step[],
    selection: TextSelection,
    next: Look | undefined,
    mend?: (change: Change) => void,
  ): Change {
    const change = changeOf(state);
    for (const step of [...back(this.mended), ...steps]) change.step(step);
    const count = change.steps.length;
    change.origin = 'undo';
    change.next = next;
    mend?.(change);
    change.select(selection);
    this.mended = change.steps.slice(count);
    return change;
  }
}
