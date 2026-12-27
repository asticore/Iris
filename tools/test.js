// node tools/test.js : engine, brand lock, multilingual scripts, per-letter overrides + font export smoke test
global.window = global.self = global;
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const dataDir = path.join(__dirname, '../web/data');
['glyphs-upper.js', 'glyphs-lower.js', 'glyphs-misc.js', 'glyphs-latin-ext.js', 'glyphs-cyrillic.js', 'glyphs-greek.js', 'glyphs-symbols.js', 'glyphs-styles.js', 'glyphs-pixel.js'].forEach((f) => {
  if (fs.existsSync(path.join(dataDir, f))) require(path.join(dataDir, f));
});
fs.readdirSync(dataDir).filter((f) => /^icons-|^icon-/.test(f)).forEach((f) => require(path.join(dataDir, f)));
require('../web/js/data.js');

global.opentype = require('opentype.js');
const C = require('../web/js/core.js'); global.IrisCore = C;
global.IrisOutline = require('../web/js/outline.js');
require('../web/js/licenses.js');
global.JSZip = require('../web/vendor/jszip.min.js');
require('../web/js/export.js'); const X = global.IrisExport;

// 1. Test multi-weight + Italics family export
const st = C.withDefaults({ serif: true, serifStyle: 'bracketed', weight: 8, contrast: 0.65 });
const famAll = X.buildFamily('Test', window.IRIS_GLYPHS, st, { designer: 't' });
assert.strictEqual(famAll.length, 9, 'default 9 upright weights');

const famWithItalics = X.buildFamily('Test', window.IRIS_GLYPHS, st, { designer: 't' }, { weights: [400, 700], includeItalics: true });
assert.strictEqual(famWithItalics.length, 4, '400, 400i, 700, 700i');
assert.strictEqual(famWithItalics[1].italic, true);
const parsedIt = opentype.parse(famWithItalics[1].font.toArrayBuffer());
assert(parsedIt.tables.os2.fsSelection & 0x01, 'Italic OS/2 flag set');
const tCss = X.typeCss('Test', 'test', famWithItalics);
assert(tCss.includes('font-style:italic'), 'CSS includes italic @font-face');

// 2. Test multilingual script filtering (Latin + Composed + Cyrillic + Greek)
const allActive = C.filterGlyphsByScripts(window.IRIS_GLYPHS, { latin: true, 'latin-ext': true, cyrillic: true, greek: true });
const latinOnly = C.filterGlyphsByScripts(window.IRIS_GLYPHS, { latin: true, 'latin-ext': false, cyrillic: false, greek: false });
assert(Object.keys(allActive).length > 350, 'multilingual glyph count > 350');
assert(latinOnly.A && latinOnly['\u2019'] && !latinOnly['é'] && !latinOnly['Ж'] && !latinOnly['Ω'] && !latinOnly['Ў'] && !latinOnly['ά'], 'latin-only keeps punctuation and drops other scripts');
assert(allActive['Ж'] && allActive['Ω'] && allActive['é'], 'Cyrillic, Greek, and composed Latin-Ext present');

// 3. Test per-letter / per-element serif toggle override
const resE1 = C.glyphPolys(window.IRIS_GLYPHS.E, { serif: true });
assert(resE1.anchors.length >= 4, 'E has stem and beak anchors');
const firstId = resE1.anchors[0].id;
const resE2 = C.glyphPolys(window.IRIS_GLYPHS.E, { serif: true, glyphOverrides: { E: { serifs: { [firstId]: false } } } }, 'E');
assert.strictEqual(resE2.anchors[0].active, false, 'per-element serif override turned anchor off');
const ink = (polys) => window.IrisOutline.union(polys).reduce((sum, p) => sum + C.area(p), 0);
assert(ink(resE2.polys) < ink(resE1.polys) - 10, 'the letter loses ink when a serif is toggled off');

// 4. Test Brand 1:1 Lock (never mutates logo silhouette when weight/slant/fillMode/rotate change)
assert(window.IRIS_ICONS.github && window.IRIS_ICONS.google, 'github and google brand icons exist');
const ghDefault = C.iconPolys(window.IRIS_ICONS.github, { weight: 8 });
const ghExtreme = C.iconPolys(window.IRIS_ICONS.github, { weight: 20, cap: 'square', join: 'bevel', contrast: 0.8, slant: 25, widthScale: 1.5, fillMode: 'solid', rotate: 90, flipH: true });
assert.strictEqual(ghDefault.svgD, ghExtreme.svgD, 'Brand svgD is 100% locked against shape sliders');
const ghBadged = C.composeSvg(ghExtreme, { badge: 'circle', badgeColor: '#181717', color: '#ffffff' });
assert(ghBadged.includes('<circle') && ghBadged.includes('clipPath'), 'Brand still accepts circle badge');

