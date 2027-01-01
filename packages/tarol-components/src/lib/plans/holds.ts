/**
 * Keeps the form around an element from being sent while something in it isn't settled. `open` is asked each time somebody
 * tries; it says what is missing, and whether anything is. For `{@attach holds(...)}`.
 */
export const holds =
  (open: () => boolean) =>
  (node: HTMLElement): (() => void) => {
    const form = node.closest('form');
    const sent = (e: Event): void => {
      if (!open()) return;
      e.preventDefault();
      // before the form hears of it, and before one around that
      e.stopImmediatePropagation();
    };
    form?.addEventListener('submit', sent, true);
    return () => form?.removeEventListener('submit', sent, true);
  };
