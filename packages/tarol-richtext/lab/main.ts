import {
  createEditor,
  type Editor,
  type EditorOptions,
  type Lost,
  type Names,
  type TextRules,
} from '../src/lib/editor.js';
import { demo } from './demo.js';
import type { Lab } from './lab.js';

const rules: TextRules = {
  headings: [1, 2, 3],
  lists: true,
  tables: true,
  images: true,
  bold: true,
  italic: true,
  webLinks: true,
  targets: ['asset', 'role'],
  paragraphStyles: ['note', 'warning'],
  textStyles: ['term'],
  blocks: ['demo.check', 'demo.assets'],
  inlines: ['demo.formula'],
};
const names: Names = {
  asset: { a1: 'Dock 3' },
  role: { r1: 'Driver', 'warehouse-manager': 'Warehouse manager' },
};
/** Every picture is the same grey field: the lab shows where one is, and keeps none. */
const picture = URL.createObjectURL(
  new Blob(
    [
      '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="120"><rect width="320" height="120" fill="#aaa"/></svg>',
    ],
    { type: 'image/svg+xml' },
  ),
);
const problems: string[] = [];
window.addEventListener('error', (e) => problems.push(`exception: ${e.message}`));
window.addEventListener('unhandledrejection', (e) => problems.push(`rejection: ${String(e.reason)}`));
document.addEventListener('securitypolicyviolation', (e) =>
  problems.push(`policy: ${e.effectiveDirective} ${e.blockedURI}`),
);

function lab(testId: string, label: string): Lab {
  const host = document.createElement('div');
  document.getElementById('editors')?.append(host);
  let editor: Editor;
  let lost: Lost | null = null;
  /** Nobody was ever in the text. */
  let untouched = true;
  const begin = (o: Pick<EditorOptions, 'text'> & Partial<EditorOptions>): void => {
    editor = createEditor({
      rules,
      names,
      label,
      lang: 'en',
      scope: 'lab',
      image: () => Promise.resolve({ url: picture, width: 320, height: 120 }),
      extensions: [demo],
      styles: {
        note: { 'border-inline-start': '3px solid', 'padding-inline-start': '0.5rem' },
        warning: { 'border-inline-start': '3px double', 'padding-inline-start': '0.5rem', 'font-weight': '600' },
        term: { 'text-decoration': 'underline dotted' },
      },
      onLost: (what) => (lost = what),
      onError: (e) => problems.push(`error: ${String(e)}`),
      ...o,
    });
    editor.mount(host);
    const text = host.querySelector<HTMLElement>('[role=textbox]');
    text?.setAttribute('data-testid', testId);
    text?.addEventListener('focus', () => (untouched = false));
  };
  begin({ text: { v: 1, parts: [] } });
  return {
    ready: Promise.resolve(),
    load(text, { kinds = 'demo', ...o } = {}) {
      editor.destroy();
      lost = null;
      untouched = true;
      begin({ text, ...o, extensions: kinds === 'demo' ? [demo] : [] });
    },
    stored: () => editor.stored(),
    parts: () => editor.parts(),
    selection: () => (untouched ? null : editor.selection()),
    select(selection) {
      editor.focus();
      editor.run('select', selection);
    },
    run: (command, arg) => editor.run(command, arg),
    can: (command, arg) => editor.can(command, arg),
    on: (command, arg) => editor.on(command, arg),
    rules: (now) => (editor.rules = now),
    saved: () => {
      editor.saved(editor.stored());
    },
    readOnly: (yes) => (editor.readOnly = yes),
    lost: () => lost,
    toDos: () => editor.toDos(),
    asked: () => editor.asked(),
    upload: () => undefined,
    drawn: () => editor.drawn(),
    async settled() {
      await new Promise((done) => setTimeout(done));
      editor.flush();
    },
    problems: () => problems.splice(0),
  };
}

window.lab = lab('text', 'Text');
if (new URLSearchParams(location.search).get('editors') === '2') window.lab2 = lab('text-2', 'Second text');
