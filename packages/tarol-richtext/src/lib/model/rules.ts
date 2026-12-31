import { allowsKind, hadOf, isAddress, limits } from '../form/check.js';
import type { Part } from '../form/types.js';
import { allowsLink, kindMembers } from './allowed.js';
import { cellOf, within } from './cells.js';
import { changeOf, isLine, type Change, type State } from './change.js';
import { countAt, type Command } from './commands.js';
import { indexOf, isCaret } from './point.js';
import { dressRuns, sliceRuns, textOfRuns } from './runs.js';

/** Signs at the start of a paragraph that a blank turns into something. */
export interface InputRule {
  /** What stands before the blank, from the start of the line. */
  readonly at: RegExp;
  /** The command that runs when the signs are gone. */
  readonly run: string;
}

/** What the signs before the blank make of a paragraph; under an item, of one that belongs to it. */
function kindOf(state: State, at: number, signs: string): Pick<Part, 'kind' | 'level' | 'start'> | undefined {
  const under = state.parts[at]?.level ?? 0;
  const level = under + 1;
  if (level > limits.level) return undefined;
  if (signs === '-' || signs === '*') return { kind: 'bullet', level };
  // a heading would end the list
  if (!under && /^#{1,3}$/.test(signs)) return { kind: 'heading', level: signs.length };
  const number = /^(\d{1,4})\.$/.exec(signs);
  const start = Number(number?.[1]);
  if (!number || start < 1 || start > limits.start) return undefined;
  return { kind: 'number', level, ...(countAt(state.parts, at, level) === start ? {} : { start }) };
}

/**
 * After a blank was typed: signs at the start of a plain paragraph become a list or a heading, if the field allows it; in
 * a paragraph that belongs to an item, a list under it. A change of its own, so undo gives the signs back.
 */
export function inputRule(
  state: State,
  own: readonly InputRule[] = [],
  commands: Readonly<Record<string, Command>> = {},
): Change | undefined {
  // in a cell there are no own blocks
  if (cellOf(state.selection)) return within(state, (s) => inputRule(s));
  if (!isCaret(state.selection)) return undefined;
  const { part: id, at } = state.selection.head;
  const i = indexOf(state.parts, id);
  const part = state.parts[i];
  if (!isLine(part, state.setting) || part.kind !== 'paragraph' || part.style) return undefined;
  const typed = textOfRuns(part.runs).slice(0, at);
  if (!typed.endsWith(' ')) return undefined;
  const signs = typed.slice(0, -1);
  const change = changeOf(state).text({ part: id }, 0, at, []).caret(id, 0);
  change.origin = 'rule';
  const members = kindOf(state, i, signs);
  if (members && allowsKind(state.setting.rules, members, state.setting.stored.get(id)))
    return change.set(id, kindMembers(members.kind, members));
  const rule = part.level ? undefined : own.find((r) => r.at.test(signs));
  const next = rule && commands[rule.run]?.run(change.after);
  return next && change.then(next);
}

const closing: Readonly<Record<string, string>> = { ')': '(', ']': '[', '}': '{' };
/** Signs behind which an address is over, whoever typed them: none of them can stand in one. */
const ends = /[\s"<>»”“’'\]}]$/;

/** The address at the end of some text, without the signs of the sentence around it. */
export function addressIn(
  typed: string,
): { readonly from: number; readonly words: string; readonly address: string } | undefined {
  const [, words = ''] = /(?:^|[\s\ufffc([{"'«»„“”‚‘<>:;,])((?:https?:\/\/|www\.)\S+)$/iu.exec(typed) ?? [];
  let end = words.length;
  for (; end > 0; end--) {
    const last = words[end - 1] ?? '';
    const open = closing[last];
    const count = (sign: string): number => words.slice(0, end).split(sign).length;
    // a bracket belongs to the address if it was opened in it
    if (open ? count(open) >= count(last) : !/[.,;:!?'"’”“»>]/.test(last)) break;
  }
  const said = words.slice(0, end);
  const bare = /^www\./i.test(said);
  const address = bare ? `https://${said}` : said;
  if (!isAddress(address) || (bare && !/^www\.[^\s/?#]+\.\p{L}{2,}([/?#:]|$)/iu.test(said))) return undefined;
  return { from: typed.length - words.length, words: said, address };
}

/**
 * An address that somebody typed becomes a link when a blank, Enter or a closing sign comes behind it. A change of its own, so
 * undo gives the bare words back. `typed` is what came last; a line break for Enter.
 */
export function linkRule(state: State, typed: string): Change | undefined {
  if (cellOf(state.selection)) return within(state, (s) => linkRule(s, typed));
  const { selection, parts, setting } = state;
  if (!isCaret(selection) || !setting.rules.webLinks) return undefined;
  const { part: id, at } = selection.head;
  const i = indexOf(parts, id);
  const split = typed === '\n' && at === 0;
  const part = parts[split ? i - 1 : i];
  if (!isLine(part, setting)) return undefined;
  const before = textOfRuns(part.runs).slice(0, split ? undefined : at - typed.length);
  const sign = split || ends.test(typed);
  // a round bracket may belong to the address: then it isn't over
  const all = addressIn(typed === ')' ? `${before})` : before);
  if (!all || (!sign && (typed !== ')' || all.from + all.words.length > before.length))) return undefined;
  const to = all.from + all.words.length;
  if (sliceRuns(part.runs, all.from, to).some((r) => r.text === undefined || r.link !== undefined)) return undefined;
  if (!allowsLink(setting.rules, hadOf(setting.stored.get(part.id)), all.address)) return undefined;
  const change = changeOf(state).text(
    { part: part.id },
    all.from,
    to,
    dressRuns(part.runs, all.from, to, (r) => ({ ...r, link: all.address })),
  );
  change.origin = 'rule';
  return change.select(selection);
}
