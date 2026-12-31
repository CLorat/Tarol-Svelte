import { describe, expect, it } from 'vitest';
import { picturesOf } from '../../src/lib/clipboard/rtf.js';

const bytes = async (file: File | undefined): Promise<string | undefined> =>
  file && `${file.type} ${[...new Uint8Array(await file.arrayBuffer())].join(',')}`;
const read = (rtf: string): Promise<(string | undefined)[]> => Promise.all(picturesOf(rtf).map(bytes));

describe('the pictures in RTF', () => {
  it('come in the order of the text, one that no browser shows as nothing', async () => {
    expect(
      await read(
        '{\\rtf1 a{\\pict\\pngblip 01 02\r\n0a}b{\\*\\shppict{\\pict{\\*\\picprop{\\sp{\\sn x}{\\sv ff}}}\\picw5\\jpegblip\\bliptag-7{\\*\\blipuid 77}FFd8}}{\\pict\\emfblip 01}}',
      ),
    ).toEqual(['image/png 1,2,10', 'image/jpeg 255,216', undefined]);
  });

  it('leave out what stands twice for older programs, and what stands outside of the text', async () => {
    expect(
      await read(
        '{\\rtf1{\\*\\listpicture{\\pict\\pngblip 01}}{\\header{\\pict\\pngblip 02}}{\\*\\shppict{\\pict\\pngblip 03}}{\\nonshppict{\\pict\\wmetafile8 04}}}',
      ),
    ).toEqual(['image/png 3']);
  });

  it('may hold bytes that look like braces', async () => {
    expect(await read('{\\rtf1{\\pict\\wmetafile8\\bin4 {{{{}{\\pict\\pngblip 05}}')).toEqual([
      undefined,
      'image/png 5',
    ]);
  });

  it('are nothing in what is no RTF', async () => {
    expect(await read('')).toEqual([]);
    expect(await read('}}}{\\pict')).toEqual([]);
    expect(await read('{\\pict\\pngblip }')).toEqual([undefined]);
  });
});
