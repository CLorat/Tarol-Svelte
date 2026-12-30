// changeForm(…, { from }) (SV-26): an edit form under a live view.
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

it('without from, the expected version is read at submit (unchanged behaviour)', async () => {
  const f = fakeClient(() => okResult(undefined));
  const server = $state({ version: 3 });
  let form!: ReturnType<typeof changeForm<Input>>;
  cleanup = $effect.root(() => {
    form = changeForm<Input>(
      (i) => ({ method: 'PUT', path: '/a', body: i }),
      { title: 'Vase', reserve: 100 },
      {
        client: f.client,
        expectedVersion: () => server.version,
      },
    );
  });
  server.version = 4;
  await form.submit();
  expect(f.changes.at(-1)?.options?.expectedVersion).toBe(4);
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
function versioned(own: { title?: string } = {}, optimistic = false, readMs = 0) {
  let server = { view: { id: 'a', bids: 0, title: 'Vase', reserve: 100 }, version: 3 };
  const f = fakeClient(async () => {
    if (readMs > 0) await new Promise((done) => setTimeout(done, readMs));
    return okResult(server.view, { version: server.version });
  });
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

/** A form without `from` over a query of a server that refuses a change of another version than its own. */
async function withoutFrom() {
  let server = { view: { id: 'a', bids: 0, title: 'Vase', reserve: 100 }, version: 3 };
  const f = fakeClient(() => okResult(server.view, { version: server.version }));
  f.answerChanges((r) => {
    if (f.changes.at(-1)?.options?.expectedVersion !== server.version)
      return { ok: false, status: 409, violation: { kind: 'error', code: 'Stream.VersionConflict' } };
    server = { view: { ...server.view, ...(r.body as Input) }, version: server.version + 1 };
    return okResult(undefined, { version: server.version });
  });
  let form!: ReturnType<typeof changeForm<Input>>;
  let view!: Query<View>;
  cleanup = $effect.root(() => {
    view = query<View>(() => ({ path: '/a' }), { tarol: { client: f.client }, revalidateOnFocus: false });
    form = changeForm<Input>(
      (i) => ({ method: 'PUT', path: '/a', body: i }),
      { title: 'Vase', reserve: 100 },
      { client: f.client, expectedVersion: () => view.version },
    );
  });
  await expect.poll(() => view.version).toBe(3);
  return {
    f,
    form,
    view,
    others: () => (server = { view: { ...server.view, reserve: 120 }, version: 4 }),
    server: () => server,
  };
}

it('without from, a submit after a version conflict is refused again: the page is not read for it', async () => {
  const s = await withoutFrom();
  s.form.values.title = 'Blue vase';
  s.others();
  expect((await s.form.submit())?.ok).toBe(false);
  expect(s.f.reads).toHaveLength(1);
  expect((await s.form.submit())?.ok).toBe(false);
  expect(s.f.changes.map((c) => c.options?.expectedVersion)).toEqual([3, 3]);
  expect(s.server().view.reserve).toBe(120); // not overwritten
});

it('a form without expectedVersion never sends a version', async () => {
  let version = 0;
  const f = fakeClient(() => okResult(undefined));
  f.answerChanges(() => okResult(undefined, { version: ++version }));
  let form!: ReturnType<typeof changeForm<{ title: string }>>;
  cleanup = $effect.root(() => {
    form = changeForm((i) => ({ method: 'POST', path: '/a', body: i }), { title: 'Vase' }, { client: f.client });
  });
  await form.submit();
  await form.submit();
  form.reset({ title: 'Bowl' });
  await form.submit();
  expect(f.changes.map((c) => c.options?.expectedVersion)).toEqual([undefined, undefined, undefined]);
});

it('reset(values) for another record sends that record’s version, also right after a save', async () => {
  const f = fakeClient(() => okResult(undefined));
  f.answerChanges(() => okResult(undefined, { version: 2 }));
  const view = $state<{ version: number | undefined }>({ version: 1 });
  let form!: ReturnType<typeof changeForm<Input>>;
  cleanup = $effect.root(() => {
    form = changeForm<Input>(
      (i) => ({ method: 'PUT', path: '/a', body: i }),
      { title: 'Vase', reserve: 100 },
      { client: f.client, expectedVersion: () => view.version },
    );
  });
  await form.submit(); // the next record has the version this one had: the view still says 1
  form.reset({ title: 'Bowl', reserve: 50 });
  await form.submit();
  view.version = undefined; // a third one, still loading when the form takes it
  form.reset({ title: 'Cup', reserve: 10 });
  view.version = 7;
  await form.submit();
  expect(f.changes.map((c) => c.options?.expectedVersion)).toEqual([1, 1, 7]);
});

it.each([true, false])('an effect that saves on every change of the values ends (from: %s)', async (follows) => {
  const s = await withoutFrom();
  let form = s.form;
  const stop = $effect.root(() => {
    if (follows)
      form = changeForm<Input>(
        (i) => ({ method: 'PUT', path: '/a', body: i }),
        { title: 'Vase', reserve: 100 },
        { client: s.f.client, from: () => s.view.value, expectedVersion: () => s.view.version },
      );
    $effect(() => {
      if (JSON.stringify(form.values) === JSON.stringify({ title: 'Vase', reserve: 100 })) return;
      const later = setTimeout(() => void form.submit(), 5);
      return () => {
        clearTimeout(later);
      };
    });
  });
  flushSync();
  form.values.title = 'Blue vase';
  await expect.poll(() => s.view.version).toBe(4); // saved, and the view has read the newer version
  await new Promise((done) => setTimeout(done, 100));
  stop();
  expect(s.f.changes).toHaveLength(1);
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

it.each([true, false])(
  'what the user types while the change is sent is no conflict with it (optimistic: %s)',
  async (optimistic) => {
    const s = versioned({}, optimistic, 20); // the view is read again after the submit has ended
    await expect.poll(() => s.form().values.title).toBe('Vase');
    s.form().values.title = 'Blue vase';
    const sending = s.form().submit();
    flushSync();
    s.form().values.title = 'Blue vase, 1900';
    expect((await sending)?.ok).toBe(true);
    expect(s.form().conflict('title')).toBeUndefined();
    await expect.poll(() => s.view().version).toBe(4);
    flushSync();
    expect(s.form().conflict('title')).toBeUndefined();
    expect(s.form().values.title).toBe('Blue vase, 1900');
    expect((await s.form().submit())?.ok).toBe(true);
  },
);

it('after a version conflict reads only what is still on the page', async () => {
  const f = fakeClient(() => okResult(1));
  const options = { tarol: { client: f.client }, revalidateOnFocus: false };
  const leave = $effect.root(() => void query(() => ({ path: '/left' }), options));
  let form!: ReturnType<typeof changeForm<{ title: string }>>;
  cleanup = $effect.root(() => {
    query(() => ({ path: '/shown' }), options);
    form = changeForm(
      (i) => ({ method: 'PUT', path: '/a', body: i }),
      { title: 'Vase' },
      { client: f.client, from: () => ({}) },
    );
  });
  await expect.poll(() => f.reads.length).toBe(2);
  leave();
  f.answerChanges(() => ({ ok: false, status: 409, violation: { kind: 'error', code: 'Stream.VersionConflict' } }));
  await form.submit();
  expect(f.reads.slice(2).map((r) => r.path)).toEqual(['/shown']);
});
