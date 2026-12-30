# Step 45: what Tarol Meridian still worked around

Tarol Meridian carried workarounds for faults of these packages after step 43. Each fault was reproduced by a test first. Labels as in the
[philosophy](../architecture/philosophy.md).

## 1. What was wrong, and what is fixed **[verified]**

| # | Fault | Now |
|---|---|---|
| 1 | The list of a `Combobox` was cut off near the bottom of the window, and the arrow keys left the part of it that can be seen | it opens above the input where there is no room below, takes the roomier side of a window lower than 40rem, and scrolls to the option the arrows are at |
| 2 | The menu of a `MenuButton` with 40 entries was longer than the window (1,591 of 768 px) and did not scroll | it is less than half the window high and scrolls |
| 3 | An Escape that closed the list of a `Combobox`, or emptied its text, closed the dialog around it too: everything typed there was gone | that Escape stays in the box; the next one closes the dialog |
| 4 | A long word in the heading of a `Dialog` or a `DetailLayout` made it wider than a phone (904 of 320 px) | it breaks inside the word |

## 2. Every public API and behaviour change

No new API.

### `@clorat/tarol-design`

* **Behaviour**, `Combobox`: calls `preventDefault()` on an Escape it uses. An app's own Escape handler above it sees `defaultPrevented`.
* **Behaviour**, `Combobox`: an Escape empties the text only after the list was open since the box got the focus. Before, the first Escape in a
  box that nobody had used took its choice away; in a dialog that starts at such a box, which now stays open, a save would have sent that.
* **Behaviour**, `Combobox`: `flip-block` in every window; below 40rem of height the list is on the side with more room, also when a short
  one would fit below. The side is not limited to that room above 40rem: there half the window always holds its 16rem.
* **Behaviour**, `MenuButton`: at most `min(24rem, 50vh − control height)` high. Meridian's own rule, `min(24rem, 60vh)`, was still cut off
  with the button in the middle of a low window (389 of 330 px): neither side has 60vh there.
* **Behaviour**, `Dialog`: the heading has `overflow-wrap: anywhere`.

### `@clorat/tarol-components`

* **Behaviour**, `DetailLayout`: the heading has `overflow-wrap: anywhere`.

## 3. Tests **[verified]**

In Chromium, the only browser of the suites; Firefox and Safari were not tried **[unverified]**.

| Test | Where |
|---|---|
| the active option in view, the list above, below and in a window of 330 px; the three Escapes, and the one in a box that was not used; 40 menu entries at seven places; the dialog's heading at 320 px | `tarol-design/test/small-window.test.ts` |
| the detail's heading at 320 px | `tarol-components/test/detail.test.ts` |

## 4. Sizes

gzip **[verified]**, no budget raised:

| Bundle | Before | After | Limit |
|---|---|---|---|
| `Combobox` | 3.29 kB | 3.52 kB | 4.8 kB |
| `MenuButton` | 1.71 kB | 1.80 kB | 2 kB |
| `Dialog` | 1.93 kB | 1.95 kB | 2 kB |
| tarol-design, everything | 21.43 kB | 21.68 kB | 22 kB |

## 5. Skill evaluation checklist

| Skill | Task | Expected | Mistakes to avoid |
|---|---|---|---|
| tarol-design | "A picker in a dialog; Escape must not close the dialog while the list is open" | `Combobox` in `Dialog`, nothing else | an own key handler, `dismissible={false}` |
| tarol-design | "A menu of thirty commands" | `MenuButton` with all items | an own `max-height` on `.t-menu` |
