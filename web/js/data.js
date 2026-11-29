/* Merge IRIS_ICON_SETS into flat IRIS_ICONS map and tag IRIS_GLYPHS with their character key. */
(function (root) {
  'use strict';
  const icons = {};
  const cats = [];
  for (const [cat, set] of Object.entries(root.IRIS_ICON_SETS || {})) {
    cats.push(cat);
    for (const [name, ic] of Object.entries(set)) if (!icons[name]) icons[name] = Object.assign({ c: cat }, ic);
  }
  for (const [ch, g] of Object.entries(root.IRIS_GLYPHS || {})) {
    if (g && !g.ch) g.ch = ch;
  }
  root.IRIS_ICONS = icons;
  root.IRIS_CATS = cats;
  if (typeof module === 'object' && module.exports) module.exports = { icons, cats };
})(typeof self !== 'undefined' ? self : this);
