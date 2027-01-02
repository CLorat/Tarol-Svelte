import { defineMessages, getMessages, translator, type Catalogue, type MessageParams } from '@clorat/tarol-design';
import { nearTo, unit, type PlanRow, type Spot } from './plan.js';

/**
 * The English words of the views, by their ids (`plan.showAll`). They count without being passed: an application puts its
 * own into its messages to change one.
 */
export const plansEn: Catalogue = /* @__PURE__ */ defineMessages({
  'plan.kinds': 'Kinds',
  'plan.states': 'States',
  'plan.sheets': 'Sheets',
  'plan.all': '{n} entries',
  'plan.all.one': '1 entry',
  'plan.shown': '{n} of {total} shown',
  'plan.further': '{n} further pins',
  'plan.further.one': '1 further pin',
  'plan.furtherRows': '{n} more in the list',
  'plan.pinOf': 'pin {n} of {total}',
  'plan.many': 'more than {n}',
  'plan.tooMany':
    'More than {n} entries belong here, and not all of them are shown. Choose fewer with the switches above.',
  'plan.tooManyPins':
    'This sheet has more than {n} pins, and not all of them are drawn. Choose fewer with the switches above.',
  'plan.notAll': 'Only {n} of {total} entries are here. Choose fewer with the switches above.',
  'plan.showAll': 'Show all',
  'plan.without': 'Without a place',
  'plan.skip': 'Skip the plan',
  'plan.skipList': 'Skip the list',
  'plan.zoomIn': 'Zoom in',
  'plan.zoomOut': 'Zoom out',
  'plan.fit': 'Whole sheet',
  'plan.large': 'Large',
  'plan.small': 'Back to the page',
  'plan.sheetOf': '{name}: {n} entries',
  'plan.sheetOf.one': '{name}: 1 entry',
  'plan.sheetPart': '{name}: {n} of {total} entries',
  'plan.pinsOf': '{name}: {n} pins',
  'plan.pinsOf.one': '{name}: 1 pin',
  'plan.pinsPart': '{name}: {n} of {total} pins',
  'plan.part': '{n} of {total}',
  'plan.notListed': '{n} more are not listed here.',
  'plan.notListed.one': '1 more is not listed here.',
  'plan.nothingHere': 'Nothing to show on this sheet.',
  'plan.noSheet': 'There is no plan yet.',
  'plan.noPicture': 'The picture of this sheet can’t be shown.',
  'plan.coarse': 'Only the small picture of this sheet can be shown.',
  'plan.loading': 'The picture is loading.',
  'plan.again': 'Try again',
  'plan.bundle': '{n} entries close together',
  'plan.bundleHolds': '{n} more in them',
  'plan.pins': '{n} pins close together',
  'plan.holder': 'Only here for what is in it',
  'plan.inside': 'In something that stands on this plan',
  'plan.above': 'On another plan',
  'plan.unplaced': 'Not placed yet',
  'plan.gone': 'No longer on the plan',
  'plan.in': 'In {name}',
  'plan.on': 'On the plan of {name}',
  'plan.holds': '{n} in here',
  'plan.holdsWith': '{n} {state}',
  'plan.openPlan': 'Open its plan',
  'plan.hidden': 'The switches above would hide this one.',
  'plan.unknown': 'The entry you were looking for is not among these.',
  'plan.newHere': 'New here',
  'plan.spot': 'Spot for something new',
  'plan.spotKeys': 'The arrow keys move it, with Shift in small steps. Enter takes this spot, Escape leaves.',
  'plan.spotAt': '{x} % from the left, {y} % from the top',
  'plan.spotNear': 'Near {name}',
  'plan.cancel': 'Cancel',
  'plan.where': '{name} on the plan',
  'plan.print': 'Print',
  'plan.printed': 'As of {date}',
  'plan.open': 'Open',
  'plan.openNamed': 'Open {name}',
  'plan.close': 'Close',
  'plan.list': 'List',
  'plan.more': 'Show {n} more',
  'plan.place': 'Place',
  'plan.move': 'Move',
  'plan.placeNamed': 'Place {name}',
  'plan.anotherPlace': 'Another place',
  'plan.anotherPlaceNamed': 'Another place for {name}',
  'plan.failed': 'That did not work.',
});

