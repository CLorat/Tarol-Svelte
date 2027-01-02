// Who leaves while something isn't saved is asked first. ChangeForm and AskBeforeLeaving say what would be lost; there are
// listeners only while one of them is there, and one for the way back of a browser that can't be stopped.
import { getAllContexts, mount, unmount } from 'svelte';
import LeaveQuestion from './LeaveQuestion.svelte';

/** Something on the page that may hold what isn't saved. */
interface Holder {
  readonly node: Element;
  readonly when: () => boolean;
  /** For the texts of the question. */
  readonly context: Map<unknown, unknown>;
  /** Somebody said that it may go, and has done nothing since. */
  given: boolean;
}
const holders = new Set<Holder>();
/** The question that is asked. There is only ever one. */
let asked:
  | {
      go: () => void;
      stay: () => void;
      readonly question: { readonly look: () => void; readonly stands: () => boolean };
      /** The answer: it is given by the question, or by what took the question away. */
      readonly end: (leaves: boolean) => void;
    }
  | undefined;
/** Where somebody was when they last did something: for a browser that can't keep them there. */
let at = { href: '', state: undefined as unknown };
const here = (): typeof at => ({ href: location.href, state: history.state as unknown });

/** In a closed dialog nobody sees it, and nothing is lost by leaving: whoever closed it was asked then. */
const isShown = ({ node }: Holder): boolean => node.closest('dialog')?.open !== false;
const unsaved = (where: (node: Element) => boolean): Holder[] =>
  [...holders].filter((h) => !h.given && where(h.node) && isShown(h) && h.when());
/** What goes with the page. One in a window of its own stays there with PageWindows, which keeps the page of a part too. */
const ofPage = (node: Element): boolean =>
  node.ownerDocument === document || !document.querySelector('.t-page, .t-page-away');

function ask(doc: Document, lost: () => Holder[], go: () => void, stay = (): void => undefined): void {
  if (asked?.question.stands()) {
    // somebody tries again while the question stands: the last way counts
    asked.stay();
    Object.assign(asked, { go, stay });
    return;
  }
  // it went with what was around it, or somebody has just said "stay"
  asked?.end(false);
  const first = lost().find((h) => h.node.ownerDocument === doc) ?? lost()[0];
  const end = (leaves: boolean): void => {
    if (asked !== one) return;
    asked = undefined;
    doc.defaultView?.removeEventListener('pagehide', gone);
    void unmount(question);
    if (!leaves) {
      one.stay();
      return;
    }
    for (const h of lost()) h.given = true;
    one.go();
  };
  // a window that is closed says nothing any more of a dialog in it
  const gone = (): void => {
    end(false);
  };
  doc.defaultView?.addEventListener('pagehide', gone);
  const question = mount(LeaveQuestion, {
    target: first?.node.ownerDocument === doc ? (first.node.closest('.t-root') ?? doc.body) : doc.body,
    context: first?.context ?? new Map(),
    props: {
      isNeeded: () => lost().length > 0,
      onanswer: end,
    },
  }) as NonNullable<typeof asked>['question'];
  const one = { go, stay, question, end };
  asked = one;
}

/** An address on this page: what has the id, or the top. A hash that a router reads (`#/rentals`) is none. */
function isSpot(hash: string): boolean {
  let id = hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    // no escape: as it stands
  }
  return id === '' || document.getElementById(id) !== null;
}
const isOther = (to: URL, from: URL): boolean =>
  to.origin + to.pathname + to.search !== from.origin + from.pathname + from.search;
/** Whether only the hash is another one, and that is another page. */
const isRoute = (to: URL, from: URL): boolean =>
  !isOther(to, from) && to.hash !== from.hash && !(isSpot(to.hash) && isSpot(from.hash));

/**
 * A link that is followed in this window, to another path: a router would be there before the address is. Another tab, a
 * download and a mail leave the page where it is. One to another hash is seen once it is followed: it may not be.
 */
function followed(e: MouseEvent): void {
  const [from] = e.composedPath();
  const link = from instanceof Element ? from.closest('a[href]') : null;
  if (!link || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  if (link.hasAttribute('download') || !['', '_self', null].includes(link.getAttribute('target'))) return;
  const to = new URL(link.getAttribute('href') ?? '', document.baseURI);
  if (!to.protocol.startsWith('http') || !isOther(to, new URL(location.href))) return;
  const place = link.parentElement;
  // before the application's router hears of it
  hold(e, () => {
    // one that was taken away meanwhile (Undock's copy of a link in a part's window, a live list) is put back for the click:
    // on its own no router would hear of it, and the browser would load the page anew
    const isGone = !link.isConnected;
    if (isGone) (place?.isConnected ? place : (document.querySelector('.t-root') ?? document.body)).append(link);
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true }));
    if (isGone) link.remove();
  });
}
function hold(e: Event, go: () => void): boolean {
  const lost = (): Holder[] => unsaved(ofPage);
  if (lost().length === 0) return false;
  e.preventDefault();
  e.stopImmediatePropagation();
  ask(document, lost, go);
  return true;
}

