import type {
  ChangeRequest,
  Confirmation,
  FieldError,
  Result,
  SignInChallenge,
  TarolClient,
  Violation,
} from '@clorat/tarol-client';
import { untrack } from 'svelte';
import { getTarol } from './context.js';
import { revalidated } from './query.svelte.js';
import { check, rulePath, type Rules } from './rules.js';

/** The part of the Web Storage API a draft needs (`localStorage`, `sessionStorage`, or a test double). */
export interface DraftStorage {
  /** The stored text, or `null`. */
  getItem(key: string): string | null;
  /** Stores the text. */
  setItem(key: string, value: string): void;
  /** Removes the entry. */
  removeItem(key: string): void;
}

/** Where {@link FormOptions.draft} keeps the input: stored under `tarol.draft.<key>`. */
export interface DraftOptions {
  /** The draft's name, unique per form (add the user or tenant when several people share a device). */
  readonly key: string;
  /** Default `localStorage` (taken when the form is created; none outside a browser). */
  readonly storage?: DraftStorage | undefined;
}

/** Settings of {@link changeForm}. */
export interface FormOptions<T, I = unknown> {
  /** Client rules per field path, generated from the backend's validation metadata (SV-5). */
  readonly rules?: Rules;
  /**
   * The version of the aggregate being edited, usually the view's. It is read at submit; with {@link FormOptions.from} it is
   * the version the values are based on. Without `from` the values do not follow the view, so once the view has read again
   * (a live topic, the focus, a change elsewhere on the page) old values go with the newer version and overwrite another
   * person's change: an edit form over a view needs `from`.
   */
  readonly expectedVersion?: () => number | undefined;
  /**
   * Resolve a successful submit (and call `onSuccess`) only after the queries this change revalidates have read again, so
   * the screen shows the saved state before "Saved" and a next submit starts from it (TS-14). Default `false`.
   */
  readonly awaitRevalidation?: boolean;
  /**
   * Keep the input of an unfinished form in browser storage (`localStorage` by default) and restore it when the form is
   * created again; cleared after a successful submit and by `reset()`. A storage that fails (private window, blocked
   * storage) means no draft. For creation forms: with `from`, the server's values replace a restored draft.
   */
  readonly draft?: string | DraftOptions;
  /** Called after a successful submit. */
  readonly onSuccess?: (result: Extract<Result<T>, { ok: true }>) => void;
  /** The client, when not taken from {@link setTarol}'s context. */
  readonly client?: TarolClient;
  /**
   * An optimistic change (opt-in, SV-6): called with the input right before it is sent, it shows the expected result,
   * usually `(input) => view.patch((v) => ({ ...v, … }))`, and returns the rollback. The rollback runs when the change
   * fails (a 409 `Stream.VersionConflict` included) or throws; on success the own-change revalidation replaces the patch.
   */
  readonly optimistic?: (input: I) => (() => void) | undefined;
  /**
   * The server's current values of an edit form, usually the live view (`from: () => view.value`); only the input's own
   * top-level fields are read. Fields the user has not changed follow them; a field the user changed keeps the input and
   * reports {@link Form.conflict} when the server's value changes too. While a field is in conflict the submit sends the
   * `expectedVersion` from before it (a 409 rather than a silent overwrite), else the newest one (SV-62). After a 409
   * `Stream.VersionConflict` the client's queries read again before the submit ends, as after an own change. While an
   * {@link FormOptions.optimistic} change waits for its answer the values are not compared.
   */
  readonly from?: () => Partial<I> | undefined;
  /**
   * The input a coded refusal belongs to, where the answer names no field: code → field path (Tarol-Language's
   * `errorFields`, e.g. `{ 'Rental.BikeOut': 'bike' }` for a unique key's 409). The code is shown at that field, like a
   * 400's field error, instead of above the submit button.
   */
  readonly errorFields?: Readonly<Record<string, string>>;
}

