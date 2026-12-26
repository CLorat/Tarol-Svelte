<!--
  @component
  Two panes with a divider that can be moved (WAI-ARIA APG window splitter): by dragging it, by clicking it (the next of a
  quarter, half and three quarters), or from the keyboard: the arrow keys, Page Up/Down in larger steps, Home/End to the
  ends, Enter to the smallest first pane and back. `only` gives one pane the whole space, the other keeps its state. In a
  container narrower than `stackBelow` the panes of a row stand below each other, without a divider. It fills its
  container's height, and each pane scrolls in itself.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** The divider's accessible name, e.g. "Width of the list" (already translated). */
    label: string;
    /** The first pane's share in percent (bindable). Default 50. */
    size?: number | undefined;
    /** The first pane's smallest share in percent. Default 10. */
    min?: number | undefined;
    /** The first pane's largest share in percent. Default 90. */
    max?: number | undefined;
    /** `row` (default): the panes stand side by side; `column`: one above the other. */
    direction?: 'row' | 'column' | undefined;
    /** Below this width of the container, in pixels, the panes of a row stand below each other. Default 480; 0: never. */
    stackBelow?: number | undefined;
    /** Shows only this pane; the other is hidden but keeps its state (e.g. an Undock whose part is in its own window). */
    only?: 'start' | 'end' | undefined;
    /** The first pane. */
    start: Snippet;
    /** The second pane. */
    end: Snippet;
    /** Called with the size once a move is done (not while dragging), e.g. to store it. */
    onresized?: ((size: number) => void) | undefined;
  }

  let {
    label,
    size = $bindable(50),
    min = 10,
    max = 90,
    direction = 'row',
    stackBelow = 480,
    only,
    start,
    end,
    onresized,
  }: Props = $props();
  const id = $props.id();
  let box = $state<HTMLDivElement>();
  let wide = $state(0);
  let before = 50;
  let drag = $state.raw<{ from: number; size: number; moved: boolean }>();
  const row = $derived(direction === 'row');
  const both = $derived(only === undefined);
  const stacked = $derived(row && wide > 0 && wide < stackBelow);
  const now = $derived(clamp(size));
  const tracks = $derived(both ? `minmax(0, ${String(now)}fr) auto minmax(0, ${String(100 - now)}fr)` : undefined);

  // the observer of the window the panes are in: another window's does not see them (Undock)
  function measure(node: HTMLElement): (() => void) | undefined {
    const view = node.ownerDocument.defaultView;
    if (!view) return;
    const observer = new view.ResizeObserver(() => {
      wide = node.clientWidth;
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }

  function clamp(v: number): number {
    return Math.min(max, Math.max(min, v));
  }
  /** 1, or -1 where a row runs from right to left. */
  const way = (): number => (row && box && getComputedStyle(box).direction === 'rtl' ? -1 : 1);

  function set(v: number): void {
    size = clamp(v);
    onresized?.(size);
  }

  // while it moves, the panes take no pointer (style): an embedded page in one would keep it
  function down(e: PointerEvent & { currentTarget: HTMLElement }): void {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag = { from: row ? e.clientX : e.clientY, size: now, moved: false };
  }
  function move(e: PointerEvent & { currentTarget: HTMLElement }): void {
    if (!drag || !box) return;
    const by = (row ? e.clientX : e.clientY) - drag.from;
    if (!drag.moved && Math.abs(by) < 4) return;
    drag.moved = true;
    const divider = e.currentTarget;
    const space = row ? box.clientWidth - divider.offsetWidth : box.clientHeight - divider.offsetHeight;
    if (space > 0) size = clamp(drag.size + ((by * way()) / space) * 100);
  }
  function done(): void {
    if (drag?.moved) onresized?.(size);
    drag = undefined;
  }
  function up(): void {
    // a click without a drag moves it too (WCAG 2.5.7)
    if (drag && !drag.moved) set([25, 50, 75].find((stop) => stop > now + 1 && stop <= max) ?? 25);
    done();
  }

  function keydown(e: KeyboardEvent): void {
    const step = 2 * way();
    const next = {
      [row ? 'ArrowRight' : 'ArrowDown']: now + step,
      [row ? 'ArrowLeft' : 'ArrowUp']: now - step,
      PageDown: now + 10,
      PageUp: now - 10,
      Home: min,
      End: max,
      Enter: now > min ? min : before,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    if (e.key === 'Enter') before = now;
    set(next);
  }
</script>

<div
  bind:this={box}
  {@attach measure}
  class="t-split"
  class:t-split-stacked={stacked}
  class:t-split-moving={drag !== undefined}
  data-direction={direction}
  style:grid-template-columns={row && !stacked ? tracks : undefined}
  style:grid-template-rows={row ? undefined : tracks}
>
  <div id="{id}-start" class="t-split-pane" hidden={only === 'end'}>{@render start()}</div>
  {#if both && !stacked}
    <!-- a separator that can be moved is a widget: it takes focus and keys (APG window splitter) -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div
      class="t-split-divider"
      role="separator"
      tabindex="0"
      aria-label={label}
      aria-orientation={row ? 'vertical' : 'horizontal'}
      aria-valuenow={Math.round(now)}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-controls="{id}-start"
      onpointerdown={down}
      onpointermove={move}
      onpointerup={up}
      onpointercancel={done}
      onkeydown={keydown}
    ></div>
  {/if}
  <div class="t-split-pane" hidden={only === 'start'}>{@render end()}</div>
</div>

<style>
  .t-split {
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    height: 100%;
    min-height: 0;
  }
  .t-split-pane {
    min-width: 0;
    min-height: 0;
    overflow: auto;
  }
  .t-split-stacked {
    grid-template-rows: none;
    height: auto;
  }
  .t-split-stacked > .t-split-pane {
    overflow: visible;
  }
  .t-split-divider {
    --t-split-line: linear-gradient(var(--t-color-border-strong), var(--t-color-border-strong)) center no-repeat;
    background: var(--t-split-line), var(--t-split-line);
    background-size:
      3px 1.5rem,
      1px 100%;
    width: 9px;
    cursor: col-resize;
    touch-action: none;
  }
  .t-split[data-direction='column'] > .t-split-divider {
    background-size:
      1.5rem 3px,
      100% 1px;
    width: auto;
    height: 9px;
    cursor: row-resize;
  }
  .t-split-divider:hover,
  .t-split-moving > .t-split-divider {
    background-color: var(--t-color-bg-muted);
  }
  .t-split-divider:focus-visible {
    outline: 2px solid var(--t-color-focus);
    outline-offset: -2px;
  }
  @media (pointer: coarse) {
    .t-split-divider {
      width: 24px;
    }
    .t-split[data-direction='column'] > .t-split-divider {
      height: 24px;
    }
  }
  .t-split-moving {
    user-select: none;
  }
  .t-split-moving > .t-split-pane {
    pointer-events: none;
  }
</style>
