// A guide with a formatted text, as tarol-codegen and Tarol-Language write one (D-95, S-28, S-29).
import type { ChangeRequest, ReadOptions, Result, TarolClient } from '@clorat/tarol-client';
import type { FormattedText } from '@clorat/tarol-richtext';
import type { ScreenApi, ScreenAppModel, ScreenModel } from '../../src/lib/index.js';

const rules = { headings: [1, 2], lists: true, bold: true, targets: ['guide'], images: true, max: 5000 } as const;
const screen: ScreenModel = {
  name: 'GuidesScreen',
  route: '/guides',
  title: 'screen.GuidesScreen',
  reads: [{ kind: 'view', request: 'guideDetails', aggregate: 'Guide', route: '/guides/:id' }],
  actions: [
    { request: 'writeGuide', label: 'command.WriteGuide', aggregate: 'Guide', kind: 'change' },
    { request: 'renameGuide', label: 'command.RenameGuide', aggregate: 'Guide', kind: 'change' },
  ],
  navigation: { hidden: false },
};
/** `texts`: what the manifest says about the text. */
export const guides = (texts: 'rules' | 'code' | 'none'): ScreenAppModel => ({
  screens: [screen],
  reads: { guideDetails: { kind: 'view', aggregate: 'Guide', title: 'title', texts: ['text'] } },
  pickers: {},
  hints: { writeGuide: { text: 'formatted' } },
  ...(texts === 'none' ? {} : { texts: { writeGuide: { text: texts === 'code' ? 'code' : rules } } }),
  errorFields: {},
  navigation: () => [screen],
  actions: () => screen.actions,
});
const id = { guide: { type: 'id', id: 'Guide' } } as const;
export const api: ScreenApi = {
  requests: {
    guideDetails: ({ guide }: { guide: string }) => ({ path: `/guides/${guide}`, subject: guide, stream: 'Guide' }),
    writeGuide: ({ guide, ...body }: { guide: string }) => ({ method: 'POST', path: `/guides/${guide}/write`, body }),
    renameGuide: ({ guide, ...body }: { guide: string }) => ({ method: 'POST', path: `/guides/${guide}/name`, body }),
  },
  rules: {},
  shapes: {
    enums: {},
    changes: {
      writeGuide: { kind: 'change', params: id, fields: { text: { type: 'formatted' } } },
      renameGuide: { kind: 'change', params: id, fields: { title: { type: 'text' } } },
    },
    reads: {
      guideDetails: {
        kind: 'view',
        params: id,
        // a client from before the type was known: the manifest's `texts` say what it is
        fields: { id: { type: 'uuid' }, title: { type: 'text' }, text: { type: 'unknown' } },
      },
    },
  },
};
export const texts = {
  'command.WriteGuide': 'Write',
  'command.RenameGuide': 'Rename',
  'field.WriteGuide.text': 'Steps',
  'field.Guide.text': 'Steps',
};

const ok = <T>(value: T, version = 2): Result<T> => ({
  ok: true,
  value,
  status: 200,
  replayed: false,
  stale: false,
  notModified: false,
  version,
});

/** One guide in memory; a change is written into it, unless `answer` says otherwise. */
export function guideClient(first: FormattedText) {
  const guide = { id: 'g1', title: 'Change a tube', text: first };
  const changes: ChangeRequest[] = [];
  const listeners = new Set<() => void>();
  const state = { answer: undefined as Result<unknown> | undefined };
  const tell = (): void => {
    for (const l of listeners) l();
  };
  const client: TarolClient = {
    read: <T>(path: string, options?: ReadOptions) => {
      void options;
      return Promise.resolve(
        (path === '/guides/g1'
          ? ok({ ...guide })
          : { ok: false, status: 404, violation: { kind: 'error', code: 'x' } }) as Result<T>,
      );
    },
    change<T>(r: ChangeRequest) {
      changes.push(r);
      if (state.answer) return Promise.resolve(state.answer as Result<T>);
      Object.assign(guide, r.body);
      tell();
      return Promise.resolve(ok(undefined) as Result<T>);
    },
    url: (p) => p,
    invalidate: () => undefined,
    run: () => Promise.reject(new Error('no operation')),
    onChange: (l) => {
      const f = () => {
        l({ method: 'POST', path: '/guides' });
      };
      listeners.add(f);
      return () => listeners.delete(f);
    },
    position: null,
  };
  return { client, changes, guide, state, tell };
}
