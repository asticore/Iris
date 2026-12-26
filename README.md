# Iris

Tweakable base icons and alphabet. Author each glyph once as a stroke skeleton; the portal
restyles **all** of them at once and exports the result.

**Portal:** `web/` (static, no build). Open `web/index.html` or `npm start`.

## What you can tweak (applies to every icon / letter)
- Weight, end caps, corner style, color
- Icons: outline, solid or duotone, rotate, flip
- Type: **serifs** (size/thickness), contrast, slant, width, letter spacing, kerning
- **Badge** (icons only): circle / rounded square / square, any color
- **Flat shadow** (icons only): single offset or long sweep, color, angle, length, opacity
- 62 typeface presets, [measured letter by letter against open fonts](docs/PRESETS.md), and icon presets. State is remembered in localStorage

## What is included
- 4,674 icons that answer to 5,626 names. Every Font Awesome Free name works, brands included.
- Latin with accents, Greek and Cyrillic letters, figures, punctuation, currency signs and symbols.

## What you can export
| Thing | Formats |
|---|---|
| One icon | SVG, PNG (any size), WebP, JPG, copy SVG |
| Icons: all, the current search, or only the ones you pick | `.otf` icon font, **kit zip** (`.otf` and `.woff`), SVG zip |
| Typeface | family zip with all nine weights (`.otf` and `.woff`), optional italics and width families, preview SVG/PNG |

Pick icons with **Pick icons for a kit** above the grid. A 50-icon kit is about 130 KB.
Large exports run in the background and can be cancelled.

### FontAwesome-style reference files
The kit zip ships a reference file, so you use icons like FontAwesome:

```html
<link rel="stylesheet" href="iris.css">
<i class="iris iris-heart"></i>
<!-- or one script tag, with the font embedded: -->
<script src="iris-kit.js"></script>
<!-- or SVG sprite: -->
<svg><use href="iris-sprite.svg#heart"/></svg>
```
Typeface kits include `<name>.css` and `<name>-kit.js` (`class="<name>"`).
Icon fonts are single-colour, so badges and shadows appear only in SVG, sprite and image exports.
Each icon keeps the same font code in every export, so you can replace a kit without changing your pages.
Codes changed once, in v0.2.0, so replace the CSS and the font together when you update an older kit.

## Add icons or letters
Data lives in `web/data/*.js` as 100-unit stroke skeletons. See [docs/DATA_FORMAT.md](docs/DATA_FORMAT.md).
Then run `node tools/gen-codes.js` to give new icons a font code, and `npm i && npm run check`.
`npm run test:ui` drives the portal in Chromium (run `npx playwright install chromium` once first).
Both checks run on every pull request.

## Layout
- `web/js/core.js` stroke -> outline engine, serifs, SVG composer
- `web/js/outline.js` merges shapes and fits smooth curves for the exported outlines
- `web/js/export.js` fonts, CSS/kit/sprite, raster, zip
- `web/js/worker.js` runs large exports in the background
- `web/js/licenses.js` credits written into each export
- `web/js/app.js` UI
- `.github/workflows/pages.yml` GitHub Pages deploy (`web/`)

## Licences
Iris's code and own drawings are MIT. The icon set also includes artwork from Font Awesome Free (CC BY 4.0),
Lucide (ISC), Phosphor and Tabler (MIT), Material Design Icons (Apache 2.0) and Simple Icons (CC0). [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) has the full notices,
and every export carries the credits it needs.

Typefaces you export are yours to license. The default choice is the SIL Open Font License, and its text goes in the zip.

Brand logos are trademarks of their owners. An export of all icons leaves them out unless you tick **Include brand logos**.
