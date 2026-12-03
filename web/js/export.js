/* Iris exporters: fonts (opentype.js), multi-weight + Italics families, SVG/PNG, CSS/JS reference "kit", zip bundles. */
(function (root) {
  'use strict';
  const C = root.IrisCore;

  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'iris';

  function contoursToPath(contours) {
    const path = new opentype.Path();
    for (const c of contours) {
      if (c.length < 3) continue;
      path.moveTo(c[0][0], c[0][1]);
      for (let i = 1; i < c.length; i++) path.lineTo(c[i][0], c[i][1]);
      path.close();
    }
    return path;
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

  // Typeface -> font. Filters glyphs by enabledScripts if provided.
  function buildTypeface(family, glyphs, style, meta) {
    const st = C.withDefaults(style);
    const activeGlyphs = style && style.enabledScripts ? C.filterGlyphsByScripts(glyphs, style.enabledScripts) : C.filterGlyphsByScripts(glyphs);
    const spaceAdv = Math.round(((st.monospace ? 60 : 32) * st.widthScale + (st.spacing || 0)) * 10);
    const list = [new opentype.Glyph({ name: 'space', unicode: 32, advanceWidth: Math.max(120, spaceAdv), path: new opentype.Path() })];
    const seenCp = new Set([0, 32]);
    for (const [ch, g] of Object.entries(activeGlyphs)) {
      if (!ch || ch === ' ') continue;
      const cp = ch.codePointAt(0);
      if (seenCp.has(cp)) continue;
      seenCp.add(cp);
      const r = C.glyphPolys(g, st, ch);
      const contours = C.toFontContours(r.polys, 'type');
      const gName = 'uni' + cp.toString(16).toUpperCase().padStart(4, '0');
      list.push(new opentype.Glyph({ name: gName, unicode: cp, advanceWidth: Math.round(r.adv * 10), path: contoursToPath(contours) }));
    }
    return makeFont(family, list, meta);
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

  // Icons -> font. PUA codepoints from U+E000. Brand icons stay 1:1 locked automatically via C.iconPolys!
  function buildIconFont(family, icons, style) {
    const list = [];
    const map = [];
    const pStyle = style && style.partStyle;
    Object.keys(icons).forEach((name, i) => {
      const cp = 0xe000 + i;
      const r = C.iconPolys(icons[name], style, name);
      const fontPolys = (pStyle === 'tinted-outline' || !r.secPolys || !r.secPolys.length)
        ? r.polys
        : r.secPolys.concat(r.polys);
      list.push(new opentype.Glyph({ name: name.replace(/-/g, '_'), unicode: cp, advanceWidth: 1000, path: contoursToPath(C.toFontContours(fontPolys, 'icon')) }));
      map.push({ name, cp });
    });
    return { font: makeFont(family, list), map };
  }

  const fontBytes = (font) => font.toArrayBuffer();
  function b64(buf) {
    const u = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }

  // ---- reference files (the "FontAwesome style" part) ----
  function iconCss(family, file, map) {
    const safeFam = JSON.stringify(family);
    let css = `/* Iris icon font. Usage: <link rel="stylesheet" href="iris.css"> then <i class="iris iris-heart"></i> */\n`;
    css += `@font-face{font-family:${safeFam};src:url("${file}") format("opentype");font-weight:400;font-style:normal;font-display:block}\n`;
    css += `.iris{font-family:${safeFam};font-style:normal;font-weight:400;font-variant:normal;text-transform:none;line-height:1;display:inline-block;vertical-align:-0.125em;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}\n`;
    css += `.iris{font-size:1em;width:1.25em;text-align:center}\n`;
    css += `.iris-2xs{font-size:0.625em}.iris-xs{font-size:0.75em}.iris-sm{font-size:0.875em}.iris-lg{font-size:1.25em}.iris-xl{font-size:1.5em}.iris-2x{font-size:2em}.iris-3x{font-size:3em}.iris-4x{font-size:4em}.iris-5x{font-size:5em}.iris-10x{font-size:10em}\n`;
    css += `.iris-fw{width:1.25em;text-align:center}\n`;
    css += `.iris-rotate-90{transform:rotate(90deg)}.iris-rotate-180{transform:rotate(180deg)}.iris-rotate-270{transform:rotate(270deg)}.iris-flip-h{transform:scaleX(-1)}.iris-flip-v{transform:scaleY(-1)}\n`;
    css += `.iris-spin{animation:iris-spin 1.5s linear infinite}@keyframes iris-spin{to{transform:rotate(360deg)}}\n`;
    css += `.iris-pulse{animation:iris-spin 1s steps(8) infinite}\n`;
    css += `.iris-border{border:0.08em solid var(--iris-border-color, currentColor);border-radius:0.1em;padding:0.2em 0.25em 0.15em}\n`;
    css += `.iris-pull-left{float:left;margin-right:0.3em}.iris-pull-right{float:right;margin-left:0.3em}\n`;
    for (const m of map) css += `.iris-${m.name}::before{content:"\\${m.cp.toString(16)}"}\n`;
    return css;
  }

  function kitJs(css, buf, fileLabel) {
    const inline = css.replace(/url\("[^"]+"\)/, `url(data:font/otf;base64,${b64(buf)})`);
    return `/* Iris kit (${fileLabel}) - add <script src="iris-kit.js"></script> and use <i class="iris iris-NAME"></i> */\n(function(){var s=document.createElement("style");s.setAttribute("data-iris","");s.textContent=${JSON.stringify(inline)};(document.head||document.documentElement).appendChild(s);})();\n`;
  }

  const fileOf = (slugName, wc, italic = false, wd = null) => {
    const wp = wd && wd.n !== 5 ? `${wd.name}-` : '';
    if (italic) return wc.n === 400 ? `${slugName}-${wp}Italic.otf` : `${slugName}-${wp}${wc.name}Italic.otf`;
    return `${slugName}-${wp}${wc.name}.otf`;
  };

  function typeCss(family, slugName, entries) {
    const safeFam = JSON.stringify(family);
    let css = `/* ${family}: usage <link rel="stylesheet" href="${slugName}.css"> then class="${slugName}" */\n`;
    for (const item of entries) {
      const wc = item.cls || item;
      const wd = item.width || { n: 5, css: 'normal', name: 'Normal' };
      const isIt = Boolean(item.italic);
      css += `@font-face{font-family:${safeFam};src:url("${fileOf(slugName, wc, isIt, wd)}") format("opentype");font-weight:${wc.n};font-stretch:${wd.css};font-style:${isIt ? 'italic' : 'normal'};font-display:swap}\n`;
    }
    return css + `.${slugName}{font-family:${safeFam},sans-serif}\n`;
  }

  function typeKitJs(family, slugName, fam) {
    const safeFam = JSON.stringify(family);
    let css = '';
    for (const { cls, width, italic, font } of fam) {
      const wd = width || { css: 'normal' };
      css += `@font-face{font-family:${safeFam};src:url(data:font/otf;base64,${b64(font.toArrayBuffer())}) format("opentype");font-weight:${cls.n};font-stretch:${wd.css};font-style:${italic ? 'italic' : 'normal'};font-display:swap}`;
    }
    css += `.${slugName}{font-family:${safeFam},sans-serif}`;
    return `/* ${family} kit - add <script src="${slugName}-kit.js"></script>, then class="${slugName}" */\n(function(){var s=document.createElement("style");s.textContent=${JSON.stringify(css)};(document.head||document.documentElement).appendChild(s);})();\n`;
  }

  function iconSprite(icons, style) {
    let s = '<svg xmlns="http://www.w3.org/2000/svg" style="display:none">';
    const secOp = style && typeof style.secondaryOpacity === 'number' ? style.secondaryOpacity : 0.38;
    for (const [name, ic] of Object.entries(icons)) {
      const r = C.iconPolys(ic, style, name);
      const sec = r.secPolys && r.secPolys.length ? `<path d="${C.pathD(r.secPolys)}" fill="currentColor" fill-opacity="${secOp}"/>` : '';
      const d = r.svgD || C.pathD(r.polys);
      s += `<symbol id="${name}" viewBox="0 0 100 100">${sec}<path d="${d}" fill="currentColor"/></symbol>`;
    }
    return s + '</svg>';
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

  function demoHtml(kind, family, namesOrEntries) {
    if (kind === 'icons') {
      return `<!doctype html><meta charset="utf-8"><title>${family} demo</title><link rel="stylesheet" href="iris.css">\n<style>body{font:16px sans-serif;padding:24px}.g{display:grid;grid-template-columns:repeat(auto-fill,120px);gap:12px}.g div{text-align:center;font-size:12px}.g i{font-size:32px;display:block;margin-bottom:6px}</style>\n<h1>${family}</h1>\n<p>Font: <code>&lt;i class="iris iris-heart"&gt;&lt;/i&gt;</code> &middot; SVG sprite: <code>&lt;svg&gt;&lt;use href="iris-sprite.svg#heart"/&gt;&lt;/svg&gt;</code></p>\n<div class="g">${namesOrEntries.map((n) => `<div><i class="iris iris-${n}"></i>${n}</div>`).join('')}</div>`;
    }
    const entries = Array.isArray(namesOrEntries) && namesOrEntries.length
      ? namesOrEntries
      : [100, 200, 300, 400, 500, 600, 700, 800, 900].map((n) => ({ cls: { n, name: '' }, italic: false }));
    return `<!doctype html><meta charset="utf-8"><title>${family} specimen</title><link rel="stylesheet" href="${slug(family)}.css">\n<body class="${slug(family)}" style="padding:28px;max-width:1100px;margin:auto">\n<h1 style="font-size:64px;font-weight:400;margin:0 0 12px">${family}</h1>\n${entries.map((e) => {
      const w = e.cls ? e.cls.n : e;
      const wd = e.width || { n: 5, css: 'normal', name: '' };
      const it = Boolean(e.italic);
      const wLbl = wd.n !== 5 ? wd.name + ' ' : '';
      return `<p style="font-size:28px;margin:8px 0;font-weight:${w};font-stretch:${wd.css};font-style:${it ? 'italic' : 'normal'}"><span style="font:12px monospace;opacity:.6;display:inline-block;width:170px">${wLbl}${w}${it ? ' italic' : ''}</span> Hamburgefonstiv ABCDEFG abcdefg 0123456789</p>`;
    }).join('\n')}</body>`;
  }

  root.IrisExport = {
    slug, fileOf, buildFamily, buildTypeface, buildIconFont, fontBytes, iconCss, kitJs, typeCss, typeKitJs, iconSprite,
    svgToBlob, download, demoHtml,
  };
})(typeof self !== 'undefined' ? self : this);
