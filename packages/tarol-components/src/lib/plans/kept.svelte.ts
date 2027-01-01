/**
 * The answer to a question that may be asked again: the one before counts until the next is there, so that what it shows
 * doesn't go away for that time. Make it while the component is made.
 */
export class Kept<T> {
  /** The last answer; `undefined` before the first, and while nothing is asked. */
  value = $state.raw<T>();
  /** Whether the last question had no answer. */
  failed = $state(false);

  /** `ask`: asked again whenever something it reads has changed. */
  constructor(ask: () => Promise<T> | undefined) {
    $effect.pre(() => {
      const asked = ask();
      if (!asked) {
        this.value = undefined;
        this.failed = false;
        return;
      }
      let counts = true;
      asked.then(
        (value) => {
          if (counts) [this.value, this.failed] = [value, false];
        },
        () => {
          if (counts) this.failed = true;
        },
      );
      return () => {
        counts = false;
      };
    });
  }
}
