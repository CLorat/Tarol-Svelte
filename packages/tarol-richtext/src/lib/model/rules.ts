import { allowsKind, limits } from '../form/check.js';
import type { Part } from '../form/types.js';
import { kindMembers } from './allowed.js';
import { changeOf, isLine, type Change, type State } from './change.js';
import { countAt, type Command } from './commands.js';
import { indexOf, isCaret } from './point.js';
import { textOfRuns } from './runs.js';

/** Signs at the start of a paragraph that a blank turns into something. */
export interface InputRule {
  /** What stands before the blank, from the start of the line. */
  readonly at: RegExp;
  /** The command that runs when the signs are gone. */
  readonly run: string;
}

/** What the signs before the blank make of a paragraph. */
function kindOf(state: State, at: number, signs: string): Pick<Part, 'kind' | 'level' | 'start'> | undefined {
  if (signs === '-' || signs === '*') return { kind: 'bullet', level: 1 };
  if (/^#{1,3}$/.test(signs)) return { kind: 'heading', level: signs.length };
  const number = /^(\d{1,4})\.$/.exec(signs);
  const start = Number(number?.[1]);
  if (!number || start < 1 || start > limits.start) return undefined;
  return { kind: 'number', level: 1, ...(countAt(state.parts, at, 1) === start ? {} : { start }) };
}

/**
 * After a blank was typed: signs at the start of a plain paragraph become a list or a heading, if the field allows it. A
 * change of its own, so undo gives the signs back.
 */
export function inputRule(
  state: State,
  own: readonly InputRule[] = [],
  commands: Readonly<Record<string, Command>> = {},
): Change | undefined {
  if (!isCaret(state.selection)) return undefined;
  const { part: id, at } = state.selection.head;
  const i = indexOf(state.parts, id);
  const part = state.parts[i];
  if (!isLine(part, state.setting) || part.kind !== 'paragraph' || part.level || part.style) return undefined;
  const typed = textOfRuns(part.runs).slice(0, at);
  if (!typed.endsWith(' ')) return undefined;
  const signs = typed.slice(0, -1);
  const change = changeOf(state).text({ part: id }, 0, at, []).caret(id, 0);
  change.origin = 'rule';
  const members = kindOf(state, i, signs);
  if (members && allowsKind(state.setting.rules, members, state.setting.stored.get(id)))
    return change.set(id, kindMembers(members.kind, members));
  const rule = own.find((r) => r.at.test(signs));
  const next = rule && commands[rule.run]?.run(change.after);
  return next && change.then(next);
}
