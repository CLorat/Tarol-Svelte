import { changeOf, type Extension, type State } from '../src/lib/editor.js';
import { demo as kinds } from '../test/demo.js';

const lineOf = ({ selection }: State): string => (selection.kind === 'text' ? selection.head.part : selection.part);

/** The example of an extension: a checklist, a block that would show assets, and a formula. */
export const demo: Extension = {
  name: 'demo',
  blocks: [
    {
      ...kinds.blocks?.['demo.check'],
      kind: 'demo.check',
      place: 'line',
      draw(host, first) {
        let drawn = first;
        const box = host.ownerDocument.createElement('input');
        box.type = 'checkbox';
        box.ariaLabel = 'Done';
        // Tab leaves the text and doesn't go through its boxes: with the caret in the item, Ctrl+Enter ticks it
        box.tabIndex = -1;
        box.addEventListener('change', () => {
          drawn.set(box.checked ? { done: true } : null);
        });
        host.append(box);
        const update = (now: typeof first): void => {
          drawn = now;
          box.checked = now.data['done'] === true;
          box.disabled = !now.editing;
        };
        update(first);
        return {
          update,
          destroy: () => {
            box.remove();
          },
        };
      },
    },
    {
      ...kinds.blocks?.['demo.assets'],
      kind: 'demo.assets',
      place: 'object',
      draw(host, first) {
        host.classList.add('demo-assets');
        const update = (now: typeof first): void =>
          void (host.textContent = `${now.alt} (${JSON.stringify(now.data['type'])})`);
        update(first);
        return {
          update,
          destroy: () => {
            host.replaceChildren();
          },
        };
      },
    },
  ],
  inlines: [
    {
      ...kinds.inlines?.['demo.formula'],
      kind: 'demo.formula',
      draw(host, first) {
        const update = (now: typeof first): void => void (host.textContent = now.alt);
        update(first);
        return {
          update,
          destroy: () => {
            host.replaceChildren();
          },
        };
      },
    },
  ],
  commands: {
    'demo.list': { run: (state) => changeOf(state).set(lineOf(state), { kind: 'demo.check', level: 1, alt: '[ ]' }) },
    'demo.tick': {
      run(state) {
        const id = lineOf(state);
        const part = state.parts.find((p) => p.id === id);
        if (part?.kind !== 'demo.check') return undefined;
        const done = part.data?.['done'] !== true;
        return changeOf(state).set(id, { data: done ? { done } : null, alt: done ? '[x]' : '[ ]' });
      },
      on: (state) => state.parts.find((p) => p.id === lineOf(state))?.data?.['done'] === true,
    },
  },
  keys: { 'Mod+Enter': 'demo.tick', 'Mod+Shift+9': ['kind', { kind: 'demo.check' }] },
  inputRules: [{ at: /^\[\]$/, run: 'demo.list' }],
};