/** The reactive state of a form bound to one backend change. */
export interface Form<I, T> {
  /** The input, deeply reactive: bind fields to it (`bind:value={form.values.amount}`). */
  readonly values: I;
  /** Codes per field path, from the client rules and from the server's 400 (`{ 'lines[1].quantity': ['Range'] }`). */
  readonly errors: Readonly<Record<string, readonly string[]>>;
  /** A violation that belongs to no field: a coded error (403, 409 …) or server field paths no field shows. */
  readonly formError: Violation | undefined;
  /** `true` while the change is being sent. */
  readonly pending: boolean;
  /**
   * Something was typed or chosen that isn't saved, or is held here ({@link Form.hold}). What was changed and changed back isn't,
   * an input somebody emptied that was empty isn't, and nothing is after a save. With a `draft` only what that can't keep counts:
   * a file, or all of it where the storage fails.
   */
  readonly unsaved: boolean;
  /**
   * Says that the form holds something that isn't in its values: an upload on its way, a question nobody has answered. While
   * `open` says so, {@link Form.unsaved} is `true`. `discard` is called by {@link Form.reset}, to drop it. Returns the undo.
   */
  hold(open: () => boolean, discard?: () => void): () => void;
  /** The first error code of a field, or `undefined`. */
  error(path: string): string | undefined;
  /** The server's detail of the field's first error (`errorDetails`, e.g. the bounds `3..60`), or `undefined`. */
  detail(path: string): string | undefined;
  /** The request id of the last failed submit (`Tarol-Request-Id`), for "Reference: …" next to the error. */
  readonly requestId: string | undefined;
  /**
   * Declares that a field shows this path (`FormField` calls it); returns the undo. A client rule's error on a path no
   * field shows and the input has no value for (an id the change builder adds) goes to {@link Form.formError} on submit.
   * With `.*` at its end the field shows all that is below the path too: a formatted text's `text.<part>` from the server.
   * `blank` is what the field writes where nobody entered anything, if that isn't empty: `false` of a box, a record with a box
   * in it. Where nothing is saved it isn't {@link Form.unsaved}; where somebody can say no, leave it out.
   */
  register(path: string, blank?: unknown): () => void;
  /** Marks a field as touched and checks it against its rules (call it on blur). */
  touch(path: string): void;
  /** Checks every field with rules; `true` when none fails. */
  validate(): boolean;
  /** Checks, then sends the change. The idempotency key is kept while the input is unchanged, so a retry is safe. */
  submit(): Promise<Result<T> | undefined>;
  /**
   * The warning of the last submit that the person may confirm (Tarol-Net TN-37: a 409 with `confirm`), or `undefined`.
   * Show `t(code, args)` with a confirm button that calls {@link Form.confirm}.
   */
  readonly confirmation: Confirmation | undefined;
  /**
   * Confirms {@link Form.confirmation} and sends the same input again with `Tarol-Confirm` (every code confirmed for
   * this input) and the same idempotency key; `undefined` without a warning. A changed input starts over, unconfirmed.
   */
  confirm(): Promise<Result<T> | undefined>;
  /**
   * The sign-in the last submit needs (Tarol-Net `FreshSignIn`), or `undefined`, also when the client's tokens can't ask for
   * one. Show `formError`'s message with a button that calls {@link Form.signInAgain}.
   */
  readonly signIn: SignInChallenge | undefined;
  /**
   * Lets the person sign in again for {@link Form.signIn}; does nothing without one. With `@clorat/tarol-oidc` it leaves the
   * page and comes back to it: the input is lost unless the form keeps a `draft`, and the person submits again.
   */
  signInAgain(): Promise<void>;
  /**
   * A one-time code by e-mail can confirm the change (Tarol-Net's factor `email`), or `undefined`. `sentTo` is the shortened
   * address once {@link Form.requestCode} sent one. Stays while the person types and after a wrong code.
   */
  readonly signInCode: { readonly sentTo: string | undefined } | undefined;
  /** Sends a (new) code to the person's own address; a refusal (too many, no address) is {@link Form.formError}. */
  requestCode(): Promise<void>;
  /** Submits with the code the person typed. A wrong one is refused with `Auth.CodeWrong`. */
  submitCode(code: string): Promise<Result<T> | undefined>;
  /** The server's newer value of a top-level field the user changed (option `from`), or `undefined`. */
  conflict(path: string): { readonly theirs: unknown } | undefined;
  /** Ends a conflict: keep the user's input (`mine`) or take the server's value (`theirs`). */
  resolve(path: string, choice: 'mine' | 'theirs'): void;
  /** Puts the values back, clears errors and drops what is held ({@link Form.hold}). `values` count as saved. */
  reset(values?: I): void;
}

