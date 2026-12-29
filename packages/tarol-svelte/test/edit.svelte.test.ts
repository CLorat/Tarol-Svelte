// changeForm(…, { from }) (SV-26): an edit form under a live view.
import type { ChangeOptions, ChangeRequest } from '@clorat/tarol-client';
import { flushSync } from 'svelte';
import { afterEach, expect, it } from 'vitest';
import { changeForm, query, type Query } from '../src/index.js';
import { fakeClient, okResult } from './fakes.js';

let cleanup: (() => void) | undefined;
afterEach(() => cleanup?.());
interface Input {
  title: string;
  reserve: number;
}
interface View extends Input {
  id: string;
  bids: number;
}

function edit(server: { v: View | undefined; version: number | undefined }) {
  const f = fakeClient(() => okResult(undefined));
  let form!: ReturnType<typeof changeForm<Input>>;
  cleanup = $effect.root(() => {
    form = changeForm<Input>(
      (i) => ({ method: 'PUT', path: '/a', body: i }),
      { title: '', reserve: 0 },
      {
        client: f.client,
        from: () => server.v,
        expectedVersion: () => server.version,
      },
    );
  });
  flushSync();
  return { f, form: () => form };
}

it('takes the view once it is loaded, reading only the input’s own fields', () => {
  const server = $state<{ v: View | undefined; version: number | undefined }>({ v: undefined, version: undefined });
  const { form } = edit(server);
  expect(form().values).toEqual({ title: '', reserve: 0 });
  server.v = { id: 'a', bids: 2, title: 'Vase', reserve: 100 };
  server.version = 3;
  flushSync();
  expect(form().values).toEqual({ title: 'Vase', reserve: 100 });
});

it('keeps the user input, reports the conflict, and submits the version the edit started from', async () => {
  const server = $state<{ v: View | undefined; version: number | undefined }>({
    v: { id: 'a', bids: 0, title: 'Vase', reserve: 100 },
    version: 3,
  });
  const { f, form } = edit(server);
  form().values.title = 'Blue vase'; // the user edits the title
  server.v = { id: 'a', bids: 0, title: 'Green vase', reserve: 120 }; // another user changed both
  server.version = 4;
  flushSync();
  expect(form().values).toEqual({ title: 'Blue vase', reserve: 120 }); // the untouched field followed
  expect(form().conflict('title')).toEqual({ theirs: 'Green vase' });
  expect(form().conflict('reserve')).toBeUndefined();
  await form().submit();
  expect(f.changes.at(-1)?.options?.expectedVersion).toBe(3); // a 409 then, never a silent overwrite
  form().resolve('title', 'mine');
  expect(form().conflict('title')).toBeUndefined();
  await form().submit();
  expect(f.changes.at(-1)?.options?.expectedVersion).toBe(4);
});

it('"theirs" takes the server value; a change the server already has is no conflict', async () => {
  const server = $state<{ v: View | undefined; version: number | undefined }>({
    v: { id: 'a', bids: 0, title: 'Vase', reserve: 100 },
    version: 3,
  });
  const { f, form } = edit(server);
  form().values.title = 'Blue vase';
  server.v = { id: 'a', bids: 1, title: 'Green vase', reserve: 100 };
  server.version = 4;
  flushSync();
  form().resolve('title', 'theirs');
  expect(form().values.title).toBe('Green vase');
  // the user's own save comes back through the live view: no conflict, and the next submit uses the new version
  form().values.title = 'Red vase';
  await form().submit();
  server.v = { id: 'a', bids: 1, title: 'Red vase', reserve: 100 };
  server.version = 5;
  flushSync();
  expect(form().conflict('title')).toBeUndefined();
  form().values.reserve = 150;
  await form().submit();
  expect(f.changes.at(-1)?.options?.expectedVersion).toBe(5);
});

it('reset drops the conflicts', () => {
  const server = $state<{ v: View | undefined; version: number | undefined }>({
    v: { id: 'a', bids: 0, title: 'Vase', reserve: 100 },
    version: 3,
  });
  const { form } = edit(server);
  form().values.title = 'Blue vase';
  server.v = { id: 'a', bids: 0, title: 'Green vase', reserve: 100 };
  flushSync();
  expect(form().conflict('title')).toBeDefined();
  form().reset();
  expect(form().conflict('title')).toBeUndefined();
});