/** The browser's back and forward, and another hash: also where a program sets it. */
function navigates(e: NavigateEvent): void {
  const back = e.navigationType === 'traverse';
  if (back) at = here();
  const [to, from] = [new URL(e.destination.url), new URL(location.href)];
  // what a router writes into the address itself (`pushState`) is its own business; the browser asks for another site
  if (!e.cancelable || !((back && isOther(to, from)) || ((back || e.hashChange) && isRoute(to, from)))) return;
  const { key } = e.destination;
  const isHeld = hold(e, () => {
    if (back) navigation.traverseTo(key);
    else if (e.navigationType === 'replace') location.replace(to);
    else location.assign(to);
  });
  // WebKit goes on in its list all the same (seen with Playwright 1.66): the next step back would be counted from there, and the one to where it
  // believes to be loads the page again. An entry for this page after that one brings both together.
  if (isHeld && back && navigator.vendor.startsWith('Apple'))
    setTimeout(() => {
      history.pushState(history.state, '', location.href);
    });
}
/**
 * A browser that can't be stopped there has gone already: without the Navigation API, or back a second time with nothing but
 * Escape since the first. The address is put back before a router hears of it.
 */
function moved(e: PopStateEvent): void {
  const [now, was] = [new URL(location.href), new URL(at.href || location.href)];
  const lost = (): Holder[] => unsaved(ofPage);
  if (!(isOther(now, was) || isRoute(now, was)) || lost().length === 0) return;
  e.stopImmediatePropagation();
  history.pushState(at.state, '', at.href);
  ask(document, lost, () => {
    history.back();
  });
}
// who listens first hears of it first, and a router starts once the application does
if (typeof window !== 'undefined') window.addEventListener('popstate', moved);

/** A dialog somebody wants to close (tarol-design's Dialog). */
function closes(e: Event): void {
  const box = e.target as Element;
  const lost = (): Holder[] => unsaved((node) => box.contains(node));
  if (lost().length === 0) return;
  e.preventDefault();
  ask(box.ownerDocument, lost, (e as CustomEvent<() => void>).detail);
}
function active(): void {
  at = here();
  for (const h of holders) h.given = false;
}

/** How many of a window are there, and the end of its listeners. */
const windows = new Map<Window, { n: number; readonly stop: AbortController }>();
function listen(w: Window): () => void {
  const known = windows.get(w) ?? { n: 0, stop: new AbortController() };
  if (known.n++ === 0) {
    windows.set(w, known);
    const how = { capture: true, signal: known.stop.signal };
    for (const type of ['keydown', 'pointerdown', 'input']) w.addEventListener(type, active, how);
    w.addEventListener('t-leave', closes, how);
    w.addEventListener(
      'beforeunload',
      (e) => {
        // the browser has its own words for it
        if (unsaved((node) => w === window || node.ownerDocument === w.document).length > 0) e.preventDefault();
      },
      how,
    );
    if (w === window) {
      active();
      w.addEventListener('click', followed, how);
      (w as { navigation?: Navigation }).navigation?.addEventListener('navigate', navigates, how);
    }
  }
  return () => {
    if (--known.n > 0) return;
    known.stop.abort();
    windows.delete(w);
  };
}

/**
 * For `{@attach}`: asks before somebody leaves the element's page, or closes the dialog it is in, while `when` says that
 * something would be lost. Call it while the component is made.
 */
export function asksFirst(when: () => boolean): (node: Element) => () => void {
  const context = getAllContexts();
  return (node) => {
    const holder: Holder = { node, when, context, given: false };
    holders.add(holder);
    const ends = [...new Set([window, node.ownerDocument.defaultView ?? window])].map(listen);
    return () => {
      holders.delete(holder);
      for (const end of ends) end();
      asked?.question.look();
    };
  };
}

/**
 * Asks, if something on the page isn't saved (or in `within`, such as a dialog of your own), whether it may be lost, for a
 * way that isn't a link: a router's own function, a button that signs out. `true`: go on, nothing asks again.
 */
export function mayLeave(within?: Element): Promise<boolean> {
  const lost = (): Holder[] => unsaved(within ? (node) => within.contains(node) : ofPage);
  return lost().length === 0
    ? Promise.resolve(true)
    : new Promise((answer) => {
        ask(
          within?.ownerDocument ?? document,
          lost,
          () => {
            answer(true);
          },
          () => {
            answer(false);
          },
        );
      });
}