// 5. Multi-part Icon Anatomy, FA Parity, Miter Joins, Duotone & Stroke Dash tests
const chevDown = window.IRIS_ICONS['chevron-down'];
const chevRight = window.IRIS_ICONS['chevron-right'];
const arrowUp = window.IRIS_ICONS['arrow-up'];
const catIcon = window.IRIS_ICONS['cat'];
const octoIcon = window.IRIS_ICONS['octopus'];
assert(chevDown && chevRight && arrowUp && catIcon && octoIcon, 'core test icons exist');

const sharpChev = C.iconPolys(chevDown, { fillMode: 'outline', weight: 7.5, cap: 'square', join: 'miter' }, 'chevron-down');
const bevelChev = C.iconPolys(chevDown, { fillMode: 'outline', weight: 7.5, cap: 'square', join: 'bevel' }, 'chevron-down');
const maxY = (polys) => Math.max(...polys.flatMap((p) => p.map((pt) => pt[1])));
assert(maxY(sharpChev.polys) > maxY(bevelChev.polys) + 1.0, 'miter join produces sharper pointed chevron tip than bevel');

const arrowDuo = C.iconPolys(arrowUp, { fillMode: 'solid', weight: 10, partStyle: 'two-color', color: '#111827', secondaryColor: '#38bdf8' }, 'arrow-up');
assert(arrowDuo.polys.length > 0 && arrowDuo.secPolys.length > 0, 'arrow-up splits head and shaft across primary and secondary layers');
const arrowDuoSvg = C.composeSvg(arrowDuo, { partStyle: 'two-color', color: '#111827', secondaryColor: '#38bdf8', secondaryOpacity: 0.9 });
assert(arrowDuoSvg.includes('#38bdf8') && arrowDuoSvg.includes('#111827'), 'composeSvg renders both two-color layers');

const octoStubby = C.iconPolys(octoIcon, { fillMode: 'outline', weight: 7.5, bodyScale: 0.65 }, 'octopus');
const octoTall = C.iconPolys(octoIcon, { fillMode: 'outline', weight: 7.5, bodyScale: 1.3 }, 'octopus');
assert(octoStubby.parts.some((p) => p.id === 'head') && octoStubby.parts.some((p) => p.id === 'body'), 'octopus exposes head and body parts');
assert(maxY(octoTall.polys) > maxY(octoStubby.polys) + 8, 'bodyScale lengthens octopus tentacles while anchored to head');

const catSolid = C.iconPolys(catIcon, { fillMode: 'solid', weight: 10 }, 'cat');
const catReg = C.iconPolys(catIcon, { fillMode: 'outline', weight: 7.5 }, 'cat');
assert(catSolid.svgD && catSolid.svgD.length > 50, 'cat uses exact Bezier svgD in FA Classic Solid');
assert(!catReg.svgD && catReg.polys.length >= 3, 'cat converts cleanly to outlined contours in FA Regular');

const dashedArrow = C.iconPolys(arrowUp, { fillMode: 'outline', weight: 4.5, strokeDash: 'dashed' }, 'arrow-up');
const solidArrow = C.iconPolys(arrowUp, { fillMode: 'outline', weight: 4.5, strokeDash: 'solid' }, 'arrow-up');
assert(dashedArrow.polys.length > solidArrow.polys.length, 'dashed stroke splits polylines into multiple dash segments');

