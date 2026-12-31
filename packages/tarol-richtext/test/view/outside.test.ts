import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FormattedText } from '../../src/lib/editor.js';
import type { PasteRule } from '../../src/lib/extension.js';
import { readOutside } from '../../src/lib/clipboard/in.js';
import type { Part } from '../../src/lib/form/types.js';
import { all, show, type Shown } from './page.js';

const read = (html: string, paste: readonly PasteRule[] = []): readonly Part[] =>
  readOutside({ html, text: '', rtf: '', files: [] }, { rules: all, paste })?.slice.parts ?? [];
const words = (parts: readonly Part[]): string[] => parts.map((p) => (p.runs ?? []).map((r) => r.text ?? '*').join(''));

let shown: Shown | undefined;
afterEach(() => {
  shown?.end();
  shown = undefined;
  vi.restoreAllMocks();
});

describe('the names of signs', () => {
  it('are the ones that the browser knows', () => {
    expect(
      words(read('<p>&Uuml;ber 5&nbsp;&euro; &ndash; &hellip; &sup2; &NotAName; &constructor; &AMP;</p>')),
    ).toEqual(['Über 5\xa0€ – … ² &NotAName; &constructor; &']);
  });

  it('come from a parser that gets nothing else', () => {
    const parse = vi.spyOn(DOMParser.prototype, 'parseFromString');
    read('<p onclick="alert(1)">&auml;<img src=x onerror="alert(1)">&lt;b&gt;</p>');
    const given = parse.mock.calls.map(([text]) => text);
    expect(JSON.stringify(given)).toBe('["&auml;"]');
    expect(given[0], 'under a policy, as strict pages want it').not.toBeTypeOf('string');
  });
});

describe('an element that the application reads itself', () => {
  const chip: PasteRule = {
    selector: 'span.chip[data-id]',
    read: (e) => ({ target: 'asset', id: e.getAttribute('data-id') ?? '' }),
  };
  const box: PasteRule = {
    selector: 'aside > p',
    read: (e) => ({ kind: 'demo.check', runs: [{ text: e.textContent }] }),
  };

  it('becomes a run or a part', () => {
    const parts = read(
      '<p>At <span class="chip" data-id="a1">the dock</span>.</p><aside><p>Shut?</p></aside><p>x</p>',
      [chip, box],
    );
    expect(parts.map((p) => p.kind)).toEqual(['paragraph', 'demo.check', 'paragraph']);
    expect(parts[0]?.runs).toEqual([{ text: 'At ' }, { target: 'asset', id: 'a1' }, { text: '.' }]);
  });

  it('stands in no page, loads nothing, and has nothing that runs', () => {
    const seen: Element[] = [];
    const image: PasteRule = { selector: 'img', read: (e) => void seen.push(e) };
    read('<p><img src="https://example.org/a.png" onerror="alert(1)" style="color:red" alt="a"></p>', [image]);
    const [e] = seen;
    expect(e?.ownerDocument.defaultView).toBeNull();
    expect(e?.getAttributeNames()).toEqual(['src', 'alt']);
  });

  it('keeps its words if the application fails', () => {
    const report = vi.spyOn(globalThis, 'reportError').mockImplementation(() => undefined);
    const wrong: PasteRule = {
      selector: 'b',
      read: () => {
        throw new Error('no');
      },
    };
    expect(words(read('<p>a <b>b</b></p>', [wrong, { selector: '<<', read: () => undefined }]))).toEqual(['a b']);
    expect(report).toHaveBeenCalled();
  });
});

describe('a paste from another program', () => {
  const text: FormattedText = { v: 1, parts: [{ id: 'aaaaa1', kind: 'paragraph', runs: [{ text: 'before' }] }] };
  const paste = (s: Shown, html: string, plain: string): void => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/html', html);
    clipboardData.setData('text/plain', plain);
    s.root.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  };

  it('comes with its formatting, and what is lost is said', () => {
    const lost: object[] = [];
    shown = show(text, { onLost: (l) => lost.push(l) });
    const end = { part: 'aaaaa1', at: 6 };
    shown.editor.run('select', { kind: 'text', anchor: end, head: end });
    paste(shown, '<ul><li>a <b style="color:red">b</b></li><li>c</li></ul>', 'a b\nc');
    const parts = shown.editor.parts();
    expect(parts.map((p) => p.kind)).toEqual(['paragraph', 'bullet']);
    expect(shown.root.querySelectorAll('strong, b')).toHaveLength(1);
    expect(lost).toMatchObject([{ colours: 1 }]);
    expect(shown.errors).toEqual([]);
  });
});
