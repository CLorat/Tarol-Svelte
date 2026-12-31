import type { DrawUpload, Upload, UploadDrawing } from '../pictures.js';
import type { Extra } from './view.js';

interface Box {
  readonly el: HTMLElement;
  readonly drawing: UploadDrawing;
  told: Upload;
}

/** The picture itself with a bar below it, for an application that draws none. */
const bar: DrawUpload = (host, upload) => {
  const doc = host.ownerDocument;
  const [img, progress, code] = [doc.createElement('img'), doc.createElement('progress'), doc.createElement('span')];
  img.alt = '';
  const update = ({ name, preview, state, code: why = '', progress: part }: Upload): void => {
    if (preview && !img.src) img.src = preview.url;
    host.replaceChildren(...(preview ? [img] : []), state === 'failed' ? code : progress);
    code.textContent = why;
    progress.setAttribute('aria-label', name);
    if (part === undefined) progress.removeAttribute('value');
    else progress.value = part;
  };
  update(upload);
  return {
    update,
    destroy: () => {
      host.replaceChildren();
    },
  };
};

/** The boxes of the pictures on their way. Each has the size that the picture will have, so nothing jumps when it comes. */
export class Boxes {
  private readonly boxes = new Map<string, Box>();

  constructor(
    private readonly doc: Document,
    private readonly draw: DrawUpload = bar,
    private readonly error: (e: unknown) => void,
  ) {}

  /** Draws what changed, and says where each box stands. */
  show(
    uploads: readonly Upload[],
    spot: (
      id: string,
    ) => { readonly part: string; readonly above: boolean; readonly width: number | undefined } | undefined,
  ): readonly Extra[] {
    const stay = new Set(uploads.map((u) => u.id));
    for (const [id, box] of this.boxes) if (!stay.has(id)) this.drop(id, box);
    return uploads.flatMap((upload): Extra[] => {
      const at = spot(upload.id);
      const box = at && (this.boxes.get(upload.id) ?? this.make(upload));
      if (!box) return [];
      const { preview } = upload;
      if (preview) {
        const width = at.width === undefined ? `min(100%, ${String(preview.width)}px)` : `${String(at.width)}%`;
        box.el.style.setProperty('inline-size', width);
        box.el.style.setProperty('aspect-ratio', `${String(preview.width)} / ${String(preview.height)}`);
      }
      if (box.told !== upload)
        this.guard(() => {
          box.drawing.update(upload);
        });
      box.told = upload;
      return [{ el: box.el, point: { part: at.part, at: at.above ? 0 : 1 } }];
    });
  }

  private make(upload: Upload): Box | undefined {
    const el = this.doc.createElement('figure');
    el.contentEditable = 'false';
    el.setAttribute('data-upload', upload.id);
    let drawing: UploadDrawing | undefined;
    this.guard(() => {
      drawing = this.draw(el, upload);
    });
    const box = { el, drawing: drawing ?? bar(el, upload), told: upload };
    this.boxes.set(upload.id, box);
    return box;
  }

  /** Puts the focus into a box. False if there is none that takes it. */
  enter(id: string): boolean {
    const { drawing } = this.boxes.get(id) ?? {};
    if (!drawing?.focus) return false;
    this.guard(() => drawing.focus?.());
    return true;
  }

  private drop(id: string, box: Box): void {
    this.boxes.delete(id);
    this.guard(() => {
      box.drawing.destroy();
    });
  }
  private guard(what: () => void): void {
    try {
      what();
    } catch (e) {
      this.error(e);
    }
  }

  /** Lets everything go. */
  destroy(): void {
    for (const [id, box] of this.boxes) this.drop(id, box);
  }
}
