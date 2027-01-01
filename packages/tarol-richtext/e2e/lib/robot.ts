import type { CDPSession, ConsoleMessage, Page } from '@playwright/test';
import type { Action, Cell, Outside, Where } from './actions.ts';
import {
  everything,
  type FormattedText,
  type Part,
  type Point,
  type Rules,
  type Run,
  type TextSelection,
} from './lab.ts';
import { read, write } from './notation.ts';
import { other } from './others.ts';
import { pace, Phone } from './phone.ts';
import { check, demo, json, numbers } from './reference.ts';

export interface State {
  parts: Part[];
  selection: TextSelection | null;
  /** How many pictures are on their way. */
  uploads: number;
}
export interface Loading {
  rules?: Rules;
  kinds?: 'demo' | 'none';
  readOnly?: boolean;
  search?: 'slow' | 'fails';
  /** What the server has, where that isn't the text itself (only the component): what is new in the text can be something to do. */
  stored?: FormattedText;
}
/** What the page shows of one part, read from the promised DOM alone. */
interface Shown {
  id: string;
  tag: string;
  depth: number;
  value: number;
  /** The element of the list around it. */
  list: string;
  style: string | undefined;
  runs: Run[] | null;
}

const slow = Number(process.env['RICHTEXT_CPU'] ?? 1);
export class Robot {
  readonly errors: string[] = [];
  private session: CDPSession | undefined;
  private phone: Phone | undefined;
  private other: Page | undefined;
  private loaded: FormattedText = { v: 1, parts: [] };
  private rules: Rules = everything;

  constructor(
    readonly page: Page,
    readonly testId = 'text',
    private readonly lab: 'lab' | 'lab2' = 'lab',
  ) {
    page.on('pageerror', this.threw);
    page.on('console', this.said);
  }
  private readonly threw = (e: Error) => this.errors.push(`exception: ${e.message}`);
  private readonly said = (m: ConsoleMessage) => {
    if (m.type() === 'error' || m.type() === 'warning') this.errors.push(`console: ${m.text()}`);
  };

  async close(): Promise<void> {
    this.page.off('pageerror', this.threw);
    this.page.off('console', this.said);
    await this.session?.detach().catch(() => undefined);
    await this.other?.close();
  }

  async open(query = '', page = 'lab'): Promise<void> {
    // a slow phone: RICHTEXT_CPU=6 makes the page six times as slow
    if (slow > 1) await (await this.cdp()).send('Emulation.setCPUThrottlingRate', { rate: slow });
    await this.page.goto(`/${page}.html${query}`);
    await this.page.evaluate(() => {
      for (const [name, on] of [
        ['compositionstart', 'yes'],
        ['compositionend', ''],
      ] as const)
        document.addEventListener(name, () => (document.body.dataset['composing'] = on), true);
      return window.lab.ready;
    });
  }

  /** Loads a text in the notation, or as it is stored. */
  async load(text: string | FormattedText, o: Loading = {}): Promise<void> {
    // a keyboard remembers the word it composes: not the one of another text
    this.phone = undefined;
    const scene = typeof text === 'string' ? read(text) : { parts: text.parts, selection: null };
    this.loaded = typeof text === 'string' ? { v: 1, parts: scene.parts } : text;
    this.rules = o.rules ?? everything;
    await this.page.evaluate(
      async ({ lab, text, o, selection }) => {
        window[lab]!.load(text, o);
        // the component loads the engine first
        await window[lab]!.ready;
        delete document.body.dataset['composing'];
        if (selection) window[lab]!.select(selection);
      },
      {
        lab: this.lab,
        text: this.loaded,
        o: { kinds: 'demo' as const, ...o, rules: this.rules },
        selection: scene.selection,
      },
    );
    await this.settled();
  }

