import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { field, frame, inText, p, select, text, tool } from './field.js';

const linked = p('a', '', {
  runs: [{ text: 'See ' }, { text: 'the plan', link: 'https://example.org/plan' }, { text: ' now' }],
});
const address = () => page.getByRole('textbox', { name: 'Address' });
const words = () => page.getByRole('textbox', { name: 'Words' });
const pictured = text(p('a', 'One'), { id: 'b', kind: 'image', image: 'pic1' }, p('c', 'Two'));

describe('a web address', () => {
  it('for selected words, without its beginning; the focus comes back', async () => {
    const shown = await field();
    await select(shown.editor, 'a', 6, 14);
    await userEvent.keyboard('{Control>}k{/Control}');
    await expect.element(address()).toHaveFocus();
    await expect.element(words()).toHaveValue('the door');
    await address().fill('example.org/door');
    await userEvent.keyboard('{Enter}');
    expect(shown.editor.stored().parts[0]?.runs).toEqual([
      { text: 'Close ' },
      { text: 'the door', link: 'https://example.org/door' },
    ]);
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
    inText(shown);
  });

  it('a key right behind what selects something counts for it', async () => {
    const { editor, text: at } = await field({ value: pictured });
    const press = (key: string) =>
      at.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true }));
    editor.focus();
    await frame();
    // no time to draw anything in between
    editor.run('select', { kind: 'part', part: 'b' });
    press('F2');
    await expect.element(page.getByRole('dialog', { name: 'Description' })).toBeVisible();
  });

  it('one that can’t be used is refused, and the dialog stays', async () => {
    const shown = await field();
    await select(shown.editor, 'a', 0, 5);
    await tool('Web address').click();
    // eslint-disable-next-line no-script-url -- it must be refused
    await address().fill('javascript:alert(1)');
    await page.getByRole('button', { name: 'Apply' }).click();
    await expect.element(address()).toHaveAttribute('aria-invalid', 'true');
    await expect.element(page.getByText('This address can’t be used.')).toBeVisible();
    expect(shown.editor.stored().parts[0]?.runs).toEqual([{ text: 'Close the door' }]);
    // an address of mail gets its beginning too
    await address().fill('hall@example.org');
    await page.getByRole('button', { name: 'Apply' }).click();
    expect(shown.editor.stored().parts[0]?.runs?.[0]).toEqual({ text: 'Close', link: 'mailto:hall@example.org' });
  });

  it('the caret in a link: the line below says where it leads, and the dialog has both and takes it away', async () => {
    const shown = await field({ value: text(linked) });
    await select(shown.editor, 'a', 7);
    await expect.element(page.getByText('https://example.org/plan')).toBeVisible();
    const open = page.getByRole('link', { name: 'Open' });
    expect([open.element().getAttribute('href'), open.element().getAttribute('rel')]).toEqual([
      'https://example.org/plan',
      'noopener noreferrer',
    ]);
    await page.getByRole('button', { name: 'Change' }).click();
    await expect.element(address()).toHaveValue('https://example.org/plan');
    await expect.element(words()).toHaveValue('the plan');
    await page.getByRole('button', { name: 'Remove link' }).click();
    expect(shown.editor.stored().parts[0]?.runs).toEqual([{ text: 'See the plan now' }]);
    inText(shown);
    await expect.element(page.getByText('https://example.org/plan')).not.toBeInTheDocument();
  });

  it('other words, or words where there are none', async () => {
    const shown = await field({ value: text(linked, p('b', 'And ')) });
    await select(shown.editor, 'a', 7);
    await userEvent.keyboard('{Control>}k{/Control}');
    await words().fill('this plan');
    await page.getByRole('button', { name: 'Apply' }).click();
    expect(shown.editor.stored().parts[0]?.runs?.[1]).toEqual({ text: 'this plan', link: 'https://example.org/plan' });
    await select(shown.editor, 'b', 4);
    await userEvent.keyboard('{Control>}k{/Control}');
    await address().fill('example.org');
    await page.getByRole('button', { name: 'Apply' }).click();
    expect(shown.editor.stored().parts[1]?.runs?.[1]).toEqual({ text: 'example.org', link: 'https://example.org' });
  });

  it('where the field allows none there is no dialog', async () => {
    const { editor } = await field({ rules: { bold: true } });
    await select(editor, 'a', 0, 5);
    await userEvent.keyboard('{Control>}k{/Control}');
    await frame();
    expect(document.querySelector('dialog')).toBeNull();
  });
});

describe('a picture', () => {
  it('selected it has a bar: description by the dialog or F2, width, place', async () => {
    const shown = await field({ value: pictured });
    const { editor } = shown;
    editor.focus();
    editor.run('select', { kind: 'part', part: 'b' });
    await frame();
    const bar = page.getByRole('group', { name: 'Picture' });
    await bar.getByRole('button', { name: 'Description missing' }).click();
    const description = page.getByRole('textbox', { name: 'Description' });
    await expect.element(description).toHaveFocus();
    await expect.element(description).toHaveAttribute('maxlength', '300');
    await description.fill('The lever');
    await page.getByRole('button', { name: 'Apply' }).click();
    inText(shown);
    expect(editor.stored().parts[1]?.alt).toBe('The lever');
    await userEvent.keyboard('{F2}');
    await expect.element(description).toHaveValue('The lever');
    await userEvent.keyboard('{Escape}');
    inText(shown);
    await bar.getByRole('button', { name: 'Width 100 %' }).click();
    await page.getByRole('menuitemcheckbox', { name: '50 %' }).click();
    expect(editor.stored().parts[1]?.width).toBe(50);
    await frame();
    await bar.getByRole('button', { name: 'More' }).click();
    await bar.getByRole('menuitem', { name: 'Move down' }).click();
    expect(editor.stored().parts.map((x) => x.id)).toEqual(['a', 'c', 'b']);
    await frame();
    await bar.getByRole('button', { name: 'More' }).click();
    await bar.getByRole('menuitem', { name: 'Remove' }).click();
    expect(editor.stored().parts.map((x) => x.id)).toEqual(['a', 'c']);
    await expect.element(bar).not.toBeInTheDocument();
    inText(shown);
  });
});