// 6. Typeface & Icon 1:1 Preset Parity + New Foundry Variables tests
// 6a. Roman broad-nib thin/thick diagonal ductus on Bodoni / Playfair (stressAngle = 0)
const bodoniA = C.glyphPolys(window.IRIS_GLYPHS.A, { archetype: 'serif', serif: true, serifStyle: 'hairline', cap: 'butt', contrast: 0.84, stressAngle: 0 }, 'A');
// Dark runs along one scan line of the merged shape
const darkRuns = (polys, y) => {
  const xs = [];
  for (const p of polys) p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])); });
  xs.sort((u, v) => u - v);
  return xs.reduce((out, x, i) => (i % 2 ? [...out, x - xs[i - 1]] : out), []);
};
const [thinLeg, thickLeg] = darkRuns(bodoniA.polys, 63.3);
assert(thickLeg > thinLeg * 2.2, `Bodoni A right downstroke is >2.2x thicker than left upstroke (${thinLeg}, ${thickLeg})`);
// The counters of A and 4 stay open in the heaviest weight, also in narrow designs
for (const widthScale of [0.6, 0.8, 1, 1.2]) {
  for (const ch of 'A4') {
    const heavy = window.IrisOutline.union(C.glyphPolys(window.IRIS_GLYPHS[ch], { archetype: 'grotesque', serif: false, cap: 'butt', join: 'miter', contrast: 0.05, widthScale, weight: 20 }, ch).polys);
    assert(heavy.some((p) => C.area(p) < -3), `${ch} keeps its counter at width ${widthScale} in weight 20`);
  }
}
// A slanted broad nib leaves an even outside curve on a heavy C: no dents
{
  const c = window.IrisOutline.union(C.glyphPolys(window.IRIS_GLYPHS.C, { archetype: 'serif', serif: true, cap: 'butt', contrast: 0.5, stressAngle: -20, weight: 20 }, 'C').polys)[0];
  const minX = Math.min(...c.map((q) => q[0])), left = c.filter((q) => q[0] < minX + 14 && q[1] > 15 && q[1] < 75).sort((a, b) => a[1] - b[1]);
  const deepest = left.findIndex((q) => q[0] === minX);
  left.forEach((q, i) => { if (i) assert(i <= deepest ? q[0] <= left[i - 1][0] + 0.15 : q[0] >= left[i - 1][0] - 0.15, 'the back of C curves one way only'); });
}

// 6b. Futura circular O (roundness: 1.15)
const futuraO = C.glyphPolys(window.IRIS_GLYPHS.O, { archetype: 'geometric', roundness: 1.15, weight: 8 }, 'O');
const oPts = futuraO.polys.flat();
const oW = Math.max(...oPts.map((p) => p[0])) - Math.min(...oPts.map((p) => p[0]));
const oH = Math.max(...oPts.map((p) => p[1])) - Math.min(...oPts.map((p) => p[1]));
assert(Math.abs(oW - oH) < 2.5, 'Futura O with roundness 1.15 is a true geometric circle');

// 6c. Bebas Neue allCaps + Unifraktur full Blackletter + Caveat handwritten
const bebasLower = C.glyphPolys(window.IRIS_GLYPHS.h, { allCaps: true, widthScale: 0.72, weight: 10 }, 'h');
const minYH = Math.min(...bebasLower.polys.flat().map((p) => p[1]));
assert(minYH <= 16, 'allCaps promotes lowercase to full cap height');

assert(window.IRIS_BLACKLETTER_GLYPHS.H && window.IRIS_BLACKLETTER_GLYPHS.m && window.IRIS_BLACKLETTER_GLYPHS.k, 'full Blackletter alphabet present');
const caveB = C.glyphPolys(window.IRIS_GLYPHS.b, { scriptMode: 'handwritten' }, 'b');
const paciB = C.glyphPolys(window.IRIS_GLYPHS.b, { scriptMode: 'casual' }, 'b');
assert.notStrictEqual(caveB.adv, paciB.adv, 'handwritten mode is distinct from looped casual script');

