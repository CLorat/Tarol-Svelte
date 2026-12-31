// What other programs do to a page: spelling, translation, extensions. All of them run inside the page.
import type { Page } from '@playwright/test';

export async function other(page: Page, testId: string, name: string, words = '', by = ''): Promise<void> {
  await page.evaluate(
    ({ testId, name, words, by }) => {
      const root = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!;
      const nodes = () => {
        const all: Text[] = [];
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) all.push(walk.currentNode as Text);
        return all;
      };
      const find = () => {
        for (const n of nodes()) {
          const at = n.data.indexOf(words);
          if (at >= 0) return { n, at };
        }
        throw new Error(`"${words}" isn't in one text node`);
      };
      const range = () => {
        const { n, at } = find();
        const r = document.createRange();
        r.setStart(n, at);
        r.setEnd(n, at + words.length);
        return r;
      };
      switch (name) {
        // the browser's own menu for a misspelled word: Chromium selects the word, asks, and puts the other one in
        case 'spelling': {
          let r = range();
          document.getSelection()!.setBaseAndExtent(r.startContainer, r.startOffset, r.endContainer, r.endOffset);
          const dataTransfer = new DataTransfer();
          dataTransfer.setData('text/plain', by);
          r = range();
          const about = { inputType: 'insertReplacementText', dataTransfer, bubbles: true };
          if (
            root.dispatchEvent(
              new InputEvent('beforeinput', { ...about, cancelable: true, targetRanges: [new StaticRange(r)] }),
            )
          ) {
            const { n, at } = find();
            n.replaceData(at, words.length, by);
            document.getSelection()!.collapse(n, at + by.length);
            root.dispatchEvent(new InputEvent('input', about));
          }
          break;
        }
        // an extension like a grammar checker: selects and uses the old editing command
        case 'extension': {
          const r = range();
          if (!root.contains(document.activeElement)) root.focus();
          document.getSelection()!.setBaseAndExtent(r.startContainer, r.startOffset, r.endContainer, r.endOffset);
          // eslint-disable-next-line @typescript-eslint/no-deprecated -- it is how extensions write
          document.execCommand('insertText', false, by);
          break;
        }
        // the page's translation: every text goes into <font><font>
        case 'translation':
          for (const n of nodes()) {
            if (!n.data.trim() || n.data === '\ufeff') continue;
            // eslint-disable-next-line @typescript-eslint/no-deprecated -- it is what the translation puts in
            const outer = document.createElement('font');
            // eslint-disable-next-line @typescript-eslint/no-deprecated -- the same
            const inner = document.createElement('font');
            inner.textContent = `${by}${n.data}`;
            outer.append(inner);
            n.replaceWith(outer);
          }
          break;
        // an extension that writes into the page without asking
        case 'write': {
          const { n, at } = find();
          n.replaceData(at, words.length, by);
          break;
        }
        case 'remove line':
          find().n.parentElement!.closest('[data-part],p')!.remove();
          break;
        case 'stray element': {
          const e = document.createElement('grammar-popup');
          e.textContent = 'help';
          root.append(e);
          break;
        }
        case 'attributes':
          root.setAttribute('data-gramm', 'false');
          (root.querySelector('[data-part]') ?? root.querySelector('p')!).setAttribute('data-checked', 'yes');
          break;
        default:
          throw new Error(`no program "${name}"`);
      }
    },
    { testId, name, words, by },
  );
}
