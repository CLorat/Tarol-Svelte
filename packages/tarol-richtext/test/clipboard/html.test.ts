import { describe, expect, it } from 'vitest';
import { readHtml, type Tag } from '../../src/lib/clipboard/read-html.js';

/** The elements as they stand in each other: `p(one b(two))`. */
const tree = (tag: Tag): string => tag.inner.map((x) => (typeof x === 'string' ? x : `${x.name}(${tree(x)})`)).join('');
const read = (html: string): string => {
  const got = readHtml(html);
  return got ? tree(got.body) : 'nothing';
};

describe('HTML read without the browser', () => {
  it('ends what nobody ends, as a browser does', () => {
    expect(read('<p>one<p>two<ul><li>a<li>b<ul><li>c</ul></ul>x')).toBe('p(one)p(two)ul(li(a)li(bul(li(c))))x');
    expect(read('<table><tr><td>1<td>2<tr><td>3</table>')).toBe('table(tr(td(1)td(2))tr(td(3)))');
    expect(read('<dl><dt>a<dd>b<dt>c</dl>')).toBe('dl(dt(a)dd(b)dt(c))');
  });

  it('keeps a look on that is closed too early', () => {
    expect(read('<b>one<i>two</b>three</i>')).toBe('b(onei(two))i(three)');
  });

  it('lets a wrong end end nothing around it', () => {
    expect(read('<p>one</b> two</li></p>')).toBe('p(one two)');
    expect(read('<table><tr><td>one</p></b> two</td><td>3</td></tr></table>')).toBe('table(tr(td(one two)td(3)))');
  });

  it('reads attributes with every sort of quote, and the first of two', () => {
    const [p] = readHtml(`<p a="1>2" b='x "y"' c=z/w d A=3 e = f>x</p>`)?.body.inner ?? [];
    expect(typeof p === 'object' && [...p.attributes]).toEqual([
      ['a', '1>2'],
      ['b', 'x "y"'],
      ['c', 'z/w'],
      ['d', ''],
      ['e', 'f'],
    ]);
  });

  it('reads signs by their numbers, and names no element that is written as words', () => {
    expect(read('<p>&lt;b&gt; &#65;&#x42; &#150; &amp;lt; &#0;&#xD800;&#99999999; a &lt b < c <3')).toBe(
      'p(<b> AB – &lt; \ufffd\ufffd\ufffd a < b < c <3)',
    );
  });

  it('takes only what was selected, if the program says it', () => {
    expect(read('<p>no</p><!--StartFragment--><p>yes</p><!--EndFragment--><p>no</p>')).toBe('p()p(yes)p()');
    expect(read('<img><!--StartFragment-->a<br><!--EndFragment--><img><br>')).toBe('abr()');
    expect(read('<table><tr><!--StartFragment--><td>1</td><!--EndFragment--><td>2</table>')).toBe(
      'table(tr(td(1)td()))',
    );
  });

  it('never takes what stands in a script, a style or a comment for words', () => {
    expect(read('<script>"<p>no"</script><style>p{}</style><!-- <p>no --><p>yes<title></p></title>!</p>')).toBe(
      'p(yes!)',
    );
    expect(readHtml('<style>a{}</style><style>b{}')?.css).toBe('a{}b{}');
  });

  it('puts the data of pictures aside', () => {
    const got = readHtml('<img src="data:image/png;base64,AAAA"><img src="data:image/gif;base64,BBBB">');
    expect(got?.data).toEqual(['data:image/png;base64,AAAA', 'data:image/gif;base64,BBBB']);
    expect(got?.body.inner.map((t) => typeof t === 'object' && t.attributes.get('src'))).toEqual(['data:0', 'data:1']);
  });

  it('goes no deeper than anything needs, and keeps the words that stand deeper', () => {
    const got = readHtml(`${'<div>'.repeat(1000)}deep${'</div>'.repeat(1000)}<p>after`);
    expect(got && tree(got.body).replace(/\(?div\(|\)|br\(/g, '')).toBe('deepp(after');
  });

  it('says nothing of an element or a comment that is cut off', () => {
    const html = '<p class="a">one <b title=\'x\'>two</b><!-- note --> &amp; three</p>';
    const words = 'one two & three<';
    for (let n = 0; n <= html.length; n++) {
      const said = read(html.slice(0, n)).replace(/^p\(|b\(|\)/g, '');
      const cut = said.replace(/<$/, '').replace(/&a?m?p?$/, '');
      expect(words.startsWith(cut), html.slice(0, n)).toBe(true);
    }
  });
});
