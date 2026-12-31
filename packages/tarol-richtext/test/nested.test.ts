import { describe, expect, it } from 'vitest';
import type { Part } from '../src/lib/form/types.js';
import { levelOf } from '../src/lib/form/lists.js';
import { textOfRuns } from '../src/lib/model/runs.js';
import { Player } from './play.js';

const rules = { lists: true, headings: [1, 2], blocks: ['demo.check'] };
/** Every list of four items that can be: each at most one level deeper than the one above, each a bullet or a number. */
function* lists(of = 4, above: readonly Part[] = []): Generator<readonly Part[]> {
  if (above.length === of) {
    yield above;
    return;
  }
  const deepest = Math.min(4, levelOf(above.at(-1) ?? { kind: 'paragraph' }) + 1);
  for (let level = 1; level <= deepest; level++)
    for (const kind of ['bullet', 'number'])
      yield* lists(of, [
        ...above,
        { id: `i${String(above.length)}`, kind, level, runs: [{ text: `t${String(above.length)}` }] },
      ]);
}
const words = (parts: readonly Part[]): string => parts.map((p) => textOfRuns(p.runs ?? [])).join('');
const shape = (parts: readonly Part[]): string =>
  parts.map((p) => `${p.id}:${p.kind}${String(p.level ?? 0)}`).join(' ');
const at = (part: string, n: number): NonNullable<ConstructorParameters<typeof Player>[2]> => ({
  kind: 'text',
  anchor: { part, at: n },
  head: { part, at: n },
});

describe('every nested list of four items', () => {
  const all = [...lists()];

  it('is each of them once', () => {
    expect(all.length).toBe(14 * 16);
  });

  it('Enter makes one more of the same kind there, wherever the caret stands, and nothing else moves', () => {
    for (const parts of all)
      for (const p of parts)
        for (const n of [0, 1, 2]) {
          const player = new Player({ v: 1, parts }, rules, at(p.id, n));
          player.press('Enter');
          const now = player.session.state.parts;
          const i = now.findIndex((x) => x.id === p.id);
          expect(now.length, shape(parts)).toBe(5);
          expect(words(now)).toBe('t0t1t2t3');
          const added = now.filter((x) => !parts.some((y) => y.id === x.id));
          expect(added.map((x) => [x.kind, x.level])).toEqual([[p.kind, p.level]]);
          expect(shape(now.filter((x) => x !== added[0]))).toBe(shape(parts));
          expect(Math.abs(now.indexOf(added[0]!) - i)).toBe(1);
          player.press('Control+z');
          expect(player.session.state.parts).toEqual(parts);
        }
  });

  it('Enter in an empty item comes up one level, and from the first one out of the list', () => {
    for (const parts of all)
      for (const [i, p] of parts.entries()) {
        const empty = parts.map((x, n) => (n === i ? { ...x, runs: [] } : x));
        const player = new Player({ v: 1, parts: empty }, rules, at(p.id, 0));
        for (let level = levelOf(p) - 1; level > 0; level--) {
          player.press('Enter');
          expect(player.session.state.parts[i]?.level, shape(parts)).toBe(level);
        }
        player.press('Enter');
        expect(player.session.state.parts[i]).toMatchObject({ id: p.id, kind: 'paragraph' });
        expect(levelOf(player.session.state.parts[i]!)).toBe(0);
        expect(player.session.state.parts).toHaveLength(4);
      }
  });

  it('Backspace at the start of any item ends in one line with all the words, and undo gives everything back', () => {
    for (const parts of all) {
      const player = new Player({ v: 1, parts }, rules, at('i3', 0));
      let steps = 0;
      while (player.session.state.parts.length > 1 && steps++ < 40) {
        const { parts: now, selection } = player.session.state;
        const head = selection.kind === 'text' ? selection.head : undefined;
        // at the seam of two lines the letter goes: from there on only the start counts
        if (head && head.at > 0) player.session.select(at(head.part, 0));
        player.press('Backspace');
        expect(words(player.session.state.parts), shape(now)).toBe('t0t1t2t3');
      }
      expect(player.session.state.parts, shape(parts)).toHaveLength(1);
      while (player.session.run('undo'));
      expect(player.session.state.parts).toEqual(parts);
    }
  });

  it('Tab and Shift+Tab never go deeper than four, nor deeper than under the item above', () => {
    for (const parts of all)
      for (const p of parts) {
        const player = new Player({ v: 1, parts }, rules, at(p.id, 0));
        for (let i = 0; i < 6; i++) player.press('Tab');
        const now = player.session.state.parts;
        now.forEach((x, i) => {
          expect(levelOf(x), shape(now)).toBeLessThanOrEqual(Math.min(4, i ? levelOf(now[i - 1]!) + 1 : 1));
        });
        for (let i = 0; i < 6; i++) player.press('Shift+Tab');
        expect(words(player.session.state.parts)).toBe('t0t1t2t3');
        expect(player.session.state.parts).toHaveLength(4);
      }
  });
});
