import type { Picture, PictureLimits } from '../pictures.js';
import type { PictureTools } from './uploads.js';

/** What stays as it is if it is small enough; anything else becomes PNG while it is small, and JPEG when it isn't. */
const kept = ['image/jpeg', 'image/webp'];

/** The size a picture has when it is sent. */
export function sizeOf({ width, height }: Pick<Picture, 'width' | 'height'>, side: number): [number, number] {
  const scale = Math.min(1, side / Math.max(width, height));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

/**
 * What a browser does with a picture before it is sent. It is always drawn anew, a small one too: so it stands upright, and what a
 * phone wrote into it, such as the place, doesn't come along.
 */
export function toolsOf(doc: () => Document, limits: () => PictureLimits | undefined = () => undefined): PictureTools {
  return {
    async look(file) {
      const { side = 2000 } = limits() ?? {};
      // a drawing of lines (SVG) is a program
      if (file.type.includes('svg')) throw new TypeError('no picture');
      const url = URL.createObjectURL(file);
      const img = doc().createElement('img');
      try {
        await new Promise((done, failed) => {
          img.onload = done;
          img.onerror = failed;
          img.src = url;
        });
        const [width, height] = sizeOf({ width: img.naturalWidth, height: img.naturalHeight }, side);
        if (!img.naturalWidth || !img.naturalHeight) throw new TypeError('no size');
        return { url, width, height };
      } catch (e) {
        URL.revokeObjectURL(url);
        throw e;
      }
    },
    async shrink(file, { width, height }) {
      const { bytes = 2_000_000 } = limits() ?? {};
      const type = kept.includes(file.type) ? file.type : 'image/png';
      let [w, h] = [width, height];
      for (;;) {
        // the browser makes it smaller while it reads it, beside the page: a photo in full size never comes into a canvas
        const drawn = await createImageBitmap(file, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
        const canvas = new OffscreenCanvas(w, h);
        const draw = canvas.getContext('2d');
        if (!draw) throw new TypeError('no canvas');
        draw.drawImage(drawn, 0, 0);
        drawn.close();
        if (type === 'image/png') {
          const png = await canvas.convertToBlob({ type });
          if (png.size <= bytes) return png;
          // nothing to see through in a photo: what was clear is white, not black
          draw.globalCompositeOperation = 'destination-over';
          draw.fillStyle = 'white';
          draw.fillRect(0, 0, w, h);
        }
        for (const quality of [0.85, 0.75, 0.6]) {
          const small = await canvas.convertToBlob({ type: type === 'image/png' ? 'image/jpeg' : type, quality });
          if (small.size <= bytes) return small;
        }
        // no picture is small enough for an application that allows next to nothing
        if (w === 1 && h === 1) throw Object.assign(new Error('too large'), { code: 'File.TooLarge' });
        [w, h] = [Math.max(1, Math.floor(w * 0.8)), Math.max(1, Math.floor(h * 0.8))];
      }
    },
    forget({ url }) {
      URL.revokeObjectURL(url);
    },
  };
}