it('takes the newer version while the user types, as long as no field is in conflict', async () => {
  const server = $state<{ v: View | undefined; version: number | undefined }>({
    v: { id: 'a', bids: 0, title: 'Vase', reserve: 100 },
    version: 3,
  });
  const { f, form } = edit(server);
  form().values.title = 'Blue vase';
  server.v = { id: 'a', bids: 1, title: 'Vase', reserve: 120 }; // another user changed another field
  server.version = 4;
  flushSync();
  await form().submit();
  expect(f.changes.at(-1)?.request.body).toEqual({ title: 'Blue vase', reserve: 120 });
  expect(f.changes.at(-1)?.options?.expectedVersion).toBe(4);
});

/** A server that refuses a change of another version than its own, and a form over a query of it. */
function versioned(own: { title?: string } = {}, optimistic = false) {
  let server = { view: { id: 'a', bids: 0, title: 'Vase', reserve: 100 }, version: 3 };
  const f = fakeClient(() => okResult(server.view, { version: server.version }));
  f.answerChanges((r) => {
    if (f.changes.at(-1)?.options?.expectedVersion !== server.version)
      return { ok: false, status: 409, violation: { kind: 'error', code: 'Stream.VersionConflict' } };
    server = { view: { ...server.view, ...(r.body as Input) }, version: server.version + 1 };
    return okResult(undefined);
  });
  let form!: ReturnType<typeof changeForm<Input>>;
  let view!: Query<View>;
  cleanup = $effect.root(() => {
    view = query<View>(() => ({ path: '/a' }), { tarol: { client: f.client }, revalidateOnFocus: false });
    form = changeForm<Input>(
      (i) => ({ method: 'PUT', path: '/a', body: i }),
      { title: '', reserve: 0 },
      {
        client: f.client,
        from: () => view.value,
        expectedVersion: () => view.version,
        ...(optimistic && { optimistic: (i: Input) => view.patch((v) => ({ ...v, ...i })) }),
      },
    );
  });
  return {
    f,
    form: () => form,
    view: () => view,
    others: () => (server = { view: { ...server.view, reserve: 120, ...own }, version: 4 }),
  };
}

it('reads the view again after a version conflict, so the second save works and keeps what others changed', async () => {
  const s = versioned();
  await expect.poll(() => s.form().values.title).toBe('Vase');
  s.form().values.title = 'Blue vase';
  s.others();
  await s.form().submit();
  expect(s.form().formError).toMatchObject({ code: 'Stream.VersionConflict' });
  expect(s.form().values).toEqual({ title: 'Blue vase', reserve: 120 });
  expect(s.form().pending).toBe(false);
  expect((await s.form().submit())?.ok).toBe(true);
  expect(s.f.changes.at(-1)?.request.body).toEqual({ title: 'Blue vase', reserve: 120 });
});

it('after a version conflict about the same field the user decides before the second save works', async () => {
  const s = versioned({ title: 'Green vase' });
  await expect.poll(() => s.form().values.title).toBe('Vase');
  s.form().values.title = 'Blue vase';
  s.others();
  await s.form().submit();
  expect(s.form().conflict('title')).toEqual({ theirs: 'Green vase' });
  expect((await s.form().submit())?.ok).toBe(false); // never a silent overwrite
  s.form().resolve('title', 'mine');
  expect((await s.form().submit())?.ok).toBe(true);
});

it('starts from the values of a reactive view, also a list, and resets to them', () => {
  // a proxy, which structuredClone refuses
  const view = $state({ tags: ['a', 'b'] });
  let form!: ReturnType<typeof changeForm<{ tags: string[] }>>;
  cleanup = $effect.root(() => {
    form = changeForm<{ tags: string[] }>(
      (i) => ({ method: 'PUT', path: '/a', body: i }),
      { tags: view.tags },
      { client: fakeClient(() => okResult(undefined)).client },
    );
  });
  form.values.tags.push('c');
  expect(view.tags).toEqual(['a', 'b']); // a copy
  form.reset({ tags: view.tags });
  expect(form.values.tags).toEqual(['a', 'b']);
});

