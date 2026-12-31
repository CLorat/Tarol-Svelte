import { describe, expect, it } from 'vitest';
import { readHtml } from '../../src/lib/clipboard/read-html.js';
import { limits, type TextRules } from '../../src/lib/form/check.js';
import { Dice } from '../random.js';
import { pastedAnywhere } from './fine.js';
import { all, readIn, samples } from './written.js';

const list = samples().map((s) => s.from);
const pieces = list.flatMap((s) => s.html.match(/<[^>]*>|[^<]+/g) ?? []);

/** What a person's clipboard would hardly hold, but somebody's page could. */
function broken(d: Dice): string {
  let html = d.one(list).html;
  if (d.chance(0.5)) {
    // two programs in one
    const other = d.one(list).html;
    html = html.slice(0, d.below(html.length)) + other.slice(d.below(other.length));
  }
  for (let n = d.below(12); n > 0; n--) {
    const parts = html.match(/<[^>]*>|[^<]+/g) ?? [html];
    const at = d.below(parts.length);
    const what = d.below(5);
    if (what === 0) parts.splice(at, 1 + d.below(8));
    else if (what === 1) parts.splice(at, 0, d.one(pieces));
    else if (what === 2) parts.splice(at, 0, ...parts.slice(d.below(parts.length)).slice(0, d.below(30)));
    else if (what === 3) parts[at] = (parts[at] ?? '').slice(0, d.below(20));
    // only once in a while, or nothing of a page is left
    else if (d.chance(0.2)) parts.reverse();
    html = parts.join('');
  }
  return d.chance(0.2) ? html.slice(0, d.below(html.length)) : html;
}

const some = (d: Dice): TextRules => ({
  ...(d.chance(0.7) ? { headings: d.chance(0.5) ? [1, 2, 3] : [2] } : {}),
  ...(d.chance(0.7) ? { lists: true } : {}),
  ...(d.chance(0.7) ? { tables: true } : {}),
  ...(d.chance(0.7) ? { images: true } : {}),
  ...(d.chance(0.7) ? { bold: true } : {}),
  ...(d.chance(0.7) ? { italic: true } : {}),
  ...(d.chance(0.7) ? { webLinks: true } : {}),
  ...(d.chance(0.5) ? { targets: ['role'], paragraphStyles: ['note'], textStyles: ['term'] } : {}),
});

describe('broken HTML', () => {
  const runs = Number(process.env['TAROL_FUZZ'] ?? 1000);
  it(`comes to a text that can be stored, in ${String(runs)} mixes of the samples`, () => {
    let read = 0;
    for (let seed = 1; seed <= runs; seed++) {
      const d = new Dice(seed);
      const html = broken(d);
      const rules = d.chance(0.5) ? all : some(d);
      try {
        const from = { html, rtf: d.chance(0.2) ? d.one(list).rtf.slice(d.below(200)) : '' };
        if (readIn(from, rules)?.slice.parts.length) read++;
        pastedAnywhere(from, rules);
      } catch (error) {
        throw new Error(`seed ${String(seed)}, ${JSON.stringify(rules)}\n${html.slice(0, 2000)}`, { cause: error });
      }
    }
    expect(read, 'most of them still have something to read').toBeGreaterThan(runs / 2);
  });

  it('is read like this wherever a sample is cut off', () => {
    for (const { html } of list)
      for (let n = 1; n < 40; n++) pastedAnywhere({ html: html.slice(0, Math.floor((html.length * n) / 40)) }, all);
  });
});

// The time isn't measured here, as other work runs beside it. Each takes a part of a second; if one of them grew with the
// square of its length, it would take minutes, and the time that a test may have would end it.
describe('what somebody writes to stop the page ends soon', () => {
  const times = (s: string, n: number): string => s.repeat(n);
  const each = (n: number, one: (i: number) => string): string => Array.from({ length: n }, (_, i) => one(i)).join('');
  const hard: Record<string, () => string> = {
    '5 MB of words': () => times(`<p>${times('lorem ipsum ', 100)}</p>`, 4_100),
    '5 MB in one line': () => times('a ', 2_400_000),
    '100,000 elements in each other': () => `${times('<div>', 100_000)}x${times('</div>', 100_000)}`,
    '100,000 with words': () => `${times('<div>a', 100_000)}${times('</div>', 100_000)}`,
    '100,000 looks that nobody ends': () => each(100_000, (i) => `<b id=${String(i)}>`) + times('<p>x', 100_000),
    'ends of what never began': () => times('<x>', 280_000) + times('</y>', 500_000),
    'lists in lists': () => times('<ul><li>a', 50_000),
    'tables in tables': () => times('<table><tr><td>a</td><td>', 50_000),
    'cells over all columns and rows': () =>
      `<table>${times('<tr><td colspan=1000>a<td colspan=1000 rowspan=65534>b', 50_000)}`,
    'nothing but blanks': () => `<p>${times('\u00a0', 4_900_000)}x`,
    'nothing but signs': () => times('<', 4_900_000),
    'quotes that nobody closes': () => times('<a "', 1_200_000),
    attributes: () => `<p ${each(500_000, (i) => `a${String(i)}=b`.concat(' '))}>x`,
    'comments in comments': () => times('<!--[if gte vml 1]>', 250_000),
    'rules of styles': () =>
      `<style>${each(50_000, (i) => `.c${String(i)}{color:red;font-weight:bold}`)}</style>${each(50_000, (i) => `<b class="c${String(i)} c${String((i * 7) % 50_000)}">a`)}`,
    'braces in styles': () => `<style>@media {${times('{', 2_400_000)}`,
    'names of signs': () => each(500_000, (i) => `&a${String(i)};`),
    'line breaks': () => times('a<br>', 280_000),
    pictures: () => times('<img src="file:///a">', 200_000),
    'items that somebody typed': () => `<p>${times('1. a<br>', 200_000)}`,
    'empty lines': () => `<div style="white-space:pre-wrap">${times('a\n\n', 1_600_000)}`,
  };
  for (const [name, html] of Object.entries(hard))
    it(name, { timeout: 20_000 }, () => {
      const got = readIn({ html: html(), text: 'words' });
      expect(got?.slice.parts.length ?? 0).toBeLessThanOrEqual(limits.parts);
    });

  it('and what is above any use is not even read', () => {
    expect(readHtml(times('a', 5_000_001))).toBeUndefined();
    expect(readHtml(times('<br>', 300_001))).toBeUndefined();
    expect(readHtml(times('<br>', 299_999))).toBeDefined();
  });

  it('RTF too', { timeout: 20_000 }, () => {
    for (const rtf of [times('{', 5e6), times('{\\pict ', 1e6), times('\\bin9 ', 1e6), times('\\', 1e7)])
      readIn({ html: '<img src="file:///a">', rtf });
  });

  it('and words with tabs', { timeout: 20_000 }, () => {
    for (const text of [times('a\tb\n', 1e6), times('"a\t', 1e6), `"${times('""', 2e6)}\t`, `${times('""""\t', 9e5)}x`])
      readIn({ text });
  });
});
