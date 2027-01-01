import { defineMessages, getMessages, translator, type Catalogue, type MessageParams } from '@clorat/tarol-design';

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
  'plan.many': 'more than {n}',
  'plan.tooMany':
    'More than {n} entries belong here, and not all of them are shown. Choose fewer with the switches above.',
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
  'plan.nothingHere': 'Nothing to show on this sheet.',
  'plan.noSheet': 'There is no plan yet.',
  'plan.noPicture': 'The picture of this sheet can’t be shown.',
  'plan.loading': 'The picture is loading.',
  'plan.bundle': '{n} entries close together',
  'plan.bundleHolds': '{n} more in them',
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
});

/** The German words of the views. */
export const plansDe: Catalogue = /* @__PURE__ */ defineMessages({
  'plan.kinds': 'Arten',
  'plan.states': 'Zustände',
  'plan.sheets': 'Blätter',
  'plan.all': '{n} Einträge',
  'plan.all.one': '1 Eintrag',
  'plan.shown': '{n} von {total} gezeigt',
  'plan.many': 'mehr als {n}',
  'plan.tooMany': 'Hierher gehören mehr als {n} Einträge, und nicht alle werden gezeigt. Wählen Sie oben weniger aus.',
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
  'plan.nothingHere': 'Auf diesem Blatt gibt es nichts zu zeigen.',
  'plan.noSheet': 'Es gibt noch keinen Plan.',
  'plan.noPicture': 'Das Bild dieses Blatts lässt sich nicht zeigen.',
  'plan.loading': 'Das Bild wird geladen.',
  'plan.bundle': '{n} Einträge dicht beieinander',
  'plan.bundleHolds': '{n} weitere darin',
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
});

/** Says something by its id. Of one thing (`n` is 1) it takes the id that ends in `.one`, where there is one. */
export interface Say {
  (id: string, params?: MessageParams): string;
  /** A number as the language writes it; those in a text are written so too. */
  number(n: number, options?: Intl.NumberFormatOptions): string;
  /** A day as the language writes it. */
  day(d: Date): string;
}

/**
 * The words of these views: the application's own if its messages have them, else these, so nobody has to pass them and
 * only who loads a view loads its words. Call it while the component is made.
 */
export function words(): Say {
  const t = getMessages();
  const own = { en: translator(plansEn), de: translator(plansDe) };
  const locale = (): string => t.locale ?? 'en';
  const number: Say['number'] = (n, options) => new Intl.NumberFormat(locale(), options).format(n);
  const say = (id: string, params: MessageParams = {}): string => {
    const one = `${id}.one`;
    const key = params['n'] === 1 && one in plansEn ? one : id;
    const written = Object.fromEntries(
      Object.entries(params).map(([k, v]) => [k, typeof v === 'number' ? number(v) : v]),
    );
    return (t.has?.(key) ? t : own[locale().startsWith('de') ? 'de' : 'en'])(key, written);
  };
  const day = (d: Date): string => new Intl.DateTimeFormat(locale(), { dateStyle: 'long' }).format(d);
  return Object.assign(say, { number, day });
}
