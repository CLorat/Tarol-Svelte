import { describe, expect, it } from 'vitest';
import { markdown, plain } from '../src/lib/index.js';
import type { FormattedText, Run } from '../src/lib/form/types.js';

const of = (run: Run): FormattedText => ({ v: 1, parts: [{ id: 'aaaaaa', kind: 'paragraph', runs: [run] }] });

describe('the words of a text with very many blanks', () => {
  // tried from each of them again, they took more than four seconds
  it.each([
    ['line breaks', '\n', false],
    ['tabs', '\t', false],
    ['tabs in bold', '\t', true],
  ])('come at once: %s', (_, sign, bold) => {
    const text = of({ text: `a${sign.repeat(100_000)}b`, ...(bold ? { bold: true } : {}) });
    const began = performance.now();
    expect(plain(text)).toHaveLength(100_002);
    expect(markdown(text).endsWith('b') || bold).toBe(true);
    expect(performance.now() - began).toBeLessThan(1_500);
  });
  it('lose them only at the ends', () => {
    expect(plain(of({ text: '\n a\n\nb \n\n' }))).toBe('\n a\n\nb ');
    expect(markdown(of({ text: ' \t a \t b\t ' }))).toBe('a \t b');
  });
});
