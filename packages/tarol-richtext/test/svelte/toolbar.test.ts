import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { Extension, FormattedText, Part } from '../../src/lib/editor.js';
import { field, frame, inText, p, select, shownTools, text, tool } from './field.js';

const partOf = (value: FormattedText | undefined, id: string) => value?.parts.find((x) => x.id === id);

describe('every button', () => {
  it('does what its name says, and the caret stays in the text', async () => {
    const shown = await field();
    const { editor, text: root } = shown;
    await select(editor, 'a', 0, 5);
    const now = () => partOf(editor.stored(), 'a');

    await tool('Bold').click();
    expect(now()?.runs?.[0]).toEqual({ text: 'Close', bold: true });
    await expect.element(tool('Bold')).toHaveAttribute('aria-pressed', 'true');
    await tool('Undo').click();
    expect(now()?.runs?.[0]?.bold).toBeUndefined();
    await tool('Redo').click();
    expect(now()?.runs?.[0]?.bold).toBe(true);
    await tool('Italic').click();
    expect(now()?.runs?.[0]?.italic).toBe(true);
    await select(editor, 'a', 0, 9);
    await expect.element(tool('Bold')).toHaveAttribute('aria-pressed', 'mixed');

    await tool('Numbered list').click();
    expect(now()).toMatchObject({ kind: 'number', level: 1 });
    await tool('Bullet list').click();
    expect(now()).toMatchObject({ kind: 'bullet', level: 1 });
    await select(editor, 'b', 0);
    await tool('Bullet list').click();
    await frame();
    await tool('Further indented').click();
    expect(partOf(editor.stored(), 'b')).toMatchObject({ kind: 'bullet', level: 2 });
    await frame();
    await tool('Less indented').click();
    expect(partOf(editor.stored(), 'b')).toMatchObject({ level: 1 });
    expect(document.activeElement).toBe(root);
  });

  it('the kind of a paragraph is told, and chosen from a menu that goes back to the text', async () => {
    const shown = await field({ value: text(p('a', 'One'), p('b', 'Two', { style: 'note' })) });
    const { editor } = shown;
    await select(editor, 'a', 1);
    await tool('Kind of paragraph: Text').click();
    await expect.element(page.getByRole('menuitemcheckbox', { name: 'Text' })).toBeChecked();
    await page.getByRole('menuitemcheckbox', { name: 'Heading 2' }).click();
    expect(partOf(editor.stored(), 'a')).toMatchObject({ kind: 'heading', level: 2 });
    inText(shown);
    // the same one again is no switch
    await tool('Kind of paragraph: Heading 2').click();
    await page.getByRole('menuitemcheckbox', { name: 'Heading 2' }).click();
    expect(partOf(editor.stored(), 'a')?.kind).toBe('heading');
    await tool('Kind of paragraph: Heading 2').click();
    await page.getByRole('menuitemcheckbox', { name: 'Warning' }).click();
    expect(partOf(editor.stored(), 'a')).toMatchObject({ kind: 'paragraph', style: 'warning' });

    await select(editor, 'b', 0);
    await tool('Kind of paragraph: Note').click();
    await page.getByRole('menuitemcheckbox', { name: 'Text' }).click();
    expect(partOf(editor.stored(), 'b')?.style).toBeUndefined();
    editor.run('selectAll');
    await expect.element(tool('Kind of paragraph: Mixed')).toBeVisible();
  });

  it('a phone with no room for its tools has each of them once under "More"', async () => {
    await page.viewport(110, 700);
    const { editor } = await field();
    // with letters selected bold is a tool of its own, and stands within "Text look" too
    await select(editor, 'a', 0, 5);
    const { bar, more } = await shownTools();
    expect(bar).toHaveLength(2);
    expect(more.filter((name) => name === 'Bold')).toHaveLength(1);
    expect(new Set(more).size).toBe(more.length);
  });

  it('a style of letters is on or off', async () => {
    const { editor } = await field();
    await select(editor, 'a', 0, 5);
    await tool('Style').click();
    await page.getByRole('menuitemcheckbox', { name: 'Term' }).click();
    expect(partOf(editor.stored(), 'a')?.runs?.[0]?.style).toBe('term');
    await tool('Style').click();
    await expect.element(page.getByRole('menuitemcheckbox', { name: 'Term' })).toBeChecked();
    await page.getByRole('menuitemcheckbox', { name: 'Term' }).click();
    expect(partOf(editor.stored(), 'a')?.runs?.[0]?.style).toBeUndefined();
  });

  it('under "More" stands what is rarely needed', async () => {
    const shown = await field({
      value: text(
        p('a', 'One', { runs: [{ text: 'One', bold: true }] }),
        p('b', 'Two'),
        p('n', 'x', { kind: 'number', level: 1 }),
      ),
    });
    const { editor } = shown;
    const more = async (name: string) => {
      await frame();
      await tool('More').click();
      await page.getByRole('menuitem', { name, exact: true }).click();
    };
    await select(editor, 'a', 0, 3);
    await more('Remove formatting');
    expect(partOf(editor.stored(), 'a')?.runs).toEqual([{ text: 'One' }]);
    await more('Move down');
    expect(editor.stored().parts.map((x) => x.id)).toEqual(['b', 'a', 'n']);
    await more('Move up');
    expect(editor.stored().parts.map((x) => x.id)).toEqual(['a', 'b', 'n']);

    await select(editor, 'n', 0);
    await more('Begin the list at…');
    const first = page.getByRole('spinbutton', { name: 'First number' });
    await expect.element(first).toHaveFocus();
    await first.fill('4');
    await userEvent.keyboard('{Enter}');
    expect(partOf(editor.stored(), 'n')?.start).toBe(4);
    inText(shown);
    await more('Count on');
    expect(partOf(editor.stored(), 'n')?.start).toBeUndefined();
    await more('Keys');
    await expect.element(page.getByRole('dialog', { name: 'Keys' })).toBeVisible();
    await userEvent.keyboard('{Escape}');
    inText(shown);
  });

  it('a table is made from a grid, with the arrows or a click', async () => {
    const shown = await field();
    const { editor } = shown;
    await select(editor, 'a', 2);
    await tool('Table').click();
    await expect.element(page.getByRole('button', { name: '3 rows, 3 columns' })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}{ArrowRight}{ArrowRight}{Enter}');
    const table = editor.stored().parts[1];
    expect([table?.kind, table?.rows?.length, table?.columns?.length, table?.head]).toEqual(['table', 4, 5, true]);
    inText(shown);
    await select(editor, 'b', 0);
    await tool('Table').click();
    await page.getByRole('checkbox', { name: 'First row is the head' }).click();
    await page.getByRole('button', { name: '2 rows, 1 columns' }).click();
    expect(editor.stored().parts[3]).toMatchObject({ kind: 'table', rows: [{}, {}] });
    expect(editor.stored().parts[3]?.head).toBeUndefined();
  });

  it('Escape closes the grid and nothing comes', async () => {
    const shown = await field();
    await select(shown.editor, 'a', 2);
    await tool('Table').click();
    await userEvent.keyboard('{Escape}');
    expect(shown.editor.stored().parts).toHaveLength(2);
    await vi.waitFor(() => {
      inText(shown);
    });
  });

  it('in a table the same button has the menu of its rows and columns', async () => {
    const shown = await field();
    const { editor } = shown;
    await select(editor, 'a', 2);
    editor.run('insertTable', { rows: 2, columns: 2, head: true });
    await frame();
    const table = () => editor.stored().parts[1];
    const choose = async (name: string, role: 'menuitem' | 'menuitemcheckbox' = 'menuitem') => {
      await frame();
      await tool('Table').click();
      await page.getByRole('toolbar').getByRole(role, { name, exact: true }).click();
    };
    await choose('Row below');
    expect(table()?.rows).toHaveLength(3);
    await choose('Column before');
    expect(table()?.columns).toHaveLength(3);
    await choose('Remove column');
    expect(table()?.columns).toHaveLength(2);
    await choose('Move column on');
    await choose('Move row down');
    await choose('Remove row');
    expect(table()?.rows).toHaveLength(2);
    await choose('First row is the head', 'menuitemcheckbox');
    await choose('Remove table');
    expect(table()?.kind).toBe('paragraph');
    inText(shown);
  });
});