// 6c. Letters keep one height, whole corners and clean joins in every weight
{
  const bounds = (polys, k) => { const v = polys.flat().map((p) => p[k]); return [Math.min(...v), Math.max(...v)]; };
  // Loose ends on a merged outline: needles, and corners that jump out and straight back within a hair
  const looseEnds = (polys, weight) => window.IrisOutline.union(polys).flatMap((p) => {
    const n = p.length, sign = Math.sign(C.area(p)), found = [];
    const corners = p.map((b, i) => {
      const a = p[(i - 1 + n) % n], c = p[(i + 1) % n], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]];
      return { i, b, t: (Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) * 180 / Math.PI) * sign };
    }).filter((c) => Math.abs(c.t) > 45);
    corners.forEach((c, k) => {
      if (sign > 0 && c.t > 150) found.push('needle at ' + c.b);
      const d = corners[(k + 1) % corners.length], gap = Math.hypot(d.b[0] - c.b[0], d.b[1] - c.b[1]);
      if (c.t * d.t < 0 && gap > 0.15 && gap < Math.min(1, weight * 0.3)) found.push('ledge at ' + c.b);
    });
    return found;
  });
  const sans = { serif: false, archetype: 'grotesque', cap: 'butt', join: 'miter', contrast: 0.05 };
  const roman = { serif: true, serifStyle: 'bracketed', cap: 'butt', join: 'miter', contrast: 0.5 };
  for (const [name, base] of [['sans', sans], ['serif', roman]]) {
    for (const weight of [2.5, 8, 14.5, 20]) {
      const st = { ...base, weight };
      for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefhijklmnopqrstuvwxyz0123456789') {
        const loose = looseEnds(C.glyphPolys(window.IRIS_GLYPHS[ch], st, ch).polys, weight);
        assert.deepStrictEqual(loose, [], `${ch} in ${name} at weight ${weight} has no loose ends`);
      }
      const [top, foot] = bounds(C.glyphPolys(window.IRIS_GLYPHS.H, st, 'H').polys, 1);
      for (const ch of 'BDEFILPRTZ') {
        const [t, f] = bounds(C.glyphPolys(window.IRIS_GLYPHS[ch], st, ch).polys, 1);
        assert(Math.abs(t - top) < 0.2 && Math.abs(f - foot) < 0.2, `${ch} is as tall as H in ${name} at weight ${weight}`);
      }
    }
  }
  // The corner where the stem and the top bar meet is filled
  for (const ch of 'BDPR') {
    const polys = C.glyphPolys(window.IRIS_GLYPHS[ch], { ...sans, weight: 20 }, ch).polys;
    const [x0] = bounds(polys, 0), [y0] = bounds(polys, 1);
    assert(window.IrisOutline.union(polys).flat().some((p) => Math.hypot(p[0] - x0, p[1] - y0) < 0.3), `${ch} has a whole top left corner`);
  }
}

// 6d. High x-height tittle clearance on lowercase i
const tallI = C.glyphPolys(window.IRIS_GLYPHS.i, { xHeightScale: 1.35, tittleStyle: 'square', cap: 'butt', weight: 8 }, 'i');
assert.strictEqual(tallI.polys.length, 2, 'lowercase i has stem + square tittle');
const stemMinY = Math.min(...tallI.polys[0].map((p) => p[1]));
const dotMaxY = Math.max(...tallI.polys[1].map((p) => p[1]));
assert(stemMinY - dotMaxY >= 5.5, 'square tittle maintains clear gap above high x-height stem');

// 6e. 1-part Heart Duotone rim + Soft/Outline Badges + FlipV
const heartDuo = C.iconPolys(window.IRIS_ICONS.heart, { fillMode: 'solid', weight: 10, partStyle: 'two-color' }, 'heart');
assert(heartDuo.secPolys.length > 0 && heartDuo.polys.some((p) => C.area(p) < 0), '1-part heart duotone creates secondary core + primary rim cutout');
const softBadgeSvg = C.composeSvg(heartDuo, { badge: 'rounded', badgeStyle: 'soft', badgeColor: '#4f46e5', color: '#4f46e5' });
assert(softBadgeSvg.includes('fill-opacity="0.16"'), 'soft badge renders translucent tinted pill');

// 6f. Galactic outline, tube, 8-Bit Pixel, LCD 7-Seg, Horizon-Cut & Overline tests
const swHollow = C.textPolys('STAR', { sciFiMode: 'galactic', glyphEffect: 'outline', allCaps: true, spurBar: 9.5, weight: 10 }, window.IRIS_GLYPHS);
assert(swHollow.polys.some((p) => C.area(p) > 0) && swHollow.polys.some((p) => C.area(p) < 0), 'The galactic outline generates outer + inner hollow union contours');

const tubeA = C.glyphPolys(window.IRIS_GLYPHS.A, { sciFiMode: 'tube', cap: 'round' }, 'A');
assert.deepStrictEqual(C.glyphPolys(window.IRIS_GLYPHS.A, { sciFiMode: 'nasa-worm', cap: 'round' }, 'A').polys, tubeA.polys, 'styles saved under the old mode name still work');
assert.strictEqual(tubeA.strokeCount, 1, 'tube A uses single crossbar-less rounded arch');

