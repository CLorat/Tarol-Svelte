---
name: tarol-design
description: >-
  Use when styling or building UI with the tarol-svelte design system: tokens and themes (dark mode, density), buttons,
  form fields with errors, dates, comboboxes, menus, tabs, panes with a movable divider, parts of a page in their own
  browser window (a second screen), modal dialogs, toasts, loading skeletons, or German/English
  texts. Covers tokens.css, ThemeRoot, Button, Field, TextField, NumberField, DateField, Combobox, MenuButton, Tabs,
  UndockTabs, Undock, SplitPane, Dialog, getToasts, Skeleton, Spinner, en, de and getMessages from
  @clorat/tarol-design. Do not add Tailwind or a global CSS reset, hand-write focus traps, splitters or `window.open`, or hard-code user-visible text.
---

# tarol-design

## Rules

1. Import `@clorat/tarol-design/tokens.css` once and wrap the app in `<ThemeRoot>`. Tokens and texts apply only inside it.
2. Theme by overriding custom properties on `.t-root` (or a wrapper inside it): `--t-color-accent`, `--t-radius-2`,
   `--t-font-sans` … Never edit component CSS or use `!important`. `theme="dark"`/`"light"`/`"auto"`,
   `density="compact"`.
3. Texts: components never contain literal text. Pass the app's own labels as props; built-in texts and backend codes go
   through `getMessages()` (`t('Range', { min: 1, max: 10 })`). German: `<ThemeRoot locale="de" messages={de}>`; app
   catalogues first: `messages={[myDe, de]}`. A backend code `X.Y` that no catalogue has falls back to the generic `Y`
   (`ChildDayCare.NotFound` → `NotFound`, `Plot.AlreadyExists` → `AlreadyExists`): add `X.Y` only for a better text.
   Build an app catalogue from its areas with `defineMessages(contractsDe, planningDe, …)`: it throws on a key that two
   parts give different texts. Never `{ ...contractsDe, … }`: a spread overwrites silently.
   `t.has?.(id)` says whether a catalogue has the exact id (no fallback): show your own text when it is `false`.
4. Fields: `TextField`/`NumberField` take `label`, `hint`, `error` (already translated) and `required`; label, hint and
   error are wired with `aria-describedby`/`aria-invalid`. `NumberField` binds `number | null`. `Checkbox` (a consent,
   a yes/no setting) takes the same props and binds `checked`; the box comes before its label. `Select` (native select,
   `placeholder`) and `RadioGroup` (a fieldset named by its legend, 44 px options) take `options={[{ value, label }]}` and
   bind the value or `null`; `TextField type="time"` binds `HH:mm`. A filter's `Select` takes `anyLabel="All"`: a first
   entry that can be chosen again and sets `null`. Your `onchange` on a `Select` runs after the bound value is set.
5. Dialogs: `<Dialog bind:open title>` on the native `<dialog>`: it starts at the body's first input, of a `RadioGroup` at
   the chosen button (`autofocus` on another element wins; without an input, or with one below the window, at its first
   button), Escape and its cross close it (unless
   `dismissible={false}`), focus returns to the opener. A click beside it does nothing, so nobody loses what was typed;
   `closeOnBackdrop` only for one that just shows something. Put actions in the `footer` snippet. `describedby`: the id
   of the body's text that is read out with the title. Before somebody closes it a `t-leave` event goes up from it: a form of tarol-components
   asks there if something is unsaved. Closing it by `open = false` asks nobody.
6. Toasts: `getToasts().show(text, { kind: 'success' | 'info' | 'error' })` inside a ThemeRoot; errors stay until dismissed
   and are announced assertively.
7. Buttons are `type="button"` unless you say `type="submit"`; `loading` sets `aria-busy` and
   `aria-disabled`: a click, Enter or Space does nothing, and the focus stays on the button.
