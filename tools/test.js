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

// 6. Full icon font build smoke test
const { font, map } = X.buildIconFont('TestIcons', window.IRIS_ICONS, C.withDefaults({}));
const ib = opentype.parse(font.toArrayBuffer());
assert.strictEqual(map.length, Object.keys(window.IRIS_ICONS).length);
assert(ib.charToGlyph(String.fromCodePoint(0xe000)).path.commands.length > 4, 'icon outline');
const css = X.iconCss('TestIcons', 't.otf', map);
assert(/\.iris-heart::before\{content:"\\e[0-9a-f]{3}"\}/.test(css), 'css rule');

console.log('ok: active glyphs', Object.keys(allActive).length, 'icons', map.length, 'brands', Object.values(window.IRIS_ICONS).filter(C.isBrandIcon).length);
