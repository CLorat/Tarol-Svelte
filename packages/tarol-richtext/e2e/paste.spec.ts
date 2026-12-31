// Formatted text of other programs into every place. The samples are made up, after what these programs are known to write; whether the real ones write
// so is for a person to try. Each goes over the system's clipboard and Ctrl+V.
import { later } from './lib/later.ts';
import { everything, type Part, type Rules, type Run } from './lib/lab.ts';
import { canonical, read, write } from './lib/notation.ts';
import { paste, press } from './lib/actions.ts';
import { expect, test } from './lib/test.ts';

const waits = later('paste');
const office = 'xmlns:o="urn:schemas-microsoft-com:office:office"';
const item = (level: number, sign: string, words: string) =>
  `<p class=MsoListParagraphCxSpMiddle style='margin-left:36.0pt;text-indent:-18.0pt;mso-list:l0 level${level} lfo1'><![if !supportLists]><span style='mso-list:Ignore'>${sign}<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp; </span></span><![endif]>${words}<o:p></o:p></p>`;

interface Sample {
  name: string;
  html: string;
  /** Into an empty text. */
  to: string;
  /** The words that have to arrive wherever it goes, in their order. */
  words: string[];
  lost?: Record<string, number>;
}
const samples: Sample[] = [
  {
    name: 'a word processor: a heading, a list with a deeper one',
    html: `<html ${office} xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta name=Generator content="Microsoft Word 15"><style><!-- @list l0 {mso-list-id:1;} @list l0:level1 {mso-level-text:"%1\\.";} @list l0:level2 {mso-level-number-format:bullet; mso-level-text:o;} --></style></head><body><!--StartFragment--><h1>Unloading<o:p></o:p></h1><p class=MsoNormal>Ask the <b>driver</b>.<o:p></o:p></p>${item(1, '1.', 'Close the door')}${item(2, 'o', 'Look at the seal')}${item(1, '2.', 'Check the load')}<!--EndFragment--></body></html>`,
    to: 'h1 Unloading\np Ask the *driver*.\n# Close the door\n-- Look at the seal\n# Check the load',
    words: ['Unloading', 'driver', 'Close the door', 'Look at the seal', 'Check the load'],
  },
  {
    name: 'a word processor: what was deleted, hidden and said beside it stays out',
    html: `<html ${office}><body><!--StartFragment--><p class=MsoNormal>Keep <del>old words</del><ins>new words</ins><span style='display:none;mso-hide:all'>nobody sees</span>.</p><!--EndFragment--></body></html>`,
    to: 'p Keep new words.',
    words: ['Keep', 'new words'],
    lost: { deleted: 1, hidden: 1 },
  },
  {
    name: 'a spreadsheet: bold first row',
    html: `<html ${office} xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta name=ProgId content=Excel.Sheet><style><!-- .xl65 {font-weight:700;} --></style></head><body><table border=0 cellpadding=0 cellspacing=0 width=128><col width=64 span=2><!--StartFragment--><tr height=20><td height=20 class=xl65 width=64>Load</td><td class=xl65 width=64>Straps</td></tr><tr height=20><td height=20>Pallet</td><td align=right>2</td></tr><!--EndFragment--></table></body></html>`,
    to: 'tabh Load ¦ Straps ‖ Pallet ¦ 2',
    words: ['Load', 'Straps', 'Pallet', '2'],
  },
  {
    name: 'a word processor of the web',
    html: '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1a2b"><h2 dir="ltr"><span style="font-weight:400;">Safety</span></h2><p dir="ltr"><span style="font-weight:400;">Wear </span><span style="font-weight:700;">gloves</span></p><ol><li dir="ltr" aria-level="1"><p dir="ltr" role="presentation"><span>First</span></p></li><ul><li dir="ltr" aria-level="2"><p dir="ltr"><span>Deeper</span></p></li></ul><li dir="ltr" aria-level="1"><p dir="ltr"><span>Second</span></p></li></ol></b>',
    to: 'h2 Safety\np Wear *gloves*\n# First\n-- Deeper\n# Second',
    words: ['Safety', 'gloves', 'First', 'Deeper', 'Second'],
  },
  {
    name: 'a spreadsheet of the web',
    html: '<meta charset="utf-8"><google-sheets-html-origin><style type="text/css"><!--td {border: 1px solid #cccccc;}--></style><table xmlns="http://www.w3.org/1999/xhtml" cellspacing="0" cellpadding="0" dir="ltr" border="1" data-sheets-root="1"><colgroup><col width="100"/><col width="100"/></colgroup><tbody><tr style="height:21px;"><td>Drill</td><td style="text-align:right;">4</td></tr><tr style="height:21px;"><td>Saw</td><td style="text-align:right;">7</td></tr></tbody></table></google-sheets-html-origin>',
    to: 'tab Drill ¦ 4 ‖ Saw ¦ 7',
    words: ['Drill', '4', 'Saw', '7'],
  },
  {
    name: 'a mail',
    html: '<div class="elementToProof">Hello</div><div class="elementToProof"><br></div><div class="elementToProof">Please check <i>dock 3</i>.</div>',
    to: 'p Hello\np Please check _dock 3_.',
    words: ['Hello', 'Please check', 'dock 3'],
  },
  {
    name: 'a free word processor: a list that begins at three',
    html: '<html><head><meta name="generator" content="LibreOffice 25.2 (Linux)"/></head><body lang="en-GB"><h2 class="western">Order</h2><p style="margin-bottom: 0cm">See below</p><ol start="3"><li><p style="margin-bottom: 0cm">third</p></li><li><p>fourth</p></li></ol></body></html>',
    to: 'h2 Order\np See below\n#@3 third\n# fourth',
    words: ['Order', 'See below', 'third', 'fourth'],
  },
  {
    name: 'a page: links, a script, a list',
    html: '<h1>Rules</h1><script>alert(1)</script><style>p { color: red }</style><p>Read <a href="https://example.org/r">the rules</a> and <em>sign</em>.</p><ul><li>once</li><li>twice</li></ul>',
    to: 'h1 Rules\np Read <the rules>(https://example.org/r) and _sign_.\n- once\n- twice',
    words: ['Rules', 'the rules', 'sign', 'once', 'twice'],
  },
  {
    name: 'a page: lists in lists',
    html: '<ul><li>alpha<ul><li>beta<ol><li>gamma</li></ol></li></ul></li><li>delta</li></ul>',
    to: '- alpha\n-- beta\n### gamma\n- delta',
    words: ['alpha', 'beta', 'gamma', 'delta'],
  },
  {
    name: 'a page: a table between words, and a picture nobody can fetch',
    html: '<p>Before</p><table><thead><tr><th>Part</th><th>Count</th></tr></thead><tbody><tr><td>Bolt</td><td>12</td></tr></tbody></table><p>After</p><img src="https://example.org/x.png" alt="">',
    to: 'p Before\ntabh Part ¦ Count ‖ Bolt ¦ 12\np After',
    words: ['Before', 'Part', 'Count', 'Bolt', '12', 'After'],
    lost: { pictures: 1 },
  },
  {
    name: 'a page: merged cells are taken apart',
    html: '<table><tr><td colspan="2">Both</td><td>Third</td></tr><tr><td>One</td><td>Two</td><td>Three</td></tr></table>',
    to: 'tab Both ¦ ¦ Third ‖ One ¦ Two ¦ Three',
    words: ['Both', 'Third', 'One', 'Two', 'Three'],
    lost: { cells: 1 },
  },
  {
    name: 'a page: an address that runs code',
    html: '<p>Press <a href="javascript:alert(1)">here</a> or <a href="#there">there</a></p>',
    to: 'p Press here or there',
    words: ['Press', 'here', 'or', 'there'],
  },
];
const places: Record<string, { from: string; keeps: string[]; needs?: 'engine' }> = {
  'an empty text': { from: 'p |', keeps: [] },
  'the middle of a line': { from: 'p be|fore\np z1', keeps: ['be', 'fore', 'z1'] },
  'an item': { from: '# z1 |\n-- z2\n# z3', keeps: ['z1', 'z2', 'z3'] },
  'an empty item': { from: '# z1\n# |\n# z3', keeps: ['z1', 'z3'] },
  'a paragraph of a step': { from: '# z1\np1 |\n# z3', keeps: ['z1', 'z3'] },
  'a heading': { from: 'h2 z1 | z2\np z3', keeps: ['z1', 'z2', 'z3'] },
  'a bold word': { from: 'p *z1|z2*', keeps: ['z1', 'z2'] },
  'a link': { from: 'p <z1|z2>', keeps: ['z1', 'z2'] },
  'a selection of several parts': { from: 'p z1^x1\n# x2\nimg pic1\np x3|z2', keeps: ['z1', 'z2'] },
  'a cell': { from: 'tab | ¦ z1 ‖ z2 ¦ z3\np z4', keeps: ['z4'], needs: 'engine' },
  'an item of a cell': { from: 'tab z0 ¦ - z1 | ‖ z2 ¦ z3', keeps: ['z0'], needs: 'engine' },
  'selected cells': { from: 'tab [a ¦ b ‖ c ¦ d] ‖ z1 ¦ z2', keeps: ['z1', 'z2'], needs: 'engine' },
};
const plainRules: Rules = {};
/** All words of a text in their order, the parts and cells apart. */
const words = (parts: readonly Part[]): string =>
  parts
    .flatMap((p): { runs?: Run[] }[] => (p.rows ? p.rows.flatMap((r) => r.cells.flatMap((c) => c.lines)) : [p]))
    .map((l) => (l.runs ?? []).map((r) => r.text ?? '').join(''))
    .join('\n');
