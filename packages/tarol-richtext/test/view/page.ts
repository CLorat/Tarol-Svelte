import { demo } from '../../lab/demo.js';
import {
  createEditor,
  type Editor,
  type EditorOptions,
  type FormattedText,
  type TextRules,
} from '../../src/lib/editor.js';
import type { Line } from '../../src/lib/form/types.js';
import { samePoint, type Place } from '../../src/lib/model/point.js';
import { lengthOfRuns, textOfRuns } from '../../src/lib/model/runs.js';
import type { Session } from '../../src/lib/model/session.js';
import { View } from '../../src/lib/view/view.js';
import { names } from '../play.js';

export const all: TextRules = {
  headings: [1, 2, 3],
  lists: true,
  tables: true,
  images: true,
  bold: true,
  italic: true,
  webLinks: true,
  targets: ['asset', 'role'],
  paragraphStyles: ['note', 'warning'],
  textStyles: ['term'],
  blocks: ['demo.check', 'demo.assets'],
  inlines: ['demo.formula'],
};

export interface Shown {
  readonly editor: Editor;
  readonly root: HTMLElement;
  readonly errors: unknown[];
  readonly part: (id: string) => HTMLElement;
  readonly end: () => void;
}

/** An editor in the page. */
export function show(text: FormattedText, o: Partial<EditorOptions> = {}): Shown {
  const host = document.createElement('div');
  document.body.append(host);
  const errors: unknown[] = [];
  const usual: EditorOptions = {
    text,
    rules: all,
    label: 'Text',
    names,
    extensions: [demo],
    onError: (e) => errors.push(e),
  };
  // not spread: a getter stays one
  const editor = createEditor(Object.defineProperties<EditorOptions>(usual, Object.getOwnPropertyDescriptors(o)));
  editor.mount(host);
  const root = host.firstElementChild as HTMLElement;
  return {
    editor,
    root,
    errors,
    part: (id) => root.querySelector<HTMLElement>(`[data-part="${id}"]`)!,
    end() {
      editor.destroy();
      host.remove();
    },
  };
}

/** The page of a text, without what depends on who draws: the state of a box is no attribute. */
export function pageOf(root: Element): string {
  const copy = root.cloneNode(true) as Element;
  for (const e of copy.querySelectorAll('[data-ghost]')) e.remove();
  for (const e of copy.querySelectorAll('[data-selected]')) e.removeAttribute('data-selected');
  return copy.innerHTML;
}

/** The page as it is drawn when nothing is there yet. */
export function drawnAnew(session: Session, draws: ConstructorParameters<typeof View>[1]['draws']): string {
  const root = document.createElement('div');
  const { setting, parts } = session.state;
  const view = new View(root, {
    draws,
    kinds: setting.kinds,
    names: () => setting.names,
    editing: () => true,
    write: () => undefined,
    error(e) {
      throw e;
    },
  });
  view.draw(parts);
  return pageOf(root);
}

/** Every offset of every line, there and back. Gives what doesn't come back. */
export function lostPlaces(view: View, session: Session): string[] {
  const bad: string[] = [];
  for (const p of session.state.parts) {
    const lines: [Place, Line][] = (p.rows ?? []).flatMap((r) =>
      r.cells.flatMap((c, x) =>
        c.lines.map((l, line): [Place, Line] => [{ part: p.id, row: r.id, column: p.columns?.[x]?.id ?? '', line }, l]),
      ),
    );
    if (view.line({ part: p.id })) lines.push([{ part: p.id }, p]);
    for (const [where, { runs = [] }] of lines)
      for (let at = 0; at <= lengthOfRuns(runs); at++) {
        const point = { ...where, at };
        const place = view.placeAt(point);
        const back = place && view.pointAt(place[0], place[1], 'caret');
        if (!back || !samePoint(back, point))
          bad.push(`${JSON.stringify(point)} "${textOfRuns(runs)}" comes back as ${JSON.stringify(back)}`);
      }
  }
  return bad;
}
