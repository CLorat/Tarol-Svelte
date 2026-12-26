/** Gives a window's document this document's stylesheets and keeps them the same; `ready` once they are loaded. */
export function copyStyles(to: Document): { readonly ready: Promise<unknown>; readonly stop: () => void } {
  const copies = new Map<Node, Element>();
  const loads: Promise<unknown>[] = [];
  const add = (n: Node): void => {
    const link = n instanceof HTMLLinkElement && n.relList.contains('stylesheet');
    if (!link && !(n instanceof HTMLStyleElement)) return;
    const copy = to.importNode(n, true);
    if (link) {
      (copy as HTMLLinkElement).href = n.href; // absolute: the other window has no address of its own
      loads.push(
        new Promise((done) => {
          copy.addEventListener('load', done);
          copy.addEventListener('error', done);
        }),
      );
    }
    copies.set(n, copy);
    to.head.append(copy);
  };
  document.head.childNodes.forEach(add);
  // styles arrive with the code that needs them (lazy chunks)
  const observer = new MutationObserver((changes) => {
    for (const c of changes) {
      c.removedNodes.forEach((n) => copies.get(n)?.remove());
      c.addedNodes.forEach(add);
    }
  });
  observer.observe(document.head, { childList: true });
  return {
    // a disabled stylesheet never loads: not longer than a second
    ready: Promise.race([Promise.all(loads), new Promise((done) => setTimeout(done, 1000))]),
    stop: () => {
      observer.disconnect();
    },
  };
}

/** Gives each second element the attributes of the first (language, theme, density) and keeps them the same. */
export function copyAttributes(pairs: readonly (readonly [Element, Element])[]): () => void {
  const same = (): void => {
    for (const [from, to] of pairs) {
      for (const name of to.getAttributeNames()) if (!from.hasAttribute(name)) to.removeAttribute(name);
      for (const { name, value } of from.attributes) to.setAttribute(name, value);
    }
  };
  same();
  const observer = new MutationObserver(same);
  for (const [from] of pairs) observer.observe(from, { attributes: true });
  return () => {
    observer.disconnect();
  };
}

/**
 * A plain link clicked in the other window leads the app's window, which has the app's pages: a copy of it is clicked in
 * `place`, where the app's router sees it. A new tab, a download and another site stay the browser's.
 */
export function followLink(e: MouseEvent, place: Element): void {
  const link = (e.target as Element).closest<HTMLAnchorElement>('a[href]');
  if (!link || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  if (link.origin !== location.origin || link.hasAttribute('download') || !['', '_self'].includes(link.target)) return;
  e.preventDefault();
  const copy = link.cloneNode() as HTMLAnchorElement;
  copy.hidden = true;
  place.append(copy);
  copy.click();
  copy.remove();
  window.focus();
}
