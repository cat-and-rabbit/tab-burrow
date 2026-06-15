# Store screenshot assets

HTML mockups for the Chrome Web Store listing screenshots. Each
`screenshot-*.html` is one promotional slide built at **exactly 1280×800** (the
Chrome Web Store screenshot size) using the real extension colors and UI styling.
Open a file in Chrome, capture it, and upload the PNG to the listing.

Both languages are provided (the listing is published as **English (default) +
Japanese**). `.html` = Japanese, `.en.html` = English. The shared look lives in
`store.css`.

| Story | Japanese | English |
| --- | --- | --- |
| One click archives only the tabs you haven't viewed | `screenshot-1-oneclick.html` | `screenshot-1-oneclick.en.html` |
| Time/age-based selection + scheduled cleanup (the OneTab differentiator) | `screenshot-2-time.html` | `screenshot-2-time.en.html` |
| Archive-before-close, restore one / group / new window | `screenshot-3-restore.html` | `screenshot-3-restore.en.html` |
| Search the archive, export/import as JSON | `screenshot-4-manage.html` | `screenshot-4-manage.en.html` |
| 100% local, no transmission, no tracking | `screenshot-5-privacy.html` | `screenshot-5-privacy.en.html` |

The store requires **at least one** screenshot; up to 5 are allowed. Each
language fills all 5 slots: upload the `.en.html` captures under the English
(default) listing and the `.html` captures under the Japanese localized listing.

Upload-ready PNGs live in `png/` (`<name>.ja.png` / `<name>.en.png`), all
exactly 1280×800. Regenerate them after editing any slide with:

```sh
npm run shots
```

This drives a locally installed Chrome headless with
`--force-device-scale-factor=1`, so the output is always 1280×800 even on a
HiDPI/Retina display. Override the browser with `CHROME_BIN=/path npm run shots`.
The script is `scripts/capture-screenshots.mjs` (no extra dependencies).

## Capture manually at exactly 1280×800

If you prefer not to use the script (DevTools node capture):

1. Open the `.html` file in Chrome (`File > Open File…`, or drag it in).
2. Open DevTools (`Cmd/Ctrl+Option/Alt+I`).
3. Open the Command Menu (`Cmd/Ctrl+Shift+P`), type **Capture node screenshot**.
4. In the Elements panel, select the `<div class="slide">` element first, then run
   the command. Chrome saves a PNG that is exactly 1280×800 regardless of window
   size or zoom.

Alternative (device mode): DevTools → toggle device toolbar
(`Cmd/Ctrl+Shift+M`) → set a responsive size of **1280×800** with **device pixel
ratio = 1** → ⋮ menu → **Capture screenshot**. Keep DPR at 1 so the output is
1280×800 and not a 2× upscaled image the store will reject.

## Editing the copy

Headlines and bullets are plain text in each file's `.copy` block — edit them
directly. Colors and components are shared in `store.css`.

## Publishing both languages

In the Developer Dashboard, set the **default language to English** and add a
**Japanese** localized listing. Upload the `.en.html` captures to the English
listing and the `.html` captures to the Japanese listing. Each locale also gets
its own localized detailed description (drafts in `../STORE_LISTING.md`). If a
viewer's Chrome language has no localized listing, the English default is shown.

> These are mockups for the store listing, not the shipped UI. Keep them roughly
> in sync with the real popup/Options/Archive screens if the UI changes. To
> tweak copy, edit the `.copy` block (and mock labels) in each file.