  settled(): Promise<void> {
    return this.page.evaluate((lab) => window[lab]!.settled(), this.lab);
  }
  async state(): Promise<State> {
    return this.page.evaluate(async (lab) => {
      const l = window[lab]!;
      await l.settled();
      return { parts: l.parts(), selection: l.selection(), uploads: l.uploads().length };
    }, this.lab);
  }
  async written(): Promise<string> {
    const s = await this.state();
    return write(s.parts, s.selection);
  }
  run(command: string, arg?: unknown): Promise<boolean> {
    return this.page.evaluate(({ lab, command, arg }) => window[lab]!.run(command, arg), {
      lab: this.lab,
      command,
      arg,
    });
  }
  can(command: string, arg?: unknown): Promise<boolean> {
    return this.page.evaluate(({ lab, command, arg }) => window[lab]!.can(command, arg), {
      lab: this.lab,
      command,
      arg,
    });
  }
  on(command: string, arg?: unknown): Promise<boolean | 'mixed'> {
    return this.page.evaluate(({ lab, command, arg }) => window[lab]!.on(command, arg), {
      lab: this.lab,
      command,
      arg,
    });
  }

  private async focus(testId: string): Promise<void> {
    await this.page.evaluate((id) => {
      const e = document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
      (e.matches('input,button,[contenteditable]')
        ? e
        : (e.querySelector<HTMLElement>('[contenteditable]') ?? e)
      ).focus();
    }, testId);
  }
  /** Whether the focus is somewhere else. */
  away(): Promise<boolean> {
    return this.page.evaluate((id) => !document.activeElement?.closest(`[data-testid="${id}"]`), this.testId);
  }

  async cdp(): Promise<CDPSession> {
    return (this.session ??= await this.page.context().newCDPSession(this.page));
  }

  /** Where some words are on the screen. */
  async place(where: Where): Promise<{ x: number; y: number }> {
    return this.page.evaluate(
      ({ id, where }) => {
        const root = document.querySelector(`[data-testid="${id}"]`)!;
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const nodes: { n: Text; from: number }[] = [];
        let all = '';
        while (walk.nextNode()) {
          nodes.push({ n: walk.currentNode as Text, from: all.length });
          all += (walk.currentNode as Text).data;
        }
        let at = -1;
        for (let i = 0; i <= (where.of ?? 0); i++) at = all.indexOf(where.words, at + 1);
        if (at < 0) throw new Error(`"${where.words}" isn't on the screen`);
        const point = (i: number, end: boolean) => {
          const x = nodes.findLast((y) => (end ? y.from < i : y.from <= i))!;
          return [x.n, i - x.from] as const;
        };
        const r = document.createRange();
        r.setStart(...point(at, false));
        r.setEnd(...point(at + where.words.length, true));
        const element = nodes.findLast((y) => y.from <= at)!.n.parentElement!;
        element.scrollIntoView({ block: 'nearest' });
        const boxes = Array.from(r.getClientRects()).filter((b) => b.width);
        const first = boxes[0]!;
        const last = boxes.at(-1)!;
        if (where.side === 'start') return { x: first.left + 0.5, y: first.top + first.height / 2 };
        if (where.side === 'end') return { x: last.right - 0.5, y: last.top + last.height / 2 };
        return { x: first.left + first.width / 2, y: first.top + first.height / 2 };
      },
      { id: this.testId, where },
    );
  }

  /** Puts something on the clipboard the way another program does: what it wrote, untouched. */
  async clipboard(data: Record<string, string>): Promise<void> {
    if (!this.other) {
      this.other = await this.page.context().newPage();
      await this.other.setContent('<p id="c">copied</p>');
    }
    await this.other.evaluate((d) => {
      document.getSelection()!.selectAllChildren(document.getElementById('c')!);
      document.addEventListener(
        'copy',
        (e) => {
          for (const [k, v] of Object.entries(d)) e.clipboardData!.setData(k, v);
          e.preventDefault();
        },
        { once: true },
      );
    }, data);
    await this.other.keyboard.press('Control+C');
    await this.page.bringToFront();
  }

