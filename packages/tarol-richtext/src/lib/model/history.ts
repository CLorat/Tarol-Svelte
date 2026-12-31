import type { Look } from '../form/types.js';
import type { Change, Origin, State } from './change.js';
import { changeOf } from './change.js';
import { isCaret, samePlace, sameSelection, type Selection } from './point.js';
import { textOfRuns } from './runs.js';
import { invert, type Step } from './steps.js';

/** Changes that one undo takes back together. */
interface Group {
  steps: Step[];
  readonly before: Selection;
  after: Selection;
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

/** What was done, and what was taken back. */
export class History {
  private undone: Group[] = [];
  private done: Group[] = [];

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
    const step = change.steps.at(-1);
    const typed = step?.do === 'text' ? textOfRuns(step.insert) : '';
    if (last && this.goesOn(last, change, time)) {
      last.steps.push(...change.steps);
      last.after = change.selection;
      last.time = time;
      last.letters += typed.length;
    } else {
      if (last) last.closed = true;
      this.done.push({
        steps: [...change.steps],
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
  undo(state: State): Change | undefined {
    const group = this.done.pop();
    if (!group) return undefined;
    this.undone.push(group);
    const change = changeOf(state);
    for (const step of [...group.steps].reverse()) change.step(invert(step));
    return this.end(change, group.before, group.nextBefore);
  }

  /** Does the last undone group again. */
  redo(state: State): Change | undefined {
    const group = this.undone.pop();
    if (!group) return undefined;
    group.closed = true;
    this.done.push(group);
    const change = changeOf(state);
    for (const step of group.steps) change.step(step);
    return this.end(change, group.after, undefined);
  }

  private end(change: Change, selection: Selection, next: Look | undefined): Change {
    change.origin = 'undo';
    change.next = next;
    return change.select(selection);
  }
}
