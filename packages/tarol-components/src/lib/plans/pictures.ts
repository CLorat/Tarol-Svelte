// Pictures that a function fetches: each once for everything in a view that shows it, when it is seen, and given back.
import { getContext, onDestroy, setContext } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import type { FetchPicture, PlanSheet } from './plan.js';

/** What there is of a sheet's picture. */
export type Pictured = Pick<PlanSheet, 'src' | 'small' | 'file'>;

/**
 * What can be seen of a picture: `picture`, or `coarse` if only the small one can be had; `nothing` if none can. `loading` at
 * first, `again` after somebody has asked for it once more.
 */
export type Shows = 'loading' | 'picture' | 'coarse' | 'nothing' | 'again';

/** What tells a picture from another one. An application often makes a new function for the same file. */
export const pictureOf = (sheet: Pictured, size: 'src' | 'small'): unknown =>
  typeof sheet[size] === 'function' && sheet.file !== undefined ? `${size} ${sheet.file}` : sheet[size];

/** What a picture is for a place that shows only one: the small one, if there is one. */
export const sizeOf = (sheet: Pictured): 'src' | 'small' => (sheet.small === undefined ? 'src' : 'small');

/** The address of a picture that has one. */
export const addressOf = (at: PlanSheet['small']): string | undefined => (typeof at === 'string' ? at : undefined);

/** Asks where a picture is only when it is seen: for a question whose answer is an address, one that comes, or a function. */
export const whenSeen =
  (ask: () => string | FetchPicture | Promise<string>): FetchPicture =>
  async (signal) => {
    const at = await ask();
    return typeof at === 'function' ? at(signal) : at;
  };

interface Fetched {
  /** What shows it, each with the one of its attachments that counts. */
  readonly shown: Map<HTMLImageElement, object>;
  readonly abort: AbortController;
  /** When it is there, or can't be had. */
  done: Promise<void>;
  url?: string;
  /** Only the address of a file has to be given back. */
  file?: Blob;
  /** When it couldn't be had. */
  failed?: number;
  /** It has been seen; `false`: it has been, and its address has run out. */
  worked?: boolean;
}

/** The most that is kept of files that nothing shows any more, with those that are shown: three or four large drawings. */
export const mostBytes = 32 * 1024 * 1024;

export class Pictures {
  /** Those that were given back last are the last. */
  readonly #all = new Map<unknown, Fetched>();

