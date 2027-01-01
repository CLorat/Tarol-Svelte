import { describe, expect, it } from 'vitest';
import { nothingLost } from '../../src/lib/model/allowed.js';
import { richtextDe, richtextEn } from '../../src/lib/svelte/index.js';
import { sayLost, sayNotSent, sayProblem } from '../../src/lib/svelte/problems.js';
import type { Say } from '../../src/lib/svelte/say.js';
import { editorWords } from '../../src/lib/svelte/words-editor.js';
import check from '../../src/lib/form/check.ts?raw';

const placeholders = (words = '') => [...words.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
/** A say without a component around it, only of the editor's own words. */
function say(language: 'de' | 'en'): Say {
  const words = editorWords[language];
  const has = (name: string) => `richtext.${name}` in words;
  return Object.assign(
    (name: string, params: Record<string, string | number | undefined> = {}) => {
      const id = `richtext.${params['n'] === 1 && has(`${name}.one`) ? `${name}.one` : name}`;
      expect(words, id).toHaveProperty([id]);
      return (words[id] ?? '').replace(/\{(\w+)\}/g, (m, key: string) =>
        params[key] === undefined ? m : String(params[key]),
      );
    },
    { has, own: (_: string, key: string) => key, language },
  );
}

describe('the words', () => {
  it('both languages have the same ones, with the same placeholders, and none is empty', () => {
    expect(Object.keys(richtextDe).sort()).toEqual(Object.keys(richtextEn).sort());
    for (const [id, words] of Object.entries(richtextEn)) {
      expect(placeholders(richtextDe[id]), id).toEqual(placeholders(words));
      expect(words.trim() && richtextDe[id]?.trim(), id).toBeTruthy();
    }
  });

  it('a form for one thing stands beside one for several', () => {
    for (const id of Object.keys(richtextEn).filter((x) => x.endsWith('.one'))) {
      expect(richtextEn[id.slice(0, -4)], id).toContain('{n}');
      expect(richtextEn[id], id).toContain('1 ');
    }
  });

  // the codes are read where the check gives them: a new one without words fails here
  const codes = [
    ...new Set([
      ...[...check.matchAll(/(?:add\([^,]+, |alone\()'([A-Z]\w+)'/g)].map((m) => `Text.${m[1] ?? ''}`),
      'Text.NewerPart', // the server's alone
    ]),
  ];
  it('every code of the check is said, in both languages and without a hole', () => {
    expect(codes.length).toBeGreaterThan(20);
    for (const language of ['en', 'de'] as const)
      for (const code of codes) {
        const words = sayProblem(say(language), { code, detail: '12/10' });
        expect(words, code).not.toMatch(/[{}]|undefined|NaN/);
        expect(words, code).not.toContain(code);
      }
    expect(sayProblem(say('en'), { code: 'Text.TooLarge', detail: '210400/200000' })).toBe(
      'The text is too large: 211 of 200 kB.',
    );
    expect(sayProblem(say('en'), { code: 'Text.NotAllowed', detail: 'heading 3' })).toBe(
      'A heading 3 isn’t possible in this text.',
    );
    expect(sayProblem(say('en'), { code: 'Text.New' })).toBe('Something here can’t be saved (Text.New).');
  });

  it('everything that a paste can lose is said, in both languages, one and several', () => {
    for (const language of ['en', 'de'] as const)
      for (const sort of Object.keys(nothingLost()))
        for (const n of [1, 3]) {
          const { words, quiet } = sayLost(
            say(language),
            { ...nothingLost(), [sort]: n },
            { pictures: 'yes', most: 20 },
          );
          expect(words, sort).toHaveLength(1);
          expect(words[0], sort).not.toMatch(/[{}]/);
          expect(quiet, sort).toBe(sort === 'colours' || sort === 'styles');
        }
    const lost = { ...nothingLost(), colours: 2, styles: 1, pictures: 2 };
    expect(sayLost(say('en'), lost, { pictures: 'full', most: 20 }).words).toEqual([
      '2 pictures were left out: a text has at most 20.',
      'Colours and fonts were left out.',
    ]);
    expect(sayLost(say('de'), lost, { pictures: 'no', most: 20 }).words[0]).toContain('sind keine möglich');
  });

  it('why a picture wasn’t sent: the application’s words first', () => {
    const own = (code: string) => (code === 'Own.Full' ? 'The hall is full.' : undefined);
    expect(sayNotSent(say('en'), 'Own.Full', own)).toBe('The hall is full.');
    expect(sayNotSent(say('en'), 'File.TooLarge', own)).toBe('Not sent: the picture is too large.');
    expect(sayNotSent(say('de'), 'Own.Other', own)).toBe('Nicht gesendet: etwas ist schiefgegangen.');
  });
});
