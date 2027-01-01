import type { MenuItem } from '@clorat/tarol-design';
import { limits, type TextRules } from '../form/check.js';
import { isOwn } from '../form/lists.js';
import type { Part } from '../form/types.js';
import type { Editor, Extension, On, TableOp, TextSelection } from '../editor.js';
import { icons } from './icons.js';
import type { Say } from './say.js';
import { ariaKeys, keysFor } from './shortcuts.js';

/** What the field asks of its toolbar (Toolbar's exports). */
export interface ToolbarHandle {
  readonly focus: () => void;
  readonly open: (id: string) => void;
  readonly placeOf: (id: string) => HTMLElement | undefined;
}

/** An item of a menu with what it does. */
export interface ToolItem extends MenuItem {
  readonly run: () => void;
  /** The look it stands for: the rank of a heading, or the key of a style. */
  readonly look?: number | string;
}

/** A button of the toolbar. With `items` it opens a menu. */
export interface Tool {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  /** Pressed, for what is on or off. */
  readonly on?: On;
  /** It can't be done here. */
  readonly off?: boolean;
  /** Its shortcut, for the tooltip. */
  readonly hint?: string;
  readonly keys?: string;
  readonly run?: () => void;
  readonly items?: readonly ToolItem[];
  /** The words on it, in the place of the picture. */
  readonly words?: string;
  /** How many places it takes. 1 if missing. */
  readonly places?: number;
  /** Another sort of tools begins. */
  readonly first?: boolean;
}

/** What the tools need to know. */
export interface Tools {
  readonly editor: Editor;
  readonly rules: TextRules;
  readonly say: Say;
  readonly kinds: readonly Extension[];
  /** Whether targets can be looked for. */
  readonly search: boolean;
  /** Whether pictures can be sent. */
  readonly upload: boolean;
  /** Whether there is little room: the order of a phone. */
  readonly compact: boolean;
  /** Nothing can be done now. */
  readonly still: boolean;
  /** Does a command and goes back to the text, for a menu. */
  readonly choose: (name: string, arg?: unknown) => void;
  /** Opens a dialog of the component. */
  readonly open: (what: 'link' | 'table' | 'start' | 'keys' | 'picture') => void;
}

/** The table with the selection, and how many of its rows and columns that touches. */
export function tableHere(editor: Editor): { part: Part; rows: number; columns: number; inside: boolean } | undefined {
  const selection: TextSelection = editor.selection();
  const id = selection.kind === 'text' ? selection.head.part : selection.part;
  const part = editor.parts().find((p) => p.id === id);
  if (part?.kind !== 'table') return undefined;
  const between = (list: readonly { readonly id: string }[] = [], a: string, b: string): number =>
    Math.abs(list.findIndex((x) => x.id === a) - list.findIndex((x) => x.id === b)) + 1;
  const { kind } = selection;
  if (kind !== 'cells')
    return { part, rows: 1, columns: 1, inside: kind === 'text' && selection.head.row !== undefined };
  const { anchor, head } = selection;
  return {
    part,
    rows: between(part.rows, anchor.row, head.row),
    columns: between(part.columns, anchor.column, head.column),
    inside: true,
  };
}

/** What can be done with the rows, or with the columns, that the selection touches. */
export function lineItems(
  { editor, say, choose }: Pick<Tools, 'editor' | 'say' | 'choose'>,
  of: 'row' | 'column',
): ToolItem[] {
  const n = tableHere(editor)?.[of === 'row' ? 'rows' : 'columns'] ?? 1;
  const item = (op: TableOp['op'], many: boolean, separator?: true): ToolItem => {
    const name = `${of}${op.charAt(0).toUpperCase()}${op.slice(1)}`;
    return {
      id: name,
      label: say(many && n > 1 ? `${name}.many` : name, { n }),
      disabled: !editor.can(of, { op }),
      separator,
      run() {
        choose(of, { op });
      },
    };
  };
  return [
    item('before', true),
    item('after', true),
    item('back', false),
    item('on', false),
    item('remove', true, true),
  ];
}