/** A server that holds one record and refuses a change of another version, and a form without `from` over its view. */
function withoutFrom(options: { start?: 'loaded' | 'loading'; onSuccess?: () => void } = {}) {
  let server = { view: { id: 'a', bids: 0, title: 'Vase', reserve: 100 }, version: 3 };
  // a read answers later than the change that started it
  const f = fakeClient(
    () =>
      new Promise((answer) => {
        setTimeout(() => {
          answer(okResult(server.view, { version: server.version }));
        }, 10);
      }),
  );
  f.answerChanges((r) => {
    if (f.changes.at(-1)?.options?.expectedVersion !== server.version)
      return { ok: false, status: 409, violation: { kind: 'error', code: 'Stream.VersionConflict' } };
    server = { view: { ...server.view, ...(r.body as Input) }, version: server.version + 1 };
    return okResult(undefined, { version: server.version });
  });
  let form!: ReturnType<typeof changeForm<Input>>;
  let view!: Query<View>;
  const open = () => {
    form = changeForm<Input>(
      (i) => ({ method: 'PUT', path: '/a', body: i }),
      { title: view.value?.title ?? '', reserve: view.value?.reserve ?? 0 },
      { client: f.client, expectedVersion: () => view.version, onSuccess: () => options.onSuccess?.() },
    );
  };
  cleanup = $effect.root(() => {
    view = query<View>(() => ({ path: '/a' }), { tarol: { client: f.client }, revalidateOnFocus: false });
    if (options.start === 'loading') open();
  });
  return {
    client: f.client,
    form: () => form,
    view: () => view,
    /** Opens the form once the view is there, as an app does. */
    async loaded() {
      await expect.poll(() => view.version).toBe(3);
      if (options.start !== 'loading') open();
      return form;
    },
    others: () => (server = { view: { ...server.view, reserve: 120 }, version: server.version + 1 }),
    server: () => server,
    versions: () => f.changes.map((c) => c.options?.expectedVersion),
  };
}

it('without from, a version conflict says so again: old values never go with a newer version', async () => {
  const s = withoutFrom();
  const form = await s.loaded();
  form.values.title = 'Blue vase';
  s.others();
  expect((await form.submit())?.ok).toBe(false);
  expect(s.view().version).toBe(4); // the page shows the newer state
  expect((await form.submit())?.ok).toBe(false);
  expect(s.versions()).toEqual([3, 3]);
  expect(s.server().view.reserve).toBe(120);
  // back to the first values: still those of version 3
  form.reset();
  expect((await form.submit())?.ok).toBe(false);
  // the values of the newer state, and its version
  form.reset({ title: 'Blue vase', reserve: s.view().value?.reserve ?? 0 });
  expect((await form.submit())?.ok).toBe(true);
  expect(s.server().view).toMatchObject({ title: 'Blue vase', reserve: 120 });
});

it('without from, a live view that moves on does not take the form with it', async () => {
  const s = withoutFrom();
  const form = await s.loaded();
  s.others();
  await s.view().refresh();
  expect(s.view().version).toBe(4);
  expect((await form.submit())?.ok).toBe(false);
  expect(s.versions()).toEqual([3]);
});

it('without from, a form made before the view arrived takes the version the view arrives with', async () => {
  const s = withoutFrom({ start: 'loading' });
  const form = await s.loaded();
  Object.assign(form.values, { title: 'Vase', reserve: 100 }); // the app copies the view
  s.others();
  await s.view().refresh();
  expect((await form.submit())?.ok).toBe(false);
  expect(s.versions()).toEqual([3]);
});

it('without from, a save moves on to its own version, not to that of another person’s later change', async () => {
  const s = withoutFrom();
  const form = await s.loaded();
  form.values.title = 'Blue vase';
  expect((await form.submit())?.ok).toBe(true);
  form.values.title = 'Red vase';
  expect((await form.submit())?.ok).toBe(true); // at once, before the view was read again
  s.others();
  await s.view().refresh();
  form.values.title = 'Black vase';
  expect((await form.submit())?.ok).toBe(false);
  expect(s.versions()).toEqual([3, 4, 5]);
});

it('without from, values set on success go with the version of the save, before the view is read again', async () => {
  const s = withoutFrom({
    onSuccess: () => {
      s.form().reset({ title: 'Next', reserve: 1 });
    },
  });
  const form = await s.loaded();
  expect((await form.submit())?.ok).toBe(true);
  await expect.poll(() => s.view().version).toBe(4);
  expect((await form.submit())?.ok).toBe(true);
  expect(s.versions()).toEqual([3, 4]);
});

