---
name: tarol-scan
description: >-
  Use when an input is typed or scanned as a barcode or QR code in a Tarol app: a hardware scanner (Zebra DataWedge in
  keyboard mode, USB or Bluetooth scanners) or the phone's camera in a PWA. Covers ScanField (@clorat/tarol-components),
  ScanInput (@clorat/tarol-design), the manifest's `hints` `scan` and `scans` formats (Tarol-Language `scan`), and how
  CommandForm picks it. Do not add a barcode library or a native wrapper for this, and do not hand-roll getUserMedia.
---

# Scanning codes with Tarol (type, wedge, camera)

## Rules

* The model decides: `value BikeCode: String (length 1..20) scan "qr_code", "code_128"` (Tarol-Language `scan`, D-68) makes
  every input of that value a scan field. The UI manifest then says `hints.<command>.<input> = 'scan'` and
  `scans.<command>.<input>.formats`. `ScreenApp`'s `CommandForm` renders a `ScanField` for it, so there is nothing to
  write.
* A scan field is a **text field first**. Typing always works, and so does a scanner in keyboard mode, which types the code
  and sends Enter. In a scan field, Enter moves the focus to the next field and does **not** send the form; the submit
  button does.
* "Scan" (the camera) is offered only when all of these hold:
  * the browser has `BarcodeDetector` with one of the wanted formats (Chrome and Edge on Android do; desktop Chrome on
    Windows and Linux, Firefox and Safari don't);
  * the page can call `getUserMedia` (a secure context: HTTPS or localhost);
  * the device has a touch pointer, unless `camera` is set.
* The camera dialog uses the back camera, looks at a frame every 200 ms, fills the field with the first code it reads and
  closes. Every camera track stops when it closes, is cancelled or the field goes away.
* Formats are the Barcode Detection API's names (`qr_code`, `ean_13`, `code_128`, `data_matrix`, …). An empty list means
  every format the browser has. The server checks the value like any text; the formats only narrow the camera.

## Example

A hand-written form (outside `ScreenApp`) with the generated rules:

```svelte
<script lang="ts">
  import { ChangeForm, ScanField } from '@clorat/tarol-components';
  import { changeForm } from '@clorat/tarol-svelte';
  import { requests, rules } from '$lib/api';
  import { app } from '$lib/tarol/screens';

  const form = changeForm(requests.countRide, { bike: '' }, { rules: rules.countRide });
</script>

<ChangeForm {form} submitLabel="Count ride">
  <ScanField {form} path="bike" label="Bike" formats={app.scans.countRide.bike.formats} rules={rules.countRide.bike} />
</ChangeForm>
```

`ScanInput` (`@clorat/tarol-design`) is the same control without a form. Its props: `bind:value`, `formats`, `camera`,
`labelHidden` (where a heading says the question already), `onscan(code)`, plus every attribute of an `<input>`. `onscan` is
called when an entry is complete: the camera read a code, or Enter ended one (a scanner's or a typed one). A card with one
field saves there: `<ScanInput label={question} labelHidden bind:value onscan={save} />`.

On a Zebra device, DataWedge in keystroke mode with an Enter suffix types into the field like a keyboard. The field
needs no code for that.

## Common mistakes

| Mistake | What happens |
|---|---|
| A plain `TextField` for a code a scanner types | its Enter submits the form after the first field, half filled |
| An `Int` or `Long` for an EAN | leading zeros are lost; `tarol check` refuses `scan` on a non-`String` value |
| Expecting "Scan" on a Windows or Linux desktop | not offered: no `BarcodeDetector` there; type or use a wedge scanner |
| Expecting "Scan" over plain HTTP on a phone | not offered: `getUserMedia` needs a secure context |
| Formats the browser lacks (`formats={['aztec']}`) | not offered; the field is typed only |
| `onkeydown` on `ScanInput` to catch a scanner's Enter | never called: the field's own handler replaces it; use `onscan` |
| Keeping a `MediaStream` open yourself | the camera light stays on; let `ScanInput` own the stream |

## Notes

* No dependency: no zxing or other polyfill (SV-49). Where `BarcodeDetector` is missing, typing and wedge scanners still
  work.
* Texts `ui.scan`, `ui.scanning`, `ui.scanFailed` are in the `en` and `de` catalogues. A camera that can't open (denied,
  missing, in use) says so in the dialog, and the field stays typeable.
* The camera dialog is a native modal `<dialog>`: focus moves into it, Escape cancels, and focus returns to "Scan".
