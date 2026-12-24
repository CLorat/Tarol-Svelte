# Step 30: Tarol Workbook's requests

Tarol Workbook (the warehouse's checklist tool, used on phones) wrote down where it had to work around these packages
(`docs/upstream-suggestions.md` there). The owner asked for the recommended set on 2026-12-24 ("do the full recommended set
upstream"). Workbook's other suggestions are not part of this step.

## 1. What changed

| Request | Package | Change |
|---|---|---|
| WS-6: `ScreenApp`'s menu pushes the page below the fold on a phone | `@clorat/tarol-components` | **`ScreenApp` `navPosition`**: `side` (default, as before) or `bottom`, passed to `AppShell`, which had it already. |
| WS-16: a scan field repeats the question its card is headed with | `@clorat/tarol-design` | **`ScanInput` `labelHidden`**: the label is hidden visually and stays the input's name and the camera dialog's title. |
| WS-17: `onscan` fires for the camera only | `@clorat/tarol-design` | **`ScanInput` `onscan` for Enter too**: a keyboard scanner's closing Enter (or a typed one) calls it with the code, after the focus moved on. An empty field reports nothing. |
| WS-18: `ScreenApp` refuses the generated `shapes` once the model has a photo | `@clorat/tarol-codegen` | **`fields: {}` on a file view's shape**, as `ReadShape` requires of every read. |
| WS-20: `PhotoInput`'s empty preview box takes a phone's screen per question | `@clorat/tarol-design` | **`PhotoInput` `compact`**: the preview shows only once there is a photo. |

No backend change, no dependency.

## 2. Breaks

- **`ScanInput` `onscan`** is called in more cases than before: an app that did something only for the camera now does it for
  Enter as well. The browser can't tell a scanner's keys from typed ones. `ScanField` touches its path in it, which leaving the
  field did already.
- **tarol-codegen**: a client with a file view differs by `fields: {}` per file view, so `--check` fails until it is
  regenerated.

## 3. Measurements **[verified]**

| Bundle | Before (gzip) | After (gzip / brotli) | Budget |
|---|---|---|---|
| tarol-design `ScanInput` | 4.96 kB | 5.18 kB | 5.5 kB |
| tarol-design `PhotoInput` | 3.90 kB | 3.96 kB | 4 kB |
| tarol-design everything | 16.46 kB | 16.66 kB | 17 kB |
| tarol-components `ScreenApp` | 32.55 kB | 32.56 / 27.16 kB | 33 / 27.5 kB |

"Before" is from the notes of steps 28 and 29. No budget is raised. `labelHidden` was first a prop of `Field`, which put
`TextField` (2.21 kB, budget 2.1 kB) and `DateField` (2.08 kB, budget 2 kB) over theirs, so it is `ScanInput`'s alone.

## 4. Tests **[verified]**

- tarol-design: the hidden label (1 × 1 px, still the accessible name, axe); Enter calls `onscan` once with the code and moves
  on without sending; Enter in an empty field reports nothing; the camera's code is reported once; `compact` without and with
  a photo (axe).
- tarol-components: `ScreenApp` with `navPosition="bottom"` at 360 × 740: the menu ends at the viewport's bottom, the page
  above it (axe).
- tarol-codegen: the file view's shape has `fields`.

Deliberate breaks, each caught and then reverted: no `onscan` on Enter, `onscan` for an empty field, the label's class left
out, the preview always shown, `navPosition` not passed on.

## 5. Skill evaluation checklist

- Task: "a card with one scan field that saves as soon as a code is scanned" → `<ScanInput label={question} labelHidden
  onscan={save} />`. Mistakes to avoid: listening to `keydown` on the form; a shortened label for screen readers.
- Task: "the app is used on phones, the menu at the thumb" → `<ScreenApp navPosition="bottom" …>`. Mistake to avoid: CSS on
  `.t-shell-*`.
- Task: "ten photo questions on one page" → `PhotoInput compact`. Mistake to avoid: hiding `.t-photo-preview` with CSS.
