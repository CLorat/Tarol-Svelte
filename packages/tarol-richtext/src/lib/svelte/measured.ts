import type { Attachment } from 'svelte/attachments';

/**
 * Tells how wide an element is, first when all of it stands. Svelte's `bind:clientWidth` also asks while the text is not
 * there yet: a page that is as wide as its content answers too little then, and a toolbar jumps.
 */
export const measured =
  (tell: (width: number) => void): Attachment<HTMLElement> =>
  (element) => {
    let [first, frame] = [true, 0];
    const watch = new ResizeObserver(() => {
      const now = (): void => {
        tell(element.clientWidth);
      };
      cancelAnimationFrame(frame);
      // later on in the next frame: what is drawn anew within the callback changes sizes again, which the page hears as an error
      if (first) now();
      else frame = requestAnimationFrame(now);
      first = false;
    });
    watch.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  };

/** Reads what a value or an effect goes by without using it. */
export const uses = (...what: unknown[]): unknown => what;
