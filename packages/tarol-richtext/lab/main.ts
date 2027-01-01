import {
  createEditor,
  type Editor,
  type EditorOptions,
  type Lost,
  type Names,
  type TextRules,
} from '../src/lib/editor.js';
import { counted } from '../src/lib/view/view.js';
import { demo } from './demo.js';
import type { Lab, Outside, Sent } from './lab.js';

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
/** What the page of a clipboard or a drop carries. */
function carried({ html, text, rtf, files = [] }: Outside): DataTransfer {
  const data = new DataTransfer();
  for (const [type, words] of Object.entries({ 'text/html': html, 'text/plain': text, 'text/rtf': rtf }))
    if (words !== undefined) data.setData(type, words);
  for (const file of files) data.items.add(file);
  return data;
}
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
  let [takes, fails]: [number, boolean | string] = [0, false];
  const stored = new Map<string, Sent>();
  const opened: string[] = [];
  const told: string[] = [];
  const begin = (o: Pick<EditorOptions, 'text'> & Partial<EditorOptions>): void => {
    editor = createEditor({
      rules,
      names,
      label,
      lang: 'en',
      scope: 'lab',
      image(id) {
        const own = stored.get(id);
        return Promise.resolve(
          own ? { ...own, url: URL.createObjectURL(own.file) } : { url: picture, width: 320, height: 120 },
        );
      },
      async upload(file, { name, signal, progress }) {
        const [ms, code] = [takes, fails];
        // before the waiting: whoever began first is stored first, and gets the first number
        const { width, height } = await createImageBitmap(file);
        for (let part = 0; part < 4; part++) {
          progress(part / 4);
          await new Promise((done) => setTimeout(done, ms / 4));
          signal.throwIfAborted();
        }
        if (code) throw Object.assign(new Error('not sent'), typeof code === 'string' ? { code } : {});
        const id = `up${String(stored.size + 1)}`;
        stored.set(id, { id, name, type: file.type, bytes: file.size, width, height, file });
        return id;
      },
      onOpen: (what) => opened.push(what),
      onObject: (what, part) => told.push(`${what} ${part.kind}`),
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
    lost: () => lost && Object.fromEntries(Object.entries(lost).filter(([, n]) => n)),
    toDos: () => editor.toDos(),
    asked: () => editor.asked(),
    upload: (ms, how = false) => ([takes, fails] = [ms, how]),
    send: (files, where) => editor.upload(files, where).map((u) => u.id),
    uploads: () =>
      editor.uploads.map(({ id, name, state, progress, code }) => ({
        id,
        name,
        state,
        ...(progress === undefined ? {} : { progress }),
        ...(code === undefined ? {} : { code }),
      })),
    retry: (id) => editor.uploads.find((u) => u.id === id)?.retry(),
    cancel: (id) => editor.uploads.find((u) => u.id === id)?.cancel(),
    sent: () => [...stored.values()],
    async picture(width, height, type = 'image/png', name = 'picture') {
      const canvas = new OffscreenCanvas(width, height);
      const draw = canvas.getContext('2d');
      if (draw) {
        draw.fillStyle = '#8ab';
        draw.fillRect(0, 0, width, height / 2);
      }
      return new File([await canvas.convertToBlob({ type })], name, { type });
    },
    paste(what) {
      const clipboardData = carried(what);
      editor.element?.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    },
    drop(what, at, { over = false, copy = false } = {}) {
      const box = editor.box(at);
      if (!box) return;
      const [clientX, clientY] = [box.x, box.y + box.height / 2];
      const target = document.elementFromPoint(clientX, clientY) ?? editor.element;
      const dataTransfer = carried(what);
      for (const type of ['dragenter', 'dragover', ...(over ? [] : ['drop', 'dragend'])])
        target?.dispatchEvent(
          new DragEvent(type, { dataTransfer, clientX, clientY, ctrlKey: copy, bubbles: true, cancelable: true }),
        );
    },
    marker: () => editor.marker(),
    box(of) {
      const { x, y, width, height } = editor.box(of) ?? {};
      return x === undefined ? null : { x, y: y ?? 0, width: width ?? 0, height: height ?? 0 };
    },
    opened: () => opened.splice(0),
    told: () => told.splice(0),
    drawn: () => counted(),
    async settled() {
      await new Promise((done) => setTimeout(done));
      editor.flush();
    },
    problems: () => problems.splice(0),
  };
}

window.lab = lab('text', 'Text');
if (new URLSearchParams(location.search).get('editors') === '2') window.lab2 = lab('text-2', 'Second text');
