// form.unsaved: what would be lost if the form went away.
import { flushSync } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { changeForm, type FormOptions } from '../src/index.js';
import type { Result } from '@clorat/tarol-client';
import { fakeClient, okResult } from './fakes.js';

const ends: (() => void)[] = [];
afterEach(() => {
  for (const end of ends.splice(0)) end();
});
interface Input {
  title: string | null;
  tags: string[] | null;
  size: { width: number | null } | null;
  photo: Blob | null;
  agreed: boolean | null;
}
const refused: Result<unknown> = {
  ok: false,
  status: 409,
  violation: { kind: 'error', code: 'Auction.Closed' },
};
const empty: Input = { title: null, tags: null, size: null, photo: null, agreed: null };

function form(
  options: FormOptions<undefined, Input> = {},
  initial = empty,
  answer = (): Result<unknown> => okResult(undefined),
) {
  const f = fakeClient(answer);
  f.answerChanges(answer);
  let made!: ReturnType<typeof changeForm<Input>>;
  ends.push(
    $effect.root(() => {
      made = changeForm<Input>((i) => ({ method: 'PUT', path: '/a', body: i }), initial, {
        client: f.client,
        ...options,
      });
    }),
  );
  flushSync();
  return made;
}

describe('without a view', () => {
  it('nothing at first, something once it is typed, and nothing again once that is taken back', () => {
    const f = form();
    expect(f.unsaved).toBe(false);
    f.values.title = 'Vase';
    expect(f.unsaved).toBe(true);
    // an input that was emptied holds '', one that nobody touched null
    f.values.title = '';
    expect(f.unsaved).toBe(false);
    f.values.title = '  ';
    expect(f.unsaved).toBe(false);
  });

  it('a list, a record, a box and a file count, and their empty forms don’t', () => {
    const f = form();
    f.values.tags = [];
    f.values.size = { width: null };
    expect(f.unsaved).toBe(false);
    f.values.tags = ['a'];
    expect(f.unsaved).toBe(true);
    f.values.tags = null;
    f.values.size = { width: 0 };
    expect(f.unsaved).toBe(true);
    f.values.size = null;
    // "no" is an answer
    f.values.agreed = false;
    expect(f.unsaved).toBe(true);
    f.values.agreed = null;
    f.values.photo = new Blob(['a']);
    expect(f.unsaved).toBe(true);
  });

  it('what a field writes where nobody entered anything is nothing, as long as nothing is saved there', () => {
    const f = form();
    const blank = { width: null, lit: false };
    f.register('size', blank);
    f.register('agreed', false);
    f.values.size = { ...blank };
    f.values.agreed = false;
    expect(f.unsaved).toBe(false);
    f.values.size = { width: null, lit: true } as Input['size'];
    expect(f.unsaved).toBe(true);
    f.reset({ ...empty, agreed: true });
    expect(f.unsaved).toBe(false);
    f.values.agreed = false;
    expect(f.unsaved).toBe(true);
  });

  it('what a form is given at the start is no input', () => {
    const f = form({}, { ...empty, title: 'Vase' });
    expect(f.unsaved).toBe(false);
    f.values.title = null;
    expect(f.unsaved).toBe(true);
  });

  it('nothing after a save, but what was typed while it ran', async () => {
    const f = form();
    f.values.title = 'Vase';
    f.values.photo = new Blob(['a']);
    await f.submit();
    expect(f.unsaved).toBe(false);
    f.values.photo = new Blob(['a']);
    expect(f.unsaved).toBe(true);
    const sent = f.submit();
    f.values.title = 'Blue vase';
    await sent;
    expect(f.unsaved).toBe(true);
  });

  it('is saved when onSuccess is called: an app goes on to another page there', async () => {
    let seen: boolean | undefined;
    const f = form({ onSuccess: () => (seen = f.unsaved) });
    f.values.title = 'Vase';
    await f.submit();
    expect(seen).toBe(false);
  });

  it('still unsaved after a refusal, and nothing after a reset', async () => {
    const f = form({}, empty, () => refused);
    f.values.title = 'Vase';
    await f.submit();
    expect(f.unsaved).toBe(true);
    f.reset();
    expect(f.unsaved).toBe(false);
    f.reset({ ...empty, title: 'Jug' });
    expect(f.unsaved).toBe(false);
  });

  it('a reset in an effect doesn’t run again for what is typed afterwards', () => {
    const f = form();
    let runs = 0;
    ends.push(
      $effect.root(() => {
        $effect(() => {
          runs++;
          f.reset();
        });
      }),
    );
    flushSync();
    f.values.title = 'Vase';
    flushSync();
    expect([runs, f.values.title]).toEqual([1, 'Vase']);
  });
});

