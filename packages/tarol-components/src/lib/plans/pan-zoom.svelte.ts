import { unit } from './plan.js';

/** The room between the whole sheet and the edges of the view, in pixels. */
const edge = 16;

/**
 * Where one looks at a sheet, and the ways to change it: the mouse, one and two fingers, and steps of a button or a key.
 * What is in the middle and how much larger than the whole it is stays the same when the view gets another size. Nothing
 * here moves by itself, so there is no motion to reduce.
 */
export class PanZoom {
  /** The size of the view in pixels; 0 until it is measured. */
  width = $state(0);
  height = $state(0);
  /** The spot in the middle, in the sheet's unit. */
  x = $state(unit / 2);
  #y = $state(0);
  /** It stays on the sheet, also when that gets another picture, which is lower. A place may be on the last step that has any of it. */
  readonly y = $derived.by(() => Math.min(this.#y, Math.ceil(this.#depth())));
  /** How much larger than the whole sheet, from 1. */
  zoom = $state(1);
  #depth: () => number;
  #pixels: () => number;
  #alone: () => boolean;
  #free: boolean;
  /** Whether the pointer that was pressed last has moved the sheet: then its click is none. */
  moved = false;

  /**
   * `depth`: how far down the sheet goes; `pixels`: the width of its picture; `alone`: nothing around it can be scrolled.
   * `free`: the whole sheet moves too, so that every spot of it can come into the middle; the spot there never changes by a zoom.
   */
  constructor(depth: () => number, pixels: () => number, alone: () => boolean, free = false) {
    this.#depth = depth;
    this.#pixels = pixels;
    this.#alone = alone;
    this.#free = free;
  }

  /** Pixels per unit when the whole sheet is in view. */
  readonly whole = $derived.by(() =>
    Math.max(0, Math.min((this.width - 2 * edge) / unit, (this.height - 2 * edge) / this.#depth())),
  );
  /** Pixels per unit. */
  readonly scale = $derived(this.whole * this.zoom);
  /** The furthest zoom: every pixel of the picture twice as large, and eight times the whole at least. */
  readonly most = $derived.by(() => Math.max(8, this.whole > 0 ? (2 * this.#pixels()) / (unit * this.whole) : 0));
  /** Whether it can be moved: the whole sheet stands in the middle, unless it is free. */
  readonly moves = $derived.by(() => this.#free || this.zoom > 1);
  /** Where the sheet begins in the view. */
  readonly left = $derived(this.width / 2 - (this.moves ? this.x : unit / 2) * this.scale);
  readonly top = $derived.by(() => this.height / 2 - (this.moves ? this.y : this.#depth() / 2) * this.scale);

  /** Shows the whole sheet. */
  fit(): void {
    this.zoom = 1;
  }
  /** Brings a spot into the middle, at least as large as `zoom`. */
  show(x: number, y: number, zoom = 1): void {
    this.zoom = Math.min(this.most, Math.max(this.zoom, zoom));
    this.#middle(x, y);
  }
  /** Moves the sheet by pixels. */
  pan(dx: number, dy: number): void {
    if (this.moves && this.scale > 0) this.#middle(this.x - dx / this.scale, this.y - dy / this.scale);
  }
  /** Zooms by a factor; the spot under `px`, `py` (the middle by default) stays there, or goes to `tox`, `toy`. */
  by(factor: number, px = this.width / 2, py = this.height / 2, tox = px, toy = py): void {
    if (this.whole === 0) return;
    const [ux, uy] = this.at(px, py);
    this.zoom = Math.min(this.most, Math.max(1, this.zoom * factor));
    this.#middle(ux - (tox - this.width / 2) / this.scale, uy - (toy - this.height / 2) / this.scale);
  }
  /** The spot of the sheet under a pixel of the view. */
  at(px: number, py: number): [x: number, y: number] {
    return this.scale > 0 ? [(px - this.left) / this.scale, (py - this.top) / this.scale] : [0, 0];
  }
  // the middle stays on the sheet, so it never gets out of sight
  #middle(x: number, y: number): void {
    this.x = Math.min(unit, Math.max(0, x));
    this.#y = Math.min(Math.ceil(this.#depth()), Math.max(0, y));
  }

  /** Attach it to the view. */
  readonly attach = (node: HTMLElement): (() => void) => {
    const view = node.ownerDocument.defaultView;
    const measure = (): void => {
      this.width = node.clientWidth;
      this.height = node.clientHeight;
    };
    measure();
    // the observer of the window the view is in: another window's does not see it (Undock)
    const observer = view ? new view.ResizeObserver(measure) : undefined;
    observer?.observe(node);

    /** The mouse, or up to two fingers. */
    let down: readonly { id: number; x: number; y: number }[] = [];
    let from = { x: 0, y: 0 };
    const spot = (e: { clientX: number; clientY: number }): { x: number; y: number } => {
      const box = node.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };
    const middle = (): { x: number; y: number; apart: number } => {
      const [a = from, b = a] = down;
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    const pressed = (e: PointerEvent): void => {
      // the first finger: another one that is still counted was lifted where nobody heard of it
      if (e.isPrimary) down = [];
      if (down.length === 0) this.moved = false;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (down.length < 2) down = [...down, { id: e.pointerId, ...spot(e) }];
      if (this.moved) node.setPointerCapture(e.pointerId);
      from = spot(e);
    };
    const moves = (e: PointerEvent): void => {
      if (!down.some((d) => d.id === e.pointerId)) return;
      // released outside before it had moved far enough to be captured
      if (e.buttons === 0) {
        up(e);
        return;
      }
      const now = spot(e);
      // a click trembles, and a finger slips when it taps
      const slip = e.pointerType === 'touch' ? 10 : 4;
      if (down.length === 1 && !this.moved && Math.hypot(now.x - from.x, now.y - from.y) < slip) return;
      if (!this.moved) {
        this.moved = true;
        // a fast finger leaves the view, and what it was put on
        for (const { id } of down) node.setPointerCapture(id);
      }
      const before = middle();
      down = down.map((d) => (d.id === e.pointerId ? { id: d.id, ...now } : d));
      const after = middle();
      this.by(before.apart > 0 ? after.apart / before.apart : 1, before.x, before.y, after.x, after.y);
    };
    const up = (e: PointerEvent): void => {
      down = down.filter((d) => d.id !== e.pointerId);
    };
    const click = (e: MouseEvent): void => {
      if (!this.moved || e.detail === 0) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const wheel = (e: WheelEvent): void => {
      // without Ctrl the wheel is the page's; a trackpad's pinch comes with it
      if (!e.ctrlKey && !e.metaKey && !this.#alone()) return;
      e.preventDefault();
      const { x, y } = spot(e);
      // a pinch comes in many small steps, a wheel in large ones
      const step = e.deltaY * (e.deltaMode === 0 ? 0.01 : 0.2);
      this.by(Math.exp(-Math.min(0.25, Math.max(-0.25, step))), x, y);
    };
    // one finger on the whole sheet scrolls the page, two are always the sheet's; `touch-action` can't say that
    const touch = (e: TouchEvent): void => {
      if (e.cancelable && (e.touches.length > 1 || this.moves || this.#alone())) e.preventDefault();
    };
    const listening = new AbortController();
    const { signal } = listening;
    node.addEventListener('pointerdown', pressed, { signal });
    node.addEventListener('pointermove', moves, { signal });
    node.addEventListener('pointerup', up, { signal });
    node.addEventListener('pointercancel', up, { signal });
    node.addEventListener('click', click, { signal, capture: true });
    node.addEventListener('wheel', wheel, { signal, passive: false });
    node.addEventListener('touchmove', touch, { signal, passive: false });
    return () => {
      observer?.disconnect();
      listening.abort();
    };
  };
}
