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

// 5. Full icon font build smoke test
const { font, map } = X.buildIconFont('TestIcons', window.IRIS_ICONS, C.withDefaults({}));
const ib = opentype.parse(font.toArrayBuffer());
assert.strictEqual(map.length, Object.keys(window.IRIS_ICONS).length);
assert(ib.charToGlyph(String.fromCodePoint(0xe000)).path.commands.length > 4, 'icon outline');
const css = X.iconCss('TestIcons', 't.otf', map);
assert(/\.iris-heart::before\{content:"\\e[0-9a-f]{3}"\}/.test(css), 'css rule');

console.log('ok: active glyphs', Object.keys(allActive).length, 'icons', map.length, 'brands', Object.values(window.IRIS_ICONS).filter(C.isBrandIcon).length);
