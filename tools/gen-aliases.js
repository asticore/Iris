// node tools/gen-aliases.js <@fortawesome/fontawesome-free folder>
// 1. Folds icons with identical artwork into one icon plus aliases. 2. Adds every Font Awesome Free name as an alias.
const fs = require('fs');
const path = require('path');
const { dir, sets, aliases } = require('./icon-data.js');
const fa = process.argv[2];
const families = JSON.parse(fs.readFileSync(path.join(fa, 'metadata/icon-families.json'), 'utf8'));
const free = Object.entries(families).filter(([k, v]) => k !== 'notdef' && v.familyStylesByLicense.free.length);
const faNames = new Set(free.map(([k]) => k));

const icons = {};
for (const set of Object.values(sets)) Object.assign(icons, set);
const groups = {};
for (const [k, ic] of Object.entries(icons)) (groups[JSON.stringify([ic.s, ic.brand || 0])] ||= []).push(k);
const drop = {};
for (const g of Object.values(groups)) {
  if (g.length < 2) continue;
  const keep = g.find((k) => faNames.has(k)) || g[0];
  for (const k of g) if (k !== keep) drop[k] = keep;
}
for (const f of fs.readdirSync(dir).filter((n) => /^icons-/.test(n))) {
  const p = path.join(dir, f);
  const src = fs.readFileSync(p, 'utf8');
  const out = src.split('\n').filter((l) => { const m = /^  "([a-z0-9-]+)":/.exec(l); return !(m && drop[m[1]]); }).join('\n');
  if (out !== src) fs.writeFileSync(p, out);
}
for (const [from, to] of Object.entries(aliases)) if (drop[to]) aliases[from] = drop[to];
Object.assign(aliases, drop);
for (const k of Object.keys(drop)) delete icons[k];
const resolve = (n) => (icons[n] ? n : aliases[n]);

const norm = (d) => d.replace(/\s+/g, ' ').trim();
const art = {};
for (const [k, ic] of Object.entries(icons)) for (const s of ic.s) if (s[0] === 'p') art[norm(s[1])] ||= k;
const missing = [];
for (const [name, v] of free) {
  const others = (v.aliases && v.aliases.names) || [];
  const styles = v.familyStylesByLicense.free.map((x) => (x.family === 'brands' ? 'brands' : x.style));
  let to = resolve(name);
  if (!to) {
    const file = path.join(fa, 'svgs', styles.includes('solid') ? 'solid' : styles[0], name + '.svg');
    to = art[norm(/ d="([^"]+)"/.exec(fs.readFileSync(file, 'utf8'))[1])] || others.map(resolve).find(Boolean) || resolve(name.replace(/-/g, ''));
  }
  if (!to) { missing.push(name); continue; }
  for (const n of [name, ...others]) if (!icons[n] && !aliases[n]) aliases[n] = to;
}
const rows = Object.keys(aliases).sort().map((k) => `  "${k}": "${aliases[k]}"`);
fs.writeFileSync(path.join(dir, 'icon-aliases.js'),
  '// Other names an icon answers to (Font Awesome names, repeat drawings): alias -> icon. See tools/gen-aliases.js.\n' +
  'window.IRIS_ICON_ALIASES = {\n' + rows.join(',\n') + '\n};\n');
console.log(Object.keys(drop).length, 'repeat drawings folded,', rows.length, 'aliases,', Object.keys(icons).length, 'icons; Font Awesome names not covered:', missing.join(' ') || 'none');
