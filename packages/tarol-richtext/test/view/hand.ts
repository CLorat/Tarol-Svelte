import { cdp, userEvent } from 'vitest/browser';

/** The real mouse, the real keys and a real finger, by the browser's own protocol. The page of a test stands in a frame, which may be scaled. */
const send = (method: string, params: Record<string, unknown>): Promise<unknown> =>
  (cdp() as unknown as { send(method: string, params: Record<string, unknown>): Promise<unknown> }).send(
    method,
    params,
  );
function outside(x: number, y: number): { x: number; y: number } {
  const frame = window.frameElement?.getBoundingClientRect();
  if (!frame) return { x, y };
  return { x: frame.x + (x * frame.width) / innerWidth, y: frame.y + (y * frame.height) / innerHeight };
}
/** The page has heard what happened, and has answered. */
export const settled = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0)));

type Spot = readonly [x: number, y: number];
/** A place in an element, by parts of its width and height. */
export function spot(e: Element, x = 0.5, y = 0.5): Spot {
  const box = e.getBoundingClientRect();
  return [box.x + box.width * x, box.y + box.height * y];
}

const mouse = (type: string, at: Spot, more: Record<string, unknown> = {}): Promise<unknown> =>
  send('Input.dispatchMouseEvent', { type, ...outside(...at), button: 'left', buttons: 1, clickCount: 1, ...more });

export async function click(at: Spot, o: { shift?: boolean; ctrl?: boolean; count?: number } = {}): Promise<void> {
  const modifiers = (o.shift ? 8 : 0) | (o.ctrl ? 2 : 0);
  for (let clickCount = 1; clickCount <= (o.count ?? 1); clickCount++) {
    await mouse('mousePressed', at, { modifiers, clickCount });
    await mouse('mouseReleased', at, { modifiers, clickCount, buttons: 0 });
  }
  await settled();
}
/** Presses, moves over the places, and lets go; `held` is called before that. */
export async function drag(way: readonly Spot[], held?: () => void | Promise<void>, modifiers = 0): Promise<void> {
  const [first, ...rest] = way;
  if (!first) return;
  await mouse('mouseMoved', first, { buttons: 0 });
  await mouse('mousePressed', first);
  // who moves on at once selects anew: Chromium waits this long before it drags words
  await new Promise((done) => setTimeout(done, 200));
  let last = first;
  for (const at of rest) {
    for (const n of [0.3, 0.7, 1])
      await mouse('mouseMoved', [last[0] + (at[0] - last[0]) * n, last[1] + (at[1] - last[1]) * n], { modifiers });
    last = at;
  }
  await settled();
  await held?.();
  await mouse('mouseReleased', last, { buttons: 0, modifiers });
  await settled();
  // what drops ends the drag, but Chromium still takes the button for pressed when it comes from a protocol, also without our code
  await mouse('mouseReleased', last, { buttons: 0 });
  await settled();
}

export async function touch(way: readonly Spot[]): Promise<void> {
  const point = (at: Spot): Record<string, unknown>[] => [outside(...at)];
  const [first, ...rest] = way;
  if (!first) return;
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(first) });
  for (const at of rest) await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(at) });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await settled();
}

/** Real keys, such as `{Shift>}{ArrowRight}{/Shift}`. */
export async function keys(what: string): Promise<void> {
  await userEvent.keyboard(what);
  await settled();
}

/** What an input method does: it shows some words one after the other, and leaves the last ones there. */
export async function compose(shows: readonly string[], leaves?: string): Promise<void> {
  for (const text of shows) {
    await send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
    await settled();
  }
  if (leaves === undefined) return;
  await send('Input.insertText', { text: leaves });
  await settled();
}
/** A keyboard of a phone puts a word right: the letters go, and another word comes with nothing between. */
export async function putRight(letters: number, word: string): Promise<void> {
  const node = document.getSelection()!;
  const { focusNode, focusOffset } = node;
  if (focusNode) node.setBaseAndExtent(focusNode, focusOffset - letters, focusNode, focusOffset);
  const key = { key: 'Unidentified', code: '', windowsVirtualKeyCode: 229 };
  await Promise.all([
    send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...key, commands: ['DeleteBackward'] }),
    send('Input.dispatchKeyEvent', { type: 'keyUp', ...key }),
    send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...key }),
    send('Input.insertText', { text: word }),
    send('Input.dispatchKeyEvent', { type: 'keyUp', ...key }),
  ]);
  await settled();
}
