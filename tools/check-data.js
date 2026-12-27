// Validate data files: node tools/check-data.js web/data/*.js
const fs = require('fs');
global.window = global.self = global;
let bad = 0;
// glyphs-symbols.js builds on the other glyph files, so it loads after them
const files = process.argv.slice(2).sort((a, b) => /symbols/.test(a) - /symbols/.test(b));
for (const f of files) {
  try { new Function('window', fs.readFileSync(f, 'utf8'))(global.window); }
  catch (e) { console.error('PARSE FAIL', f, e.message); bad++; }
}
const num = (v) => typeof v === 'number' && isFinite(v);
const isRole = (v) => typeof v === 'string' && /^@(head|body|detail)$/.test(v);
function pts(arr, where) {
  for (const p of arr) {
    if (p === 'z' || isRole(p)) continue;
    if (Array.isArray(p) && (p[0] === 'cub' || p[0] === 'comma')) {
      const n = p.length - 1;
      if (!p.slice(1).every(num) || (p[0] === 'cub' ? n !== 6 : n !== 2 && n !== 3)) { console.error('bad ' + p[0], where, JSON.stringify(p)); bad++; }
      continue;
    }
    if (Array.isArray(p) && p[0] === 'arc') { if (p.length !== 7 || !p.slice(1).every(num)) { console.error('bad arc', where, JSON.stringify(p)); bad++; } continue; }
    if (!(Array.isArray(p) && p.length === 2 && p.every(num))) { console.error('bad pt', where, JSON.stringify(p)); bad++; }
  }
}
for (const [k, g] of Object.entries(window.IRIS_GLYPHS || {})) {
  if (!num(g.w) || !Array.isArray(g.s)) { console.error('bad glyph', k); bad++; continue; }
  g.s.forEach((s) => pts(s, 'glyph ' + k));
}
for (const [ch, map] of Object.entries(window.IRIS_GLYPH_ALTS || {})) {
  for (const [vName, g] of Object.entries(map)) {
    if (!num(g.w) || !Array.isArray(g.s)) { console.error('bad alt', ch, vName); bad++; continue; }
    g.s.forEach((s) => pts(s, 'alt ' + ch + '.' + vName));
  }
}
for (const [ch, g] of Object.entries(window.IRIS_SCRIPT_GLYPHS || {})) {
  if (!num(g.w) || !Array.isArray(g.s)) { console.error('bad script glyph', ch); bad++; continue; }
  g.s.forEach((s) => pts(s, 'script ' + ch));
}
const all = {};
const seen = {};
for (const [setName, set] of Object.entries(window.IRIS_ICON_SETS || {})) {
  for (const [k, ic] of Object.entries(set)) {
    if (all[k]) { console.error('DUP icon', k, 'in', setName, 'and', seen[k]); bad++; }
    all[k] = ic; seen[k] = setName;
  }
}
for (const [k, ic] of Object.entries(Object.assign({}, window.IRIS_ICONS || {}, all))) {
  if (!/^[a-z0-9-]+$/.test(k) || !ic.l || !Array.isArray(ic.s) || !ic.s.length) { console.error('bad icon', k); bad++; continue; }
  for (const sh of ic.s) {
    const t = sh[0];
    const clean = sh.filter((v, idx) => idx === 0 || !isRole(v));
    if (t === 's' || t === 'f') pts(sh.slice(1), 'icon ' + k);
    else if (t === 'c') { if (clean.length !== 5 || !clean.slice(1).every(num)) { console.error('bad circle', k); bad++; } }
    else if (t === 'r') { if (clean.length !== 6 || !clean.slice(1).every(num)) { console.error('bad rect', k); bad++; } }
    else if (t === 'p' || t === 'sp') {
      if (typeof clean[1] !== 'string' || !clean[1].trim() || (clean.length > 2 && !clean.slice(2).every(num))) {
        console.error('bad path', k); bad++;
      }
    } else { console.error('bad shape type', k, t); bad++; }
  }
}
// Published names and codes must keep working
const codes = window.IRIS_ICON_CODES || {}, aliases = window.IRIS_ICON_ALIASES || {};
const usedCodes = new Set();
for (const [k, c] of Object.entries(codes)) {
  if (usedCodes.has(c) || c < 0xe000 || c > 0xf8ff) { console.error('bad or repeated code', k, c.toString(16)); bad++; }
  usedCodes.add(c);
  if (!all[k] && !aliases[k]) { console.error('published icon name was removed without an alias', k); bad++; }
}
for (const k of Object.keys(all)) if (!codes[k]) { console.error('icon has no code, run node tools/gen-codes.js:', k); bad++; }
for (const [a, t] of Object.entries(aliases)) {
  if (!all[t]) { console.error('alias points at a missing icon', a, t); bad++; }
  if (all[a]) { console.error('alias is also an icon', a); bad++; }
}
const published = Object.entries(codes).filter(([, c]) => c <= 0xf38c).map(([k, c]) => k + c).sort().join();
if (require('crypto').createHash('sha256').update(published).digest('hex') !== '61e7466307bfd634bd8603e6a4d44dcc5e1f32cec01b310266da818be31a1c1a') { console.error('codes of already published icons changed'); bad++; }
const diacritics = Object.keys(window.IRIS_DIACRITIC_MAP || {}).length;
console.log('glyphs:', Object.keys(window.IRIS_GLYPHS || {}).length, '(+' + diacritics + ' composed)', 'icons:', Object.keys(all).length, bad ? 'ERRORS ' + bad : 'OK');
process.exit(bad ? 1 : 0);
