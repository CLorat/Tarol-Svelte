// The editor with its toolbar, dialogs and lists, as a person finds them: by role and name alone. The names are those of the plan (part 2, 1.1).
import type { Locator, Page } from '@playwright/test';
import { canonical } from './notation.ts';
import type { Robot } from './robot.ts';

export const english = {
  toolbar: 'Formatting',
  undo: 'Undo',
  redo: 'Redo',
  kind: 'Kind of paragraph',
  look: 'Text look',
  bold: 'Bold',
  italic: 'Italic',
  textStyle: 'Style',
  number: 'Numbered list',
  bullet: 'Bullet list',
  outdent: 'Less indented',
  indent: 'Further indented',
  link: 'Web address',
  ask: 'Link to something',
  picture: 'Picture',
  table: 'Table',
  more: 'More',
  keys: 'Keys',
  moveUp: 'Move up',
  moveDown: 'Move down',
  startAt: 'Begin the list at…',
  countOn: 'Count on',
  plain: 'Remove formatting',
  rowBefore: 'Row above',
  rowAfter: 'Row below',
  rowRemove: 'Remove row',
  rowBack: 'Move row up',
  rowOn: 'Move row down',
  columnBefore: 'Column before',
  columnAfter: 'Column after',
  columnRemove: 'Remove column',
  columnBack: 'Move column back',
  columnOn: 'Move column on',
  head: 'First row is the head',
  tableRemove: 'Remove table',
  description: 'Description',
  width: 'Width',
  replace: 'Replace',
  remove: 'Remove',
  retry: 'Try again',
};
export type Name = keyof typeof english;
export const german: Record<Name, string> = {
  toolbar: 'Formatierung',
  undo: 'Rückgängig',
  redo: 'Wiederholen',
  kind: 'Absatzart',
  look: 'Textgestaltung',
  bold: 'Fett',
  italic: 'Kursiv',
  textStyle: 'Stil',
  number: 'Nummerierte Liste',
  bullet: 'Aufzählung',
  outdent: 'Weniger einrücken',
  indent: 'Weiter einrücken',
  link: 'Webadresse',
  ask: 'Verweis',
  picture: 'Bild',
  table: 'Tabelle',
  more: 'Mehr',
  keys: 'Tasten',
  moveUp: 'Nach oben',
  moveDown: 'Nach unten',
  startAt: 'Liste beginnen bei …',
  countOn: 'Weiterzählen',
  plain: 'Formatierung entfernen',
  rowBefore: 'Zeile oberhalb',
  rowAfter: 'Zeile unterhalb',
  rowRemove: 'Zeile entfernen',
  rowBack: 'Zeile nach oben',
  rowOn: 'Zeile nach unten',
  columnBefore: 'Spalte davor',
  columnAfter: 'Spalte danach',
  columnRemove: 'Spalte entfernen',
  columnBack: 'Spalte zurück',
  columnOn: 'Spalte weiter',
  head: 'Erste Zeile ist Kopf',
  tableRemove: 'Tabelle entfernen',
  description: 'Beschreibung',
  width: 'Breite',
  replace: 'Ersetzen',
  remove: 'Entfernen',
  retry: 'Erneut versuchen',
};
/** A name, with what may stand behind it: what is chosen, or how many. */
const named = (name: string, exact: boolean) =>
  exact ? name : new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u');
const open = new Set<Name>(['kind', 'textStyle', 'width', 'rowRemove', 'columnRemove']);

/** A text as it is written, without the caret and the selection. */
export const bare = (text: string): string =>
  canonical(text.replaceAll(/[|^]/g, '')).replace(/\n\(no selection\)$/, '');

export class Component {
  readonly page: Page;
  constructor(
    readonly robot: Robot,
    private readonly names: Record<Name, string> = english,
  ) {
    this.page = robot.page;
  }
  get bar(): Locator {
    return this.page.getByRole('toolbar', { name: this.names.toolbar, exact: true });
  }
  get text(): Locator {
    return this.page.locator('[data-testid="text"]');
  }
  get list(): Locator {
    return this.page.getByRole('listbox');
  }
  get dialog(): Locator {
    return this.page.getByRole('dialog');
  }
  button(name: Name): Locator {
    return this.bar.getByRole('button', { name: named(this.names[name], !open.has(name)), exact: true });
  }
  /** An entry of the menu that is open: a {@link Name}, or the words themselves. */
  entry(name: string): Locator {
    const known = (this.names as Record<string, string | undefined>)[name];
    const words = named(known ?? name, false);
    return this.page
      .getByRole('menuitem', { name: words })
      .or(this.page.getByRole('menuitemcheckbox', { name: words }))
      .or(this.page.getByRole('menuitemradio', { name: words }))
      .filter({ visible: true });
  }
  /** Presses what has this name: a button of the bar, or an entry of what stands under "More". */
  async use(name: Name, how: 'click' | 'tap' = 'click'): Promise<void> {
    if (await this.button(name).isVisible()) await this.button(name)[how]();
    else {
      await this.button('more')[how]();
      await this.entry(name)[how]();
    }
    await this.robot.settled();
  }
  async has(name: Name): Promise<boolean> {
    if (await this.button(name).isVisible()) return true;
    if (!(await this.button('more').isVisible())) return false;
    await this.button('more').click();
    const there = await this.entry(name).isVisible();
    await this.page.keyboard.press('Escape');
    return there;
  }
  /** Whether what this name stands for can be reached: where there is little room, its menu stands under "Text look" or "More" with what is in it. */
  async reaches(name: Name, within: string): Promise<boolean> {
    if (await this.button(name).isVisible()) return true;
    for (const menu of ['look', 'more'] as const) {
      if (!(await this.button(menu).isVisible())) continue;
      await this.button(menu).click();
      const there = (await this.entry(name).isVisible()) || (await this.entry(within).isVisible());
      await this.page.keyboard.press('Escape');
      if (there) return true;
    }
    return false;
  }
  /** Until the keys go into the menu that was opened: they do so a moment after it is shown. */
  async inMenu(): Promise<void> {
    await this.page.waitForFunction(() => !!document.activeElement?.closest('[role="menu"]'));
  }
  /** Whether what is typed goes into the text. */
  inText(): Promise<boolean> {
    return this.page.evaluate(() => !!document.activeElement?.closest('[data-testid="text"]'));
  }
}