const pixA = C.glyphPolys(window.IRIS_GLYPHS.A, { sciFiMode: 'pixel-8bit' }, 'A');
const squareSides = (polys) => polys.every((p) => p.every((a, i) => { const b = p[(i + 1) % p.length]; return Math.abs(a[0] - b[0]) < 0.01 || Math.abs(a[1] - b[1]) < 0.01; }));
assert(squareSides(pixA.polys) && pixA.polys.flat().length > 14, '8-bit pixel mode draws square steps');
const pixE = C.glyphPolys(window.IRIS_GLYPHS.E, { sciFiMode: 'pixel-8bit' }, 'E');
assert(pixE.polys.length === 1, 'pixel rows are merged, so no hairlines show between them');
for (const ch of [...Object.keys(window.IRIS_GLYPHS), ...Object.keys(window.IRIS_DIACRITIC_MAP)]) {
  const thin = C.glyphPolys(window.IRIS_GLYPHS[ch], { sciFiMode: 'pixel-8bit', weight: 2.5 }, ch);
  assert(squareSides(thin.polys), `${ch} has square pixels when thin`);
}
assert(C.glyphPolys(window.IRIS_GLYPHS.X, { sciFiMode: 'pixel-8bit', weight: 2.5 }, 'X').polys.filter((p) => C.area(p) > 0).length === 1, 'thin pixels that meet at a corner stay joined');

const pixOcto = C.iconPolys(window.IRIS_ICONS.octopus, { fillMode: 'solid', weight: 10, pixelMode: true }, 'octopus');
assert(squareSides(pixOcto.polys) && pixOcto.polys.flat().length > 30, 'icon pixelMode turns non-brand icons into square pixels');

// Solid icons cut smooth holes, flat line ends keep single dots, and crossing outlines fill like in a browser
const avocado = window.IrisOutline.union(C.iconPolys(window.IRIS_ICONS.avocado, { fillMode: 'solid', weight: 9.5 }, 'avocado').polys).find((p) => C.area(p) < 0);
const [ax, ay] = [0, 1].map((k) => (Math.min(...avocado.map((p) => p[k])) + Math.max(...avocado.map((p) => p[k]))) / 2);
const radii = avocado.map((p) => Math.hypot(p[0] - ax, p[1] - ay));
assert(Math.max(...radii) - Math.min(...radii) < 0.3, 'a round hole in a solid icon is round');
const dotted = (cap) => window.IrisOutline.union(C.iconPolys(window.IRIS_ICONS['percent-diamond'], { weight: 8, cap, join: 'miter' }, 'percent-diamond').polys).filter((p) => C.area(p) > 0).length;
assert.strictEqual(dotted('butt'), dotted('round'), 'dots survive flat line ends');
const crossed = C.parseSvgPath('M4 4h10v10h-10zM10 10h10v10h-10z', 24, 24);
assert.strictEqual(crossed.polys.length, 1, 'two crossing squares make one shape without a hole');
const book = C.iconPolys(window.IRIS_ICONS['book-headphones'], { weight: 8, cornerSharpness: 1 }, 'book-headphones').polys.flat();
assert(book.some((p) => Math.abs(p[1] - Math.max(...book.map((q) => q[1]))) < 0.01 && p[0] > 60) && book.some((p) => Math.abs(p[1] - Math.max(...book.map((q) => q[1]))) < 0.01 && p[0] < 50), 'sharpened icons keep straight sides level');

const lcd8 = C.glyphPolys(window.IRIS_GLYPHS['8'], { sciFiMode: 'lcd-7seg' }, '8');
assert.strictEqual(lcd8.strokeCount, 8, 'LCD 14-segment mode maps 8 to digital LED segments');

const bladeS = C.glyphPolys(window.IRIS_GLYPHS.S, { glyphEffect: 'horizon-cut', weight: 10 }, 'S');
assert(bladeS.polys.length > 2, 'horizon-cut slices glyph across horizontal speed bands');

const stTitle = C.textPolys('STRANGER', { topBar: 'overline', weight: 9 }, window.IRIS_GLYPHS);
const minStY = Math.min(...stTitle.polys.flat().map((p) => p[1]));
assert(minStY <= 6.5, 'an overline adds banner bar at y=4');