  async do(a: Action): Promise<void> {
    const { page } = this;
    if (pace) await page.waitForTimeout(pace);
    if ('key' in a) for (let i = 0; i < (a.times ?? 1); i++) await page.keyboard.press(a.key, { delay: pace });
    else if ('type' in a) {
      // letters of a real keyboard: the phone's one finishes its word before them
      await this.phone?.press('gboard', ['done']);
      for (const { segment: c } of new Intl.Segmenter('en').segment(a.type))
        if (c === '\n') await page.keyboard.press('Enter', { delay: pace });
        else if (/^.$/u.test(c)) await page.keyboard.type(c);
        // a flag or a family comes whole; its halves one by one would join a flag beside them, in any field of Chromium
        else await page.keyboard.insertText(c);
    } else if ('run' in a) {
      // a button is pressed later than the key before it: the browser has told where the selection is
      await page.evaluate(() => new Promise((done) => setTimeout(done)));
      await this.run(a.run, a.arg);
    } else if ('select' in a)
      await page.evaluate(
        ({ lab, s }) => {
          window[lab]!.select(s);
        },
        { lab: this.lab, s: a.select },
      );
    else if ('rules' in a) {
      this.rules = a.rules;
      await page.evaluate(
        ({ lab, r }) => {
          window[lab]!.rules(r);
        },
        { lab: this.lab, r: a.rules },
      );
    } else if ('click' in a) {
      const p = await this.place(a.click);
      for (const m of a.mods ?? []) await page.keyboard.down(m);
      await page.mouse.click(p.x, p.y, { clickCount: a.count ?? 1 });
      for (const m of a.mods ?? []) await page.keyboard.up(m);
    } else if ('drag' in a) {
      const from = await this.place(a.drag);
      const to = await this.place(a.to);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2);
      await page.mouse.move(to.x, to.y, { steps: 4 });
      await page.mouse.up();
    } else if ('tap' in a) {
      const p = await this.place(a.tap);
      await page.touchscreen.tap(p.x, p.y);
    } else if ('hold' in a) {
      const p = await this.place(a.hold);
      const cdp = await this.cdp();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
      await page.waitForTimeout(900);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else if ('selectByHandles' in a) await this.handles(a.selectByHandles, a.to);
    else if ('compose' in a) {
      const cdp = await this.cdp();
      for (const text of a.compose)
        await cdp.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
      if (a.commit) await cdp.send('Input.insertText', { text: a.commit });
      else await cdp.send('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 });
    } else if ('phone' in a) {
      this.phone ??= new Phone(page, await this.cdp(), this.testId);
      await this.phone.press(a.phone, a.keys);
    } else if ('paste' in a) {
      await this.clipboard(a.paste);
      await page.keyboard.press(a.plain ? 'Control+Shift+V' : 'Control+V');
    } else if ('takes' in a)
      await page.evaluate(
        ({ lab, a }) => {
          window[lab]!.upload(a.takes, a.fails);
        },
        { lab: this.lab, a },
      );
    else if ('send' in a)
      await page.evaluate(
        async ({ lab, a }) => {
          const l = window[lab]!;
          const files = await Promise.all(
            a.send.map((f) => l.picture(f.width ?? 40, f.height ?? 30, f.type, f.name ?? 'one.png')),
          );
          await l.settled();
          l.send(files, a.replace ? { replace: a.replace } : a.at ? { at: a.at } : undefined);
        },
        { lab: this.lab, a },
      );
    else if ('retry' in a || 'cancel' in a)
      await page.evaluate(
        ({ lab, again, n }) => {
          const id = window[lab]!.uploads()[n]?.id;
          if (!id) throw new Error(`the ${n}. picture on its way isn't on the screen`);
          if (again) window[lab]!.retry(id);
          else window[lab]!.cancel(id);
        },
        { lab: this.lab, again: 'retry' in a, n: 'retry' in a ? a.retry : a.cancel },
      );
    else if ('arrive' in a) await this.arrived();
    else if ('outside' in a)
      await page.evaluate(
        async ({ lab, what }) => {
          const l = window[lab]!;
          const files = await Promise.all(
            (what.files ?? []).map((f) => l.picture(f.width ?? 40, f.height ?? 30, f.type, f.name)),
          );
          await l.settled();
          l.paste({ ...what, files });
        },
        { lab: this.lab, what: a.outside },
      );
    else if ('drop' in a) await this.drop(a.drop, a.at, { over: a.over ?? false, copy: a.copy ?? false });
    else if ('carry' in a) {
      const from =
        'part' in a.carry ? await this.middle(`[data-part="${a.carry.part}"] img`) : await this.place(a.carry);
      const to = await this.place(a.to);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x + 8, from.y + 3, { steps: 3 });
      if (a.copy) await page.keyboard.down('Control');
      await page.mouse.move(to.x, to.y, { steps: 5 });
      await page.mouse.up();
      if (a.copy) await page.keyboard.up('Control');
    } else if ('cells' in a) {
      const from = await this.cell(a.cells);
      const to = await this.cell(a.to);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 3 });
      await page.mouse.move(to.x, to.y, { steps: 3 });
      await page.mouse.up();
    } else if ('cell' in a) {
      const at = await this.cell(a.cell);
      for (const m of a.mods ?? []) await page.keyboard.down(m);
      await page.mouse.click(at.x, at.y);
      for (const m of a.mods ?? []) await page.keyboard.up(m);
    } else if ('readOnly' in a)
      await page.evaluate(
        ({ lab, yes }) => {
          window[lab]!.readOnly(yes);
        },
        { lab: this.lab, yes: a.readOnly },
      );
    else if ('saved' in a)
      await page.evaluate((lab) => {
        window[lab]!.saved();
      }, this.lab);
    else if ('other' in a) await other(page, this.testId, a.other, a.words, a.by);
    else if ('focus' in a) await this.focus(a.focus === 'text' ? this.testId : a.focus);
    else await page.waitForTimeout(a.wait);
  }

  private async middle(selector: string): Promise<{ x: number; y: number }> {
    const e = this.page.locator(`[data-testid="${this.testId}"] ${selector}`).first();
    if (!(await e.count())) throw new Error(`${selector} isn't on the screen`);
    await e.scrollIntoViewIfNeeded();
    const box = (await e.boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }
  /** The middle of a cell of the first table. */
  async cell([row, column]: Cell): Promise<{ x: number; y: number }> {
    const { parts } = await this.state();
    const table = parts.find((p) => p.rows)!;
    return this.middle(`[data-cell="${table.rows![row - 1]!.id}/${table.columns![column - 1]!.id}"]`);
  }
  /** The pictures on their way, as a case says them. */
  async left(): Promise<string[]> {
    const all = await this.page.evaluate((lab) => window[lab]!.uploads(), this.lab);
    return all.map((u) => [u.name, u.state, u.code].filter(Boolean).join(' '));
  }
  /** Until every picture is stored, or failed. */
  async arrived(): Promise<void> {
    await this.page.waitForFunction((lab) => window[lab]!.uploads().every((u) => u.state === 'failed'), this.lab, {
      polling: 20,
      timeout: 10_000,
    });
    await this.settled();
  }
  async drop(what: Outside, at: Point, o: { over?: boolean; copy?: boolean } = {}): Promise<void> {
    await this.page.evaluate(
      async ({ lab, what, at, o }) => {
        const l = window[lab]!;
        const files = await Promise.all(
          (what.files ?? []).map((f) => l.picture(f.width ?? 40, f.height ?? 30, f.type, f.name)),
        );
        l.drop({ ...what, files }, at, o);
      },
      { lab: this.lab, what, at, o },
    );
  }

  /** The handles of a phone's selection only tell the page where the selection is now. */
  private async handles(from: Where, to: Where): Promise<void> {
    const a = await this.place(from);
    const b = await this.place(to);
    await this.page.evaluate(
      ([a, b]) => {
        const at = (p: { x: number; y: number }) => document.caretPositionFromPoint(p.x, p.y)!;
        const x = at(a!);
        const y = at(b!);
        document.getSelection()!.setBaseAndExtent(x.offsetNode, x.offset, y.offsetNode, y.offset);
      },
      [a, b],
    );
  }

  /** What must hold after every action, whatever it was. */
  async wrong(): Promise<string[]> {
    const bad = [...this.errors];
    const look = () =>
      this.page.evaluate(async (lab) => {
        await window[lab]!.settled();
        const l = window[lab]!;
        return { parts: l.parts(), stored: l.stored(), selection: l.selection(), problems: l.problems() };
      }, this.lab);
    let now = await look();
    let differs: string[];
    // a picture may arrive between the two looks: then both are taken again
    for (;;) {
      differs = await this.differs(now.parts, now.selection);
      const was = JSON.stringify(now);
      now = await look();
      if (JSON.stringify(now) === was) break;
    }
    bad.push(...now.problems.map((p) => `problem: ${p}`));
    if (json(now.stored) !== JSON.stringify(now.stored))
      bad.push(`stored() isn't in normal form: ${JSON.stringify(now.stored)}`);
    if (json({ ...now.stored, parts: now.parts }) !== JSON.stringify(now.stored))
      bad.push(`stored() isn't parts(): ${JSON.stringify(now.stored)}`);
    for (const e of check(this.rules, now.stored, this.loaded, undefined, demo))
      bad.push(`check: ${JSON.stringify(e)}`);
    if (now.selection) bad.push(...outside(now.parts, now.selection));
    bad.push(...differs);
    return bad;
  }

  /** What the page shows against what the text is. */
  private async differs(parts: readonly Part[], selection: TextSelection | null): Promise<string[]> {
    const { shown, dom, tables, stray, composed, selected, onTheWay } = await this.page.evaluate(
      ({ id, lab }) => {
        type Point = { part: string; at: number; row?: string; column?: string; line?: number } | null;
        const root = document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
        const text = root.matches('[contenteditable]')
          ? root
          : (root.querySelector<HTMLElement>('[contenteditable]') ?? root);
        const thing = (e: Element) => e.matches('[data-target],[data-inline]');
        /** the runs of a line; what isn't text and is no thing of ours in it is something beside the text */
        const runs = (line: Element) => {
          const out: Record<string, unknown>[] = [];
          const walk = (n: Node, look: Record<string, unknown>) => {
            if (n instanceof Text) {
              const t = n.data.replaceAll('\ufeff', '');
              if (!t) return;
              const last = out.at(-1);
              if (
                last &&
                'text' in last &&
                JSON.stringify({ ...last, text: '' }) === JSON.stringify({ text: '', ...look })
              )
                last['text'] = `${String(last['text'])}${t}`;
              else out.push({ text: t, ...look });
              return;
            }
            if (!(n instanceof HTMLElement)) return;
            if (thing(n)) {
              const { link: _, ...own } = look;
              const target = n.getAttribute('data-target');
              out.push(
                target
                  ? { target: target.slice(0, target.indexOf(':')), id: target.slice(target.indexOf(':') + 1), ...own }
                  : { inline: n.getAttribute('data-inline'), ...own },
              );
              return;
            }
            if (n.getAttribute('contenteditable') === 'false' || n.tagName === 'BR') return;
            const more = { ...look };
            if (n.tagName === 'STRONG') more['bold'] = true;
            if (n.tagName === 'EM') more['italic'] = true;
            // a line of a cell can have the style of a paragraph, which isn't one of its letters
            if (n.hasAttribute('data-style') && n.tagName !== 'P') more['style'] = n.getAttribute('data-style');
            if (n.matches('a[href]')) more['link'] = n.getAttribute('href');
            for (const c of n.childNodes) walk(c, more);
          };
          for (const c of line.childNodes) walk(c, {});
          return out;
        };
        const length = (n: Node): number => {
          if (n instanceof Text) return n.data.replaceAll('\ufeff', '').length;
          if (n instanceof HTMLElement && thing(n)) return 1;
          if (n instanceof HTMLElement && n.getAttribute('contenteditable') === 'false') return 0;
          return Array.from(n.childNodes).reduce((s, c) => s + length(c), 0);
        };
        const place = (n: Node | null, offset: number): Point => {
          const line = (n instanceof Element ? n : n?.parentElement)?.closest('[data-part]');
          if (!n || !line || !text.contains(line)) return null;
          const r = document.createRange();
          const cell = (n instanceof Element ? n : n.parentElement)?.closest('[data-cell]');
          r.setStart(cell ?? line, 0);
          r.setEnd(n, offset);
          const part = line.getAttribute('data-part')!;
          // in a cell: how many letters of it stand before
          const at = length(r.cloneContents());
          if (!cell) return { part, at };
          const [row = '', column = ''] = cell.getAttribute('data-cell')!.split('/');
          return { part, row, column, at };
        };
        const all = Array.from(text.querySelectorAll('[data-part]'));
        const s = document.getSelection()!;
        return {
          // the line that is composed now
          composed: document.body.dataset['composing']
            ? s.focusNode?.parentElement?.closest('[data-part]')?.getAttribute('data-part')
            : undefined,
          shown: all.map((e) => {
            const lists = [];
            for (let p = e.parentElement; p && p !== text; p = p.parentElement) if (p.matches('ol,ul')) lists.push(p);
            const item = e.closest('li');
            return {
              id: e.getAttribute('data-part')!,
              tag: e.tagName,
              depth: lists.length,
              value: item?.querySelector('[data-part]') === e && lists[0]?.tagName === 'OL' ? item.value : 0,
              list: lists[0]?.tagName ?? '',
              style: e.getAttribute('data-style') ?? undefined,
              // an application's own line is its one paragraph
              runs: /^(P|H[1-6])$/.test(e.tagName)
                ? runs(e)
                : e.matches('[data-kind]:not([contenteditable=false])') && e.querySelector(':scope > p')
                  ? runs(e.querySelector(':scope > p')!)
                  : null,
            };
          }),
          selected: Array.from(text.querySelectorAll('[data-selected]'), (e) =>
            e.hasAttribute('data-cell')
              ? e.getAttribute('data-cell')!
              : (e.getAttribute('data-part') ?? `a name in ${e.closest('[data-part]')!.getAttribute('data-part')!}`),
          ),
          onTheWay: {
            drawn: Array.from(text.querySelectorAll('[data-upload]'), (e) => e.getAttribute('data-upload')!),
            known: window[lab]!.uploads().map((u) => u.id),
          },
          dom: {
            anchor: place(s.anchorNode, s.anchorOffset),
            head: place(s.focusNode, s.focusOffset),
            inside: !!s.focusNode && text.contains(s.focusNode),
            focus: document.activeElement === text,
          },
          tables: Object.fromEntries(
            all
              .filter((e) => e.querySelector('[data-cell]'))
              .map((e) => [
                e.getAttribute('data-part')!,
                Array.from(e.querySelectorAll('[data-cell]'), (c) => ({
                  id: c.getAttribute('data-cell')!,
                  runs: runs(c),
                })),
              ]),
          ),
          // what an application's own kind draws is its own; the line that is composed is put right when the word is done
          stray: Array.from(text.querySelectorAll('font,grammar-popup')).filter(
            (e) =>
              !e.closest('[contenteditable=false]') &&
              !(document.body.dataset['composing'] && e.closest('[data-part]')?.contains(s.focusNode)),
          ).length,
        };
      },
      { id: this.testId, lab: this.lab },
    );
    const bad: string[] = [];
    if (stray) bad.push('page: elements of another program are left in the text');
    const lines = shown as Shown[];
    // one line for an empty text may have no part yet
    if (lines.map((l) => l.id).join() !== parts.map((p) => p.id).join())
      bad.push(`page: the parts are ${lines.map((l) => l.id).join()} and should be ${parts.map((p) => p.id).join()}`);
    const n = numbers(parts);
    parts.forEach((p, i) => {
      const l = lines.find((x) => x.id === p.id);
      if (!l) return;
      const level = p.kind === 'heading' ? 0 : (p.level ?? 0);
      if (l.depth !== level) bad.push(`page: ${p.id} stands ${l.depth} lists deep, not ${level}`);
      const tag = { heading: `H${(p.level ?? 1) + 1}`, paragraph: 'P', bullet: 'P', number: 'P' }[p.kind];
      if (tag && l.tag !== tag) bad.push(`page: ${p.id}, ${p.kind} ${p.level ?? ''}, is a ${l.tag}`);
      const list = { number: 'OL', bullet: 'UL' }[p.kind];
      if (list && l.list !== list) bad.push(`page: ${p.id}, ${p.kind}, stands in a ${l.list}`);
      if (l.style !== p.style) bad.push(`page: ${p.id} has the style ${l.style}, not ${p.style}`);
      if (p.kind === 'number' && l.value !== n[i]) bad.push(`page: ${p.id} has the number ${l.value}, not ${n[i]}`);
      const plain = (rs: readonly Run[]) =>
        JSON.stringify(
          rs.map((r) =>
            Object.entries(r)
              .filter(([k]) => !['data', 'alt'].includes(k))
              .sort(([a], [b]) => (a < b ? -1 : 1)),
          ),
        );
      // while somebody composes, nothing but the letters has to be right in that line (contract 5.7): it is drawn when the word is done
      const letters = (runs: readonly Run[]) => runs.map((r) => r.text ?? '\ufffc').join('');
      if (p.rows) {
        const say = p.id === composed ? letters : plain;
        const want = p.rows.flatMap((r) =>
          r.cells.map((c, x) => [`${r.id}/${p.columns![x]!.id}`, say(together(c.lines.flatMap((q) => q.runs)))]),
        );
        const there = tables[p.id]!.map((c) => [c.id, say(c.runs)]);
        if (JSON.stringify(there) !== JSON.stringify(want))
          bad.push(`page: the table ${p.id} shows ${JSON.stringify(there)}, not ${JSON.stringify(want)}`);
      } else if (p.runs && l.runs) {
        if (p.id === composed ? letters(p.runs) !== letters(l.runs) : plain(p.runs) !== plain(l.runs))
          bad.push(`page: ${p.id} shows ${JSON.stringify(l.runs)}, not ${JSON.stringify(p.runs)}`);
      }
    });
    const marked = !selection
      ? []
      : selection.kind === 'cells'
        ? cellsOf(parts, selection)
        : selection.kind === 'part'
          ? [selection.part]
          : wholeIn(parts, selection);
    if (dom.focus && marked.join() !== selected.join())
      bad.push(`page: selected are ${selected.join()} and should be ${marked.join()}`);
    if (onTheWay.drawn.toSorted().join() !== onTheWay.known.toSorted().join())
      bad.push(`page: on their way are ${onTheWay.drawn.join()} and should be ${onTheWay.known.join()}`);
    if (selection?.kind === 'text' && dom.inside && dom.focus)
      for (const end of ['anchor', 'head'] as const) {
        const { part, row, column, line = 0 } = selection[end];
        let { at } = selection[end];
        const p = parts.find((p) => p.id === part);
        if (row !== undefined) {
          const x = p?.columns?.findIndex((c) => c.id === column) ?? -1;
          const lines = p?.rows?.find((r) => r.id === row)?.cells[x]?.lines ?? [];
          at += lines.slice(0, line).reduce((n, l) => n + lengthOf(l.runs), 0);
          const now = dom[end];
          if (now?.part !== part || now.row !== row || now.column !== column || now.at !== at)
            bad.push(`page: the ${end} is at ${JSON.stringify(now)}, not ${JSON.stringify({ part, row, column, at })}`);
          continue;
        }
        // beside a picture or a table there is no line of the text: the page has a place of its own for the caret
        if (!p?.runs) continue;
        if (dom[end]?.part !== part || dom[end].at !== at)
          bad.push(`page: the ${end} is at ${JSON.stringify(dom[end])}, not ${JSON.stringify({ part, at })}`);
      }
    return bad;
  }

  /** Back to the start and on to the end again. */
  async thereAndBack(): Promise<string[]> {
    const { start, end, back, again, steps } = await this.page.evaluate(
      async ({ lab, start }) => {
        const l = window[lab]!;
        await l.settled();
        const end = JSON.stringify(l.parts());
        let steps = 0;
        while (steps < 500 && l.run('undo')) steps++;
        await l.settled();
        const back = JSON.stringify(l.parts());
        for (let i = 0; i < steps; i++) l.run('redo');
        await l.settled();
        return { start: JSON.stringify(start), end, back, again: JSON.stringify(l.parts()), steps };
      },
      { lab: this.lab, start: this.loaded.parts },
    );
    const bad = [];
    const same = (a: string, b: string) =>
      json({ v: 1, parts: JSON.parse(a) as Part[] }) === json({ v: 1, parts: JSON.parse(b) as Part[] });
    // The history keeps the last 200 changes: from further on there is no way back to the start. Some undone at the end make it fewer; only a
    // long run of the monkey comes there.
    if (steps < 150 && !same(back, start))
      bad.push(`undo (${steps} times) ends at ${back}\n   and not at the start ${start}`);
    if (!same(again, end)) bad.push(`redo (${steps} times) ends at ${again}\n   and not at ${end}`);
    return bad;
  }
}

