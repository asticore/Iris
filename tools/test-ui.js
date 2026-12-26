// node tools/test-ui.js : drives the portal in Chromium: layout, picking, every export button, phone view.
const fs = require('fs');
const http = require('http');
const path = require('path');
const assert = require('assert');
const { chromium } = require('playwright');
const JSZip = require('../web/vendor/jszip.min.js');

const root = path.join(__dirname, '../web');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

async function save(page, button) {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click(`[data-a=${button}]`)]);
  return { name: d.suggestedFilename(), data: fs.readFileSync(await d.path()) };
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const problems = [];
  const open = async (options, address) => {
    const page = await (await browser.newContext(options)).newPage();
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) problems.push(m.text()); });
    page.on('dialog', (d) => { problems.push('dialog: ' + d.message()); d.dismiss(); });
    await page.goto(address || url);
    await page.waitForSelector('.cell svg');
    return page;
  };

  const desktop = async () => {
    const p = await open({ viewport: { width: 1400, height: 900 } });
    assert(!(await p.isVisible('#save-preset-box')), 'save box starts hidden');
    await p.click('#preset-save-btn');
    assert(await p.isVisible('#save-preset-box'), 'save box opens');

    // Search finds Font Awesome names and everyday words
    for (const [q, want] of [['circle-check', 'check-circle'], ['cart', 'shopping-cart'], ['warning', 'triangle']]) {
      await p.fill('#search', q);
      await p.waitForFunction((w) => document.querySelector(`.cell[data-n*="${w}"]`), want);
    }

    const svg = await save(p, 'svg');
    assert(svg.data.length < 4000 && /Font Awesome Free/.test(svg.data), `single svg is small and credited (${svg.data.length})`);
    for (const [b, magic] of [['png', '\x89PNG'], ['webp', 'RIFF'], ['jpg', '\xff\xd8']]) {
      assert((await save(p, b)).data.toString('latin1').startsWith(magic), `${b} export`);
    }

    // Pick a kit from a search and export it
    await p.fill('#search', 'heart');
    await p.click('#pick-btn');
    await p.click('#pick-add');
    await p.waitForSelector('.cell.picked');
    const count = await p.evaluate(() => document.querySelectorAll('.cell.picked').length);
    assert(count > 10 && count < 200, `picked ${count}`);
    const kit = await save(p, 'zip');
    const z = await JSZip.loadAsync(kit.data);
    assert.strictEqual(Object.keys(z.files).filter((f) => /^svg\/.+\.svg$/.test(f)).length, count, 'kit holds only picked icons');
    assert(kit.data.length < 1e6, 'kit is under 1 MB');

    // The exported kit really renders: load its script tag in a blank page and measure a glyph
    const demo = await (await browser.newContext()).newPage();
    await demo.setContent(`<i class="iris iris-heart" style="font-size:80px"></i><script>${await z.file('iris-kit.js').async('string')}</script>`);
    const drawn = await demo.evaluate(async () => {
      await document.fonts.load('80px "Iris"', '\uf190');
      const c = document.createElement('canvas').getContext('2d');
      c.font = '80px "Iris"'; c.fillText('\uf190', 10, 90);
      return document.fonts.size > 0 && c.getImageData(0, 0, 120, 120).data.some((v) => v);
    });
    assert(drawn, 'kit font draws the heart');

    // Full font builds in the background and can be cancelled
    await p.click('#pick-clear');
    await p.click('[data-a=font]');
    await p.waitForFunction(() => document.querySelector('#job-bar').value > 0.02, null, { timeout: 60000 });
    const lag = await p.evaluate(async () => {
      let worst = 0, last = performance.now();
      for (let i = 0; i < 30; i++) { await new Promise(requestAnimationFrame); const n = performance.now(); worst = Math.max(worst, n - last); last = n; }
      return worst;
    });
    assert(lag < 400, `page stays responsive during export (${Math.round(lag)} ms)`);
    await p.click('#job-cancel');
    assert(await p.isHidden('#job'), 'export can be cancelled');
    assert(!(await p.isChecked('#exp-brands')), 'brand logos stay out unless asked for');
    const full = await save(p, 'zip');
    assert(full.data.length < 20e6, `full kit without brands is under 20 MB (${full.data.length})`);
    console.log('full kit without brands', (full.data.length / 1e6).toFixed(1), 'MB');
  };

  const typeface = async () => {
    const p = await open({ viewport: { width: 1400, height: 900 } });
    await p.click('[data-tab=type]');
    assert.strictEqual(await p.getAttribute('[data-tab=type]', 'aria-selected'), 'true');
    assert.strictEqual(await p.locator('#w-pills .on').count(), 9, 'all nine weights preselected');
    await p.fill('#type-text', 'caf\u00e9 \u201cok\u201d \u6f22');
    await p.waitForFunction(() => /\u6f22/.test(document.querySelector('#type-missing').textContent));
    await p.uncheck('#exp-it');
    const fam = await save(p, 'tzip');
    const z = await JSZip.loadAsync(fam.data);
    assert.strictEqual(Object.keys(z.files).filter((f) => f.endsWith('.otf')).length, 9, 'nine fonts');
    assert(z.file('LICENSE.txt'), 'font licence');
    assert((await save(p, 'tfont')).data.length > 10000);
    assert((await save(p, 'tsvg')).data.length > 1000);
    assert((await save(p, 'tpng')).data.length > 1000);
    const unlabelled = await p.evaluate(() => [...document.querySelectorAll('input,select,textarea')]
      .filter((e) => e.offsetParent && !e.getAttribute('aria-label') && !(e.labels && e.labels.length) && !e.title).map((e) => e.id || e.outerHTML));
    assert.deepStrictEqual(unlabelled, [], 'every field has a label');
  };

  const phone = async () => {
    const p = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const width = await p.evaluate(() => document.documentElement.scrollWidth);
    assert(width <= 390, `no sideways scroll (${width})`);
    assert((await p.locator('#icon-grid').boundingBox()).y < 500, 'icons are on the first screen');
    await p.tap('[data-sheet=inspector]');
    assert(await p.isVisible('[data-a=zip]'), 'export opens as a panel');
    await p.tap('[data-sheet=controls]');
    assert(await p.isVisible('#c-weight') && !(await p.isVisible('[data-a=zip]')), 'one panel at a time');
  };

  // Opened straight from disk there is no worker; exports must still work
  const fromDisk = async () => {
    const p = await open({}, 'file://' + path.join(root, 'index.html'));
    await p.fill('#search', 'anchor');
    await p.click('[name=scope][value=shown]');
    assert((await save(p, 'zip')).data.length > 5000, 'kit from a file:// page');
  };

  // Settings saved by earlier versions
  const upgrade = async () => {
    const ctx = await browser.newContext();
    await ctx.addInitScript(() => localStorage.setItem('iris-state-v4', JSON.stringify({ tab: 'icons', icon: { sel: 'shrimp-food', overrides: {} }, type: { exportWeights: [300, 400, 500, 700] } })));
    const p = await ctx.newPage();
    p.on('pageerror', (e) => problems.push(e.message));
    await p.goto(url);
    await p.waitForSelector('.cell svg');
    assert(/iris-shrimp/.test(await p.textContent('#inspector h3')), 'a folded icon name still opens');
    await p.click('[data-tab=type]');
    assert.strictEqual(await p.locator('#w-pills .on').count(), 9, 'old four-weight default moves to nine');
  };

  const results = await Promise.allSettled([desktop(), typeface(), phone(), fromDisk(), upgrade()]);
  await browser.close();
  server.close();
  const failed = results.filter((r) => r.status === 'rejected');
  failed.forEach((r) => console.error(r.reason));
  if (problems.length) console.error('page problems:', problems);
  if (failed.length || problems.length) process.exit(1);
  console.log('ok: portal');
})().catch((e) => { console.error(e); process.exit(1); });
