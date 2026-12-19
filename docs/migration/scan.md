# Step 28: a field that is typed or scanned (S-21)

The owner's design (2026-12-19):
- "Okay on Basic needs pwa already has all i need": a PWA, no native wrapper.
- "If WE are in Android WE would Support scan by Barcode Video and typing. on Windows Linux WE would only do typing. on
  Zebra WE could use datawedge to input."
- "First WE Design how IT would Look in tarol-language", then "both, values first, scan by later".

Tarol-Language built the model side as D-68 (PR #52, merged). `scan` on a `String` value or input writes
`hints.<command>.<input> = 'scan'` and `scans.<command>.<input>.formats` into the UI manifest; the generated C# is unchanged
**[verified by reading]** (`examples/rentals/ui/src/lib/tarol/screens.ts` at Tarol-Language `main` `7bebb9e`):

```ts
hints: { startRental: { bike: 'scan', note: 'multiline' } },
scans: { startRental: { bike: { formats: ['code_128', 'qr_code'] } } },
```

This step adds the field. The owner asked for it on 2026-12-19 ("implement both then merged and release").

## 1. What changed

| Package | Change |
|---|---|
| `@clorat/tarol-design` | **`ScanInput`**: a labelled text input (`Field`) with "Scan" beside it.<br>**Enter**: in the input, Enter moves the focus to the next control of its form (or blurs it) instead of submitting. A scanner in keyboard mode ends its code with Enter (Zebra DataWedge's usual suffix), and without this the first scan would send a half-filled form.<br>**When "Scan" shows**: only where scanning works: `BarcodeDetector` exists, `BarcodeDetector.getSupportedFormats()` has one of `formats` (any format when `formats` is empty), and `navigator.mediaDevices.getUserMedia` exists (a secure context). By default it also needs a touch pointer (`pointer: coarse`); `camera` overrides that.<br>**The camera dialog**: a `Dialog` named by the label. It uses the back camera (`facingMode: { ideal: 'environment' }`, no audio) and runs `detect()` on the video every 200 ms with at most one call in flight. The first code fills `value`, calls `onscan(code)` and closes. On close, cancel or unmount every track stops and the timer clears. A camera that can't open says `ui.scanFailed` in the dialog's status.<br>**Texts**: `ui.scan`, `ui.scanning`, `ui.scanFailed` (en, de), kept out of the primitives' fallback `uiEn` as the photo texts are. |
| `@clorat/tarol-components` | **`ScanField`**: `ScanInput` bound to a `changeForm` path, with the rules' bounds in the message. It is touched on blur and after a scan, and checked while typing once it shows an error, as a text field is.<br>**Model and form**: `FieldKind` adds `'scan'`, and `fieldKind(textShape, 'scan')` returns it. `ScreenAppModel.scans?` holds the formats per command and input. `CommandForm` renders a `ScanField` for a `scan` hint with the formats of `app.scans`; an input override still replaces it. |

No backend change. No dependency: there is no zxing or other polyfill, so where `BarcodeDetector` is missing (desktop
Chrome on Windows and Linux, Firefox, Safari) the field is typed, which the owner wants on desktops anyway (SV-49).

## 2. Measurements **[verified]**

`pnpm size` on this branch against step 27 (`ScreenApp`) and `main` (the rest); brotli of the bundles with Node's zlib:

| Bundle | Before (gzip) | After (gzip / brotli) | Budget |
|---|---|---|---|
| tarol-design `ScanInput` (with Field, Button and Dialog) | — | 4.96 / 4.30 kB | 5.5 kB (new) |
| tarol-design `ThemeRoot` | 3.83 kB | 3.88 / 3.30 kB | 3.9 kB |
| tarol-design everything | 14.95 kB | 16.33 / 14.07 kB | 17 kB (was 16 kB) |
| tarol-components `ScreenApp` | 32.14 / 26.89 kB | 32.48 / 27.11 kB | 33 / 27.5 kB (were 32.5 / 27 kB) |
| tarol-components `CommandForm` | 8.16 kB | 8.38 kB | 8.5 kB |

`TextField` stays at 2.09 kB: the scan texts are not in `uiEn`. The raises are SV-48.

## 3. Tests **[verified]**

- **tarol-design** (`primitives.test.ts`, `ScanInput`, 5 tests):
  - no `BarcodeDetector` means no "Scan", and the field passes axe;
  - a keyboard entry with Enter moves to the next field and doesn't submit;
  - the camera: a fake `BarcodeDetector` and a canvas stream (`captureStream`) as the camera. The second frame's code fills
    the field, the dialog closes, `getUserMedia` got the back camera, the detector got the wanted formats, and the track is
    `ended`. The dialog passes axe;
  - cancel stops the track, and a refused camera says so;
  - formats the browser lacks, or a fine pointer without `camera`, mean no "Scan".
- **tarol-components**:
  - `fieldKind(text, 'scan')` is `'scan'`;
  - `screen-app.test.ts` with `scan`: startRental's bike takes a keyboard entry ending in Enter without sending. On a touch
    device, "Scan" reads `B-5` with the manifest's formats `['code_128', 'qr_code']`, and the change sends
    `{ bike: 'B-5' }`. Passes axe.

Deliberate breaks, each caught and then reverted:
- Enter not handled: the keyboard test fails (the form was sent);
- the detector built without the formats: the camera test fails;
- tracks not stopped: the camera and cancel tests fail;
- "Scan" offered without detection: the unsupported tests fail.

## 4. Breaks

None for apps. `FieldKind` gains a member, so a `switch` over it that claims to be exhaustive needs a `'scan'` case (the type
is exported). `ScreenAppModel.scans` is optional.

## 5. Not built

- Scanning a reference by its key (`to: Bin scan by code`) and a screen opened by a scan (`scan opens …`): later
  Tarol-Language decisions (D-68's list).
- Continuous scanning of several codes into a list.
- A torch button, and choosing among several cameras.

## 6. Skill evaluation checklist (tarol-scan)

- Task: "let staff scan the bike code on Android, type it on the desktop" → nothing to write with `scan` in the model and
  `ScreenApp`. Mistakes to avoid: adding a barcode library, a native wrapper, or a hand-written `getUserMedia` loop.
- Task: "a Zebra scanner submits the form after the first field" → use `ScanField`/`ScanInput`, whose Enter moves on.
  Mistake to avoid: a `TextField` with `onkeydown` that submits.
- Task: "a hand-written form with a scanned input" → `<ScanField {form} path="bike" formats={app.scans.countRide.bike.formats}
  rules={rules.countRide.bike} />`.
- Task: "why is there no Scan button on my laptop" → no `BarcodeDetector` on desktop Chrome for Windows or Linux, or no touch
  pointer (`camera` overrides that), or not HTTPS.
