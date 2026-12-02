// node tools/test.js : engine, brand lock, multilingual scripts, per-letter overrides + font export smoke test
global.window = global.self = global;
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const dataDir = path.join(__dirname, '../web/data');
['glyphs-upper.js', 'glyphs-lower.js', 'glyphs-misc.js', 'glyphs-latin-ext.js', 'glyphs-cyrillic.js', 'glyphs-greek.js', 'glyphs-styles.js'].forEach((f) => {
  if (fs.existsSync(path.join(dataDir, f))) require(path.join(dataDir, f));
});
fs.readdirSync(dataDir).filter((f) => /^icons-/.test(f)).forEach((f) => require(path.join(dataDir, f)));
require('../web/js/data.js');

global.opentype = require('opentype.js');
const C = require('../web/js/core.js'); global.IrisCore = C;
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
assert(Object.keys(latinOnly).length < 110, 'latin-only filtered');
assert(allActive['Ж'] && allActive['Ω'] && allActive['é'], 'Cyrillic, Greek, and composed Latin-Ext present');

// 3. Test per-letter / per-element serif toggle override
const resE1 = C.glyphPolys(window.IRIS_GLYPHS.E, { serif: true });
assert(resE1.anchors.length >= 4, 'E has stem and beak anchors');
const firstId = resE1.anchors[0].id;
const resE2 = C.glyphPolys(window.IRIS_GLYPHS.E, { serif: true, glyphOverrides: { E: { serifs: { [firstId]: false } } } }, 'E');
assert.strictEqual(resE2.anchors[0].active, false, 'per-element serif override turned anchor off');
assert(resE2.polys.length < resE1.polys.length, 'polygon count reduced when serif toggled off');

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
assert(bodoniA.polys.length >= 4, 'Bodoni A renders multi-segment ductus + serifs');
// First segment of A is thin left upstroke, second is thick right downstroke
assert(C.area(bodoniA.polys[1]) > C.area(bodoniA.polys[0]) * 2.2, 'Bodoni A right downstroke is >2.2x thicker than left upstroke');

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

// 6f. Star Wars Galactic Hollow, NASA Worm, 8-Bit Pixel, LCD 7-Seg, Horizon-Cut & Overline tests
const swHollow = C.textPolys('STAR', { sciFiMode: 'galactic', glyphEffect: 'outline', allCaps: true, spurBar: 9.5, weight: 10 }, window.IRIS_GLYPHS);
assert(swHollow.polys.some((p) => C.area(p) > 0) && swHollow.polys.some((p) => C.area(p) < 0), 'Star Wars Logo Hollow generates outer + inner hollow union contours');

const nasaA = C.glyphPolys(window.IRIS_GLYPHS.A, { sciFiMode: 'nasa-worm', cap: 'round' }, 'A');
assert.strictEqual(nasaA.strokeCount, 1, 'NASA Worm A uses single crossbar-less rounded arch');

const pixA = C.glyphPolys(window.IRIS_GLYPHS.A, { sciFiMode: 'pixel-8bit' }, 'A');
assert(pixA.polys.length >= 6 && pixA.polys.every((p) => p.length === 4), '8-bit pixel mode emits crisp axis-aligned pixel rectangles');

const pixOcto = C.iconPolys(window.IRIS_ICONS.octopus, { fillMode: 'solid', weight: 10, pixelMode: true }, 'octopus');
assert(pixOcto.polys.length >= 8 && pixOcto.polys.every((p) => p.length === 4), 'icon pixelMode voxelizes non-brand icons into 8-bit pixel runs');

const lcd8 = C.glyphPolys(window.IRIS_GLYPHS['8'], { sciFiMode: 'lcd-7seg' }, '8');
assert.strictEqual(lcd8.strokeCount, 8, 'LCD 14-segment mode maps 8 to digital LED segments');

const bladeS = C.glyphPolys(window.IRIS_GLYPHS.S, { glyphEffect: 'horizon-cut', weight: 10 }, 'S');
assert(bladeS.polys.length > 2, 'Blade Runner horizon-cut slices glyph across horizontal speed bands');

