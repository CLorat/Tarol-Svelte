/** Half of a handle, which is as large as a finger needs it. */
const half = 22;

const pixels = (el: HTMLElement, name: string, n: number): void => {
  el.style.setProperty(name, `${String(n)}px`);
};

/** Which corner of the selected cells a handle moves. */
export type Corner = 'from' | 'to';

/**
 * What lies over the text and isn't of it: the handles of selected cells, and the line where something dragged would drop. It
 * stands behind the text in the page and takes no room, so nobody has to know what the text is in.
 */
export class Layer {
  /** The element behind the text. */
  readonly el: HTMLElement;
  private readonly handles: Readonly<Record<Corner, HTMLElement>>;
  private readonly line: HTMLElement;

  constructor(root: HTMLElement) {
    const doc = root.ownerDocument;
    const make = (name: string, value: string): HTMLElement => {
      const el = doc.createElement('div');
      el.setAttribute(name, value);
      return el;
    };
    this.el = make('data-richtext-layer', '');
    this.el.setAttribute('aria-hidden', 'true');
    this.handles = { from: make('data-handle', 'from'), to: make('data-handle', 'to') };
    this.line = make('data-drop', '');
    root.after(this.el);
  }

  /** Shows the two handles at the corners of a box, or takes them away. */
  corners(box: DOMRect | undefined): void {
    const { from, to } = this.handles;
    // at the edge of the window a finger still has to find it, and the page must not get wider by it
    const { clientWidth: width } = this.el.ownerDocument.documentElement;
    const inside = (x: number): number => Math.max(half, Math.min(width - half, x));
    this.put(from, box && { left: inside(box.left), top: box.top });
    this.put(to, box && { left: inside(box.right), top: box.bottom });
  }

  /** Shows where something would drop: a line of this width and height, or none. */
  drop(box: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'> | undefined): void {
    this.put(this.line, box);
    if (!box) return;
    pixels(this.line, 'width', box.width);
    pixels(this.line, 'height', box.height);
  }

  /** Somebody moves a handle by a finger. */
  onMove(move: (corner: Corner, x: number, y: number) => void, end: () => void): void {
    for (const [corner, el] of Object.entries(this.handles) as [Corner, HTMLElement][]) {
      el.addEventListener('pointerdown', (e) => {
        // the text keeps the focus, and the keyboard stays
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
      });
      el.addEventListener('mousedown', (e) => {
        e.preventDefault();
      });
      el.addEventListener('pointermove', (e) => {
        if (el.hasPointerCapture(e.pointerId)) move(corner, e.clientX, e.clientY);
      });
      el.addEventListener('lostpointercapture', end);
    }
  }

  private put(el: HTMLElement, at: Pick<DOMRect, 'left' | 'top'> | undefined): void {
    if (!at) {
      el.remove();
      return;
    }
    if (!el.isConnected) this.el.append(el);
    const base = this.el.getBoundingClientRect();
    pixels(el, 'left', at.left - base.left);
    pixels(el, 'top', at.top - base.top);
  }

  /** Takes it out of the page. */
  destroy(): void {
    this.el.remove();
  }
}