/** The German words of the views. */
export const plansDe: Catalogue = /* @__PURE__ */ defineMessages({
  'plan.kinds': 'Arten',
  'plan.states': 'Zustände',
  'plan.sheets': 'Blätter',
  'plan.all': '{n} Einträge',
  'plan.all.one': '1 Eintrag',
  'plan.shown': '{n} von {total} gezeigt',
  'plan.further': '{n} weitere Markierungen',
  'plan.further.one': '1 weitere Markierung',
  'plan.furtherRows': '{n} weitere in der Liste',
  'plan.pinOf': 'Markierung {n} von {total}',
  'plan.many': 'mehr als {n}',
  'plan.tooMany': 'Hierher gehören mehr als {n} Einträge, und nicht alle werden gezeigt. Wählen Sie oben weniger aus.',
  'plan.tooManyPins':
    'Dieses Blatt hat mehr als {n} Markierungen, und nicht alle werden gezeichnet. Wählen Sie oben weniger aus.',
  'plan.notAll': 'Hier sind nur {n} von {total} Einträgen. Wählen Sie oben weniger aus.',
  'plan.showAll': 'Alle zeigen',
  'plan.without': 'Ohne Platz',
  'plan.skip': 'Plan überspringen',
  'plan.skipList': 'Liste überspringen',
  'plan.zoomIn': 'Größer',
  'plan.zoomOut': 'Kleiner',
  'plan.fit': 'Ganzes Blatt',
  'plan.large': 'Vollbild',
  'plan.small': 'Zurück zur Seite',
  'plan.sheetOf': '{name}: {n} Einträge',
  'plan.sheetOf.one': '{name}: 1 Eintrag',
  'plan.sheetPart': '{name}: {n} von {total} Einträgen',
  'plan.pinsOf': '{name}: {n} Markierungen',
  'plan.pinsOf.one': '{name}: 1 Markierung',
  'plan.pinsPart': '{name}: {n} von {total} Markierungen',
  'plan.part': '{n} von {total}',
  'plan.notListed': '{n} weitere stehen hier nicht.',
  'plan.notListed.one': '1 weiterer steht hier nicht.',
  'plan.nothingHere': 'Auf diesem Blatt gibt es nichts zu zeigen.',
  'plan.noSheet': 'Es gibt noch keinen Plan.',
  'plan.noPicture': 'Das Bild dieses Blatts lässt sich nicht zeigen.',
  'plan.coarse': 'Nur das kleine Bild dieses Blatts lässt sich zeigen.',
  'plan.loading': 'Das Bild wird geladen.',
  'plan.again': 'Noch einmal versuchen',
  'plan.bundle': '{n} Einträge dicht beieinander',
  'plan.bundleHolds': '{n} weitere darin',
  'plan.pins': '{n} Markierungen dicht beieinander',
  'plan.holder': 'Nur hier wegen des Inhalts',
  'plan.inside': 'In etwas, das auf diesem Plan steht',
  'plan.above': 'Auf einem anderen Plan',
  'plan.unplaced': 'Noch nicht eingezeichnet',
  'plan.gone': 'Nicht mehr auf dem Plan',
  'plan.in': 'In {name}',
  'plan.on': 'Auf dem Plan von {name}',
  'plan.holds': '{n} hier drin',
  'plan.holdsWith': '{n} {state}',
  'plan.openPlan': 'Plan davon öffnen',
  'plan.hidden': 'Die Auswahl oben würde diesen Eintrag ausblenden.',
  'plan.unknown': 'Der gesuchte Eintrag ist nicht dabei.',
  'plan.newHere': 'Hier neu anlegen',
  'plan.spot': 'Stelle für etwas Neues',
  'plan.spotKeys':
    'Die Pfeiltasten verschieben sie, mit Umschalt in kleinen Schritten. Eingabe nimmt diese Stelle, Escape bricht ab.',
  'plan.spotAt': '{x} % von links, {y} % von oben',
  'plan.spotNear': 'Bei {name}',
  'plan.cancel': 'Abbrechen',
  'plan.where': '{name} auf dem Plan',
  'plan.print': 'Drucken',
  'plan.printed': 'Stand {date}',
  'plan.open': 'Öffnen',
  'plan.openNamed': '{name} öffnen',
  'plan.close': 'Schließen',
  'plan.list': 'Liste',
  'plan.more': '{n} weitere zeigen',
  'plan.place': 'Einzeichnen',
  'plan.move': 'Verschieben',
  'plan.placeNamed': '{name} einzeichnen',
  'plan.anotherPlace': 'Weitere Stelle',
  'plan.anotherPlaceNamed': 'Weitere Stelle für {name}',
  'plan.failed': 'Das hat nicht geklappt.',
});

