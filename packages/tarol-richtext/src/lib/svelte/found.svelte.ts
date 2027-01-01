/** Something that was found for `@`. */
export interface Found {
  /** Its kind: `asset`. */
  readonly target: string;
  /** Its id. */
  readonly id: string;
  /** What it is called. */
  readonly name: string;
  /** What tells it from others of the same name: a place, a number. */
  readonly hint?: string | undefined;
}

/** Looks for targets of some kinds. The signal ends it: somebody typed on. */
export type Search = (words: string, kinds: readonly string[], signal: AbortSignal) => Promise<readonly Found[]>;

/** How long nothing may be typed before the application is asked, and when it is said that it takes long. */
const pause = 150;
const long = 300;

/** The question of `@`: what was typed, and what was found for it. */
export class Asking {
  /** What was typed; `null` while nobody asks. */
  words = $state.raw<string | null>(null);
  /** What was found, at most 8. */
  found = $state.raw<readonly Found[]>([]);
  /** Where it stands: nothing is said for a short wait. */
  state = $state<'waiting' | 'searching' | 'found' | 'failed'>('waiting');
  /** Which one Enter would take. */
  active = $state(0);
  private kinds: readonly string[] = [];
  private request: AbortController | undefined;
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor(private readonly search: () => Search | undefined) {}

  /** Somebody typed on, or is done. */
  ask(words: string | null, kinds: readonly string[] = []): void {
    const first = this.words === null;
    this.stop();
    this.words = words;
    this.kinds = kinds;
    if (words === null) {
      this.found = [];
      this.state = 'waiting';
      return;
    }
    if (first) void this.go();
    else this.timers.push(setTimeout(() => void this.go(), pause));
  }

  /** Asks again after a failure. */
  again(): void {
    this.stop();
    void this.go();
  }

  /** One further, or back; past the end it begins anew. */
  move(by: number): void {
    const n = this.found.length;
    if (n > 0) this.active = (this.active + by + n) % n;
  }

  private stop(): void {
    this.request?.abort();
    for (const t of this.timers.splice(0)) clearTimeout(t);
  }

  private async go(): Promise<void> {
    const search = this.search();
    const { words, kinds } = this;
    if (words === null || !search) return;
    const request = (this.request = new AbortController());
    this.timers.push(
      setTimeout(() => {
        if (this.state !== 'found' || this.found.length === 0) this.state = 'searching';
      }, long),
    );
    try {
      const found = await search(words, kinds, request.signal);
      if (request.signal.aborted) return;
      this.stop();
      this.found = found.filter((f) => kinds.includes(f.target)).slice(0, 8);
      this.active = 0;
      this.state = 'found';
    } catch {
      if (request.signal.aborted) return;
      this.stop();
      this.found = [];
      this.state = 'failed';
    }
  }
}
