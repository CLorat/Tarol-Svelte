# @clorat/tarol-design

The design system of [tarol-svelte](https://github.com/CLorat/Tarol-Svelte): CSS custom-property tokens, light and dark
themes, two densities, a de/en message catalogue, and accessible Svelte 5 primitives on native elements. It does not
depend on any Tarol package, and nothing applies outside `ThemeRoot` (no global reset).

```svelte
<script lang="ts">
  import '@clorat/tarol-design/tokens.css';
  import { Button, Dialog, TextField, ThemeRoot, de } from '@clorat/tarol-design';
  let open = $state(false);
  let title = $state('');
</script>

<ThemeRoot locale="de" messages={de} density="compact">
  <TextField label="Titel" bind:value={title} required />
  <Button onclick={() => (open = true)}>Löschen</Button>
  <Dialog bind:open title="Auktion löschen">…</Dialog>
</ThemeRoot>
```

| Part | What |
|---|---|
| `tokens.css` | `--t-color-*`, `--t-space-*` (× density), `--t-radius-*`, `--t-text-*`, `--t-shadow-*`, `--t-duration-*` (0 under reduced motion and with `motion="reduce"`); scoped to `.t-root` |
| `ThemeRoot` | `theme` (`auto`/`light`/`dark`), `density`, `motion` (`auto`/`reduce`: duration tokens 0), `locale`, `messages` (catalogues, tried in order), the toast region |
| Primitives | `Button`, `Field`, `TextField`, `NumberField`, `DateField` (native date input, ISO value), `Checkbox` (a consent: box, label, hint, error), `PhotoInput` (take or pick one photo: preview, camera on touch devices, `maxSide` scaling, a stored photo kept unless another is chosen, `compact` without the empty preview), `ScanInput` (a code typed, from a keyboard scanner whose Enter moves on, or read by the camera with `BarcodeDetector` on a touch device; `onscan` for each), `Select` (native select with a placeholder), `RadioGroup` (fieldset of radio buttons), `Dialog` (native `<dialog>`), `Toaster`/`getToasts`, `Spinner`, `Skeleton`, `VisuallyHidden` |
| Widgets (WAI-ARIA APG, on `popover`) | `Combobox` (list autocomplete; `filter={false}` + `onquery` for a server search), `MenuButton` (actions; a letter moves to the next one that begins with it, and it stays in the window with long ones), `Tabs` (automatic activation; `keep` panels alive, `actions` beside the tabs), `SplitPane` (two panes and a movable divider: mouse, touch, keys; `only` one of them) |
| Windows | `Undock` (any part of a page in a browser window of its own: same styles, theme, texts, contexts and state; closing it brings the part back), `UndockTabs` (tabs with that button) |
| Messages | `en` (default), `de`; `getMessages()` → `t(id, params)`, `t.has?.(id)` (exact id, no fallback); backend codes (`Range`, `Auth.Forbidden` …) are message ids |

Theme an app by overriding tokens: `.t-root { --t-color-accent: #0f766e; }`. Every text and UI token pair meets WCAG 2.2
AA contrast in both themes (checked in CI).

Size (gzip, compiled with their CSS): tokens.css 0.93 KB, Dialog 1.76 KB, Button 1.26 KB, TextField 1.74 KB, DateField
1.79 KB, Combobox 2.99 KB, MenuButton 2.87 KB, Tabs 1.90 KB, SplitPane 2.09 KB, Undock
4.69 KB, UndockTabs 6.90 KB, ThemeRoot with Toaster and the English catalogue 2.58 KB.

Licence: AGPL-3.0-only, or a commercial licence from the copyright holder.
