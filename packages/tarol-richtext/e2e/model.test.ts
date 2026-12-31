import { describe, expect, it } from 'vitest';
import { clipboard } from './cases/clipboard.ts';
import { composing } from './cases/composing.ts';
import { deleting } from './cases/deleting.ts';
import { links } from './cases/links.ts';
import { lists } from './cases/lists.ts';
import { marks } from './cases/marks.ts';
import { selecting } from './cases/selecting.ts';
import { pictures } from './cases/pictures.ts';
import { tables } from './cases/tables.ts';
import { typing } from './cases/typing.ts';
import { undoing } from './cases/undoing.ts';
import type { Part as Stored } from '../src/lib/form/types.ts';
import type { Action } from './lib/actions.ts';
import { later } from './lib/later.ts';
import { everything, type Part } from './lib/lab.ts';
import { canonical, read, write } from './lib/notation.ts';
import { NeedsPage, Player, type Doing } from '../test/play.ts';

// The cases of the browser once more, without one: what is wrong in the model is seen here, in a second. What only a page
// knows (lines on the screen, the mouse, a phone) is skipped.

/** What an action comes to in the model. */
function doing(a: Action): Doing {
  if ('key' in a || 'type' in a || 'run' in a || 'paste' in a) return a;
  if ('select' in a) return { run: 'select', arg: a.select };
  if ('compose' in a && !a.commit) throw new NeedsPage('a composition that is given up');
  if ('compose' in a)
    return a.commit.endsWith(' ') ? { type: a.commit } : { run: 'insertText', arg: { text: a.commit } };
  throw new NeedsPage(Object.keys(a)[0]);
}

for (const [name, cases] of Object.entries({
  typing,
  deleting,
  lists,
  marks,
  selecting,
  undoing,
  clipboard,
  composing,
  tables,
  pictures,
  links,
}))
  describe(`${name}, without a page`, () => {
    for (const c of cases)
      it(c.name, ({ skip }) => {
        const waits = later(...(c.needs ?? []));
        if (waits) skip(waits);
        const scene = read(c.from);
        const player = new Player({ v: 1, parts: scene.parts as Stored[] }, c.rules ?? everything, scene.selection);
        const first = JSON.stringify(player.session.state.parts);
        try {
          for (const a of c.do) player.do(doing(a));
        } catch (e) {
          if (e instanceof NeedsPage) skip(`only a page knows "${e.message}"`);
          throw e;
        }
        const now = (): string =>
          write(player.session.state.parts as Part[], c.anyCaret ? null : player.session.state.selection);
        const { parts, selection } = read(c.to);
        expect(now(), c.why).toBe(c.anyCaret ? write(parts, null) : write(parts, selection));
        expect(canonical(c.to)).toBe(write(parts, selection));
        if (c.noUndo) return;
        const json = (): string => JSON.stringify(player.session.state.parts);
        const all = (name: 'undo' | 'redo'): string => {
          while (player.session.can(name)) player.session.run(name);
          return json();
        };
        const last = all('redo');
        expect(all('undo')).toBe(first);
        expect(all('redo')).toBe(last);
      });
  });
