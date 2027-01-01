// A picture from the file on the disk to the text, through the whole field.
import { describe, expect, it, vi } from 'vitest';
import { commands, page } from 'vitest/browser';
import type { Sending } from '../../src/lib/editor.js';
import { field, frame, p, select, text, tool } from './field.js';

interface Sent {
  readonly how: Sending;
  readonly done: (id: string) => void;
  readonly failed: (e: Error) => void;
}
function sender() {
  const sent: Sent[] = [];
  const upload = (_: Blob, how: Sending): Promise<string> =>
    new Promise((done, failed) => sent.push({ how, done, failed }));
  return { sent, upload };
}

describe('a picture on its way through the field', () => {
  it('is shown at its place, keeps the form waiting, and is in the text when it is stored', async () => {
    const { sent, upload } = sender();
    const shown = await field({ value: text(p('a', 'Before'), p('b', 'After')), upload });
    await select(shown.editor, 'a', 6);
    await commands.files(['dock.png']);
    await expect.element(page.getByRole('progressbar', { name: 'Sending dock.png' })).toBeVisible();
    await vi.waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    expect(shown.isBusy()).toBe(true);
    expect(shown.editor.stored().parts).toHaveLength(2);
    sent[0]!.how.progress(0.5);
    await expect.element(page.getByText('50 %')).toBeVisible();
    sent[0]!.done('new1');
    await expect.element(page.getByRole('progressbar')).not.toBeInTheDocument();
    expect(shown.isBusy()).toBe(false);
    expect(shown.editor.stored().parts.map((x) => x.image ?? x.id)).toEqual(['a', 'new1', 'b']);
    expect(shown.values.at(-1)?.parts[1]).toMatchObject({ kind: 'image', image: 'new1' });
  });

  it('that failed is counted below the text, doesn’t keep the form, and goes when it is taken away', async () => {
    const { sent, upload } = sender();
    const shown = await field({ value: text(p('a', 'Before')), upload });
    await select(shown.editor, 'a', 6);
    await tool('Picture').click();
    await commands.files(['one.png', 'two.png']);
    await vi.waitFor(() => {
      expect(sent.length).toBeGreaterThan(0);
    });
    sent[0]!.failed(Object.assign(new Error(), { code: 'File.TooLarge' }));
    await expect.element(page.getByText(/^1 picture was not sent/)).toBeVisible();
    await vi.waitFor(() => {
      expect(sent).toHaveLength(2);
    });
    sent[1]!.done('new2');
    await vi.waitFor(() => {
      expect(shown.isBusy()).toBe(false);
    });
    // the picture has one pixel: what is said about it has room all the same
    const box = document.querySelector('[data-upload]')!;
    expect(box.getBoundingClientRect().width).toBeGreaterThan(300);
    expect(box.scrollHeight).toBeLessThanOrEqual(box.clientHeight);
    await page.getByRole('button', { name: 'Remove' }).click();
    await expect.element(page.getByText(/^1 picture was not sent/)).not.toBeInTheDocument();
    expect(shown.editor.stored().parts.map((x) => x.image ?? x.id)).toEqual(['a', 'new2']);
  });

  it('chosen for another one it takes its place', async () => {
    const { sent, upload } = sender();
    const shown = await field({
      value: text(p('a', 'Before'), { id: 'b', kind: 'image', image: 'old1', width: 50 }, p('c', 'After')),
      upload,
    });
    shown.editor.focus();
    shown.editor.run('select', { kind: 'part', part: 'b' });
    await frame();
    await page.getByRole('button', { name: 'Replace' }).click();
    await commands.files(['new.png']);
    await vi.waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    sent[0]!.done('new3');
    await vi.waitFor(() => {
      expect(shown.editor.stored().parts[1]).toMatchObject({ id: 'b', image: 'new3', width: 50 });
    });
  });
});