  /**
   * Shows a picture in an `<img>`: for `{@attach …}`. `seen`: fetches it once the element is in view. An address is the element's
   * own `src`. What can't be had is an `error` of the element, as for an address.
   */
  draw(sheet: Pictured, size: 'src' | 'small', seen = false): Attachment<HTMLImageElement> | undefined {
    const fetch = sheet[size];
    if (typeof fetch !== 'function') return undefined;
    const key = pictureOf(sheet, size);
    return (img) => {
      const mine = {};
      const start = (): void => {
        this.#show(key, fetch, img, mine);
      };
      const loaded = (): void => {
        const one = this.#all.get(key);
        if (one) one.worked = true;
      };
      const broken = (e: Event): void => {
        const one = this.#all.get(key);
        if (!one?.url) return;
        this.#drop(one);
        if (!one.worked || one.file) return;
        // an address that is signed for a while only
        e.stopImmediatePropagation();
        one.worked = false;
        start();
      };
      img.addEventListener('load', loaded);
      img.addEventListener('error', broken, true);
      // another drawing than the one that stands there: what is shown on it now has nothing to do with that one
      if (this.#all.get(key)?.url === undefined) img.removeAttribute('src');
      let eye: IntersectionObserver | undefined;
      // the same file by another function, after the sheets were read again, is there already, or on its way
      if (!seen || this.#all.has(key)) start();
      else {
        eye = new (img.ownerDocument.defaultView ?? window).IntersectionObserver((all) => {
          if (!all.some((e) => e.isIntersecting)) return;
          eye?.disconnect();
          start();
        });
        eye.observe(img);
      }
      return () => {
        eye?.disconnect();
        img.removeEventListener('load', loaded);
        img.removeEventListener('error', broken, true);
        // the next one may show it in the same moment
        queueMicrotask(() => {
          this.#leave(key, img, mine);
        });
      };
    };
  }

  /** Whether the large picture of a sheet is there already. */
  has(sheet: Pictured): boolean {
    return this.#all.get(pictureOf(sheet, 'src'))?.url !== undefined;
  }
  /** What couldn't be had is asked for by the next element that shows it, however short ago that was. */
  again(sheet: Pictured): void {
    for (const size of ['small', 'src'] as const) {
      const one = this.#all.get(pictureOf(sheet, size));
      if (one?.failed !== undefined) one.failed = -Infinity;
    }
  }
  /** When nothing is on its way any more. */
  async idle(): Promise<void> {
    await Promise.all([...this.#all.values()].map((one) => one.done));
  }
  /** Gives everything back. */
  close(): void {
    for (const one of this.#all.values()) {
      one.abort.abort();
      this.#drop(one);
    }
    this.#all.clear();
  }

  #show(key: unknown, fetch: FetchPicture, img: HTMLImageElement, mine: object): void {
    let one = this.#all.get(key);
    // what couldn't be had is asked for again by what shows it later, not by what was there or comes in the same moment
    if (
      !one ||
      one.worked === false ||
      (one.failed !== undefined && !one.shown.has(img) && performance.now() - one.failed > 1000)
    ) {
      one = {
        shown: one?.shown ?? new Map<HTMLImageElement, object>(),
        abort: new AbortController(),
        done: Promise.resolve(),
      };
      this.#all.set(key, one);
      one.done = this.#fetch(one, fetch);
    }
    one.shown.set(img, mine);
    if (one.failed !== undefined) img.dispatchEvent(new Event('error'));
    else if (one.url !== undefined && img.src !== one.url) img.src = one.url;
  }
  async #fetch(one: Fetched, fetch: FetchPicture): Promise<void> {
    const { signal } = one.abort;
    try {
      const got = await fetch(signal);
      if (signal.aborted) return;
      if (got === '') throw new Error('no address');
      if (typeof got !== 'string') one.file = got;
      one.url = typeof got === 'string' ? got : URL.createObjectURL(got);
      this.#trim();
      for (const img of one.shown.keys()) img.src = one.url;
    } catch {
      if (signal.aborted) return;
      one.failed = performance.now();
      for (const img of one.shown.keys()) img.dispatchEvent(new Event('error'));
    }
  }
  #leave(key: unknown, img: HTMLImageElement, mine: object): void {
    const one = this.#all.get(key);
    if (one?.shown.get(img) !== mine) return;
    one.shown.delete(img);
    if (one.shown.size > 0) return;
    this.#all.delete(key);
    if (one.url === undefined) one.abort.abort();
    else {
      this.#all.set(key, one);
      this.#trim();
    }
  }
  /** What was looked at longest ago goes first. */
  #trim(): void {
    let bytes = [...this.#all.values()].reduce((sum, one) => sum + (one.file?.size ?? 0), 0);
    for (const [key, one] of this.#all) {
      if (bytes <= mostBytes) return;
      if (one.shown.size > 0 || !one.file) continue;
      bytes -= one.file.size;
      this.#drop(one);
      this.#all.delete(key);
    }
  }
  #drop(one: Fetched): void {
    if (one.file && one.url !== undefined) URL.revokeObjectURL(one.url);
    delete one.url;
    one.failed = performance.now();
  }
}

const here = Symbol('pictures');
/** The pictures of the view around this one, or its own. Call it while the component is made. */
export function picturesHere(): Pictures {
  const around = getContext<Pictures | undefined>(here);
  if (around) return around;
  const own = setContext(here, new Pictures());
  onDestroy(() => {
    own.close();
  });
  return own;
}

/**
 * Lets every plan, cutout and thumbnail below the component that calls it, while it is made, share its pictures: in a list of
 * cameras with a piece of the sheet each, a picture that a function fetches is fetched once, and not once for each of them. An
 * address needs no such thing: the browser shares it. What is kept is given back when that component goes.
 */
export function sharePlanPictures(): void {
  picturesHere();
}