it('without from, values of a view that is newer than the save go with the version of the view', async () => {
  const s = withoutFrom({
    onSuccess: () => {
      s.form().reset({ title: 'Blue vase', reserve: s.view().value?.reserve ?? 0 });
    },
  });
  const form = await s.loaded();
  const change = s.client.change.bind(s.client);
  s.client.change = async <T>(request: ChangeRequest, options?: ChangeOptions) => {
    const r = await change<T>(request, options);
    s.client.change = change;
    s.others(); // read before the answer of the save is there
    await s.view().refresh();
    return r;
  };
  expect((await form.submit())?.ok).toBe(true);
  expect((await form.submit())?.ok).toBe(true);
  expect(s.versions()).toEqual([3, 5]);
  expect(s.server().view.reserve).toBe(120);
});

it('a form whose values are not the record’s follows its version with an empty from', async () => {
  const server = $state({ version: 3 });
  const f = fakeClient(() => okResult(undefined));
  let form!: ReturnType<typeof changeForm<{ amount: number }>>;
  cleanup = $effect.root(() => {
    form = changeForm<{ amount: number }>(
      (i) => ({ method: 'POST', path: '/a/bids', body: i }),
      { amount: 150 },
      { client: f.client, from: () => ({}), expectedVersion: () => server.version },
    );
  });
  server.version = 4;
  flushSync();
  await form.submit();
  expect(form.values.amount).toBe(150);
  expect(f.changes[0]?.options?.expectedVersion).toBe(4);
});

it.each([
  ['another field', {}],
  ['the same field', { title: 'Green vase' }],
])('with optimistic, a version conflict about %s keeps what the user typed', async (_, own) => {
  const s = versioned(own, true);
  await expect.poll(() => s.form().values.title).toBe('Vase');
  s.form().values.title = 'Blue vase';
  s.others();
  const sending = s.form().submit();
  flushSync();
  expect(s.view().value?.title).toBe('Blue vase'); // the patch
  expect((await sending)?.ok).toBe(false);
  expect(s.form().values).toEqual({ title: 'Blue vase', reserve: 120 });
  if ('title' in own) {
    expect(s.form().conflict('title')).toEqual({ theirs: 'Green vase' });
    expect((await s.form().submit())?.ok).toBe(false); // never a silent overwrite, and still the user's to decide
    expect(s.form().conflict('title')).toEqual({ theirs: 'Green vase' });
    s.form().resolve('title', 'mine');
  }
  expect((await s.form().submit())?.ok).toBe(true);
  expect(s.f.changes.at(-1)?.request.body).toEqual({ title: 'Blue vase', reserve: 120 });
});

it('with optimistic, what the user types while the change is sent is no conflict with it', async () => {
  const s = versioned({}, true);
  await expect.poll(() => s.form().values.title).toBe('Vase');
  s.form().values.title = 'Blue vase';
  const sending = s.form().submit();
  flushSync();
  s.form().values.title = 'Blue vase, 1900';
  expect((await sending)?.ok).toBe(true);
  expect(s.form().conflict('title')).toBeUndefined();
  expect(s.form().values.title).toBe('Blue vase, 1900');
});

it('after a version conflict reads only what is still on the page', async () => {
  const f = fakeClient(() => okResult(1));
  const options = { tarol: { client: f.client }, revalidateOnFocus: false };
  const leave = $effect.root(() => void query(() => ({ path: '/left' }), options));
  let form!: ReturnType<typeof changeForm<{ title: string }>>;
  cleanup = $effect.root(() => {
    query(() => ({ path: '/shown' }), options);
    form = changeForm((i) => ({ method: 'PUT', path: '/a', body: i }), { title: 'Vase' }, { client: f.client });
  });
  await expect.poll(() => f.reads.length).toBe(2);
  leave();
  f.answerChanges(() => ({ ok: false, status: 409, violation: { kind: 'error', code: 'Stream.VersionConflict' } }));
  await form.submit();
  expect(f.reads.slice(2).map((r) => r.path)).toEqual(['/shown']);
});
