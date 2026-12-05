import { flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { expectAccessible } from './axe.js';
import SystemGraph from './fixtures/SystemGraph.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});
function render<P extends Record<string, unknown>>(component: Component<P>, props: NoInfer<P>): void {
  app = mount(component, { target: document.body, props });
  flushSync();
}

// the catalogue's example, sorted by name: Reporting and Webshop need ERP, both need the Hub
const nodes = [
  { id: 'erp', name: 'ERP' },
  { id: 'hub', name: 'Hub' },
  { id: 'dwh', name: 'Reporting', retired: true },
  { id: 'shop', name: 'Webshop' },
];
const edges = [
  { source: 'erp', target: 'hub', links: ['api > bus'] },
  { source: 'dwh', target: 'erp', links: ['etl > db'] },
  { source: 'shop', target: 'erp', links: ['web > api', 'web > auth', 'web > stock'] },
  { source: 'shop', target: 'hub', links: ['web > bus'] },
  { source: 'shop', target: 'nowhere', links: ['web > ?'] },
];
const focused = () => {
  const a = document.activeElement;
  return a?.getAttribute('href') ?? a?.textContent.trim();
};

describe('Graph', () => {
  it('draws every node as a named link and every edge as an arrow', async () => {
    render(SystemGraph, { nodes, edges });
    await expect.element(page.getByRole('figure', { name: 'System map' })).toBeInTheDocument();
    for (const n of nodes)
      await expect
        .element(page.getByRole('link', { name: new RegExp(`^${n.name}`) }))
        .toHaveAttribute('href', `#/systems/${n.id}`);
    // the snippet is the content and so the name
    await expect.element(page.getByRole('link', { name: 'Reporting (retired)' })).toBeInTheDocument();
    const paths = [...document.querySelectorAll<SVGPathElement>('path.t-graph-edge')];
    // the edge to an unknown key is not drawn
    expect(paths.map((p) => p.dataset['edge'])).toEqual(['erp>hub', 'dwh>erp', 'shop>erp', 'shop>hub']);
    expect(paths.map((p) => p.getAttribute('stroke-width'))).toEqual(['1.5', '1.5', '2.5', '1.5']);
    expect(paths[2]!.querySelector('title')?.textContent).toBe('Webshop → ERP: web > api, web > auth, web > stock');
    expect(paths.every((p) => p.getAttribute('marker-end')?.startsWith('url(#'))).toBe(true);
    // a dimmed box: dashed
    const reporting = page.getByRole('link', { name: 'Reporting (retired)' }).element();
    expect(getComputedStyle(reporting).borderStyle).toBe('dashed');
    expect(getComputedStyle(page.getByRole('link', { name: 'ERP' }).element()).borderStyle).toBe('solid');
    // the boxes sit where the layout put them: Reporting and Webshop left of ERP, ERP left of Hub
    const x = (name: string) =>
      page
        .getByRole('link', { name: new RegExp(`^${name}`) })
        .element()
        .getBoundingClientRect().x;
    expect(x('Reporting')).toBe(x('Webshop'));
    expect(x('ERP')).toBeGreaterThan(x('Webshop'));
    expect(x('Hub')).toBeGreaterThan(x('ERP'));
    await expectAccessible();
  });

  it('repeats the arrows as a list, with their labels', async () => {
    render(SystemGraph, { nodes, edges });
    const summary = page.getByText('The arrows as a list');
    await userEvent.click(summary);
    const items = [...document.querySelectorAll('.t-graph-list li')].map((li) => li.textContent);
    expect(items).toEqual([
      'ERP → Hub: api > bus',
      'Reporting → ERP: etl > db',
      'Webshop → ERP: web > api, web > auth, web > stock',
      'Webshop → Hub: web > bus',
    ]);
    await expectAccessible();
  });

  it('puts the boxes in the tab order by layer, then row', async () => {
    render(SystemGraph, { nodes, edges });
    await userEvent.tab(); // Zoom out
    await userEvent.tab(); // Zoom in
    await userEvent.tab(); // Fit
    expect(focused()).toBe('Fit');
    const order: (string | undefined)[] = [];
    for (let i = 0; i < 4; i++) {
      await userEvent.tab();
      order.push(focused());
    }
    expect(order).toEqual(['#/systems/dwh', '#/systems/shop', '#/systems/erp', '#/systems/hub']);
    await userEvent.tab();
    expect(focused()).toBe('The arrows as a list');
  });

  it('marks the arrows of the focused box', () => {
    render(SystemGraph, { nodes, edges });
    const active = () =>
      [...document.querySelectorAll<SVGPathElement>('.t-graph-edge-active')].map((p) => p.dataset['edge']);
    expect(active()).toEqual([]);
    page.getByRole('link', { name: 'ERP' }).element().focus();
    flushSync();
    expect(active()).toEqual(['erp>hub', 'dwh>erp', 'shop>erp']);
    page.getByRole('link', { name: 'ERP' }).element().blur();
    flushSync();
    expect(active()).toEqual([]);
  });

  it('makes a box a button with onselect', async () => {
    const onselect = vi.fn();
    render(SystemGraph, { nodes, edges, links: false, onselect });
    expect(page.getByRole('link').query()).toBeNull();
    await userEvent.click(page.getByRole('button', { name: 'Hub' }));
    expect(onselect).toHaveBeenCalledWith(nodes[1]);
    await expectAccessible();
  });

  it('zooms in, out and to fit, and the canvas grows with it', async () => {
    render(SystemGraph, { nodes, edges });
    const canvas = document.querySelector<HTMLElement>('.t-graph-canvas')!;
    const width = parseFloat(canvas.style.width);
    expect(width).toBe(24 * 2 + 3 * 210 + 2 * 110);
    await userEvent.click(page.getByRole('button', { name: 'Zoom in' }));
    expect(parseFloat(canvas.style.width)).toBe(width * 1.25);
    await expect.element(page.getByText('125 %')).toBeInTheDocument();
    await userEvent.click(page.getByRole('button', { name: 'Zoom out' }));
    await userEvent.click(page.getByRole('button', { name: 'Zoom out' }));
    await expect.element(page.getByText('80 %')).toBeInTheDocument();
    // fit: the picture as wide as the view (never above 100 %)
    const viewport = document.querySelector<HTMLElement>('.t-graph-viewport')!;
    viewport.style.width = '450px';
    await userEvent.click(page.getByRole('button', { name: 'Fit' }));
    expect(parseFloat(canvas.style.width)).toBeLessThanOrEqual(viewport.clientWidth);
    expect(parseFloat(canvas.style.width)).toBeGreaterThan(viewport.clientWidth - 10);
  });

  it('pans when the background is dragged with a mouse', () => {
    render(SystemGraph, { nodes, edges });
    const viewport = document.querySelector<HTMLElement>('.t-graph-viewport')!;
    viewport.style.width = '300px';
    const at = (type: string, x: number) =>
      viewport.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerType: 'mouse',
          button: 0,
          clientX: x,
          clientY: 10,
          pointerId: 1,
        }),
      );
    at('pointerdown', 200);
    at('pointermove', 50);
    at('pointerup', 50);
    expect(viewport.scrollLeft).toBe(150);
  });
});