/** What the lines with the selection are: `undefined` if they aren't all the same. */
export function kindHere({ editor, rules, say, kinds }: Tools): { readonly id: string; readonly words: string } {
  const selection = editor.selection();
  if (selection.kind === 'part') {
    const kind = editor.parts().find((p) => p.id === selection.part)?.kind ?? '';
    const own = isOwn(kind) ? (entryOf(kinds, kind) ?? say.own('kind', kind)) : '';
    return { id: '', words: kind === 'image' ? say('picture') : kind === 'table' ? say('table') : own };
  }
  // the line beside a picture or a table: what is written there is text
  const { anchor, head } = selection.kind === 'text' ? selection : {};
  if (anchor && anchor.part === head?.part && anchor.at === head.at && anchor.row === undefined)
    if (!editor.parts().find((p) => p.id === anchor.part)?.runs) return { id: 'text', words: say('kind.text') };
  const style = (rules.paragraphStyles ?? []).find((key) => editor.on('style', key) === true);
  if (style !== undefined) return { id: `style:${style}`, words: say.own('style', style) };
  for (const level of [1, 2, 3])
    if (editor.on('kind', { kind: 'heading', level }) === true)
      return { id: `heading:${String(level)}`, words: say('kind.heading', { level }) };
  for (const kind of ['number', 'bullet'] as const)
    if (editor.on('kind', { kind }) === true) return { id: kind, words: say(kind) };
  const styled = (rules.paragraphStyles ?? []).some((key) => editor.on('style', key) === 'mixed');
  if (!styled && editor.on('kind', { kind: 'paragraph' }) === true) return { id: 'text', words: say('kind.text') };
  const own = (rules.blocks ?? []).find((kind) => editor.on('kind', { kind }) === true);
  return own === undefined
    ? { id: '', words: say('kind.mixed') }
    : { id: '', words: entryOf(kinds, own) ?? say.own('kind', own) };
}

/** What an application calls its own kind on a button. */
const entryOf = (kinds: readonly Extension[], kind: string): string | undefined =>
  kinds.flatMap((k) => k.toolbar ?? []).find((t) => t.needs === kind)?.label;

function kindItems(tools: Tools): ToolItem[] {
  const { editor, rules, say, still, choose } = tools;
  const here = kindHere(tools).id;
  const headings = [...(rules.headings ?? [])].filter((level) => level >= 1 && level <= 3).sort();
  return [
    {
      id: 'text',
      label: say('kind.text'),
      checked: here === 'text',
      hint: keysFor(say, 'Alt+0'),
      disabled: still || !(editor.can('kind', { kind: 'paragraph' }) || editor.can('style', null) || here === 'text'),
      run() {
        if (editor.can('style', null)) editor.run('style', null);
        choose('kind', { kind: 'paragraph' });
      },
    },
    ...headings.map((level): ToolItem => {
      const id = `heading:${String(level)}`;
      return {
        id,
        label: say('kind.heading', { level }),
        checked: here === id,
        hint: keysFor(say, `Alt+${String(level)}`),
        look: level,
        disabled: still || !(here === id || editor.can('kind', { kind: 'heading', level })),
        run() {
          // the same one again would make a paragraph of it: here it is a choice, not a switch
          if (here !== id) choose('kind', { kind: 'heading', level });
          else editor.focus();
        },
      };
    }),
    ...(rules.paragraphStyles ?? []).map((key, i): ToolItem => {
      const id = `style:${key}`;
      return {
        id,
        label: say.own('style', key),
        checked: here === id,
        look: key,
        separator: i === 0 || undefined,
        disabled: still || !(here === id || editor.can('style', key) || editor.can('kind', { kind: 'paragraph' })),
        run() {
          // a heading has no style: it becomes a paragraph first
          if (!editor.can('style', key) && here !== id) editor.run('kind', { kind: 'paragraph' });
          choose('style', key);
        },
      };
    }),
  ];
}

function textStyleItems({ editor, rules, say, still, choose }: Tools): ToolItem[] {
  return (rules.textStyles ?? []).map((key) => {
    const on = editor.on('textStyle', key) === true;
    return {
      id: `textStyle:${key}`,
      label: say.own('style', key),
      checked: on,
      look: key,
      disabled: still || !editor.can('textStyle', on ? null : key),
      run() {
        choose('textStyle', on ? null : key);
      },
    };
  });
}

