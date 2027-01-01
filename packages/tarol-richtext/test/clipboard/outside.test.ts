import { describe, expect, it } from 'vitest';
import { limits } from '../../src/lib/form/check.js';
import { pastedAnywhere } from './fine.js';
import { all, readIn, samples, written } from './written.js';

const read = (html: string, rules = all): string[] => written(readIn({ html }, rules)?.slice.parts ?? []);
const lost = (html: string, rules = all): unknown => readIn({ html }, rules)?.lost ?? {};
const png = (name = 'a.png'): File => new File([Uint8Array.of(1, 2, 3)], name, { type: 'image/png' });
const word = (body: string): string =>
  `<html xmlns:w="urn:schemas-microsoft-com:office:word"><body><!--StartFragment-->${body}<!--EndFragment--></body></html>`;

describe('words from outside', () => {
  it('without any formatting are left to the plain text, which takes the look of its place', () => {
    expect(
      readIn({ html: '<meta charset="utf-8"><span style="color: rgb(0, 0, 0)">two words</span>', text: 'two  words' }),
    ).toBeUndefined();
    expect(readIn({ html: '<b>two words</b>', text: 'two words' })?.slice.open).toEqual([true, true]);
    expect(readIn({ text: 'two words' })).toBeUndefined();
    expect(readIn({ html: '<p></p>', text: 'two words' })).toBeUndefined();
  });

  it('come with their looks, also where only styles say them', () => {
    expect(
      read(
        '<p><span style="font-weight:700">a</span><b style="font-weight:normal">b</b><em>c</em><i style="font-style:normal">d</i></p>',
      ),
    ).toEqual(['**a**b_c_d']);
    expect(
      read('<style>.x{font-weight:bold} p.y{font-style:italic}</style><p class="y">a<span class="x">b</span></p>'),
    ).toEqual(['_a_**_b_**']);
    expect(read('<h2>a <b>b</b></h2>')).toEqual(['#2 a b']);
  });

  it('come with the first and the last rule of a style sheet that stands in a comment, as Word writes it', () => {
    const html = '<style><!--\n.x{font-weight:bold}\n/* y --> */.y{font-style:italic}\n--></style>';
    expect(read(`${html}<p><span class="x">a</span><span class="y">b</span></p>`)).toEqual(['**a**_b_']);
  });

  it('keep their colours, lines and sizes only as a number of what was lost', () => {
    const html =
      '<p>a <span style="color:#c00">red</span> <u>line</u> <s>out</s> <span style="background:yellow">back</span></p>';
    expect(read(html)).toEqual(['a red line out back']);
    expect(lost(html)).toEqual({ colours: 2, styles: 2 });
    expect(lost('<p style="color:#333">grey <span style="color:black">black</span></p>')).toEqual({});
  });

  it('have the style of the field if theirs has the same name', () => {
    const page = word('<p class=Note>a</p><p class=Other>b</p><p class=MsoNormal>c <span class=Term>d</span></p>');
    expect(read(page)).toEqual(['.note a', 'b', 'c term(d)']);
  });

  it('are blank where a page is blank, and keep their breaks where it says so', () => {
    expect(read('<p> a \n b <br> c </p>\n <p>&nbsp;</p><p><br></p><div>d<div>e</div>f</div>')).toEqual([
      'a b\\nc',
      'd',
      'e',
      'f',
    ]);
    expect(read('<pre>a\n  b</pre><p style="white-space:pre-wrap">c\n  d</p>')).toEqual(['a\\n  b', 'c\\n  d']);
  });

  it('keep raised and lowered numbers as signs of their own', () => {
    expect(
      read(
        '<p>m<sup>2</sup> CO<sub>2</sub> 10<sup>-3</sup> 2<sup>10</sup> x<span style="vertical-align:super">4</span></p>',
      ),
    ).toEqual(['m² CO₂ 10⁻³ 2¹⁰ x⁴']);
  });

  it('stay where a heading, a list or a table is not allowed, and it is said', () => {
    const html =
      '<h1>a</h1><h4>b</h4><ol start="3"><li>c<ul><li>d</li></ul></li><li>e</li></ol><table><tr><td>f</td><td>g</td></tr></table>';
    expect(read(html, { bold: true })).toEqual(['**a**', '**b**', '3. c', '- d', '4. e', 'f\tg']);
    expect(lost(html, { bold: true })).toEqual({ headings: 2, tables: 1 });
    expect(read(html, {})).toEqual(['**a**', '**b**', '3. c', '- d', '4. e', 'f\tg']);
  });
});

describe('a table from outside', () => {
  it('keeps the words that stand in none of its cells, above it as in a browser', () => {
    expect(read('<table>a<tr><td>1</td> <b>b</b><td>2</td></tr><p>c</p><tr><td>3</table>')).toEqual([
      'a',
      'c',
      '**b**',
      'table',
      '  1 | 2',
      '  3 | ',
    ]);
  });
});

describe('an address from outside', () => {
  it('counts only if anybody can open it', () => {
    const html = [
      'https://example.org/a',
      'HTTP://example.org',
      'mailto:a@example.org',
      'tel:+49',
      // eslint-disable-next-line no-script-url -- it is what must not get in
      'javascript:alert(1)',
      ' java\nscript:alert(1)',
      '&#106;avascript:alert(1)',
      'data:text/html,a',
      'vbscript:a',
      'file:///C:/a',
      'blob:https://example.org/a',
      '//example.org',
      '/a',
      '#a',
      `https://example.org/${'a'.repeat(5000)}`,
    ].map((href) => `<p><a href="${href}">a</a></p>`);
    const links = readIn({ html: html.join('') })?.slice.parts.map((p) => p.runs?.[0]?.link);
    expect(links?.filter((x) => x && !/^(https?:|mailto:|tel:)/i.test(x))).toEqual([]);
    expect(links?.slice(4)).toEqual(Array.from({ length: 11 }, () => undefined));
    expect(links?.[0]).toBe('https://example.org/a');
  });

  it('is only words in a field without links', () => {
    expect(readIn({ html: '<a href="https://example.org">a</a>, b' }, {})).toMatchObject({
      slice: { parts: [{ runs: [{ text: 'a, b' }] }] },
      lost: { links: 1 },
    });
  });
});

