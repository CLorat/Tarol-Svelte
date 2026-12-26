import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { commands, page, userEvent } from 'vitest/browser';
import '../dist/tokens.css';
import { expectAccessible } from './axe.js';
import Split from './fixtures/Split.svelte';

declare module 'vitest/browser' {
  interface BrowserCommands {
    drag(selector: string, x: number, y: number): Promise<void>;
  }
}

let app: ReturnType<typeof mount> | undefined;
beforeEach(() => page.viewport(1024, 768));
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});
function render(props: ComponentProps<typeof Split> = {}): void {
  app = mount(Split, { target: document.body, props });
  flushSync();
}
const divider = () => page.getByRole('separator', { name: 'Width of the list' });
const size = () => Number(document.querySelector('[data-testid=size]')?.textContent);
const box = (id: string) =>
  document.querySelector(`[data-testid=${id}]`)?.closest('.t-split-pane')?.getBoundingClientRect() ?? new DOMRect();

describe('split pane', () => {
  it('a separator with its value and limits, named and reachable with Tab', async () => {
    render({ size: 30, min: 20, max: 70 });
    await expect.element(divider()).toHaveAttribute('aria-valuenow', '30');
    await expect.element(divider()).toHaveAttribute('aria-valuemin', '20');
    await expect.element(divider()).toHaveAttribute('aria-valuemax', '70');
    await expect.element(divider()).toHaveAttribute('aria-orientation', 'vertical');
    const controls = divider().element().getAttribute('aria-controls');
    expect(document.getElementById(controls ?? '')?.textContent).toContain('List');
    await page.getByRole('textbox', { name: 'Search' }).click();
    await userEvent.tab();
    await expect.element(divider()).toHaveFocus();
    expect(box('start').width / (box('start').width + box('end').width)).toBeCloseTo(0.3, 2);
    expect(box('start').height).toBe(400);
    await expectAccessible();
  });

  it('moves with the keys, within its limits', async () => {
    const onresized = vi.fn();
    render({ size: 50, min: 20, max: 70, onresized });
    divider().element().focus();
    const press = async (key: string) => {
      await userEvent.keyboard(`{${key}}`);
      return size();
    };
    expect(await press('ArrowRight')).toBe(52);
    expect(await press('ArrowLeft')).toBe(50);
    expect(await press('ArrowDown')).toBe(50); // not this divider's keys
    expect(await press('PageDown')).toBe(60);
    expect(await press('PageUp')).toBe(50);
    expect(await press('End')).toBe(70);
    expect(await press('ArrowRight')).toBe(70);
    expect(await press('Home')).toBe(20);
    expect(await press('End')).toBe(70);
    expect(await press('Enter')).toBe(20); // to the smallest …
    expect(await press('Enter')).toBe(70); // … and back
    expect(onresized).toHaveBeenLastCalledWith(70);
    await expect.element(divider()).toHaveAttribute('aria-valuenow', '70');
  });

  it('is dragged with the mouse; a click moves it on without a drag', async () => {
    const onresized = vi.fn();
    render({ size: 50, max: 80, onresized });
    await commands.drag('[role=separator]', 160, 0);
    expect(size()).toBe(70); // 160 of the 791 px beside the divider
    expect(onresized).toHaveBeenCalledTimes(1); // once, at the end
    await commands.drag('[role=separator]', 400, 0);
    expect(size()).toBe(80);
    await commands.drag('[role=separator]', 0, 0);
    expect(size()).toBe(25);
    await commands.drag('[role=separator]', 0, 0);
    expect(size()).toBe(50);
    expect(onresized).toHaveBeenLastCalledWith(50);
  });

  it('one pane above the other', async () => {
    render({ size: 50, direction: 'column' });
    await expect.element(divider()).toHaveAttribute('aria-orientation', 'horizontal');
    expect(box('start').width).toBe(800);
    expect(box('end').top).toBeGreaterThan(box('start').bottom);
    await commands.drag('[role=separator]', 0, -100);
    expect(size()).toBe(24);
    divider().element().focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(size()).toBe(26);
  });

  it('follows the reading direction', async () => {
    render({ size: 50, dir: 'rtl' });
    expect(box('start').left).toBeGreaterThan(box('end').left);
    await commands.drag('[role=separator]', -160, 0);
    expect(size()).toBe(70);
    divider().element().focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(size()).toBe(68);
  });

  it('stacks the panes in a narrow container, without a divider', async () => {
    render({ width: '400px' });
    await expect.element(divider()).not.toBeInTheDocument();
    expect(box('start').width).toBe(400);
    expect(box('end').top).toBeGreaterThanOrEqual(box('start').bottom);
    const parent = document.querySelector<HTMLElement>('[data-testid=box]');
    if (parent) parent.style.width = '700px';
    await expect.element(divider()).toBeInTheDocument();
    if (parent) parent.style.width = '400px';
    await expect.element(divider()).not.toBeInTheDocument();
  });

  it('never stacks with stackBelow 0', async () => {
    render({ width: '400px', stackBelow: 0 });
    await expect.element(divider()).toBeInTheDocument();
  });

  it('one pane alone takes the whole space; the other keeps its state', async () => {
    const props = $state<ComponentProps<typeof Split>>({});
    render(props);
    await page.getByRole('textbox', { name: 'Search' }).fill('Monet');
    props.only = 'end';
    await expect.element(divider()).not.toBeInTheDocument();
    await expect.element(page.getByRole('textbox', { name: 'Search' })).not.toBeInTheDocument();
    expect(box('end').width).toBe(800);
    expect(box('end').height).toBe(400);
    props.only = undefined;
    await expect.element(page.getByRole('textbox', { name: 'Search' })).toHaveValue('Monet');
    props.only = 'start';
    flushSync();
    expect(box('start').width).toBe(800);
  });
});