describe('what is offered', () => {
  it('only what the field allows', async () => {
    await field({ rules: { bold: true } });
    const { bar, more } = await shownTools();
    expect(bar).toEqual(['Undo', 'Redo', 'Kind of paragraph: Text', 'Bold', 'More']);
    expect(more).toEqual(['Move up', 'Move down', 'Remove paragraph', 'Remove formatting', 'Keys']);
  });

  it('nothing for targets without a search, nor for pictures without an upload', async () => {
    await field({ search: undefined, upload: undefined });
    const { bar } = await shownTools();
    expect(bar).not.toContain('Link to something');
    expect(bar).not.toContain('Picture');
    expect(bar).toContain('Web address');
  });

  it('what can’t be done here is told so, keeps the focus and does nothing', async () => {
    const { editor } = await field();
    await select(editor, 'a', 0);
    await expect.element(tool('Undo')).toHaveAttribute('aria-disabled', 'true');
    await expect.element(tool('Undo')).toHaveAttribute('title', 'Undo (Ctrl+Z)');
    await tool('Undo').click({ force: true });
    expect(editor.stored().parts).toHaveLength(2);
  });

  it('buttons of the application: with a picture on the bar, without one under "More", and only where the field allows them', async () => {
    const own: Extension = {
      name: 'own',
      toolbar: [
        { command: 'kind', arg: { kind: 'demo.check' }, label: 'Checklist', icon: 'M4 4h16', needs: 'demo.check' },
        {
          command: 'insertInline',
          arg: { kind: 'demo.formula', data: { source: 'x' } },
          label: 'Formula',
          needs: 'demo.formula',
        },
        { command: 'kind', arg: { kind: 'demo.other' }, label: 'Other', icon: 'M4 4h16', needs: 'demo.other' },
      ],
    };
    const { demo } = await import('../../lab/demo.js');
    const { editor } = await field({ kinds: [demo, own] });
    await select(editor, 'a', 0);
    const { bar, more } = await shownTools();
    expect(bar).toContain('Checklist');
    expect(bar).not.toContain('Other');
    expect(more[0]).toBe('Formula');
    await tool('Checklist').click();
    expect(partOf(editor.stored(), 'a')?.kind).toBe('demo.check');
    await expect.element(tool('Kind of paragraph: Checklist')).toBeVisible();
  });
});