const stTitle = C.textPolys('STRANGER', { topBar: 'overline', weight: 9 }, window.IRIS_GLYPHS);
const minStY = Math.min(...stTitle.polys.flat().map((p) => p[1]));
assert(minStY <= 6.5, 'Stranger Things overline adds banner bar at y=4');

// 6g. 1:1 Preset parity checks: Galactic/NASA 'D' clockwise bowl, multi-line overline, Split Solid-Head cutouts
const swD = C.glyphPolys(window.IRIS_GLYPHS.D, { sciFiMode: 'galactic', cap: 'butt', weight: 10 }, 'D');
const swDX = swD.polys.flat().map((p) => p[0]);
assert(Math.max(...swDX) - Math.min(...swDX) >= 35, 'Galactic D bowl spans full right side');

const nasaD = C.glyphPolys(window.IRIS_GLYPHS.D, { sciFiMode: 'nasa-worm', cap: 'round', weight: 10 }, 'D');
const nasaDX = nasaD.polys.flat().map((p) => p[0]);
assert(Math.max(...nasaDX) - Math.min(...nasaDX) >= 35, 'NASA Worm D bowl spans full right side');

const splitArrow = C.iconPolys(window.IRIS_ICONS['circle-arrow-right'], { fillMode: 'outline', weight: 7.5, partStyle: 'solid-head' }, 'circle-arrow-right');
assert(splitArrow.polys.some((p) => C.area(p) < 0), 'Split solid-head preserves interior cutout arrow inside solid head');

// 6h. Hollow @ring icons keep diagonal slash / clock hands / lens open in Solid, Duotone & Split modes
for (const rk of ['ban', 'search', 'peace-symbol', 'clock-wall']) {
  const rs = C.iconPolys(window.IRIS_ICONS[rk], { fillMode: 'solid', weight: 10 }, rk);
  assert(rs.polys.length >= 20 && !rs.polys.some((p) => C.area(p) < -1500), `${rk} keeps hollow ring instead of pancake fill`);
}
const banSplit = C.iconPolys(window.IRIS_ICONS.ban, { fillMode: 'outline', weight: 7.5, partStyle: 'solid-head' }, 'ban');
assert(!banSplit.polys.some((p) => C.area(p) < 0), 'ban slash stays positive in Split Solid-Head mode');

// 6i. Complete 26-letter Galactic + NASA Worm + Punctuation LCD coverage & Tron clean inline
for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') {
  const gSw = C.glyphPolys(window.IRIS_GLYPHS[ch], { sciFiMode: 'galactic', glyphEffect: 'outline', weight: 10 }, ch);
  assert(gSw.polys.length >= 1, `Galactic hollow renders ${ch}`);
}
for (const ch of 'JQXZ') {
  const gNw = C.glyphPolys(window.IRIS_GLYPHS[ch], { sciFiMode: 'nasa-worm', cap: 'round', weight: 10 }, ch);
  assert(gNw.polys.length >= 1, `NASA Worm renders ${ch}`);
}
const tronQ = C.glyphPolys(window.IRIS_GLYPHS.Q, { glyphEffect: 'inline', weight: 11.2 }, 'Q');
assert(tronQ.polys.length <= 4, 'Tron inline Q renders clean continuous dual-rail without center confetti specks');

// 7. Full icon font build smoke test
const { font, map } = X.buildIconFont('TestIcons', window.IRIS_ICONS, C.withDefaults({}));
const ib = opentype.parse(font.toArrayBuffer());
assert.strictEqual(map.length, Object.keys(window.IRIS_ICONS).length);
assert(ib.charToGlyph(String.fromCodePoint(0xe000)).path.commands.length > 4, 'icon outline');
const css = X.iconCss('TestIcons', 't.otf', map);
assert(/\.iris-heart::before\{content:"\\(?:e[0-9a-f]{3}|f[0-8][0-9a-f]{2})"\}/.test(css), 'css rule');
assert(map.length >= 5000, '5000+ icons exported cleanly in BMP PUA');

console.log('ok: active glyphs', Object.keys(allActive).length, 'icons', map.length, 'brands', Object.values(window.IRIS_ICONS).filter(C.isBrandIcon).length);