/** A form's values over the input `I`: every top-level member may also be `null` (nothing chosen or typed yet). */
export type FormInput<I> = { [K in keyof I]: I[K] | null };

/**
 * Lets the form over a change hold `null` in a required member until the user chooses (an enum, a number):
 * `changeForm(allowNull(requests.openDayCare), { state: null, … }, { rules })`. Only the type changes: the client rule
 * `Required` (generated for a required member) stops the submit, and the backend answers `Required` too.
 */
export function allowNull<I, T>(change: (input: I) => ChangeRequest<T>): (input: FormInput<I>) => ChangeRequest<T> {
  return change as (input: FormInput<I>) => ChangeRequest<T>;
}

/** Reads a value at a JSON path such as `lines[1].quantity` (the backend's camel-cased field paths). */
export function at(root: unknown, path: string): unknown {
  let v: unknown = root;
  for (const part of path.match(/[^.[\]]+/g) ?? []) {
    if (v === null || typeof v !== 'object') return undefined;
    v = (v as Record<string, unknown>)[part];
  }
  return v;
}

/** What an input holds, without the ways in which one holds nothing (`null`, `''`, no entry, a record of such members). */
function content(v: unknown): unknown {
  if (v === null || (typeof v === 'string' && v.trim() === '')) return undefined;
  if (typeof v !== 'object' || v instanceof Blob) return v;
  if (Array.isArray(v)) return v.length > 0 ? v.map(content) : undefined;
  const members = Object.entries(v)
    .map(([k, x]) => [k, content(x)] as const)
    .filter(([, x]) => x !== undefined);
  return members.length > 0 ? Object.fromEntries(members) : undefined;
}
/** The {@link content} of each member as text, to compare two inputs. */
const contents = (values: object): Record<string, string> =>
  Object.fromEntries(Object.entries(values).map(([k, v]) => [k, inputText([content(v)])]));
/** That of a member that holds nothing, or isn't there. */
const nothing = '[null]';

function without<V>(record: Readonly<Record<string, V>>, key: string): Record<string, V> {
  const copy = { ...record };
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- error maps are keyed by runtime field paths
  delete copy[key];
  return copy;
}

/**
 * Every concrete path in `values` that has rules, e.g. `lines[0].quantity` and `lines[1].quantity` for `lines[].quantity`;
 * not the members of a record that is `null`.
 */
function rulePaths(values: unknown, rules: Rules): string[] {
  const out: string[] = [];
  for (const key of Object.keys(rules)) {
    const parts = key.split('[]');
    let paths = [''];
    parts.forEach((part, i) => {
      paths = paths.map((p) => p + part);
      if (i < parts.length - 1)
        paths = paths.flatMap((p) => {
          const arr = at(values, p);
          return Array.isArray(arr) ? arr.map((_, j) => `${p}[${String(j)}]`) : [];
        });
    });
    // a member of a record that is null (`Option<Record>`, `T?`) has no value to check: null is valid (TS-9)
    out.push(...paths.filter((p) => !nullParent(values, p)));
  }
  return out;
}

function nullParent(values: unknown, path: string): boolean {
  const parts = path.match(/[^.[\]]+/g) ?? [];
  for (let i = 1; i < parts.length; i++) if (at(values, parts.slice(0, i).join('.')) === null) return true;
  return false;
}

/**
 * A form bound to a backend change. `change` builds the request from the input (the generated client's functions do
 * that). Server field errors land on the field with the same path, with no glue code; client rules use the same codes.
 */
