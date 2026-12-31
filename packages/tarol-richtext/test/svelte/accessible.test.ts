import { afterEach, describe, expect, it } from 'vitest';
import { commands, page, userEvent } from 'vitest/browser';
import { demo } from '../../lab/demo.js';
import type { FormattedText } from '../../src/lib/editor.js';
import type { TextComparison } from '../../src/lib/form/comparison.js';
import { FormattedTextComparison, FormattedTextView } from '../../src/lib/svelte/index.js';
import compare from '../corpus/compare.json' with { type: 'json' };
import words from '../corpus/words.json' with { type: 'json' };
import { names } from '../play.js';
import { expectAccessible } from './axe.js';
import { field, frame, p, select, show, text, tool } from './field.js';

declare module 'vitest/browser' {
  interface BrowserCommands {
    forcedColors(value: 'active' | 'none'): Promise<void>;
    files(names: string[]): Promise<void>;
  }
}

const all = (words.words as unknown as { name: string; text: FormattedText }[]).find(
  (w) => w.name === 'a page with everything',
)!;
const looks = [
  ['light', false, 'none'],
  ['dark', true, 'none'],
  ['forced colours', false, 'active'],
] as const;

describe.each(looks)('axe finds nothing: %s', (_, dark, forced) => {
  const more = { dark, lang: 'de' as const };
  const begin = () => commands.forcedColors(forced);
  afterEach(() => commands.forcedColors('none'));

  it('the field in each state', async () => {
    await begin();
    const { editor, set } = await field(
      { value: all.text, description: 'Hint', error: 'Wrong', required: true, stored: text() },
      more,
    );
    await expectAccessible();
    const id = all.text.parts[1]!.id;
    await select(editor, id, 0, 3);
    await tool('Fett').click();
    await expectAccessible();
    for (const menu of [/^Absatzart/, 'Mehr']) {
      await tool(menu).click();
      await expectAccessible();
      await userEvent.keyboard('{Escape}');
    }
    await tool('Tabelle').click();
    await expectAccessible();
    await userEvent.keyboard('{Escape}');
    await select(editor, id, 0, 3);
    await userEvent.keyboard('{Control>}k{/Control}');
    await expectAccessible();
    await userEvent.keyboard('{Escape}');
    await frame();
    set({ readOnly: true });
    await frame();
    await expectAccessible();
  });

  it('the "@" list, the picture bar, the grips of a table and what is to do', async () => {
    await begin();
    const { editor } = await field(
      {
        value: text(p('a', 'x', { style: 'gone' }), { id: 'b', kind: 'image', image: 'x' }, p('c', '')),
        stored: text(),
      },
      more,
    );
    await select(editor, 'c', 0);
    await userEvent.keyboard('@');
    await expect.element(page.getByRole('option').first()).toBeVisible();
    await expectAccessible();
    await userEvent.keyboard('{Escape}');
    editor.run('select', { kind: 'part', part: 'b' });
    await expect.element(page.getByRole('group', { name: 'Bild' })).toBeVisible();
    await expectAccessible();
    await page.getByRole('button', { name: /offene/ }).click();
    await expectAccessible();
    await select(editor, 'c', 0);
    editor.run('insertTable', { rows: 2, columns: 2 });
    await frame();
    await expectAccessible();
  });

  it('the reading view', async () => {
    await begin();
    const url = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"/>';
    show(
      FormattedTextView,
      {
        text: all.text,
        names,
        kinds: [demo],
        href: () => '#x',
        image: () => Promise.resolve({ url, width: 40, height: 20 }),
      },
      more,
    );
    await frame();
    await expectAccessible();
  });

  it('the comparison', async () => {
    await begin();
    for (const { result } of compare.compare as unknown as { result: TextComparison }[])
      show(FormattedTextComparison, { comparison: result, names, kinds: [demo] }, more);
    await frame();
    await expectAccessible();
  });
});
