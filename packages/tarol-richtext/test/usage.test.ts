import { describe, expect, it } from 'vitest';
import { check, limits, usageOf } from '../src/lib/check.js';
import type { Part } from '../src/lib/index.js';

const words = (n: number, text = 'x'): Part => ({
  id: `part${String(n).padStart(4, '0')}`,
  kind: 'paragraph',
  runs: [{ text }],
});

describe('how near a text is to its limits', () => {
  it('says the nearest one', () => {
    const picture = (n: number): Part => ({
      id: `pic${String(n).padStart(4, '0')}`,
      kind: 'image',
      image: `i${String(n)}`,
    });
    const images = { v: 1, parts: Array.from({ length: 5 }, (_, i) => picture(i)) };
    expect(usageOf({}, images)).toEqual({ of: 'images', part: 5 / limits.images });
    const many = { v: 1, parts: Array.from({ length: 1_200 }, (_, i) => words(i)) };
    expect(usageOf({}, many)).toEqual({ of: 'parts', part: 0.8 });
    expect(usageOf({}, { v: 1, parts: [words(1, 'ü'.repeat(100_000))] })).toMatchObject({ of: 'bytes' });
    expect(usageOf({ max: 10 }, { v: 1, parts: [words(1, '123456789')] })).toEqual({ of: 'max', part: 0.9 });
  });

  it('is above 1 exactly where the check says it is too much', () => {
    for (const length of [9, 10, 11]) {
      const text = { v: 1, parts: [words(1, 'a'.repeat(length))] };
      const codes = check({ max: 10 }, text).map((e) => e.code);
      expect(codes.includes('Text.TooLong')).toBe(usageOf({ max: 10 }, text).part > 1);
    }
  });

  it('knows a text of nothing', () => {
    expect(usageOf({}, { v: 1, parts: [] }).part).toBeLessThan(0.001);
  });
});