describe('places', () => {
  const widths: [number, string[], string[]][] = [
    [
      1280,
      [
        'Undo',
        'Redo',
        'Kind of paragraph: Text',
        'Bold',
        'Italic',
        'Style',
        'Numbered list',
        'Bullet list',
        'Less indented',
        'Further indented',
        'Web address',
        'Link to something',
        'Picture',
        'Table',
        'More',
      ],
      ['Move up', 'Move down', 'Remove paragraph', 'Begin the list at…', 'Count on', 'Remove formatting', 'Keys'],
    ],
    [
      768,
      [
        'Undo',
        'Redo',
        'Kind of paragraph: Text',
        'Bold',
        'Italic',
        'Style',
        'Numbered list',
        'Bullet list',
        'Less indented',
        'Further indented',
        'Web address',
        'Link to something',
        'Picture',
        'Table',
        'More',
      ],
      ['Move up', 'Move down', 'Remove paragraph', 'Begin the list at…', 'Count on', 'Remove formatting', 'Keys'],
    ],
    [
      360,
      [
        'Undo',
        'Text look',
        'Numbered list',
        'Less indented',
        'Further indented',
        'Picture',
        'Link to something',
        'More',
      ],
      [
        'Bullet list',
        'Web address',
        'Table',
        'Redo',
        'Move up',
        'Move down',
        'Remove paragraph',
        'Begin the list at…',
        'Count on',
        'Remove formatting',
        'Keys',
      ],
    ],
    [
      320,
      ['Undo', 'Text look', 'Numbered list', 'Less indented', 'Further indented', 'Picture', 'More'],
      [
        'Link to something',
        'Bullet list',
        'Web address',
        'Table',
        'Redo',
        'Move up',
        'Move down',
        'Remove paragraph',
        'Begin the list at…',
        'Count on',
        'Remove formatting',
        'Keys',
      ],
    ],
  ];
  it.each(widths)('at %i px the rest stands under "More" in the same order', async (width, bar, more) => {
    await page.viewport(width, 700);
    const { editor } = await field();
    await select(editor, 'a', 0);
    expect(await shownTools()).toEqual({ bar, more });
    // and nothing sticks out
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  });

  it('with letters selected a narrow bar has what is for letters', async () => {
    await page.viewport(360, 700);
    const { editor } = await field();
    await select(editor, 'a', 0, 5);
    expect((await shownTools()).bar).toEqual([
      'Undo',
      'Text look',
      'Bold',
      'Italic',
      'Web address',
      'Numbered list',
      'Bullet list',
      'More',
    ]);
  });

  it('what has no place any more works from "More" too', async () => {
    await page.viewport(360, 700);
    const shown = await field();
    await select(shown.editor, 'a', 0);
    await tool('More').click();
    await page.getByRole('menuitemcheckbox', { name: 'Bullet list' }).click();
    expect(partOf(shown.editor.stored(), 'a')?.kind).toBe('bullet');
    inText(shown);
    await tool('Text look').click();
    await page.getByRole('menuitemcheckbox', { name: 'Heading 1' }).click();
    expect(partOf(shown.editor.stored(), 'a')?.kind).toBe('heading');
  });
});