export function changeForm<I extends object, T = undefined>(
  change: (input: I) => ChangeRequest<T>,
  // the input type comes from the change (the generated request), not from a narrower initial literal (`state: null`)
  initial: NoInfer<I>,
  options: FormOptions<T, I> = {},
): Form<I, T> {
  const client = options.client ?? getTarol().client;
  const rules = options.rules ?? {};
  // structuredClone refuses a reactive value (a list out of a query's value)
  const copy = (v: object): I => $state.snapshot(v) as I;
  const begun = copy(initial);
  let values = $state(begun);
  // what is saved, by member: the input the form began with, then what was sent or what the server has (`from`)
  let saved = $state.raw(contents(begun));
  let held = $state.raw<readonly { readonly open: () => boolean; readonly discard: (() => void) | undefined }[]>([]);
  // what fields write where nobody entered anything, by path, as text
  let blanks = $state.raw<Readonly<Record<string, string>>>({});
  /** Whether the draft holds the input: then it isn't lost. */
  let kept = $state(false);
  // option `draft` (TS-20): restore, keep while the user types, drop on success and reset
  const draft = typeof options.draft === 'string' ? { key: options.draft } : options.draft;
  const store = draft ? (draft.storage ?? (globalThis as { localStorage?: DraftStorage }).localStorage) : undefined;
  const draftKey = `tarol.draft.${draft?.key ?? ''}`;
  const attempt = <R>(f: (s: DraftStorage) => R): R | undefined => {
    try {
      return store ? f(store) : undefined;
    } catch {
      return undefined; // no draft then
    }
  };
  if (store) {
    const stored = attempt((s) => s.getItem(draftKey));
    if (stored) Object.assign(values, JSON.parse(stored) as Partial<I>);
    $effect(() => {
      const text = JSON.stringify(values, withoutFiles); // a chosen photo is not kept in a draft
      kept =
        attempt((s) => {
          if (text === JSON.stringify(initial)) s.removeItem(draftKey);
          else s.setItem(draftKey, text);
          return true;
        }) ?? false;
    });
  }
  let clientErrors = $state<Record<string, readonly string[]>>({});
  let serverErrors = $state<Record<string, readonly string[]>>({});
  let serverDetails = $state<Readonly<Record<string, readonly FieldError[]>>>({});
  let requestId = $state<string | undefined>();
  let formError = $state<Violation | undefined>();
  let pending = $state(false);
  // the input as sent, its idempotency key, and the warnings confirmed for it (TN-37)
  let sent: { body: string; key: string; confirmed: string[] } | undefined;
  // how many fields show each path (not reactive: read on submit only)
  const shown: Record<string, number> = {};
  // option `from` (SV-26): the server values the input is based on, and the version they had
  const from = options.from;
  const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
  let base: unknown;
  let baseVersion: number | undefined;
  // the input of the last save, until the view is compared with the form again: coming back it is nobody else's change
  let own: unknown;
  let conflicts = $state<Readonly<Record<string, { readonly theirs: unknown }>>>({});
  if (from) {
    $effect.pre(() => {
      // the view may hold the optimistic change, which is the input itself: compare once the answer is there. `optimistic` first: a form
      // without it must not run this when the submit ends, before the view was read again
      if (options.optimistic && pending) return;
      const next = from();
      const version = options.expectedVersion?.();
      if (next === undefined) return;
      const old = base;
      const input = values as Record<string, unknown>;
      let found = conflicts;
      const server: Record<string, unknown> = {};
      for (const k of Object.keys(input)) {
        if (!(k in next)) continue;
        const theirs = $state.snapshot(at(next, k));
        // what the server has anew is what is saved; after a save that is what was sent, also where the server wrote it otherwise
        if (own === undefined && (old === undefined || !same(theirs, at(old, k)))) server[k] = theirs;
        if (same(input[k], theirs)) {
          if (k in found) found = without(found, k); // the server has the user's value now (e.g. after the save)
        } else if (old === undefined || same(input[k], at(old, k)))
          input[k] = theirs; // untouched: follow
        else if (!same(theirs, at(old, k)) && !same(theirs, at(own, k))) found = { ...found, [k]: { theirs } };
      }
      own = undefined;
      untrack(() => (saved = { ...saved, ...contents(server) }));
      conflicts = found;
      base = $state.snapshot(next);
      // nothing waits for a decision: the input holds what the others changed, so it is based on their version
      if (Object.keys(found).length === 0) baseVersion = version;
    });
  }

  // a code by e-mail: what it is for, the one that was sent, and the header with what the person typed
  let codeFor = $state<string>();
  let codeSent = $state<{ readonly id: string; readonly sentTo: string }>();
  let typed: string | undefined;

  /** Forgets the last submit, after a success or for a reset, and the stored draft: the next change of the values starts one. */
  function forget(): void {
    attempt((s) => {
      s.removeItem(draftKey);
    });
    sent = codeFor = codeSent = typed = requestId = formError = undefined;
    serverErrors = {};
    serverDetails = {};
  }

  const checkPath = (path: string): void => {
    const code = check(at(values, path), rules[rulePath(path)] ?? []);
    const rest = without(clientErrors, path);
    clientErrors = code === null ? rest : { ...rest, [path]: [code] };
    // the user edited the field: the server's verdict on the old value is gone
    if (path in serverErrors) serverErrors = without(serverErrors, path);
    if (path in serverDetails) serverDetails = without(serverDetails, path);
  };

  const errors = $derived({ ...serverErrors, ...clientErrors });

  return {
    get values() {
      return values;
    },
    get errors() {
      return errors;
    },
    get formError() {
      return formError;
    },
    get pending() {
      return pending;
    },
    get unsaved() {
      if (held.some((h) => h.open())) return true;
      const now = contents(values);
      return Object.keys({ ...saved, ...now }).some(
        (k) =>
          (now[k] ?? nothing) !== (saved[k] ?? nothing) &&
          !(now[k] === blanks[k] && (saved[k] ?? nothing) === nothing) &&
          !(kept && !((values as Record<string, unknown>)[k] instanceof Blob)),
      );
    },
    hold(open, discard) {
      const one = { open, discard };
      held = [...untrack(() => held), one];
      return () => {
        held = untrack(() => held).filter((h) => h !== one);
      };
    },
    error: (path) => errors[path]?.[0],
    detail(path) {
      // only for the code the field shows: a client rule's error has no server detail
      const code = errors[path]?.[0];
      return serverDetails[path]?.find((d) => d.code === code)?.detail;
    },
    get requestId() {
      return requestId;
    },
    register(path, blank) {
      if (blank !== undefined) blanks = { ...untrack(() => blanks), ...contents({ [path]: blank }) };
      shown[path] = (shown[path] ?? 0) + 1;
      return () => {
        shown[path] = (shown[path] ?? 1) - 1;
      };
    },
    touch: checkPath,
    validate() {
      for (const p of rulePaths(values, rules)) checkPath(p);
      return Object.keys(clientErrors).length === 0;
    },
    async submit() {
      if (pending) return undefined;
      if (!this.validate()) {
        // no field shows these paths (TS-12): say so instead of blocking the submit silently
        formError = orphaned(
          clientErrors,
          (p) => !shown[p] && at(values, p) === undefined,
          (_, codes) => codes.map((code) => ({ code })),
        );
        return undefined;
      }
      // the input as JSON is what the backend gets and fingerprints with the key, so compare and send exactly that
      // a file (a photo) is no JSON: the text names it by its identity, so another photo is another intent and key
      const body = inputText(values);
      const input = JSON.parse(body) as I;
      for (const [k, v] of Object.entries(values)) if (v instanceof Blob) (input as Record<string, unknown>)[k] = v;
      if (sent?.body !== body) sent = { body, key: globalThis.crypto.randomUUID(), confirmed: [] };
      pending = true;
      formError = undefined;
      let rollback = options.optimistic?.(input);
      try {
        const version = from ? baseVersion : options.expectedVersion?.();
        const r = await client.change<T>(change(input), {
          key: sent.key,
          ...(version === undefined ? {} : { expectedVersion: version }),
          headers: {
            ...(sent.confirmed.length > 0 && { 'tarol-confirm': sent.confirmed.join(', ') }),
            ...(typed && { 'tarol-sign-in-code': typed }),
          },
        });
        if (!r.ok) {
          rollback?.();
          requestId = r.requestId;
        }
        rollback = undefined;
        if (r.ok) {
          forget();
          own = input;
          saved = contents(input);
          if (options.awaitRevalidation === true) await revalidated(client);
          options.onSuccess?.(r);
        } else if (r.violation.kind === 'invalid') {
          serverErrors = r.violation.errors;
          serverDetails = r.violation.details;
          // paths no field of this input can show ('' is the whole body, e.g. malformed JSON) go to formError
          formError = orphaned(
            serverErrors,
            (p) =>
              p === '' ||
              (at(input, p) === undefined &&
                !(rulePath(p) in rules) &&
                // nor one that shows all below its path (`text.*`)
                !Object.keys(shown).some((k) => shown[k] && k.endsWith('*') && p.startsWith(k.slice(0, -1)))),
            (p) => serverDetails[p] ?? [],
          );
        } else {
          if (r.violation.signIn) {
            typed = undefined;
            codeFor = r.violation.signIn.codeFor;
          }
          const path = options.errorFields?.[r.violation.code];
          if (path === undefined) formError = r.violation;
          else {
            // a refusal about one input (a unique key's 409): at that field, as a 400's field error
            serverErrors = { [path]: [r.violation.code] };
            serverDetails = {};
          }
          // show what the others changed, so that the next save can work; without `from` the old values would overwrite it
          if (from && r.violation.code === 'Stream.VersionConflict') await revalidated(client, true);
        }
        return r;
      } finally {
        rollback?.(); // the change threw (aborted): nothing was confirmed
        pending = false;
      }
    },
    get confirmation() {
      return formError?.kind === 'error' ? formError.confirm : undefined;
    },
    get signIn() {
      const asked = client.signInAgain && formError?.kind === 'error' ? formError.signIn : undefined;
      return asked?.codeOnly ? undefined : asked;
    },
    async signInAgain() {
      const challenge = this.signIn;
      if (challenge) await client.signInAgain?.(challenge);
    },
    get signInCode() {
      return codeFor === undefined ? undefined : { sentTo: codeSent?.sentTo };
    },
    async requestCode() {
      if (codeFor === undefined || pending) return;
      pending = true;
      try {
        const r = await client.run<{ readonly id: string; readonly sentTo: string }>({
          method: 'POST',
          path: '/sign-in-codes',
          body: { for: codeFor },
        });
        if (r.ok) codeSent = r.value;
        formError = r.ok ? undefined : r.violation;
        requestId = r.ok ? undefined : r.requestId;
      } finally {
        pending = false;
      }
    },
    submitCode(code) {
      if (codeSent) typed = `${codeSent.id}.${code.replace(/\s/g, '')}`;
      return this.submit();
    },
    async confirm() {
      const warning = formError?.kind === 'error' ? formError.confirm : undefined;
      if (!warning || pending) return undefined;
      // confirmed for the input as it was sent: an edit since then is a new intent (submit gives it a new key)
      if (sent?.body === inputText(values) && !sent.confirmed.includes(warning.code)) sent.confirmed.push(warning.code);
      return this.submit();
    },
    conflict: (path) => conflicts[path],
    resolve(path, choice) {
      const c = conflicts[path];
      if (!c) return;
      if (choice === 'theirs') (values as Record<string, unknown>)[path] = c.theirs;
      conflicts = without(conflicts, path);
      // the user decided with the server's newer state in view: submit against it
      if (Object.keys(conflicts).length === 0) baseVersion = options.expectedVersion?.();
    },
    reset(next) {
      forget();
      for (const h of untrack(() => held)) h.discard?.();
      const start = copy(next ?? initial);
      saved = contents(start);
      values = start;
      conflicts = {};
      base = undefined; // the next `from` value is taken as it is
      clientErrors = {};
    },
  };
}

/** The errors no field shows (`lost`) as a violation of the form, or `undefined` when there is none. */
function orphaned(
  errors: Readonly<Record<string, readonly string[]>>,
  lost: (path: string) => boolean,
  details: (path: string, codes: readonly string[]) => readonly FieldError[],
): Violation | undefined {
  const found = Object.entries(errors).filter(([p]) => lost(p));
  return found.length > 0
    ? {
        kind: 'invalid',
        errors: Object.fromEntries(found),
        details: Object.fromEntries(found.map(([p, codes]) => [p, details(p, codes)])),
      }
    : undefined;
}

const withoutFiles = (_: string, v: unknown): unknown => (v instanceof Blob ? undefined : v);

/** Ids of the files a form sent, by identity (a file's content is not read to compare two intents). */
const fileIds = new WeakMap<Blob, number>();
let nextFileId = 0;

/** The input as the text that identifies the intent: its JSON, a file (a top-level member) as `file:<n>`. */
function inputText(values: object): string {
  return JSON.stringify(values, (_: string, v: unknown) => {
    if (!(v instanceof Blob)) return v;
    let id = fileIds.get(v);
    if (id === undefined) fileIds.set(v, (id = ++nextFileId));
    return `file:${String(id)}`;
  });
}
