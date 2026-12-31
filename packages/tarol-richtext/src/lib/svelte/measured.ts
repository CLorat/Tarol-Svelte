import type { Attachment } from 'svelte/attachments';

/**
 * Tells how wide an element is, first when all of it stands. Svelte's `bind:clientWidth` also asks while the text is not
 * there yet: a page that is as wide as its content answers too little then, and a toolbar jumps.
 */
export const measured =
  (tell: (width: number) => void): Attachment<HTMLElement> =>
  (element) => {
    const watch = new ResizeObserver(() => {
      tell(element.clientWidth);
    });
    watch.observe(element);
    return () => {
      watch.disconnect();
    };
  };