function inOrder(text: string, all: readonly string[]): string[] {
  let from = 0;
  return all.filter((w) => {
    const at = text.indexOf(w, from);
    if (at < 0) return true;
    from = at + w.length;
    return false;
  });
}
const clipboard = (s: Sample) => paste({ 'text/html': s.html, 'text/plain': s.words.join('\n') });

test.describe('formatted text of other programs', () => {
  test.skip(!!waits, waits);

  for (const s of samples) {
    test(s.name, async ({ robot }) => {
      await robot.load('p |');
      await robot.do(clipboard(s));
      const { parts } = await robot.state();
      const wanted = canonical(`${s.to}\np |`).split('\n').slice(0, -1).join('\n');
      expect(write(parts, null).replace(/\np\n\(no selection\)$|\n\(no selection\)$/, '')).toBe(wanted);
      if (s.lost) expect(await robot.page.evaluate(() => window.lab.lost())).toMatchObject(s.lost);
      expect(await robot.wrong()).toEqual([]);
      expect(await robot.thereAndBack()).toEqual([]);
    });

    test(`${s.name}: into every place`, async ({ robot }) => {
      test.setTimeout(60_000);
      for (const [place, { from, keeps, needs }] of Object.entries(places)) {
        if (needs && later(needs)) continue;
        await test.step(place, async () => {
          await robot.load(from);
          await robot.do(clipboard(s));
          const text = words((await robot.state()).parts);
          expect(inOrder(text, s.words), `${place}: words that are missing in "${text}"`).toEqual([]);
          expect(
            keeps.filter((w) => !text.includes(w)),
            `${place}: what stood there`,
          ).toEqual([]);
          expect(await robot.wrong(), place).toEqual([]);
          // one step back is everything
          await robot.do(press('Control+z'));
          expect((await robot.state()).parts, `${place}: one undo`).toEqual(read(from).parts);
          expect(await robot.wrong(), `${place}: after the undo`).toEqual([]);
        });
      }
    });

    test(`${s.name}: into a field that allows nothing`, async ({ robot }) => {
      await robot.load('p z1|', { rules: plainRules });
      await robot.do(clipboard(s));
      const { parts } = await robot.state();
      expect(inOrder(words(parts), s.words)).toEqual([]);
      expect(parts.every((p) => p.kind === 'paragraph')).toBe(true);
      expect(await robot.wrong()).toEqual([]);
      expect(await robot.thereAndBack()).toEqual([]);
    });
  }

  test('Ctrl+Shift+V takes only the words', async ({ robot }) => {
    await robot.load('p a |', { rules: everything });
    await robot.do(paste({ 'text/html': '<h1>One</h1><p><b>two</b></p>', 'text/plain': 'One\ntwo' }, true));
    expect(await robot.written()).toBe('p a One\np two|');
  });

  test('nothing of a page runs or is fetched when it is pasted', async ({ robot }) => {
    const asked: string[] = [];
    const hear = (r: { url(): string }) => asked.push(r.url());
    robot.page.on('request', hear);
    await robot.load('p |');
    await robot.do(
      paste({
        'text/html':
          '<p onclick="window.ran = 1">x</p><img src="https://example.org/x.png" onerror="window.ran = 1"><svg onload="window.ran = 1"></svg><iframe src="https://example.org/"></iframe><link rel="stylesheet" href="https://example.org/a.css">',
        'text/plain': 'x',
      }),
    );
    await robot.page.waitForTimeout(200);
    robot.page.off('request', hear);
    expect(asked.filter((u) => u.includes('example.org'))).toEqual([]);
    expect(await robot.page.evaluate(() => 'ran' in window)).toBe(false);
    expect((await robot.state()).parts[0]!.runs).toEqual([{ text: 'x' }]);
    expect(await robot.wrong()).toEqual([]);
  });
});
