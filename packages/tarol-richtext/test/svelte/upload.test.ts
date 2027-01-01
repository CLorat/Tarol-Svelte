import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import type { Upload } from '../../src/lib/editor.js';
import { editorWords } from '../../src/lib/svelte/words-editor.js';
import type { Say } from '../../src/lib/svelte/say.js';
import UploadBox from '../../src/lib/svelte/UploadBox.svelte';
import { show } from './field.js';

const say = Object.assign(
  (name: string, params: Record<string, unknown> = {}) =>
    (editorWords.en[`richtext.${name}`] ?? '').replace(/\{(\w+)\}/g, (_, key: string) => String(params[key])),
  { has: () => true, own: (_: string, key: string) => key, language: 'en' as const },
) as Say;

describe('a picture on its way', () => {
  const upload = (more: Partial<Upload>): Upload => ({
    id: 'u1',
    name: 'dock.jpg',
    state: 'sending',
    retry: vi.fn(),
    cancel: vi.fn(),
    ...more,
  });

  const onfile = vi.fn();

  it('says how much is sent, and can be cancelled', async () => {
    const first = upload({ progress: 0.42 });
    show(UploadBox, { first, say, onfile });
    await expect.element(page.getByRole('progressbar', { name: 'Sending dock.jpg' })).toHaveAttribute('value', '0.42');
    await expect.element(page.getByText('42 %')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    expect(first.cancel).toHaveBeenCalledOnce();
  });

  it('that failed says why and can be tried again or removed', async () => {
    const first = upload({ state: 'failed', code: 'Own.Full' });
    show(UploadBox, {
      first,
      say,
      onfile,
      problem: (code: string) => (code === 'Own.Full' ? 'The hall is full.' : undefined),
    });
    await expect.element(page.getByText('The hall is full.')).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    expect(first.retry).toHaveBeenCalledOnce();
    await page.getByRole('button', { name: 'Remove' }).click();
    expect(first.cancel).toHaveBeenCalledOnce();
  });

  it('whose file is no good takes another file, as the same one would fail again', async () => {
    for (const [code, words] of [
      ['File.TypeNotAllowed', 'Not sent: this kind of picture can’t be used.'],
      ['File.TooLarge', 'Not sent: the picture is too large.'],
      ['File.Missing', 'Picture missing'],
    ] as const) {
      onfile.mockClear();
      show(UploadBox, { first: upload({ state: 'failed', code }), say, onfile });
      await expect.element(page.getByText(words)).toBeVisible();
      await expect.element(page.getByRole('button', { name: 'Remove' })).toBeVisible();
      await expect.element(page.getByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
      await page.getByRole('button', { name: 'Choose a file' }).click();
      expect(onfile).toHaveBeenCalledOnce();
      document.body.innerHTML = '';
    }
  });
});