8. Choosing one value from many: `<Combobox label options={[{ value, label }]} bind:value>` (`value` is `string | null`).
   An `item(option)` snippet renders an option's content (e.g. a second line); render text, never `{@html}`.
   In a dialog the first Escape closes the list, the second empties the text, the third closes the dialog; in a box that was
   not used since it got the focus the first one closes the dialog and the choice stays.
   Enter on a text that is typed and not chosen takes the option of that name, else the only one shown, and never sends the
   form. `bind:text` (start it `''`) keeps such a text when the box is left: stop the submit while one is left, `text = ''`
   takes it back (to the chosen option's label where one is chosen).
   For a server search pass `filter={false}` (Enter then takes the exact name only; `more={false}` when the options are every match, `more` for a first page the box filters itself), fetch in `onquery(text)` and set `options`; `loading` shows the loading
   text, and Enter waits for the options; `empty` says why there are none (the search failed). Dates: `<DateField bind:value>` binds `'YYYY-MM-DD' | null` (a backend `DateOnly`).
9. Actions in a menu: `<MenuButton items={[{ id, label, disabled? }]} onselect={(id) => …}>Actions</MenuButton>` (an item with `checked` is one to
   tick, `keepFocus` leaves the focus in a text when a pointer opens it); never a
   `<select>` for actions. Sections: `<Tabs label tabs={[{ id, label }]} bind:selected>{#snippet children(id)}…{/snippet}</Tabs>`.
   Another tab takes the panel away with what is typed in it (a form of tarol-components asks first); `keep={['id']}` keeps that one.
   Keyboard (arrows, Home/End, a first letter in a menu, Escape, focus return) is built in; do not add your own key handlers, and
   no height or width: a long menu or list fits the window and scrolls, a long word breaks. `keep={[ids]}` keeps
   those panels' state while another tab is selected; `actions(id)` renders buttons beside the tabs.
10. A second window (a second screen): `<UndockTabs>` is `Tabs` with a button that opens the selected panel in a window of
   its own. Any other part: `<Undock title bind:undocked>{#snippet children(out)}…{/snippet}</Undock>` and set
   `undocked = true` **in a click handler**. The part is created anew there: keep what must survive outside it (forms,
   selections). The page must stay open; for a page of its own use a link with `target="_blank"` instead.
11. Two panes with a movable divider: `<SplitPane label="Width of the list" bind:size start end>` (snippets) in a container
   with a height. `direction="column"` puts one above the other; nest it for three. `only="end"` gives one pane the space
   and keeps the other's state; use it, not `{#if}`, when the other pane holds an `Undock` whose part is away.

## Example

```svelte
<script lang="ts">
  import { Button, Dialog, getMessages, getToasts } from '@clorat/tarol-design';
  let { onConfirm }: { onConfirm: () => Promise<boolean> } = $props();
  const t = getMessages();
  const toasts = getToasts();
  let open = $state(false);
  let busy = $state(false);
</script>

<Button variant="danger" onclick={() => (open = true)}>{t('app.delete')}</Button>
<Dialog bind:open title={t('app.deleteTitle')}>
  <p>{t('app.deleteBody')}</p>
  {#snippet footer()}
    <Button variant="secondary" onclick={() => (open = false)}>{t('app.keep')}</Button>
    <Button variant="danger" loading={busy} onclick={async () => {
      busy = true;
      if (await onConfirm()) { open = false; toasts.show(t('app.deleted'), { kind: 'success' }); }
      busy = false;
    }}>{t('app.delete')}</Button>
  {/snippet}
</Dialog>
```

## Common mistakes

| Mistake | What happens |
|---|---|
| a `'*'` option meaning "all" in a filter `Select` | the app maps `'*'` back to `null` by hand; use `anyLabel` (`null` is the cleared value) |
| no `ThemeRoot` | tokens do not apply; `getToasts()` throws `tarol-design: getToasts() needs a ThemeRoot above the component` |
| `<div role="dialog">` with a hand-written focus trap | use `Dialog`; the native element makes the page inert |
| `<ThemeRoot locale="de">` without `messages={de}` | the `lang` attribute is German but the built-in texts stay English |
| literal text in a shipped component | `eng/check-text.mjs` fails CI (philosophy P7) |
| Tailwind's preflight in the app | resets elements globally; tarol-design needs none |
| `<Combobox bind:value>` read as the typed text | `value` is the chosen option's `value` or `null`; a half-typed text is reset on blur, `bind:text` keeps it |
| a key handler so that Enter in a `Combobox` doesn't send the form | not needed: Enter chooses the exact or only match first |
| `Combobox` with server results but without `filter={false}` | the server's results are filtered again by label and may vanish |
| `disabled={busy}` on the button that was pressed | it loses the focus, and a keyboard starts again at the top of the page; use `loading={busy}` |
| `<select>` or `Combobox` for actions | use `MenuButton`; a menu runs commands, a combobox chooses a value |
| `undocked = true` in an effect, on load or after an `await` | the browser blocks the window; the text above the part says so (`onblocked`) and `undocked` is false again |
| `document` or `window` in a component used in an `Undock` | that is the app's window; use `node.ownerDocument` and its `defaultView` (also for a `ResizeObserver`) |
| `DateField` value as a `Date` | it is the ISO string `YYYY-MM-DD`; convert at the edge, never through `toISOString()` (time zones) |

## Notes

* Only the catalogues you pass are bundled; `en` is the default.
* `prefers-reduced-motion` sets the duration tokens to 0, and so does `<ThemeRoot motion="reduce">` (an in-app setting).
  All token pairs meet WCAG 2.2 AA contrast in both themes.
* Item types for an app's helpers: `MenuItem`, `TabItem`, `ComboboxOption`, `FieldControl`, `SelectProps`,
  `RadioGroupProps` (typed lint of app components: tarol-components skill).
* Test recipe: axe right after a change of `variant` (or any colour) can report `color-contrast` on a `Button` whose
  background is still in its transition. Render the test inside `<ThemeRoot motion="reduce">` (or emulate
  `reducedMotion: 'reduce'` in Playwright); never wait a fixed time before axe.