describe('by keys alone', () => {
  it('one stop for Tab, the arrows go on and around, Alt+F10 goes in and Escape back', async () => {
    const shown = await field();
    await select(shown.editor, 'a', 3);
    await userEvent.keyboard('{Alt>}{F10}{/Alt}');
    await expect.element(tool('Undo')).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
    await expect.element(tool('Bold')).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect.element(tool('Bold')).toHaveFocus();
    await expect.element(tool('Bold')).toHaveAttribute('aria-pressed', 'true');
    await userEvent.keyboard('{Escape}');
    inText(shown);
    expect(shown.editor.selection()).toMatchObject({ head: { part: 'a', at: 3 } });
    // back to where it was
    await userEvent.keyboard('{Alt>}{F10}{/Alt}');
    await expect.element(tool('Bold')).toHaveFocus();
    await userEvent.keyboard('{End}');
    await expect.element(tool('More')).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    await expect.element(tool('Undo')).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    await expect.element(tool('More')).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(document.querySelectorAll('[role=toolbar] [data-tool] > button[tabindex="0"]')).toHaveLength(1);
    await userEvent.tab({ shift: true });
    await expect.element(page.getByLabelText('Before')).toHaveFocus();
    await userEvent.tab();
    await expect.element(tool('Undo')).toHaveFocus();
    await userEvent.tab();
    inText(shown);
  });

  it('Down opens a menu, a choice goes back to the text, Escape to the button', async () => {
    const shown = await field();
    await select(shown.editor, 'a', 3);
    await userEvent.keyboard('{Alt>}{F10}{/Alt}{ArrowRight}{ArrowRight}{ArrowDown}');
    await expect.element(page.getByRole('menuitemcheckbox', { name: 'Text' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await expect.element(tool(/Kind of paragraph/)).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(page.getByRole('menuitemcheckbox', { name: 'Text' })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(partOf(shown.editor.stored(), 'a')).toMatchObject({ kind: 'heading', level: 1 });
    inText(shown);
  });

  it.each(['de', 'en'] as const)('no kind is cut on its button: %s', async (lang) => {
    const kinds: Partial<Part>[] = [
      {},
      { kind: 'number', level: 1 },
      { kind: 'bullet', level: 1 },
      ...[1, 2, 3].map((level) => ({ kind: 'heading', level })),
    ];
    const { editor } = await field({ value: text(...kinds.map((k, i) => p(`k${String(i)}`, 'x', k))) }, { lang });
    for (const [i] of kinds.entries()) {
      await select(editor, `k${String(i)}`, 0);
      const words = document.querySelector<HTMLElement>('[role=toolbar] .t-words')!;
      expect(words.scrollWidth, words.textContent).toBeLessThanOrEqual(words.clientWidth);
    }
  });
});