/** Says something by its id. Of one thing (`n` is 1) it takes the id that ends in `.one`, where there is one. */
export interface Say {
  (id: string, params?: MessageParams): string;
  /** The words for a code of the server. One that nobody has words for only says that something failed. */
  code(code: string | undefined, params?: MessageParams): string;
  /** A number as the language writes it; those in a text are written so too. */
  number(n: number, options?: Intl.NumberFormatOptions): string;
  /** A day as the language writes it. */
  day(d: Date): string;
}

/**
 * The words of these views: the application's own if its messages have them, else these, so nobody has to pass them and
 * only who loads a view loads its words. `more`: those of a part that is loaded later. Call it while the component is made.
 */
export function words(more: { readonly en: Catalogue; readonly de: Catalogue } = { en: {}, de: {} }): Say {
  const t = getMessages();
  const english = { ...plansEn, ...more.en };
  const own = { en: translator(english), de: translator({ ...plansDe, ...more.de }) };
  const locale = (): string => t.locale ?? 'en';
  const number: Say['number'] = (n, options) => new Intl.NumberFormat(locale(), options).format(n);
  const say = (id: string, params: MessageParams = {}): string => {
    const one = `${id}.one`;
    const key = params['n'] === 1 && one in english ? one : id;
    const written = Object.fromEntries(
      Object.entries(params).map(([k, v]) => [k, typeof v === 'number' ? number(v) : v]),
    );
    return (t.has?.(key) ? t : own[locale().startsWith('de') ? 'de' : 'en'])(key, written);
  };
  const day = (d: Date): string => new Intl.DateTimeFormat(locale(), { dateStyle: 'long' }).format(d);
  const code: Say['code'] = (c, params) =>
    say(c !== undefined && (t.has?.(c) || c in english) ? c : 'plan.failed', params);
  return Object.assign(say, { number, day, code });
}

/** The name of an entry, and which of its thing's pins it is if there are several. */
export const pinName = (say: Say, { item, pin }: PlanRow): string =>
  pin ? `${item.name}, ${say('plan.pinOf', pin)}` : item.name;

/** What stands nearest to a spot, and where that is: "Near Camera 3, 50 % from the left, 20 % from the top". */
export function spotText(say: Say, rows: readonly PlanRow[], s: Spot, deep: number): string {
  const percent = (v: number, of: number): string => say.number((100 * v) / of, { maximumFractionDigits: 1 });
  const where = say('plan.spotAt', { x: percent(s.x, unit), y: percent(s.y, deep) });
  const near = nearTo(rows, s);
  return near ? `${say('plan.spotNear', { name: pinName(say, near) })}, ${where}` : where;
}