// 6g. 1:1 Preset parity checks: Galactic and tube 'D' clockwise bowl, multi-line overline, Split Solid-Head cutouts
const swD = C.glyphPolys(window.IRIS_GLYPHS.D, { sciFiMode: 'galactic', cap: 'butt', weight: 10 }, 'D');
const swDX = swD.polys.flat().map((p) => p[0]);
assert(Math.max(...swDX) - Math.min(...swDX) >= 35, 'Galactic D bowl spans full right side');

const tubeD = C.glyphPolys(window.IRIS_GLYPHS.D, { sciFiMode: 'tube', cap: 'round', weight: 10 }, 'D');
const tubeDX = tubeD.polys.flat().map((p) => p[0]);
assert(Math.max(...tubeDX) - Math.min(...tubeDX) >= 35, 'tube D bowl spans full right side');

const splitArrow = C.iconPolys(window.IRIS_ICONS['circle-arrow-right'], { fillMode: 'outline', weight: 7.5, partStyle: 'solid-head' }, 'circle-arrow-right');
assert(splitArrow.polys.some((p) => C.area(p) < 0), 'Split solid-head preserves interior cutout arrow inside solid head');

// 6h. Hollow @ring icons keep diagonal slash / clock hands / lens open in Solid, Duotone & Split modes
for (const rk of ['ban', 'search', 'peace-symbol', 'clock-wall']) {
  const rs = C.iconPolys(window.IRIS_ICONS[rk], { fillMode: 'solid', weight: 10 }, rk);
  assert(rs.polys.length >= 20 && !rs.polys.some((p) => C.area(p) < -1500), `${rk} keeps hollow ring instead of pancake fill`);
}
const banSplit = C.iconPolys(window.IRIS_ICONS.ban, { fillMode: 'outline', weight: 7.5, partStyle: 'solid-head' }, 'ban');
assert(!banSplit.polys.some((p) => C.area(p) < 0), 'ban slash stays positive in Split Solid-Head mode');

// 6i. Complete 26-letter Galactic + tube + Punctuation LCD coverage & clean inline
for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') {
  const gSw = C.glyphPolys(window.IRIS_GLYPHS[ch], { sciFiMode: 'galactic', glyphEffect: 'outline', weight: 10 }, ch);
  assert(gSw.polys.length >= 1, `Galactic hollow renders ${ch}`);
}
for (const ch of 'JQXZ') {
  const gNw = C.glyphPolys(window.IRIS_GLYPHS[ch], { sciFiMode: 'tube', cap: 'round', weight: 10 }, ch);
  assert(gNw.polys.length >= 1, `tube renders ${ch}`);
}
const tronQ = C.glyphPolys(window.IRIS_GLYPHS.Q, { glyphEffect: 'inline', weight: 11.2 }, 'Q');
assert(tronQ.polys.length <= 4, 'an inline Q renders clean continuous dual-rail without center confetti specks');

// 6j. Proportions taken from type design: overshoot, own widths per letter, letter forms, bold growth
{
  const box = (st, ch, k) => { const v = C.glyphPolys(window.IRIS_GLYPHS[ch], st, ch).polys.flat().map((p) => p[k]); return [Math.min(...v), Math.max(...v)]; };
  const sans = { serif: false, archetype: 'grotesque', cap: 'butt', join: 'miter' };
  const flat = box({ ...sans, overshoot: 0 }, 'O', 1), round = box(sans, 'O', 1), H = box(sans, 'H', 1);
  assert(Math.abs(flat[0] - H[0]) < 0.1 && Math.abs(flat[1] - H[1]) < 0.1, 'without overshoot O is as tall as H');
  assert(round[0] < H[0] - 0.5 && round[1] > H[1] + 0.5 && round[1] - H[1] < 2, 'O rises a little past H at both ends');
  const adv = (st, ch) => C.glyphPolys(window.IRIS_GLYPHS[ch], st, ch).adv;
  assert(Math.abs(adv({ ...sans, fit: { H: [1, 2, 3] } }, 'H') - adv(sans, 'H') - 5) < 0.01, 'a letter can have its own space on each side');
  assert(adv({ ...sans, fit: { H: [1.2] } }, 'H') > adv(sans, 'H') * 1.15, 'a letter can have its own width');
  assert(box({ ...sans, forms: { J: 'descending' } }, 'J', 1)[1] > H[1] + 5, 'forms picks another drawing for a letter');
  const wide = (st, ch) => { const [a, b] = box({ ...sans, ...st }, ch, 0); return b - a; };
  assert(wide({ weight: 14.5, boldGain: 0.6 }, 'I') < wide({ weight: 14.5 }, 'I') - 1.5, 'boldGain slows how fast stems grow');
  assert(Math.abs(wide({ weight: 8, boldGain: 0.6 }, 'I') - wide({ weight: 8 }, 'I')) < 0.01, 'boldGain leaves Regular alone');
}

