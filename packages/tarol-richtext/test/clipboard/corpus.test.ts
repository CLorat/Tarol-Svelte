import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { all, readIn, samples, written } from './written.js';
import { pastedAnywhere, wordsOfParts } from './fine.js';

// TAROL_WRITE_SAMPLES=1 writes what is read now into the .json files, to be compared by a person in the diff
const write = process.env['TAROL_WRITE_SAMPLES'] === '1';

describe('what programs put on the clipboard', () => {
  const list = samples();
  it('is there from each of them', () => {
    const programs = new Set(list.map((s) => s.name.split('-')[0]));
    for (const name of ['word', 'excel', 'google', 'outlook', 'libreoffice', 'web', 'own', 'chrome'])
      expect(programs, name).toContain(name);
  });

  for (const { name, head, from, expected } of list)
    describe(name, () => {
      it('says where its form is known from and how sure that is', () => {
        expect(head).toMatch(/^<!--\nFrom: .{10,}\nSure: .{4,}\n-->\n$/);
      });

      it('is read as a person expects it', () => {
        const read = readIn(from);
        const pictures = read?.pictures.map((f) => f.type) ?? [];
        const got = {
          parts: written(read?.slice.parts ?? []),
          lost: read?.lost ?? {},
          ...(pictures.length ? { pictures } : {}),
        };
        if (write)
          writeFileSync(
            new URL(`../corpus/clipboard/${name}.json`, import.meta.url),
            `${JSON.stringify(got, null, 2)}\n`,
          );
        else expect(got).toEqual(expected);
      });

      it('can be stored wherever it goes in, and one undo gives back what was', () => {
        pastedAnywhere(from, all);
      });

      it('keeps its words in a field that allows less', () => {
        const whole = wordsOfParts(readIn(from)?.slice.parts ?? []);
        for (const rules of [
          {},
          { lists: true },
          { tables: true, bold: true },
          { headings: [2] },
          { webLinks: true },
        ]) {
          const read = readIn(from, rules);
          expect(wordsOfParts(read?.slice.parts ?? []), JSON.stringify(rules)).toBe(whole);
          pastedAnywhere(from, rules);
        }
      });
    });
});
