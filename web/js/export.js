/* Iris exporters: fonts (opentype.js), multi-weight + Italics families, SVG/PNG, CSS/JS reference "kit", zip bundles. */
(function (root) {
  'use strict';
  const C = root.IrisCore, O = root.IrisOutline, Lic = root.IrisLicenses;

  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'iris';

  // Engine units (y down, 100 per em) -> font units (y up, 1000 per em)
  const toUnits = (base) => ([x, y]) => [Math.round(x * 10), Math.round((base - y) * 10)];
  const ICON_BASE = 80;

  // opentype.js 1.3.4 drops a `unicodes` option, so further codes are added after construction
  function withCodes(glyph, more) {
    for (const c of more) glyph.addUnicode(c);
    return glyph;
  }

  function makeFont(family, glyphList, meta) {
    const m = meta || {};
    const isItalic = Boolean(m.italic);
    const wClass = m.weightClass || 400;
    const isBold = wClass >= 700;
    const notdef = new opentype.Glyph({ name: '.notdef', unicode: 0, advanceWidth: 600, path: new opentype.Path() });
    const font = new opentype.Font({
      familyName: family,
      styleName: m.styleName || (isItalic ? 'Italic' : 'Regular'),
      unitsPerEm: 1000,
      ascender: 850,
      descender: -350,
      designer: m.designer || '',
      license: m.license || '',
      licenseURL: m.licenseURL || '',
      version: m.version || 'Version 1.100',
      copyright: m.copyright || '',
      glyphs: [notdef].concat(glyphList),
    });
    font.irisKern = m.kern || null;
    if (font.tables) {
      if (font.tables.os2) {
        font.tables.os2.usWeightClass = wClass;
        font.tables.os2.usWidthClass = m.widthClass || 5;
        let fsSel = 0;
        if (isItalic) fsSel |= 0x01;
        if (isBold) fsSel |= 0x20;
        if (!isItalic && !isBold && wClass === 400) fsSel |= 0x40;
        font.tables.os2.fsSelection = fsSel;
      }
      if (font.tables.head) {
        let mac = 0;
        if (isBold) mac |= 0x01;
        if (isItalic) mac |= 0x02;
        font.tables.head.macStyle = mac;
      }
      if (font.tables.post && isItalic) {
        font.tables.post.italicAngle = -(m.italicAngle || 12);
      }
    }
    return font;
  }

  /** [[left glyph, [[right glyph, units], ...]], ...] sorted by glyph index, ready for a GPOS table. */
  function kernPairs(st, drawn, order) {
    const kern = C.makeKerner(st, (ch) => drawn[ch]);
    let all = [];
    for (const [a, ga] of order) for (const [b, gb] of order) {
      const v = Math.round(kern(a, b) * 10);
      if (v) all.push([ga, gb, v]);
    }
    // One lookup subtable addresses 64 KB; keep the pairs that matter most
    if (all.length > 14000) all = all.sort((x, y) => Math.abs(y[2]) - Math.abs(x[2])).slice(0, 14000);
    const byLeft = new Map();
    for (const [a, b, v] of all) { if (!byLeft.has(a)) byLeft.set(a, []); byLeft.get(a).push([b, v]); }
    return [...byLeft].sort((x, y) => x[0] - y[0]).map(([a, list]) => [a, list.sort((x, y) => x[0] - y[0])]);
  }

  // Typeface -> font. Filters glyphs by enabledScripts if provided.
  function buildTypeface(family, glyphs, style, meta) {
    const st = C.withDefaults(style);
    const activeGlyphs = style && style.enabledScripts ? C.filterGlyphsByScripts(glyphs, style.enabledScripts) : C.filterGlyphsByScripts(glyphs);
    const spaceAdv = Math.round(((st.monospace ? 60 : 32) * st.widthScale + (st.spacing || 0)) * 10);
    const list = [withCodes(new opentype.Glyph({ name: 'space', unicode: 32, advanceWidth: Math.max(120, spaceAdv), path: new opentype.Path() }), [0xa0])];
    const seenCp = new Set([0, 32, 0xa0]);
    const drawn = {}, order = [];
    for (const [ch, g] of Object.entries(activeGlyphs)) {
      if (!ch || ch === ' ') continue;
      const cp = ch.codePointAt(0);
      if (seenCp.has(cp)) continue;
      seenCp.add(cp);
      const r = C.glyphPolys(g, st, ch);
      const gName = 'uni' + cp.toString(16).toUpperCase().padStart(4, '0');
      list.push(new opentype.Glyph({ name: gName, unicode: cp, advanceWidth: Math.round(r.adv * 10), path: O.toFontPath(r.polys, new opentype.Path(), toUnits(C.GUIDES[2])) }));
      drawn[ch] = r;
      order.push([ch, list.length]); // glyph 0 is .notdef, so the index is the length after the push
    }
    return makeFont(family, list, Object.assign({}, meta, { kern: kernPairs(st, drawn, order) }));
  }

  // Build family across selected widths (default [5=Normal]), weights (default all 9) and optional true Italics.
  // opts: { widths: [3, 5, ...], weights: [400, 700, ...], includeItalics: true/false }
  function buildFamily(family, glyphs, style, meta, opts) {
    const o = opts || {};
    const allWidths = C.WIDTH_CLASSES || [{ n: 5, id: 'normal', css: 'normal', name: 'Normal', mult: 1 }];
    const selectedWidths = Array.isArray(o.widths) && o.widths.length
      ? allWidths.filter((wd) => o.widths.includes(wd.n))
      : allWidths.filter((wd) => wd.n === 5);
    const widthList = selectedWidths.length ? selectedWidths : [allWidths.find((wd) => wd.n === 5) || allWidths[0]];
    const selectedWeights = Array.isArray(o.weights) && o.weights.length
      ? C.WEIGHT_CLASSES.filter((wc) => o.weights.includes(wc.n))
      : C.WEIGHT_CLASSES;
    const includeItalics = Boolean(o.includeItalics);
    const baseWScale = (style && style.widthScale) || 1;
    const out = [];
    for (const wd of widthList) {
      const wdPrefix = wd.n === 5 ? '' : wd.name + ' ';
      const effWScale = Math.max(0.45, Math.min(1.8, baseWScale * wd.mult));
      for (const wc of selectedWeights) {
        const regName = wc.n === 400 && wd.n !== 5 ? wd.name : `${wdPrefix}${wc.name}`;
        out.push({
          cls: wc,
          width: wd,
          italic: false,
          font: buildTypeface(
            family,
            glyphs,
            Object.assign({}, style, { weight: wc.w, widthScale: effWScale, italic: false }),
            Object.assign({}, meta, { styleName: regName, weightClass: wc.n, widthClass: wd.n, italic: false })
          ),
        });
        if (includeItalics) {
          const itStyleName = wc.n === 400 ? `${wdPrefix}Italic` : `${wdPrefix}${wc.name} Italic`;
          out.push({
            cls: wc,
            width: wd,
            italic: true,
            font: buildTypeface(
              family,
              glyphs,
              Object.assign({}, style, { weight: wc.w, widthScale: effWScale, italic: true }),
              Object.assign({}, meta, { styleName: itStyleName, weightClass: wc.n, widthClass: wd.n, italic: true, italicAngle: (style && style.italicAngle) || 12 })
            ),
          });
        }
      }
    }
    return out;
  }

  // Icons -> font. Each icon keeps its published code. Names that were folded into an icon keep theirs too.
  // each(name, icon, drawn) runs after every icon so a kit draws it only once.
  async function buildIconFont(family, icons, style, each) {
    const list = [];
    const map = [];
    const pStyle = style && style.partStyle;
    const units = toUnits(ICON_BASE);
    for (const [name, ic] of Object.entries(icons)) {
      const r = C.iconPolys(ic, style, name);
      const path = new opentype.Path();
      if (r.svgD) O.svgToFontPath(r.svgD, path, units);
      else O.toFontPath(pStyle === 'tinted-outline' || !r.secPolys.length ? r.polys : r.secPolys.concat(r.polys), path, units);
      list.push(withCodes(new opentype.Glyph({ name: name.replace(/-/g, '_'), unicode: ic.code, advanceWidth: 1000, path }), ic.oldCodes));
      map.push({ name, cp: ic.code, aliases: ic.aliases });
      if (each) await each(name, ic, r);
    }
    return { font: makeFont(family, list, { license: Lic.SHORT }), map };
  }

  // ---- font files ----
  const checksum = (u8) => {
    let sum = 0;
    for (let i = 0; i < u8.length; i += 4) sum = (sum + (((u8[i] << 24) | ((u8[i + 1] || 0) << 16) | ((u8[i + 2] || 0) << 8) | (u8[i + 3] || 0)) >>> 0)) >>> 0;
    return sum;
  };
  const pad4 = (n) => (n + 3) & ~3;

  function readTables(buf) {
    const dv = new DataView(buf), tables = [];
    for (let i = 0; i < dv.getUint16(4); i++) {
      const o = 12 + i * 16;
      const tag = String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
      tables.push({ tag, data: new Uint8Array(buf, dv.getUint32(o + 8), dv.getUint32(o + 12)) });
    }
    return { flavor: dv.getUint32(0), tables };
  }

  const setTag = (dv, o, tag) => { for (let i = 0; i < 4; i++) dv.setUint8(o + i, tag.charCodeAt(i)); };

  function writeSfnt(flavor, tables) {
    tables.sort((a, b) => (a.tag < b.tag ? -1 : 1));
    const n = tables.length, pow = Math.floor(Math.log2(n));
    let offset = 12 + n * 16;
    const total = tables.reduce((s, t) => s + pad4(t.data.length), offset);
    const buf = new ArrayBuffer(total), dv = new DataView(buf), u8 = new Uint8Array(buf);
    dv.setUint32(0, flavor); dv.setUint16(4, n);
    dv.setUint16(6, 16 << pow); dv.setUint16(8, pow); dv.setUint16(10, n * 16 - (16 << pow));
    let headAt = 0;
    tables.forEach((t, i) => {
      const o = 12 + i * 16;
      u8.set(t.data, offset);
      if (t.tag === 'head') { headAt = offset; dv.setUint32(offset + 8, 0); }
      setTag(dv, o, t.tag);
      dv.setUint32(o + 4, checksum(u8.subarray(offset, offset + t.data.length)));
      dv.setUint32(o + 8, offset); dv.setUint32(o + 12, t.data.length);
      offset += pad4(t.data.length);
    });
    if (headAt) dv.setUint32(headAt + 8, (0xb1b0afba - checksum(u8)) >>> 0);
    return buf;
  }

  /** GPOS table holding one 'kern' feature made of glyph pairs, for every script Iris draws. */
  function gposTable(pairs) {
    const out = [];
    const u16 = (...v) => { for (const x of v) out.push((x >> 8) & 255, x & 255); };
    const tag = (t) => { for (const c of t) out.push(c.charCodeAt(0)); };
    const scripts = ['DFLT', 'cyrl', 'grek', 'latn'];
    const scriptLen = 2 + scripts.length * 6 + 12;
    const featAt = 10 + scriptLen, lookAt = featAt + 14;
    u16(1, 0, 10, featAt, lookAt);
    u16(scripts.length);
    for (const t of scripts) { tag(t); u16(2 + scripts.length * 6); } // all scripts share one entry
    u16(4, 0, 0, 0xffff, 1, 0);
    u16(1); tag('kern'); u16(8, 0, 1, 0);
    u16(1, 4, 2, 0, 1, 8); // one pair-adjustment lookup with one subtable
    const sets = 10 + pairs.length * 2;
    let at = sets;
    const offs = pairs.map(([, l]) => { const o = at; at += 2 + l.length * 4; return o; });
    if (at > 0xffff) throw new Error('kerning table is too large');
    u16(1, at, 4, 0, pairs.length, ...offs);
    for (const [, l] of pairs) { u16(l.length); for (const [g, v] of l) u16(g, v & 0xffff); }
    u16(1, pairs.length, ...pairs.map((p) => p[0]));
    return new Uint8Array(out);
  }

  function fontBytes(font) {
    const buf = font.toArrayBuffer();
    if (!font.irisKern || !font.irisKern.length) return buf;
    const { flavor, tables } = readTables(buf);
    tables.push({ tag: 'GPOS', data: gposTable(font.irisKern) });
    return writeSfnt(flavor, tables.map((t) => ({ tag: t.tag, data: t.data.slice() })));
  }

  async function deflate(u8) {
    const stream = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  /** Same font as a compressed web font (WOFF 1.0). Returns null where the browser cannot compress. */
  async function woffBytes(sfnt) {
    if (typeof CompressionStream === 'undefined') return null;
    const { flavor, tables } = readTables(sfnt);
    const src = new DataView(sfnt);
    const packed = [];
    for (const t of tables) { const z = await deflate(t.data); packed.push(z.length < t.data.length ? z : t.data); }
    let offset = 44 + tables.length * 20;
    const total = packed.reduce((s, z) => s + pad4(z.length), offset);
    const buf = new ArrayBuffer(total), dv = new DataView(buf), u8 = new Uint8Array(buf);
    setTag(dv, 0, 'wOFF');
    dv.setUint32(4, flavor); dv.setUint32(8, total); dv.setUint16(12, tables.length);
    dv.setUint32(16, tables.reduce((s, t) => s + pad4(t.data.length), 12 + tables.length * 16));
    dv.setUint16(20, 1);
    tables.forEach((t, i) => {
      const o = 44 + i * 20;
      setTag(dv, o, t.tag);
      dv.setUint32(o + 4, offset); dv.setUint32(o + 8, packed[i].length); dv.setUint32(o + 12, t.data.length);
      dv.setUint32(o + 16, src.getUint32(12 + i * 16 + 4));
      u8.set(packed[i], offset);
      offset += pad4(packed[i].length);
    });
    return buf;
  }

  function b64(buf) {
    const u = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }

  // ---- reference files (the "FontAwesome style" part) ----
  const fontSrc = (file, woff) => (woff ? `url("${file.replace(/\.otf$/, '.woff')}") format("woff"),` : '') + `url("${file}") format("opentype")`;
  function iconCss(family, file, map, woff) {
    const safeFam = JSON.stringify(family);
    let css = `/* Iris icon font. Usage: <link rel="stylesheet" href="iris.css"> then <i class="iris iris-heart"></i>\n   ${Lic.SHORT} */\n`;
    css += `@font-face{font-family:${safeFam};src:${fontSrc(file, woff)};font-weight:400;font-style:normal;font-display:block}\n`;
    css += `.iris{font-family:${safeFam};font-style:normal;font-weight:400;font-variant:normal;text-transform:none;line-height:1;display:inline-block;vertical-align:-0.125em;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}\n`;
    css += `.iris{font-size:1em;width:1.25em;text-align:center}\n`;
    css += `.iris-2xs{font-size:0.625em}.iris-xs{font-size:0.75em}.iris-sm{font-size:0.875em}.iris-lg{font-size:1.25em}.iris-xl{font-size:1.5em}.iris-2x{font-size:2em}.iris-3x{font-size:3em}.iris-4x{font-size:4em}.iris-5x{font-size:5em}.iris-10x{font-size:10em}\n`;
    css += `.iris-fw{width:1.25em;text-align:center}\n`;
    css += `.iris-rotate-90{transform:rotate(90deg)}.iris-rotate-180{transform:rotate(180deg)}.iris-rotate-270{transform:rotate(270deg)}.iris-flip-h{transform:scaleX(-1)}.iris-flip-v{transform:scaleY(-1)}\n`;
    css += `.iris-spin{animation:iris-spin 1.5s linear infinite}@keyframes iris-spin{to{transform:rotate(360deg)}}\n`;
    css += `.iris-pulse{animation:iris-spin 1s steps(8) infinite}\n`;
    css += `.iris-border{border:0.08em solid var(--iris-border-color, currentColor);border-radius:0.1em;padding:0.2em 0.25em 0.15em}\n`;
    css += `.iris-pull-left{float:left;margin-right:0.3em}.iris-pull-right{float:right;margin-left:0.3em}\n`;
    for (const m of map) css += `${[m.name].concat(m.aliases || []).map((n) => `.iris-${n}::before`).join(',')}{content:"\\${m.cp.toString(16)}"}\n`;
    return css;
  }

  const dataSrc = (buf, woff) => `url(data:font/${woff ? 'woff' : 'otf'};base64,${b64(woff || buf)}) format("${woff ? 'woff' : 'opentype'}")`;
  const styleTag = (css, attr) => `(function(){var s=document.createElement("style");${attr ? 's.setAttribute("data-iris","");' : ''}s.textContent=${JSON.stringify(css)};(document.head||document.documentElement).appendChild(s)})();\n`;

  function kitJs(css, buf, fileLabel, woff) {
    const inline = css.replace(/src:url\([^;]+;/, `src:${dataSrc(buf, woff)};`);
    return `/* Iris kit (${fileLabel}) - load iris-kit.js with a script tag and use <i class="iris iris-NAME"></i>\n   ${Lic.SHORT} */\n${styleTag(inline, true)}`;
  }

  const fileOf = (slugName, wc, italic = false, wd = null) => {
    const wp = wd && wd.n !== 5 ? `${wd.name}-` : '';
    if (italic) return wc.n === 400 ? `${slugName}-${wp}Italic.otf` : `${slugName}-${wp}${wc.name}Italic.otf`;
    return `${slugName}-${wp}${wc.name}.otf`;
  };

  function typeCss(family, slugName, entries, woff) {
    const safeFam = JSON.stringify(family);
    let css = `/* ${family}: usage <link rel="stylesheet" href="${slugName}.css"> then class="${slugName}" */\n`;
    for (const item of entries) {
      const wc = item.cls || item;
      const wd = item.width || { n: 5, css: 'normal', name: 'Normal' };
      const isIt = Boolean(item.italic);
      css += `@font-face{font-family:${safeFam};src:${fontSrc(fileOf(slugName, wc, isIt, wd), woff)};font-weight:${wc.n};font-stretch:${wd.css};font-style:${isIt ? 'italic' : 'normal'};font-display:swap}\n`;
    }
    return css + `.${slugName}{font-family:${safeFam},sans-serif}\n`;
  }

  /** files: [{ cls, width, italic, bytes, woff }] */
  function typeKitJs(family, slugName, files) {
    const safeFam = JSON.stringify(family);
    let css = '';
    for (const f of files) {
      const wd = f.width || { css: 'normal' };
      css += `@font-face{font-family:${safeFam};src:${dataSrc(f.bytes, f.woff)};font-weight:${f.cls.n};font-stretch:${wd.css};font-style:${f.italic ? 'italic' : 'normal'};font-display:swap}`;
    }
    css += `.${slugName}{font-family:${safeFam},sans-serif}`;
    return `/* ${family} kit - load ${slugName}-kit.js with a script tag, then use class="${slugName}" */\n${styleTag(css)}`;
  }

  /** One icon as a standalone SVG: merged curves plus a credit comment. */
  function iconSvg(name, ic, style, drawn) {
    const svg = C.composeSvg(drawn || C.iconPolys(ic, style, name), style, { pathOf: O.toD });
    return svg.replace('>', `><!-- ${Lic.credit(name, ic)} -->`);
  }

  // Badges, shadows and accent colours come along. A plain icon takes the colour of the text around it.
  function spriteSymbols(name, ic, style, drawn) {
    const st = C.withDefaults(style);
    const plain = st.badge === 'none' && st.shadow === 'none';
    const ownColour = st.badge !== 'none' || (ic.brand && st.useBrandColor);
    const parts = C.composeSvg(drawn || C.iconPolys(ic, st, name), ownColour ? st : Object.assign({}, st, { color: 'currentColor' }), { pathOf: O.toD, parts: true });
    const vb = plain ? '0 0 100 100' : parts.viewBox;
    return `<symbol id="${name}" viewBox="${vb}">${parts.content}</symbol>` +
      ic.aliases.map((a) => `<symbol id="${a}" viewBox="${vb}"><use href="#${name}"/></symbol>`).join('');
  }
  const wrapSprite = (symbols) => `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute"><!-- ${Lic.SHORT} -->${symbols.join('')}</svg>`;
  const iconSprite = (icons, style) => wrapSprite(Object.entries(icons).map(([n, ic]) => spriteSymbols(n, ic, style)));

  // ---- whole-set jobs. They run in a worker when the page can start one, else on the page itself ----
  const zipBytes = (zip) => zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  // JSZip would compress these again for nothing
  const STORE = { compression: 'STORE' };

  function ticker(total, report) {
    let done = 0, last = Date.now();
    return async () => {
      done++;
      if (Date.now() - last < 40) return;
      report(done / total);
      await new Promise((r) => setTimeout(r));
      last = Date.now();
    };
  }

  const JOBS = {
    /** { what: 'font' | 'svgs' | 'kit', names, family, style, preset } */
    async icons(a, report) {
      const icons = {};
      for (const n of a.names) icons[n] = root.IRIS_ICONS[n];
      const name = slug(a.family);
      const tick = ticker(a.names.length, report);
      if (a.what === 'font') {
        const { font } = await buildIconFont(a.family, icons, a.style, tick);
        return { name: `${name}.otf`, type: 'font/otf', data: fontBytes(font) };
      }
      const zip = new root.JSZip();
      const symbols = [];
      let otf = null, map = null;
      if (a.what === 'svgs') {
        for (const [n, ic] of Object.entries(icons)) { zip.file(`${n}.svg`, iconSvg(n, ic, a.style)); await tick(); }
      } else {
        const built = await buildIconFont(a.family, icons, a.style, (n, ic, drawn) => {
          zip.file(`svg/${n}.svg`, iconSvg(n, ic, a.style, drawn));
          symbols.push(spriteSymbols(n, ic, a.style, drawn));
          return tick();
        });
        otf = fontBytes(built.font); map = built.map;
      }
      zip.file('LICENSE.txt', Lic.iconLicense());
      if (a.what === 'kit') {
        const woff = await woffBytes(otf);
        const css = iconCss(a.family, `${name}.otf`, map, woff);
        zip.file(`${name}.otf`, otf);
        if (woff) zip.file(`${name}.woff`, woff, STORE);
        zip.file('iris.css', css);
        zip.file('iris-kit.js', kitJs(css, otf, a.family, woff));
        zip.file('iris-sprite.svg', wrapSprite(symbols));
        zip.file('demo.html', demoHtml('icons', a.family, a.names));
        zip.file('style.json', JSON.stringify(a.preset, null, 2));
      }
      return { name: `${name}-${a.what === 'kit' ? 'kit' : 'svg'}.zip`, type: 'application/zip', data: await zipBytes(zip) };
    },

    /** { family, style, meta, widths, weights, italics, preset } */
    async type(a, report) {
      const name = slug(a.family);
      const files = [];
      const total = a.weights.length * a.widths.length * (a.italics ? 2 : 1);
      for (const width of a.widths) for (const weight of a.weights) {
        for (const e of buildFamily(a.family, root.IRIS_GLYPHS, a.style, a.meta, { widths: [width], weights: [weight], includeItalics: a.italics })) {
          const bytes = fontBytes(e.font);
          files.push({ cls: e.cls, width: e.width, italic: e.italic, bytes, woff: await woffBytes(bytes) });
          report(files.length / total);
          await new Promise((r) => setTimeout(r));
        }
      }
      const zip = new root.JSZip();
      for (const f of files) {
        const file = fileOf(name, f.cls, f.italic, f.width);
        zip.file(file, f.bytes);
        if (f.woff) zip.file(file.replace(/\.otf$/, '.woff'), f.woff, STORE);
      }
      zip.file(`${name}.css`, typeCss(a.family, name, files, files.every((f) => f.woff)));
      zip.file(`${name}-kit.js`, typeKitJs(a.family, name, files));
      zip.file('LICENSE.txt', Lic.typeLicense(a.family, a.meta.designer, a.meta.license));
      zip.file('demo.html', demoHtml('type', a.family, files));
      zip.file('style.json', JSON.stringify(a.preset, null, 2));
      return { name: `${name}-family.zip`, type: 'application/zip', data: await zipBytes(zip) };
    },
  };

  /**
   * Run a job off the page's main thread. Returns { promise, cancel }.
   * Pages opened straight from disk cannot start a worker, so there the job runs in small steps instead.
   */
  function runJob(job, args, report) {
    let cancel = () => {};
    const promise = new Promise((resolve, reject) => {
      const stopped = () => Object.assign(new Error('Export cancelled'), { cancelled: true });
      const inline = () => {
        let dead = false;
        cancel = () => { dead = true; };
        JOBS[job](args, (p) => { if (dead) throw stopped(); report(p); }).then((v) => (dead ? reject(stopped()) : resolve(v)), reject);
      };
      let worker;
      try {
        if (location.protocol === 'file:') throw new Error('no worker');
        worker = new Worker('js/worker.js');
      } catch (e) { inline(); return; }
      let started = false;
      cancel = () => { worker.terminate(); reject(stopped()); };
      worker.onmessage = ({ data }) => {
        started = true;
        if (data.progress !== undefined) report(data.progress);
        else {
          worker.terminate();
          if (data.error) reject(new Error(data.error)); else resolve(data.result);
        }
      };
      worker.onerror = (e) => {
        worker.terminate();
        if (started) reject(new Error(e.message || 'export failed')); else inline();
      };
      const scripts = [...document.scripts].map((s) => s.src).filter((u) => u && !/\/js\/app\.js/.test(u));
      worker.postMessage({ job, args, scripts });
    });
    return { promise, cancel: () => cancel() };
  }

  // ---- raster ----
  function svgToBlob(svg, type, size, quality, bg) {
    return new Promise((resolve, reject) => {
      const m = /viewBox="([^"]+)"/.exec(svg).slice(1)[0].split(' ').map(Number);
      const w = size, h = Math.round((size * m[3]) / m[2]);
      const img = new Image();
      img.onload = () => {
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        const ctx = cv.getContext('2d');
        if (bg || type === 'image/jpeg') { ctx.fillStyle = bg || '#ffffff'; ctx.fillRect(0, 0, w, h); }
        ctx.drawImage(img, 0, 0, w, h);
        cv.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), type, quality);
      };
      img.onerror = () => reject(new Error('svg load failed'));
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }

  function download(name, data, type) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: type || 'application/octet-stream' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function demoHtml(kind, familyName, namesOrEntries) {
    const family = familyName.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    if (kind === 'icons') {
      return `<!doctype html><meta charset="utf-8"><title>${family} demo</title><link rel="stylesheet" href="iris.css">\n<style>body{font:16px sans-serif;padding:24px}.g{display:grid;grid-template-columns:repeat(auto-fill,120px);gap:12px}.g div{text-align:center;font-size:12px}.g i{font-size:32px;display:block;margin-bottom:6px}</style>\n<h1>${family}</h1>\n<p>Font: <code>&lt;i class="iris iris-${namesOrEntries[0]}"&gt;&lt;/i&gt;</code> &middot; SVG sprite: <code>&lt;svg&gt;&lt;use href="iris-sprite.svg#${namesOrEntries[0]}"/&gt;&lt;/svg&gt;</code></p>\n<div class="g">${namesOrEntries.map((n) => `<div><i class="iris iris-${n}"></i>${n}</div>`).join('')}</div>`;
    }
    const entries = Array.isArray(namesOrEntries) && namesOrEntries.length
      ? namesOrEntries
      : [100, 200, 300, 400, 500, 600, 700, 800, 900].map((n) => ({ cls: { n, name: '' }, italic: false }));
    return `<!doctype html><meta charset="utf-8"><title>${family} specimen</title><link rel="stylesheet" href="${slug(familyName)}.css">\n<body class="${slug(familyName)}" style="padding:28px;max-width:1100px;margin:auto">\n<h1 style="font-size:64px;font-weight:400;margin:0 0 12px">${family}</h1>\n${entries.map((e) => {
      const w = e.cls ? e.cls.n : e;
      const wd = e.width || { n: 5, css: 'normal', name: '' };
      const it = Boolean(e.italic);
      const wLbl = wd.n !== 5 ? wd.name + ' ' : '';
      return `<p style="font-size:28px;margin:8px 0;font-weight:${w};font-stretch:${wd.css};font-style:${it ? 'italic' : 'normal'}"><span style="font:12px monospace;opacity:.6;display:inline-block;width:170px">${wLbl}${w}${it ? ' italic' : ''}</span> Hamburgefonstiv ABCDEFG abcdefg 0123456789</p>`;
    }).join('\n')}</body>`;
  }

  root.IrisExport = {
    slug, fileOf, buildFamily, buildTypeface, buildIconFont, fontBytes, woffBytes, iconCss, kitJs, typeCss, typeKitJs,
    iconSvg, iconSprite, JOBS, runJob,
    svgToBlob, download, demoHtml,
  };
})(typeof self !== 'undefined' ? self : this);