// 7. Outline optimizer: overlapping polygons become few curves that stay on the drawn shape
const O = global.IrisOutline;
const ring = C.iconPolys(window.IRIS_ICONS.search, C.withDefaults({}), 'search').polys;
assert(ring.length >= 20 && O.contours(ring).length === 2, 'search icon merges to an outer and an inner contour');
const outlineArea = (polys) => O.union(polys).reduce((sum, p) => sum + C.area(p), 0);
for (const n of ['search', 'cat', 'gear', 'heart', 'dice-5']) {
  const polys = C.iconPolys(window.IRIS_ICONS[n], C.withDefaults({}), n).polys;
  const flat = O.contours(polys).map((c) => {
    const out = [c.start];
    for (const seg of c.segs) {
      const a = out[out.length - 1];
      if (seg[0] === 'L') { out.push(seg[1]); continue; }
      for (let i = 1; i <= 12; i++) {
        const t = i / 12, u = 1 - t;
        out.push([0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * seg[1][k] + 3 * u * t * t * seg[2][k] + t * t * t * seg[3][k]));
      }
    }
    return out;
  });
  const want = outlineArea(polys), got = flat.reduce((sum, p) => sum + C.area(p), 0);
  assert(Math.abs(want - got) < want * 0.01, `${n} keeps its area after curve fitting`);
  assert(O.toD(polys).length * 3 < C.pathD(polys).length, `${n} path is at least three times shorter`);
}

// 8. Names, codes and credits
const Lic = global.IrisLicenses;
assert.strictEqual(window.IRIS_ICONS.heart.code, 0xf190, 'heart keeps its published code');
for (const n of ['circle-check', 'cart-shopping', 'house', 'trash-alt', 'tailwind-css', 'stack-overflow']) assert(window.irisIconName(n), `Font Awesome name ${n} resolves`);
const kinds = {};
for (const [n, ic] of Object.entries(window.IRIS_ICONS)) { const k = Lic.sourceOf(n, ic); kinds[k] = (kinds[k] || 0) + 1; }
assert(kinds.fa > 1000 && kinds.lucide > 1000 && kinds.simple > 500, 'icon sources are recognised');
const notices = fs.readFileSync(path.join(__dirname, '../THIRD_PARTY_NOTICES.md'), 'utf8');
assert(notices.startsWith(Lic.iconLicense().split('\n\n## Iris\n')[0].trimEnd()), 'exported notices match THIRD_PARTY_NOTICES.md');

// 9. Characters every text needs
const cps = X.buildTypeface('T', window.IRIS_GLYPHS, C.withDefaults({}), {});
const sansBytes = X.fontBytes(cps);
const sans = opentype.parse(sansBytes);
for (const ch of '\u2018\u2019\u201C\u201D\u2026\u2022\u00A9\u00AE\u2122\u00A0\u00BD\u2212\u0218\u021B\u0386\u03AC\u0390\u0402\u0459\u045E') assert(sans.charToGlyphIndex(ch) > 0, `font has U+${ch.codePointAt(0).toString(16)}`);

// 10. Kerning: diagonal pairs close up, straight pairs stay put, fixed-width fonts have none
const kernOf = (pairs, font, a, b) => {
  const row = pairs.find((p) => p[0] === font.charToGlyphIndex(a));
  const hit = row && row[1].find((p) => p[0] === font.charToGlyphIndex(b));
  return hit ? hit[1] : 0;
};
assert(kernOf(cps.irisKern, sans, 'A', 'V') < -20, 'AV is kerned');
assert(kernOf(cps.irisKern, sans, 'T', 'o') < -20, 'To is kerned');
assert.strictEqual(kernOf(cps.irisKern, sans, 'H', 'H'), 0, 'HH is not kerned');
assert.strictEqual(X.buildTypeface('M', window.IRIS_GLYPHS, C.withDefaults({ monospace: true }), {}).irisKern.length, 0, 'monospace has no kerning');
assert(Buffer.from(sansBytes).includes('GPOS'), 'kerning table is written');

