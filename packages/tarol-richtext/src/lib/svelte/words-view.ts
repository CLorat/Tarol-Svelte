import type { Words } from './say.js';

/** What the reading view says. */
export const viewWords: Words = {
  en: {
    'richtext.newer': 'This part needs a newer version.',
    'richtext.newerText': 'This text was written with a newer version and can’t be shown here.',
    'richtext.table.name': 'Table, {columns} columns',
    'richtext.picture.name': 'Picture',
    'richtext.picture.larger': 'Show larger: {name}',
    'richtext.close': 'Close',
    'richtext.picture.missing': 'The picture can’t be shown.',
  },
  de: {
    'richtext.newer': 'Dieser Teil braucht eine neuere Version.',
    'richtext.newerText': 'Dieser Text wurde mit einer neueren Version geschrieben und kann hier nicht gezeigt werden.',
    'richtext.table.name': 'Tabelle, {columns} Spalten',
    'richtext.picture.name': 'Bild',
    'richtext.picture.larger': 'Größer zeigen: {name}',
    'richtext.close': 'Schließen',
    'richtext.picture.missing': 'Das Bild kann nicht gezeigt werden.',
  },
};
