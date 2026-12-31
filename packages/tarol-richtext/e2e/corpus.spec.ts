// The contract's own cases (corpus/edit.json).
import { readFileSync } from 'node:fs';
import type { Action } from './lib/actions.ts';
import type { FormattedText, Part, Rules, Selection } from './lib/lab.ts';
import { engine } from './lib/robot.ts';
import { expect, test } from './lib/test.ts';

interface Sample {
  name: string;
  text: FormattedText;
  selection: Selection;
  do: Action[];
  parts: Part[];
  after: Selection;
  rules?: Rules;
}
const file = JSON.parse(
  readFileSync(new URL(process.env['ROBOT_CORPUS'] ?? '../test/corpus/edit.json', import.meta.url), 'utf8'),
) as { rules: Rules; edit: Sample[] };

test.describe('corpus', () => {
  for (const c of file.edit)
    test(c.name, async ({ robot }) => {
      test.skip(engine !== 'own' && JSON.stringify(c.text).includes('columns'));
      await robot.load(c.text, { rules: c.rules ?? file.rules });
      await robot.do({ select: c.selection });
      for (const a of c.do) await robot.do(a);
      const s = await robot.state();
      // "*" is an id that the editor made: the same one wherever it stands
      const made = s.parts.map((p, i) => (c.parts[i]?.id === '*' ? p.id : '')).filter(Boolean);
      const old = c.text.parts.map((p) => p.id);
      for (const id of made) expect(old, 'a new id').not.toContain(id);
      const same = <T>(x: T): T =>
        JSON.parse(made.reduce((t, id) => t.replaceAll(`"${id}"`, '"*"'), JSON.stringify(x))) as T;
      expect(same(s.parts)).toEqual(c.parts);
      expect(same(s.selection)).toEqual(c.after);
      expect(await robot.wrong()).toEqual([]);
    });
});
