// Shared loader for the maintenance scripts: icon sets, aliases and codes as the portal sees them.
const fs = require('fs');
const path = require('path');
global.window = global.self = global;
const dir = path.join(__dirname, '../web/data');
fs.readdirSync(dir).filter((f) => /^icons-|^icon-(aliases|codes)\.js$/.test(f)).forEach((f) => require(path.join(dir, f)));
module.exports = {
  dir,
  sets: window.IRIS_ICON_SETS,
  aliases: window.IRIS_ICON_ALIASES || {},
  codes: window.IRIS_ICON_CODES || {},
};
