// node tools/gen-codes.js : give every new icon the next free font code. Existing codes are never changed or reused.
const fs = require('fs');
const path = require('path');
const { dir, sets, codes } = require('./icon-data.js');
const LAST = 0xf8ff; // end of the private use area that fonts and CSS can address in four digits
let next = Math.max(0xdfff, ...Object.values(codes)) + 1;
let added = 0;
for (const set of Object.values(sets)) {
  for (const name of Object.keys(set)) {
    if (codes[name]) continue;
    if (next > LAST) throw new Error('No free icon codes left');
    codes[name] = next++;
    added++;
  }
}
const rows = Object.entries(codes).sort((a, b) => a[1] - b[1]).map(([n, c]) => `  "${n}": 0x${c.toString(16)}`);
fs.writeFileSync(path.join(dir, 'icon-codes.js'),
  '// Font code of every icon name ever published. Append only: exported kits depend on these. Run tools/gen-codes.js.\n' +
  'window.IRIS_ICON_CODES = {\n' + rows.join(',\n') + '\n};\n');
console.log(added, 'new codes,', rows.length, 'total');