describe('a name of the application', () => {
  it('comes back from our own HTML, as long as its kind is allowed and its id can be one', () => {
    expect(read('<p>a <span data-target="role:r1">Driver</span></p>')).toEqual(['a {role:r1}']);
    for (const target of ['place:p1', 'role:', 'role', ':r1', 'role:a b', `role:${'a'.repeat(400)}`, 'constructor:a'])
      expect(read(`<p>a <span data-target="${target}">Driver</span></p>`), target).toEqual(['a Driver']);
  });
});

describe('pictures', () => {
  const data = 'data:image/png;base64,iVBORw0KGgo=';
  it('come from data in the page and from files alone, never from an address', () => {
    const got = readIn({ html: `<p>a</p><img src="${data}" alt="A gate"><img src="https://example.org/a.png">` });
    expect(written(got?.slice.parts ?? [])).toEqual(['a', 'img ~0 A gate', 'img ~']);
    expect(got?.pictures.map((f) => [f.type, f.size])).toEqual([['image/png', 8]]);
    expect(got?.lost).toEqual({ pictures: 1 });
    expect(readIn({ files: [png(), png()] })?.slice.parts.map((p) => p.image)).toEqual(['~0', '~1']);
    expect(readIn({ files: [png()], html: '<img src="https://example.org/a.png" alt="A gate">' })).toMatchObject({
      slice: { parts: [{ image: '~0', alt: 'A gate' }] },
      lost: {},
    });
  });

  it('of a kind that can run something or that nobody can show are not taken', () => {
    for (const kind of ['svg+xml', 'x-emf', 'bmp'])
      expect(lost(`<p>a</p><img src="data:image/${kind};base64,AAAA">`), kind).toEqual({ pictures: 1 });
    expect(lost('<p>a</p><img src="data:image/png;base64,=A=">')).toEqual({ pictures: 1 });
  });

  it('are lost, and said, in a field without them', () => {
    expect(readIn({ files: [png()] }, {})).toMatchObject({ slice: { parts: [] }, lost: { pictures: 1 } });
    expect(lost(`<p>a</p><img src="${data}">`, {})).toEqual({ pictures: 1 });
  });

  it('of the cells, which Excel adds, are left aside', () => {
    const excel = samples().find((s) => s.name === 'excel-range')?.from;
    const got = readIn({ ...excel, files: [png('image.png')] });
    expect(got?.pictures).toEqual([]);
    expect(got?.slice.parts.map((p) => p.kind)).toEqual(['table']);
    expect(got?.lost).not.toHaveProperty('pictures');
    expect(readIn({ html: '<p><b>a</b></p>', files: [png('image.png')] })).toMatchObject({ pictures: [], lost: {} });
  });

  it('of Word are taken from its RTF only if both have as many', () => {
    const page = word(
      '<p class=MsoNormal><img src="file:///C:/a.png"></p><p class=MsoNormal>a<img src="file:///C:/b.png"></p>',
    );
    const one = '{\\pict\\pngblip 01}';
    expect(readIn({ html: page, rtf: `{\\rtf1${one}${one}}` })?.pictures).toHaveLength(2);
    const less = readIn({ html: page, rtf: `{\\rtf1${one}}` });
    expect(less?.pictures).toHaveLength(0);
    expect(less?.lost).toEqual({ pictures: 2 });
  });

  it('in a cell go below the table', () => {
    expect(read(`<table><tr><td>a<img src="${data}"></td><td>b</td></tr></table><p>c</p>`)).toEqual([
      'table',
      '  a | b',
      'img ~0',
      'c',
    ]);
  });
});

describe('what is too large', () => {
  it('is said, and nothing goes in: not a part of it', () => {
    const long = `<p>${'words '.repeat(20)}</p>`.repeat(5000);
    expect(readIn({ html: long })).toEqual({
      slice: { parts: [], open: [false, false] },
      pictures: [],
      lost: { tooLong: 1 },
    });
    expect(readIn({ html: '<p>a</p>'.repeat(limits.parts + 1) })?.lost).toEqual({ tooLong: 1 });
    expect(readIn({ html: '<p>a</p>'.repeat(limits.parts) })?.slice.parts).toHaveLength(limits.parts);
  });

  it('leaves it to the plain text if only the HTML is so large', () => {
    expect(readIn({ html: `<p style="${'a'.repeat(5_100_000)}">a</p>`, text: 'a' })).toBeUndefined();
  });

  it('cuts a table at what one can have', () => {
    const table = `<table>${'<tr><td>a</td><td>b</td></tr>'.repeat(limits.rows + 7)}</table>`;
    const got = readIn({ html: table });
    expect(got?.slice.parts[0]?.rows).toHaveLength(limits.rows);
    expect(got?.lost).toEqual({ cut: 7 });
    const wide = readIn({ html: `<table><tr>${'<td>a</td>'.repeat(limits.columns + 2)}</tr><tr><td>b</table>` });
    expect(wide?.slice.parts[0]?.columns).toHaveLength(limits.columns);
    expect(wide?.lost).toEqual({ cut: 2 });
    pastedAnywhere({ html: table }, all);
  });
});