/** Neighbours that differ only in their words as one, as the page shows them where one line of a cell ends and the next begins. */
function together(runs: readonly Run[]): Run[] {
  const out: Run[] = [];
  const look = ({ text: _, ...rest }: Run) => JSON.stringify(Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1)));
  for (const r of runs) {
    const last = out.at(-1);
    if (last?.text !== undefined && r.text !== undefined && look(last) === look(r)) last.text += r.text;
    else out.push({ ...r });
  }
  return out.filter((r) => r.text !== '');
}
/** The cells between the two corners, as the page names them. */
export function cellsOf(parts: readonly Part[], s: TextSelection & { kind: 'cells' }): string[] {
  const { rows = [], columns = [] } = parts.find((p) => p.id === s.part) ?? {};
  const between = (all: readonly { id: string }[], a: string, b: string) => {
    const [x, y] = [all.findIndex((i) => i.id === a), all.findIndex((i) => i.id === b)];
    return all.slice(Math.min(x, y), Math.max(x, y) + 1);
  };
  return between(rows, s.anchor.row, s.head.row).flatMap((r) =>
    between(columns, s.anchor.column, s.head.column).map((c) => `${r.id}/${c.id}`),
  );
}
/** What a selected text goes over that isn't a letter, in the order of the page: pictures and tables, names, own inlines. */
function wholeIn(parts: readonly Part[], s: TextSelection & { kind: 'text' }): string[] {
  type Place = readonly number[];
  const before = (a: Place, b: Place) => {
    const i = a.findIndex((x, n) => x !== b[n]);
    return i >= 0 && a[i]! < b[i]!;
  };
  const place = ({ part, row, column, line = 0, at }: Point): Place => {
    const i = parts.findIndex((p) => p.id === part);
    // that an end stands in no part at all is another mistake, said elsewhere
    const { runs, rows = [], columns = [] } = parts[i] ?? {};
    if (row === undefined) return runs ? [i, 1, 0, 0, 0, at] : [i, at ? 2 : 0, 0, 0, 0, 0];
    const [y, x] = [rows.findIndex((r) => r.id === row), columns.findIndex((c) => c.id === column)];
    return [i, 1, y, x, line, at];
  };
  const [a, b] = [place(s.anchor), place(s.head)];
  const [from, to] = before(b, a) ? [b, a] : [a, b];
  const over = (x: Place, y: Place) => !before(x, from) && !before(to, y);
  const names = (id: string, runs: readonly Run[], where: Place) => {
    let at = 0;
    return runs.flatMap((r) => {
      const begin = at;
      at += r.text?.length ?? 1;
      return r.text === undefined && over([...where, begin], [...where, at]) ? [`a name in ${id}`] : [];
    });
  };
  return parts.flatMap((p, i) => [
    ...(!p.runs && over([i, 0, 0, 0, 0, 0], [i, 2, 0, 0, 0, 0]) ? [p.id] : []),
    ...names(p.id, p.runs ?? [], [i, 1, 0, 0, 0]),
    ...(p.rows ?? []).flatMap((r, y) =>
      r.cells.flatMap((c, x) => c.lines.flatMap((l, n) => names(p.id, l.runs, [i, 1, y, x, n]))),
    ),
  ]);
}
const lengthOf = (runs: readonly Run[] | undefined) => (runs ?? []).reduce((n, r) => n + (r.text?.length ?? 1), 0);
function outside(parts: readonly Part[], s: TextSelection): string[] {
  if (s.kind === 'cells') {
    const table = parts.find((p) => p.id === s.part);
    return [s.anchor, s.head].flatMap((c) =>
      table?.rows?.some((r) => r.id === c.row) && table.columns!.some((x) => x.id === c.column)
        ? []
        : [`the selected cell ${JSON.stringify(c)} isn't there`],
    );
  }
  if (s.kind !== 'text') return parts.some((p) => p.id === s.part) ? [] : [`the selected part ${s.part} isn't there`];
  return [s.anchor, s.head].flatMap((q) => {
    const p = parts.find((x) => x.id === q.part);
    if (!p) return [`the selection is in ${q.part}, which isn't there`];
    const x = p.columns?.findIndex((c) => c.id === q.column) ?? -1;
    const line = q.row === undefined ? p : p.rows?.find((r) => r.id === q.row)?.cells[x]?.lines[q.line ?? 0];
    if (!line) return [`the selection is in a cell that isn't there: ${JSON.stringify(q)}`];
    const most = q.row === undefined && !p.runs ? 1 : lengthOf(line.runs);
    if (q.at < 0 || q.at > most) return [`the selection is at ${q.at} of ${most} in ${q.part}`];
    const text = (line.runs ?? []).map((r) => r.text ?? '\ufffc').join('');
    if (/[\ud800-\udbff]/.test(text[q.at - 1] ?? '') && /[\udc00-\udfff]/.test(text[q.at] ?? ''))
      return [`the selection is inside a character, at ${q.at} in ${q.part}`];
    return [];
  });
}
