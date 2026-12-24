/* Merge IRIS_ICON_SETS into flat IRIS_ICONS map and tag IRIS_GLYPHS with their character key. */
(function (root) {
  'use strict';
  const icons = {};
  const cats = [];
  for (const [cat, set] of Object.entries(root.IRIS_ICON_SETS || {})) {
    cats.push(cat);
    for (const [name, ic] of Object.entries(set)) if (!icons[name]) icons[name] = Object.assign({ c: cat }, ic);
  }
  // Every icon knows its fixed font code and the other names it answers to
  const aliases = root.IRIS_ICON_ALIASES || {}, codes = root.IRIS_ICON_CODES || {};
  for (const [name, ic] of Object.entries(icons)) { ic.code = codes[name]; ic.aliases = []; ic.oldCodes = []; }
  for (const [alias, name] of Object.entries(aliases)) {
    if (!icons[name]) continue;
    icons[name].aliases.push(alias);
    if (codes[alias]) icons[name].oldCodes.push(codes[alias]);
  }
  root.irisIconName = (n) => (icons[n] ? n : aliases[n]);
  for (const [ch, g] of Object.entries(root.IRIS_GLYPHS || {})) {
    if (g && !g.ch) g.ch = ch;
  }
  root.IRIS_ICONS = icons;
  root.IRIS_CATS = cats;
  if (typeof module === 'object' && module.exports) module.exports = { icons, cats };
})(typeof self !== 'undefined' ? self : this);
