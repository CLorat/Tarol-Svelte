import type { Draw, Drawn, Extension } from '../extension.js';
import type { Names, Run } from '../form/types.js';
import type { Picture } from '../pictures.js';
import type { Styles } from '../view/style.js';

/** What a text is drawn with, the same for all its parts. */
export interface Drawing {
  readonly names: Names;
  readonly kinds: readonly Extension[];
  readonly styles: Styles;
  /** The rank of the first heading: 2 makes an `h2` of it. */
  readonly rank: number;
  readonly image?: ((id: string) => Promise<Picture>) | undefined;
  readonly href?: ((target: string, id: string) => string | undefined) | undefined;
  /** Whether a picture opens as large as the window. */
  readonly enlarge: boolean;
}

/** What draws an own block or sign, if the application gave it. */
export function drawOf(kinds: readonly Extension[], kind: string): Draw | undefined {
  for (const { blocks = [], inlines = [] } of kinds) {
    const own = [...blocks, ...inlines].find((k) => k.kind === kind);
    if (own) return own.draw;
  }
  return undefined;
}

/** Lets an application draw into an element, only to be read. If it fails, the words of the thing are shown. */
export function drawOwn(
  draw: Draw | undefined,
  of: Pick<Drawn, 'data' | 'alt' | 'part'>,
): (host: HTMLElement) => () => void {
  return (host) => {
    try {
      const drawing = draw?.(host, { ...of, editing: false, set: () => undefined });
      if (drawing)
        return () => {
          drawing.destroy();
        };
    } catch (e) {
      reportError(e);
    }
    host.textContent = of.alt;
    return () => {
      host.replaceChildren();
    };
  };
}

/** Whether two runs are the same thing, for what has to be drawn anew. */
export const sameRun = (a: Run, b: Run): boolean => JSON.stringify(a) === JSON.stringify(b);