/** The buttons in the order of their weight, and what always stands under "More". */
export function toolsOf(tools: Tools): { readonly tools: readonly Tool[]; readonly more: readonly ToolItem[] } {
  const { editor, rules, say, kinds, compact, still, choose, open } = tools;
  const can = (name: string, arg?: unknown): boolean => !still && editor.can(name, arg);
  const selection = editor.selection();
  const table = tableHere(editor);
  const letters = selection.kind === 'text' && JSON.stringify(selection.anchor) !== JSON.stringify(selection.head);
  const pictures = editor.parts().filter((p) => p.kind === 'image').length + editor.uploads.length;
  const full = pictures >= limits.images;

  const button = (id: string, shortcut: string | undefined, name: string, arg?: unknown, switches = false): Tool => {
    const on = switches ? editor.on(name, arg) : undefined;
    return {
      id,
      name: say(id),
      icon: icons[id as keyof typeof icons],
      ...(shortcut ? { hint: keysFor(say, shortcut), keys: ariaKeys(shortcut) } : {}),
      ...(on === undefined ? {} : { on }),
      off: !can(name, arg),
      run: () => void editor.run(name, arg),
    };
  };
  const all: Record<string, Tool | undefined> = {
    undo: button('undo', 'Mod+z', 'undo'),
    redo: button('redo', 'Mod+y', 'redo'),
    bold: rules.bold ? button('bold', 'Mod+b', 'bold', undefined, true) : undefined,
    italic: rules.italic ? button('italic', 'Mod+i', 'italic', undefined, true) : undefined,
    number: rules.lists ? button('number', 'Mod+Shift+7', 'kind', { kind: 'number' }, true) : undefined,
    bullet: rules.lists ? button('bullet', 'Mod+Shift+8', 'kind', { kind: 'bullet' }, true) : undefined,
    outdent: rules.lists ? button('outdent', 'Shift+Tab', 'outdent') : undefined,
    indent: rules.lists ? button('indent', 'Tab', 'indent') : undefined,
    link: rules.webLinks
      ? {
          id: 'link',
          name: say('link'),
          icon: icons.link,
          hint: keysFor(say, 'Mod+k'),
          keys: ariaKeys('Mod+k'),
          on: editor.on('link'),
          off: still || selection.kind !== 'text',
          run() {
            open('link');
          },
        }
      : undefined,
    ask: rules.targets?.length && tools.search ? { ...button('ask', undefined, 'ask'), hint: '@' } : undefined,
    picture:
      rules.images && tools.upload
        ? {
            id: 'picture',
            name: say(full ? 'picture.full' : 'picture', { n: limits.images }),
            icon: icons.picture,
            off: still || full,
            run() {
              open('picture');
            },
          }
        : undefined,
    table:
      table || rules.tables
        ? {
            id: 'table',
            name: say('table'),
            icon: icons.table,
            off: still || (!table && !editor.can('insertTable', { rows: 3, columns: 3, head: true })),
            ...(table
              ? {
                  items: [
                    ...lineItems(tools, 'row'),
                    ...lineItems(tools, 'column').map((x, i) => (i ? x : { ...x, separator: true as const })),
                    {
                      id: 'head',
                      label: say('head'),
                      checked: editor.on('head') === true,
                      disabled: !can('head'),
                      separator: true as const,
                      run() {
                        choose('head');
                      },
                    },
                    {
                      id: 'tableRemove',
                      label: say('tableRemove'),
                      disabled: !can('remove'),
                      run() {
                        choose('remove');
                      },
                    },
                  ],
                }
              : {
                  run() {
                    open('table');
                  },
                }),
          }
        : undefined,
  };
  const styles = textStyleItems(tools);
  const kind = kindHere(tools);
  all['kind'] = {
    id: 'kind',
    name: say('kind', { what: kind.words }),
    icon: '',
    words: kind.words,
    places: 4,
    items: kindItems(tools),
    off: still,
  };
  all['textStyle'] = styles.length
    ? { id: 'textStyle', name: say('textStyle'), icon: icons.textStyle, items: styles, off: still }
    : undefined;
  const look = (of: Tool | undefined): ToolItem[] =>
    of?.run
      ? [{ id: of.id, label: of.name, checked: of.on === true, disabled: of.off, hint: of.hint, run: of.run }]
      : [];
  all['look'] = {
    id: 'look',
    name: say('look'),
    icon: icons.look,
    off: still,
    items: [
      ...[...look(all['bold']), ...look(all['italic']), ...styles],
      ...kindItems(tools).map((x, i) => (i ? x : { ...x, separator: true as const })),
    ],
  };

  const entries = kinds
    .flatMap((k) => k.toolbar ?? [])
    .filter(({ needs }) => needs === undefined || !!rules.blocks?.includes(needs) || !!rules.inlines?.includes(needs));
  const own = entries.map(({ command, arg, label, icon }, i): Tool & { readonly run: () => void } => ({
    id: `own:${String(i)}`,
    name: label,
    icon: icon ?? '',
    off: !can(command, arg),
    on: editor.on(command, arg),
    run: () => void editor.run(command, arg),
  }));

  const groups = compact
    ? letters
      ? ['undo look bold italic link number bullet outdent indent ask picture table redo']
      : [
          // in a table its rows and columns are what somebody is after, also where there is room for three
          table
            ? 'undo look table number outdent indent ask bullet link picture redo'
            : 'undo look number outdent indent picture ask bullet link table redo',
        ]
    : ['undo redo', 'kind', 'bold italic textStyle', 'number bullet outdent indent', 'link ask picture table'];
  const shown = groups.flatMap((names) =>
    names
      .split(' ')
      .flatMap((name) => all[name] ?? [])
      .map((tool, i) => ({ ...tool, first: i === 0 })),
  );
  const line = (id: string, off: boolean, run: () => void, hint?: string): ToolItem => ({
    id,
    label: say(id),
    disabled: off,
    ...(hint ? { hint: keysFor(say, hint) } : {}),
    run,
  });
  const at = selection.kind === 'text' ? selection.head.part : selection.part;
  const here = editor.parts().find((p) => p.id === at);
  const start = here?.start;
  return {
    tools: [...shown, ...own.filter((t) => t.icon)],
    more: [
      ...own
        .filter((t) => !t.icon)
        .map(({ id, name, off, on, run }) => ({
          id,
          label: name,
          disabled: off,
          ...(on ? { checked: true } : {}),
          run,
        })),
      line(
        'moveUp',
        !can('move', { by: -1 }),
        () => {
          choose('move', { by: -1 });
        },
        'Alt+ArrowUp',
      ),
      line(
        'moveDown',
        !can('move', { by: 1 }),
        () => {
          choose('move', { by: 1 });
        },
        'Alt+ArrowDown',
      ),
      ...(selection.kind === 'text' && !table
        ? [
            line(
              here?.kind === 'number' || here?.kind === 'bullet' ? 'removeItem' : 'removePart',
              !can('removePart'),
              () => {
                choose('removePart');
              },
            ),
          ]
        : []),
      ...(rules.lists
        ? [
            line('startAt', !can('start', { at: start === 2 ? 3 : 2 }), () => {
              open('start');
            }),
            line('countOn', !can('start', null), () => {
              choose('start', null);
            }),
          ]
        : []),
      ...(rules.bold || rules.italic || styles.length
        ? [
            line('plain', !can('plain'), () => {
              choose('plain');
            }),
          ]
        : []),
      line('keys', false, () => {
        open('keys');
      }),
    ],
  };
}

/** The items of a tool that has no place on the bar any more. */
export const underMore = (tool: Tool, choose: () => void): ToolItem[] => {
  const { id, name, on, off, hint, run, items } = tool;
  if (items) return items.map((x, i) => ({ ...x, ...(i || x.separator ? {} : { separator: true as const }) }));
  return [
    {
      id,
      label: name,
      disabled: off,
      hint,
      ...(on === undefined ? {} : { checked: on === true }),
      run() {
        run?.();
        choose();
      },
    },
  ];
};