// 11. Sprite carries badges and shadows, plain icons follow the text colour
const one = { cat: window.IRIS_ICONS.cat };
assert(X.iconSprite(one, C.withDefaults({})).includes('currentColor'), 'plain sprite follows text colour');
const badged = X.iconSprite(one, C.withDefaults({ badge: 'circle', shadow: 'flat', color: '#ffffff' }));
assert(badged.includes('<circle') && badged.includes('fill-opacity="0.35"'), 'sprite keeps badge and shadow');

// 12. Whole-set exports
(async () => {
  const names = Object.keys(window.IRIS_ICONS);
  const style = C.withDefaults({});
  const { font, map } = await X.buildIconFont('TestIcons', window.IRIS_ICONS, style);
  const bytes = X.fontBytes(font);
  const ib = opentype.parse(bytes);
  assert.strictEqual(map.length, names.length);
  assert(ib.charToGlyph(String.fromCodePoint(0xe000)).path.commands.length > 4, 'icon outline');
  const everyCode = Object.values(window.IRIS_ICON_CODES);
  assert(everyCode.every((c) => ib.charToGlyphIndex(String.fromCodePoint(c)) > 0), 'every code ever published still draws an icon');
  assert(bytes.byteLength < 4e6, `icon font stays under 4 MB (${bytes.byteLength})`);
  const css = X.iconCss('TestIcons', 't.otf', map);
  assert(/\.iris-heart::before[^{]*\{content:"\\f190"\}/.test(css), 'css rule');
  assert(/\.iris-circle-check::before/.test(css), 'css has aliases');
  const utilities = [...X.iconCss('T', 't.otf', []).matchAll(/\.iris-([a-z0-9-]+)/g)].map((m) => m[1]);
  assert(!utilities.some((u) => window.irisIconName(u)), 'helper classes do not clash with icon names');

  const pick = names.filter((n, i) => i % Math.floor(names.length / 50) === 0).slice(0, 50);
  const kit = await X.JOBS.icons({ what: 'kit', names: pick, family: 'My Kit', style, preset: {} }, () => {});
  assert(kit.data.byteLength < 1e6, `50-icon kit stays under 1 MB (${kit.data.byteLength})`);
  const zip = await JSZip.loadAsync(kit.data);
  for (const f of ['my-kit.otf', 'my-kit.woff', 'iris.css', 'iris-kit.js', 'iris-sprite.svg', 'demo.html', 'LICENSE.txt', `svg/${pick[0]}.svg`]) assert(zip.file(f), `kit has ${f}`);
  assert(/Font Awesome[\s\S]*Lucide[\s\S]*Simple Icons/.test(await zip.file('LICENSE.txt').async('string')), 'kit credits its sources');
  assert((await zip.file('iris.css').async('string')).includes('CC BY 4.0'), 'css carries the credit');

  const type = await X.JOBS.type({ family: 'My Font', style, meta: { designer: 'Me', license: 'SIL Open Font License 1.1 (OFL)' }, widths: [5], weights: C.WEIGHT_CLASSES.map((w) => w.n), italics: false, preset: {} }, () => {});
  const tz = await JSZip.loadAsync(type.data);
  assert.strictEqual(Object.keys(tz.files).filter((f) => f.endsWith('.otf')).length, 9, 'nine weights in the family zip');
  assert((await tz.file('LICENSE.txt').async('string')).includes('PREAMBLE'), 'font zip has the full OFL text');

  if (process.env.IRIS_TEST_OUT) {
    fs.writeFileSync(path.join(process.env.IRIS_TEST_OUT, 'icons.otf'), Buffer.from(bytes));
    fs.writeFileSync(path.join(process.env.IRIS_TEST_OUT, 'type.zip'), Buffer.from(type.data));
    fs.writeFileSync(path.join(process.env.IRIS_TEST_OUT, 'kit.zip'), Buffer.from(kit.data));
  }
  console.log('ok: active glyphs', Object.keys(allActive).length, 'icons', map.length, 'names', map.length + Object.keys(window.IRIS_ICON_ALIASES).length,
    `font ${(bytes.byteLength / 1e6).toFixed(1)} MB, 50-icon kit ${Math.round(kit.data.byteLength / 1e3)} KB`);
})().catch((e) => { console.error(e); process.exit(1); });
