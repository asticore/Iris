// node tools/gen-index.js : rewrite glyph & icon script tags in web/index.html from web/data/*.js
const fs = require('fs');
const dataFiles = fs.readdirSync(__dirname + '/../web/data');
const glyphOrder = ['glyphs-upper.js', 'glyphs-lower.js', 'glyphs-misc.js', 'glyphs-latin-ext.js', 'glyphs-cyrillic.js', 'glyphs-greek.js', 'glyphs-symbols.js', 'glyphs-styles.js', 'glyphs-pixel.js'];
const glyphs = glyphOrder.filter((f) => dataFiles.includes(f)).concat(dataFiles.filter((f) => /^glyphs-.*\.js$/.test(f) && !glyphOrder.includes(f)).sort());
const icons = dataFiles.filter((f) => /^icons-.*\.js$|^icon-(aliases|codes)\.js$/.test(f)).sort();
let html = fs.readFileSync(__dirname + '/../web/index.html', 'utf8');
html = html.replace(/<script src="data\/glyphs-[^"]+"><\/script>\n/g, '');
html = html.replace(/<script src="data\/icons?-[^"]+"><\/script>\n/g, '');
html = html.replace(/<!--ICONS-->.*?\n?(?=<script src="js\/core)/s,
  glyphs.map((f) => `<script src="data/${f}"></script>\n`).join('') +
  '<!--ICONS-->\n' +
  icons.map((f) => `<script src="data/${f}"></script>\n`).join(''));
if (!html.includes('js/data.js')) html = html.replace('<script src="js/core.js"></script>', '<script src="js/core.js"></script>\n<script src="js/data.js"></script>');
fs.writeFileSync(__dirname + '/../web/index.html', html);
console.log(glyphs.length, 'glyph files,', icons.length, 'icon files');
