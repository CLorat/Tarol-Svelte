import { flushSync, mount } from 'svelte';
import type { Editor, Extension, Names, TextRules } from '../src/lib/editor.js';
import type { Found, FormattedTextEditorProps } from '../src/lib/svelte/index.js';
import Component from './Component.svelte';
import { counted } from '../src/lib/view/view.js';
import { demo } from './demo.js';
import type { Lab, Outside, Sent } from './lab.js';

// The same lab as `main.ts`, on the real component: `component.html?lang=de&dark&readonly`.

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
const buttons: Extension = {
  name: 'lab',
  toolbar: [
    {
      command: 'kind',
      arg: { kind: 'demo.check' },
      label: 'Checklist',
      needs: 'demo.check',
      icon: 'M4 5h6v6H4zM5.5 8l1.2 1.2L9 6.5M13 8h7M4 14h6v6H4zM13 17h7',
    },
    {
      command: 'insertInline',
      arg: { kind: 'demo.formula', data: { source: 'a + b' } },
      label: 'Formula',
      needs: 'demo.formula',
    },
  ],
};
const query = new URLSearchParams(location.search);
const problems: string[] = [];
window.addEventListener('error', (e) => problems.push(`exception: ${e.message}`));
window.addEventListener('unhandledrejection', (e) => problems.push(`rejection: ${String(e.reason)}`));
document.addEventListener('securitypolicyviolation', (e) =>
  problems.push(`policy: ${e.effectiveDirective} ${e.blockedURI}`),
);
/** Every picture is the same field with a frame: the lab shows where one is, and keeps none. */
const picture = URL.createObjectURL(
  new Blob(
    [
      '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320"><rect width="640" height="320" fill="#9ab"/><path d="M0 320 220 120 360 240 460 160 640 320Z" fill="#567"/></svg>',
    ],
    { type: 'image/svg+xml' },
  ),
);

let searching: 'slow' | 'fails' | undefined;
const found: readonly Found[] = Object.entries(names).flatMap(([target, all]) =>
  Object.entries(all).map(([id, name]) => ({ target, id, name })),
);
let [takes, fails]: [number, boolean | string] = [0, false];
const stored = new Map<string, Sent>();
let untouched = true;

const app = document.getElementById('app');
if (!app) throw new Error('no #app');
const first: FormattedTextEditorProps = {
  value: { v: 1, parts: [] },
  rules,
  label: 'Text',
  names,
  lang: 'en',
  scope: 'lab',
  kinds: [demo, buttons],
  readOnly: query.has('readonly'),
  styles: {
    note: { 'border-inline-start': '3px solid', 'padding-inline-start': '0.5rem' },
    warning: { 'border-inline-start': '3px double', 'padding-inline-start': '0.5rem', 'font-weight': '600' },
    term: { 'text-decoration': 'underline dotted' },
  },
  async search(words, kinds, signal) {
    const how = searching;
    if (how === 'slow') await new Promise((done) => setTimeout(done, 1000));
    signal.throwIfAborted();
    if (how === 'fails') throw new Error('no answer');
    return found.filter((f) => kinds.includes(f.target) && f.name.toLowerCase().includes(words.toLowerCase()));
  },
  image(id) {
    const own = stored.get(id);
    return Promise.resolve(
      own ? { ...own, url: URL.createObjectURL(own.file) } : { url: picture, width: 640, height: 320 },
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
};
const page: {
  readonly engine: () => Editor | undefined;
  readonly held: () => FormattedTextEditorProps['value'];
  readonly set: (now: Partial<FormattedTextEditorProps>, anew?: boolean) => void;
} = mount(Component, {
  target: app,
  props: { first, lang: query.get('lang') ?? 'en', dark: query.has('dark'), testId: 'text' },
});
document.addEventListener('focusin', (e) => {
  if (e.target instanceof Element && e.target.matches('[role=textbox]')) untouched = false;
});

const there = async (): Promise<Editor> => {
  for (;;) {
    const editor = page.engine();
    if (editor?.element?.hasAttribute('data-testid')) return editor;
    await new Promise((done) => setTimeout(done, 5));
  }
};
const now = (): Editor => {
  const editor = page.engine();
  if (!editor) throw new Error('the engine is not loaded: wait for lab.ready');
  return editor;
};
function carried({ html, text, rtf, files = [] }: Outside): DataTransfer {
  const data = new DataTransfer();
  for (const [type, words] of Object.entries({ 'text/html': html, 'text/plain': text, 'text/rtf': rtf }))
    if (words !== undefined) data.setData(type, words);
  for (const file of files) data.items.add(file);
  return data;
}
const lab: Lab = {
  ready: there().then(() => undefined),
  load(text, { kinds = 'demo', search, ...o } = {}) {
    searching = search;
    untouched = true;
    page.set(
      {
        rules,
        names,
        readOnly: query.has('readonly'),
        ...o,
        value: text,
        kinds: kinds === 'demo' ? [demo, buttons] : [],
      },
      true,
    );
    flushSync();
    lab.ready = there().then(() => undefined);
  },
  stored: () => now().stored(),
  parts: () => now().parts(),
  selection: () => (untouched ? null : now().selection()),
  select(selection) {
    now().focus();
    now().run('select', selection);
  },
  run: (command, arg) => now().run(command, arg),
  can: (command, arg) => now().can(command, arg),
  on: (command, arg) => now().on(command, arg),
  rules(to) {
    page.set({ rules: to });
    flushSync();
  },
  saved() {
    page.set({ stored: now().stored() });
    flushSync();
  },
  readOnly(yes) {
    page.set({ readOnly: yes });
    flushSync();
  },
  // it stands on the screen
  lost: () => null,
  toDos: () => now().toDos(),
  asked: () => now().asked(),
  upload: (ms, how = false) => ([takes, fails] = [ms, how]),
  send: (files, where) =>
    now()
      .upload(files, where)
      .map((u) => u.id),
  uploads: () =>
    now().uploads.map(({ id, name, state, progress, code }) => ({
      id,
      name,
      state,
      ...(progress === undefined ? {} : { progress }),
      ...(code === undefined ? {} : { code }),
    })),
  retry: (id) =>
    now()
      .uploads.find((u) => u.id === id)
      ?.retry(),
  cancel: (id) =>
    now()
      .uploads.find((u) => u.id === id)
      ?.cancel(),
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
    now().element?.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  },
  drop(what, at, { over = false, copy = false } = {}) {
    const box = now().box(at);
    if (!box) return;
    const [clientX, clientY] = [box.x, box.y + box.height / 2];
    const target = document.elementFromPoint(clientX, clientY) ?? now().element;
    const dataTransfer = carried(what);
    for (const type of ['dragenter', 'dragover', ...(over ? [] : ['drop', 'dragend'])])
      target?.dispatchEvent(
        new DragEvent(type, { dataTransfer, clientX, clientY, ctrlKey: copy, bubbles: true, cancelable: true }),
      );
  },
  marker: () => now().marker(),
  box(of) {
    const { x, y, width, height } = now().box(of) ?? {};
    return x === undefined ? null : { x, y: y ?? 0, width: width ?? 0, height: height ?? 0 };
  },
  // the component answers these itself: a test looks at what is on the screen
  opened: () => [],
  told: () => [],
  drawn: () => counted(),
  async settled() {
    await new Promise((done) => setTimeout(done));
    now().flush();
    await new Promise((done) => requestAnimationFrame(done));
    flushSync();
  },
  problems: () => problems.splice(0),
};
window.lab = lab;
