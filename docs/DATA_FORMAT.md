# Iris data format

All artwork is stroke-skeleton data in a 100-unit em box (x right, y DOWN). The engine
(`web/js/core.js`) turns it into outlines, so every tweak (weight, serif, circle badge,
shadow...) works on every glyph and icon.

## Points
- `[x, y]` a point.
- `["arc", cx, cy, rx, ry, a0, a1]` elliptical arc expanded into points. Angles in degrees,
  0 = right (+x), 90 = down (+y), angles increase clockwise on screen. a0 -> a1 direction is
  the walk direction (a1 < a0 walks counter-clockwise on screen).
- `["cub", x1, y1, x2, y2, x3, y3]` cubic curve from the last point to `x3, y3`, with two control
  points as in SVG `C`. Use it for script letters and swashes.
- `["comma", cx, cy]` a comma-shaped mark. A fourth item, `1`, turns it upside down. It is the only item of its stroke.
- `"z"` as the LAST item closes the polyline into a loop.

## Glyphs (`web/data/glyphs-*.js`)
```js
Object.assign(window.IRIS_GLYPHS = window.IRIS_GLYPHS || {}, {
  A: { w: 64, s: [ [[8,75],[32,15],[56,75]], [[17,55],[47,55]] ] },
  O: { w: 70, s: [ [["arc",35,45,27,30,0,360]] ] },
});
```
- `w` = advance width (typically 40-80). Keep all strokes inside x = 8 .. w-8.
- `s` = list of strokes; each stroke is a polyline of points (centre line of the pen).
- Vertical guides: capTop/ascender y=15, xHeight y=42, baseline y=75, descender y=95.
- Capitals: baseline 75, top 15. Lowercase: x-height 42 (ascenders reach 15, descenders reach 95).
- Vertical stems should END exactly on a guide line (y=15, 42, 75, 95): the engine auto-adds
  serifs to open-stroke ends that sit on a guide and run steeply vertical.
- Round letters: use `arc` items (full circle = `["arc",cx,cy,rx,ry,0,360]`, one stroke, no "z" needed).
- `k` = optional pen scale for one glyph, such as `0.6` for a superscript figure.
- A full circle with a radius of 5 or less is a dot. The engine draws it as a shape whose size follows
  the weight, so its own radius only matters for its proportion to other dots.
- Capitals, x-height and baseline stay at the same height in every weight: strokes grow inwards.
- A stroke that ends on another stroke joins it there. Let it end on the centre line of that stroke.
- Default pen is ~8 units wide, so keep strokes >= 14 units apart or counters will fill in.

## Icons (`web/data/icons-*.js`)
```js
(window.IRIS_ICON_SETS = window.IRIS_ICON_SETS || {})["Category Name"] = ({
  heart: { l: "Heart", t: "love like favorite", s: [ ["f", [50,86],[14,48], ["arc",30,34,16,16,180,360], ["arc",70,34,16,16,180,360],[86,48],"z"] ] },
});
```
- key = kebab-case id. `l` = label, `t` = space separated search tags, `s` = shapes.
- Shapes:
  - `["s", pt, pt, ...]` stroked polyline (add `"z"` last to close).
  - `["f", pt, pt, ..., "z"]` filled polygon (no outline).
  - `["c", cx, cy, r, fill]` circle; fill 1 = solid disc, 0 = ring (stroked).
  - `["r", x, y, w, h, fill]` rectangle; fill 1 = solid, 0 = stroked outline.
  - `["p", d, viewW, viewH, role]` filled SVG path. `d` is path data in a `viewW` by `viewH` box, scaled to fit.
  - `["sp", d, viewW, viewH, role]` stroked SVG path, drawn with the current pen.
- `role` is optional: `"@body"`, `"@head"` or `"@detail"`. Duotone and the part controls use it.
- Draw inside x,y = 12 .. 88 so there is room for badge/shadow. Mostly outline-style icons
  (stroke width default 8) with a few solid accents; icon should read clearly at 24px.

## Names and font codes
- `web/data/icon-codes.js` gives each icon its font code. Run `node tools/gen-codes.js` after you add icons.
  Never change, reuse or remove a code: published kits depend on them. `npm run check` fails if one moves.
- `web/data/icon-aliases.js` lists other names for an icon, so one drawing is stored once.
  `node tools/gen-aliases.js <folder>` rebuilds it from an unpacked `@fortawesome/fontawesome-free` package.
- `by` names the project an icon's artwork comes from (`iris`, `fa`, `lucide`, `phosphor`, `tabler`, `mdi`).
  Leave it out when the artwork is a plain copy from Font Awesome, Lucide or Simple Icons.
- Artwork from another project must be listed in `web/js/licenses.js` and `THIRD_PARTY_NOTICES.md`.
