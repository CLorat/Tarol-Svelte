import { describe, expect, it } from 'vitest';
import { check } from '../src/lib/form/check.js';
import { drop, isWhole } from '../src/lib/clipboard/drag.js';
import { pasteSlice, sliceOf, type Slice } from '../src/lib/clipboard/slice.js';
import { toJson } from '../src/lib/form/normal.js';
import type { FormattedText, Part } from '../src/lib/form/types.js';
import { nothingLost } from '../src/lib/model/allowed.js';
import { settle, type Change } from '../src/lib/model/change.js';
import { apply, invert } from '../src/lib/model/steps.js';
import { Session } from '../src/lib/model/session.js';
import { demo } from './demo.js';
import { names } from './play.js';
import { Dice, randomCommand, randomParts, randomPoint, randomRules, randomSelection, randomSpot } from './random.js';

const rounds = Number(process.env['ROUNDS'] ?? 1500);
const from = Number(process.env['SEED'] ?? 1);
const json = (parts: readonly Part[]): string => JSON.stringify(parts);

/** All letters of a part, with those of its cells. */
const wordsOf = (p: Part): string[] =>
  [...(p.rows ?? []).flatMap((r) => r.cells.flatMap((c) => c.lines)), p].flatMap((l) =>
    (l.runs ?? []).map((r) => r.text ?? '@'),
  );

/** What must hold after every change, whatever it was. */
function holds(change: Change): void {
  const { before, parts, setting, selection } = change;
  expect(new Set(parts.map((p) => p.id)).size, 'one id each').toBe(parts.length);
  expect(settle(parts, selection, setting), 'the selection can stand there').toEqual(selection);
  expect(toJson({ v: 1, parts: [...parts, { id: 'last', kind: 'image', image: 'x' }] }), 'normal form').toBe(
    JSON.stringify({ v: 1, parts: [...parts, { id: 'last', kind: 'image', image: 'x' }] }),
  );
  // each step can be taken back by itself, and a point that stands goes there and back
  const all = [before.parts];
  for (const step of change.steps) {
    const next = apply(all.at(-1) ?? [], JSON.parse(JSON.stringify(step)) as typeof step);
    expect(json(apply(next, invert(step))), `the way back of ${JSON.stringify(step)}`).toBe(json(all.at(-1) ?? []));
    all.push(next);
  }
  expect(json(all.at(-1) ?? []), 'the steps are the change').toBe(json(parts));
}

describe('any commands on any text', () => {
  it(`hold for ${String(rounds)} texts`, { timeout: 280_000 }, () => {
    for (let seed = from; seed < from + rounds; seed++) {
      const d = new Dice(seed);
      const first = randomParts(d);
      const rules = randomRules(d);
      const text = { v: 1, parts: first };
      const did: unknown[] = [];
      let stored: FormattedText = text;
      let saves = 0;
      let time = 0;
      let slice: { slice: Slice; cut: boolean } | undefined;
      const session = new Session({
        text,
        rules,
        kinds: demo,
        names,
        now: () => (time += d.below(400)),
        onChange: (change) => {
          if (change.origin !== 'undo') holds(change);
        },
      });
      try {
        const start = json(session.state.parts);
        expect(check(rules, text, { stored: text, kinds: demo }), 'the text itself').toEqual([]);
        const hold = session.hold(randomPoint(d, session.state));
        for (let n = 4 + d.below(14); n > 0; n--) {
          if (d.chance(0.5)) {
            const selection = randomSelection(d, session.state);
            did.push(['select', selection]);
            session.select(selection);
          }
          if (d.chance(0.05)) {
            did.push(['saved']);
            stored = session.stored();
            session.saved(stored);
            saves++;
          } else if (d.chance(0.08)) {
            const cut = d.chance(0.5);
            const taken = sliceOf(session.state);
            did.push([cut ? 'cut' : 'copy']);
            if (taken) slice = { slice: taken, cut };
            if (taken && cut) session.run('backspace');
          } else if (slice && d.chance(0.12)) {
            did.push(['paste']);
            const change = pasteSlice(session.state, slice.slice, slice.cut, nothingLost());
            if (change) session.commit(change, nothingLost());
          } else if (d.chance(0.1)) {
            const taken = sliceOf(session.state);
            // what is whole goes between parts
            const spot = randomSpot(d, session.state, taken && isWhole(taken));
            const how = d.chance(0.7) ? 'move' : 'copy';
            did.push(['drag', how, spot]);
            const lost = nothingLost();
            const was = session.state.selection;
            const change = taken && drop(session.state, taken, spot, how, lost);
            if (change?.steps.length) {
              expect(change.before.selection, 'undo selects what was dragged').toEqual(was);
              const words = (): string =>
                session.state.parts
                  .flatMap(wordsOf)
                  .join('')
                  .replace(/[^a-z@]/g, '')
                  .split('')
                  .sort()
                  .join('');
              const before = words();
              session.commit(change, lost);
              const nothing = Object.values(lost).every((n) => n === 0);
              if (how === 'move' && nothing) expect(words(), 'nothing gets lost on the way').toBe(before);
            }
          } else if (d.chance(0.06)) {
            did.push(['undo or redo']);
            session.run(d.one(['undo', 'redo']));
          } else {
            const [name, arg] = randomCommand(d, session.state);
            did.push([name, arg]);
            const can = session.can(name, arg);
            const was = session.state;
            expect(session.run(name, arg), 'can says what run does').toBe(can);
            if (!can) expect(session.state, 'what cannot be done does nothing').toBe(was);
            if (name === 'insertText' && can) session.afterTyped((arg as { text: string }).text);
          }
          expect(check(rules, session.stored(), { stored, kinds: demo }), 'the check').toEqual([]);
          const there = session.state.parts.some((p) => p.id === hold.point.part);
          expect(there, 'a held place stays in the text').toBe(true);
        }
        // a table that may not come back comes as lines, and these have new ids each time
        const now = (): string => json(session.state.parts.map((p) => (saves ? { ...p, id: '' } : p)));
        const end = now();
        let steps = 0;
        while (session.run('undo')) {
          steps++;
          expect(check(rules, session.stored(), { stored, kinds: demo }), 'the check after undo').toEqual([]);
        }
        // after a save the text may have to be another one than at the start: what the field forbids doesn't come back
        if (!saves) expect(json(session.state.parts), 'back at the start').toBe(start);
        for (; steps > 0; steps--) expect(session.run('redo')).toBe(true);
        expect(now(), 'at the end again').toBe(end);
      } catch (e) {
        throw new Error(
          `SEED=${String(seed)} ROUNDS=1\n${json(first)}\n${JSON.stringify(rules)}\n${did.map((x) => JSON.stringify(x)).join('\n')}\n${(e as Error).message}`,
          { cause: e },
        );
      }
    }
  });
});