describe('over a view', () => {
  function over() {
    const server = $state<{ v: Partial<Input> }>({ v: { title: 'Vase', tags: ['a'] } });
    return { server, f: form({ from: () => server.v }) };
  }

  it('the view’s values are saved, also newer ones that an untouched input follows', () => {
    const { server, f } = over();
    expect(f.unsaved).toBe(false);
    server.v = { title: 'Jug', tags: ['a'] };
    flushSync();
    expect([f.values.title, f.unsaved]).toEqual(['Jug', false]);
    f.values.title = 'Vase'; // as it was before somebody else changed it
    flushSync();
    expect(f.unsaved).toBe(true);
    f.values.title = 'Jug';
    flushSync();
    expect(f.unsaved).toBe(false);
  });

  it('a value that somebody else saves meanwhile is saved', () => {
    const { server, f } = over();
    f.values.title = 'Jug';
    flushSync();
    expect(f.unsaved).toBe(true);
    server.v = { title: 'Jug', tags: ['a'] };
    flushSync();
    expect(f.unsaved).toBe(false);
  });

  it('a conflict keeps the input unsaved until somebody takes the other value', () => {
    const { server, f } = over();
    f.values.title = 'Blue vase';
    flushSync();
    server.v = { title: 'Jug', tags: ['a'] };
    flushSync();
    expect(f.unsaved).toBe(true);
    f.resolve('title', 'theirs');
    flushSync();
    expect(f.unsaved).toBe(false);
  });

  it('nothing after a save: before the view is read again, and when the server wrote it otherwise', async () => {
    const { server, f } = over();
    f.values.title = 'Jug ';
    flushSync();
    await f.submit();
    flushSync();
    expect(f.unsaved).toBe(false);
    server.v = { title: 'Jug', tags: ['a'] };
    flushSync();
    expect(f.unsaved).toBe(false);
    f.values.tags = ['a', 'b'];
    flushSync();
    expect(f.unsaved).toBe(true);
    f.values.tags = ['a'];
    flushSync();
    expect(f.unsaved).toBe(false);
  });
});

describe('with a draft', () => {
  const storage = (fails = false) => {
    const all = new Map<string, string>();
    return {
      getItem: (k: string) => all.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (fails) throw new Error('full');
        all.set(k, v);
      },
      removeItem: (k: string) => void all.delete(k),
    };
  };
  it('nothing is lost but a file', () => {
    const f = form({ draft: { key: 'a', storage: storage() } });
    f.values.title = 'Vase';
    flushSync();
    expect(f.unsaved).toBe(false);
    f.values.photo = new Blob(['a']);
    flushSync();
    expect(f.unsaved).toBe(true);
  });
  it('all of it is where the storage fails', () => {
    const f = form({ draft: { key: 'a', storage: storage(true) } });
    f.values.title = 'Vase';
    flushSync();
    expect(f.unsaved).toBe(true);
  });
});

describe('hold', () => {
  it('counts while it says so, until the undo; a reset drops it', () => {
    const f = form();
    let open = $state(false);
    let seen: boolean[] = [];
    ends.push(
      $effect.root(() => {
        $effect(() => {
          seen = [...seen, f.unsaved];
        });
      }),
    );
    flushSync();
    const undo = f.hold(
      () => open,
      () => (open = false),
    );
    flushSync();
    open = true;
    flushSync();
    expect(f.unsaved).toBe(true);
    f.reset();
    flushSync();
    expect(f.unsaved).toBe(false);
    open = true;
    flushSync();
    undo();
    flushSync();
    expect(f.unsaved).toBe(false);
    // who reads it hears of each
    expect(seen.filter((v, i) => v !== seen[i - 1])).toEqual([false, true, false, true, false]);
  });
});
