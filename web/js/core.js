/*
 * Iris core: stroke-skeleton & Bezier brand data -> outline polygons -> SVG / OpenType font paths.
 * Pure functions, no DOM. Works in the browser (window.IrisCore) and node (require).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.IrisCore = factory(root);
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  const getGlobal = () => (typeof window !== 'undefined' && window) || (typeof global !== 'undefined' && global) || root || {};

  const GUIDES = [15, 42, 75, 95]; // cap/asc, x-height, baseline, descender
  const BASELINE = 75;
  const RAD = Math.PI / 180;

  // ---------- geometry helpers ----------
  function expand(items) {
    const pts = [];
    let closed = false;
    const push = (x, y) => {
      const l = pts[pts.length - 1];
      if (!l || Math.abs(l[0] - x) > 0.01 || Math.abs(l[1] - y) > 0.01) pts.push([x, y]);
    };
    for (const it of items) {
      if (it === 'z') { closed = true; continue; }
      if (it[0] === 'arc') {
        const [, cx, cy, rx, ry, a0, a1] = it;
        const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) / 6));
        for (let i = 0; i <= n; i++) {
          const a = (a0 + ((a1 - a0) * i) / n) * RAD;
          push(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
        }
      } else push(it[0], it[1]);
    }
    if (pts.length > 2) {
      const f = pts[0], l = pts[pts.length - 1];
      if (Math.abs(f[0] - l[0]) < 0.05 && Math.abs(f[1] - l[1]) < 0.05) { pts.pop(); closed = true; }
    }
    return { pts, closed };
  }

  function area(p) {
    let a = 0;
    for (let i = 0; i < p.length; i++) {
      const q = p[(i + 1) % p.length];
      a += p[i][0] * q[1] - q[0] * p[i][1];
    }
    return a / 2;
  }

  function orient(p, positive = true) {
    if ((area(p) > 0) !== positive) p.reverse();
    return p;
  }

  function pointInPoly(pt, poly) {
    const x = pt[0], y = pt[1];
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi)) {
        inside = !inside;
      }
    }
    return inside;
  }

  function circle(cx, cy, r, n = 24) {
    const p = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI;
      p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    return p;
  }

  function hull(points) {
    const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [];
    for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    const up = [];
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    lo.pop(); up.pop();
    return lo.concat(up);
  }

  // ---------- Full SVG 1.1 / 2 Path Parser & Adaptive Bezier Sampler ----------
  function arcToCubics(x1, y1, rxIn, ryIn, phiDeg, fa, fs, x2, y2) {
    if (Math.abs(x1 - x2) < 1e-6 && Math.abs(y1 - y2) < 1e-6) return [];
    let rx = Math.abs(rxIn), ry = Math.abs(ryIn);
    if (rx < 1e-6 || ry < 1e-6) return [[x1, y1, x2, y2, x2, y2]];
    const phi = (phiDeg % 360) * RAD;
    const cosP = Math.cos(phi), sinP = Math.sin(phi);
    const dx2 = (x1 - x2) / 2, dy2 = (y1 - y2) / 2;
    const x1p = cosP * dx2 + sinP * dy2;
    const y1p = -sinP * dx2 + cosP * dy2;
    const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
    if (lam > 1) { const s = Math.sqrt(lam); rx *= s; ry *= s; }
    const rx2 = rx * rx, ry2 = ry * ry, x1p2 = x1p * x1p, y1p2 = y1p * y1p;
    let num = rx2 * ry2 - rx2 * y1p2 - ry2 * x1p2;
    if (num < 0) num = 0;
    const den = rx2 * y1p2 + ry2 * x1p2;
    const coef = (fa === fs ? -1 : 1) * Math.sqrt(den > 1e-12 ? num / den : 0);
    const cxp = coef * ((rx * y1p) / ry);
    const cyp = coef * (-(ry * x1p) / rx);
    const cx = cosP * cxp - sinP * cyp + (x1 + x2) / 2;
    const cy = sinP * cxp + cosP * cyp + (y1 + y2) / 2;
    const vAngle = (ux, uy, vx, vy) => {
      const dot = ux * vx + uy * vy;
      const len = Math.hypot(ux, uy) * Math.hypot(vx, vy);
      let a = Math.acos(Math.max(-1, Math.min(1, len > 1e-12 ? dot / len : 1)));
      if (ux * vy - uy * vx < 0) a = -a;
      return a;
    };
    const th1 = vAngle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
    let dth = vAngle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
    if (!fs && dth > 0) dth -= 2 * Math.PI;
    else if (fs && dth < 0) dth += 2 * Math.PI;
    const segs = Math.max(1, Math.ceil(Math.abs(dth) / (Math.PI / 2)));
    const delta = dth / segs;
    const t = (4 / 3) * Math.tan(delta / 4);
    const out = [];
    for (let i = 0; i < segs; i++) {
      const a0 = th1 + i * delta, a1 = a0 + delta;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const p0x = c0 - t * s0, p0y = s0 + t * c0;
      const p1x = c1 + t * s1, p1y = s1 - t * c1;
      const mapPt = (px, py) => [
        cx + cosP * rx * px - sinP * ry * py,
        cy + sinP * rx * px + cosP * ry * py,
      ];
      const cp1 = mapPt(p0x, p0y), cp2 = mapPt(p1x, p1y), ep = mapPt(c1, s1);
      out.push([cp1[0], cp1[1], cp2[0], cp2[1], ep[0], ep[1]]);
    }
    return out;
  }

  function sampleCubic(x0, y0, x1, y1, x2, y2, x3, y3, out, tol = 0.14, depth = 0) {
    if (depth < 8) {
      const dx = x3 - x0, dy = y3 - y0;
      const d2 = Math.abs((x1 - x3) * dy - (y1 - y3) * dx);
      const d3 = Math.abs((x2 - x3) * dy - (y2 - y3) * dx);
      if ((d2 + d3) * (d2 + d3) > tol * tol * (dx * dx + dy * dy + 1e-6)) {
        const x01 = (x0 + x1) / 2, y01 = (y0 + y1) / 2;
        const x12 = (x1 + x2) / 2, y12 = (y1 + y2) / 2;
        const x23 = (x2 + x3) / 2, y23 = (y2 + y3) / 2;
        const x012 = (x01 + x12) / 2, y012 = (y01 + y12) / 2;
        const x123 = (x12 + x23) / 2, y123 = (y12 + y23) / 2;
        const x0123 = (x012 + x123) / 2, y0123 = (y012 + y123) / 2;
        sampleCubic(x0, y0, x01, y01, x012, y012, x0123, y0123, out, tol, depth + 1);
        sampleCubic(x0123, y0123, x123, y123, x23, y23, x3, y3, out, tol, depth + 1);
        return;
      }
    }
    out.push([x3, y3]);
  }

  const r3 = (n) => Math.round(n * 1000) / 1000;

  function parseSvgPath(d, vbW = 24, vbH = 24, targetSpan = 76) {
    const s = String(d || '');
    const len = s.length;
    let idx = 0;
    const w = vbW || 24, h = vbH || 24;
    const sc = targetSpan / Math.max(w, h);
    const ox = 50 - (w * sc) / 2, oy = 50 - (h * sc) / 2;
    const tx = (x) => ox + x * sc, ty = (y) => oy + y * sc;

    const skipWs = () => {
      while (idx < len) {
        const c = s.charCodeAt(idx);
        if (c === 32 || c === 9 || c === 10 || c === 13 || c === 44) idx++;
        else break;
      }
    };
    const hasNum = () => {
      skipWs();
      if (idx >= len) return false;
      const c = s.charCodeAt(idx);
      return (c >= 48 && c <= 57) || c === 43 || c === 45 || c === 46;
    };
    const readNum = () => {
      skipWs();
      const start = idx;
      if (idx < len && (s[idx] === '+' || s[idx] === '-')) idx++;
      let hasDigits = false;
      while (idx < len && s.charCodeAt(idx) >= 48 && s.charCodeAt(idx) <= 57) { idx++; hasDigits = true; }
      if (idx < len && s[idx] === '.') {
        idx++;
        while (idx < len && s.charCodeAt(idx) >= 48 && s.charCodeAt(idx) <= 57) { idx++; hasDigits = true; }
      }
      if (hasDigits && idx < len && (s[idx] === 'e' || s[idx] === 'E')) {
        idx++;
        if (idx < len && (s[idx] === '+' || s[idx] === '-')) idx++;
        while (idx < len && s.charCodeAt(idx) >= 48 && s.charCodeAt(idx) <= 57) idx++;
      }
      return parseFloat(s.slice(start, idx)) || 0;
    };
    const readFlag = () => {
      skipWs();
      const ch = s[idx];
      if (ch === '0' || ch === '1') { idx++; return ch === '1' ? 1 : 0; }
      return readNum() ? 1 : 0;
    };

    const rawPolys = [];
    let curPoly = null;
    let svgCmds = '';
    let cx = 0, cy = 0, sx = 0, sy = 0;
    let lastC2x = 0, lastC2y = 0, lastQx = 0, lastQy = 0;
    let prevCmd = '';

    const pushPt = (px, py) => {
      if (!curPoly) curPoly = [];
      const X = tx(px), Y = ty(py);
      const last = curPoly[curPoly.length - 1];
      if (!last || Math.hypot(last[0] - X, last[1] - Y) > 0.005) curPoly.push([X, Y]);
    };
    const finishSub = () => {
      if (curPoly && curPoly.length >= 3) {
        const f = curPoly[0], l = curPoly[curPoly.length - 1];
        if (Math.hypot(f[0] - l[0], f[1] - l[1]) < 0.02) curPoly.pop();
        if (curPoly.length >= 3 && Math.abs(area(curPoly)) > 0.02) rawPolys.push(curPoly);
      }
      curPoly = null;
    };

    while (idx < len) {
      skipWs();
      if (idx >= len) break;
      let cmd = s[idx];
      if ((cmd >= 'A' && cmd <= 'Z') || (cmd >= 'a' && cmd <= 'z')) {
        idx++;
      } else {
        cmd = prevCmd === 'M' ? 'L' : prevCmd === 'm' ? 'l' : prevCmd;
        if (!cmd) break;
      }

      if (cmd === 'Z' || cmd === 'z') {
        svgCmds += 'Z';
        cx = sx; cy = sy;
        finishSub();
        prevCmd = cmd;
        continue;
      }

      const rel = cmd >= 'a' && cmd <= 'z';
      const up = cmd.toUpperCase();

      do {
        if (up === 'M') {
          finishSub();
          const x = readNum() + (rel ? cx : 0);
          const y = readNum() + (rel ? cy : 0);
          cx = sx = x; cy = sy = y;
          pushPt(cx, cy);
          svgCmds += `M${r3(tx(cx))} ${r3(ty(cy))}`;
          prevCmd = cmd;
          // Implicit subsequent pairs are lineTo
          while (hasNum()) {
            const lx = readNum() + (rel ? cx : 0);
            const ly = readNum() + (rel ? cy : 0);
            cx = lx; cy = ly;
            pushPt(cx, cy);
            svgCmds += `L${r3(tx(cx))} ${r3(ty(cy))}`;
            prevCmd = rel ? 'l' : 'L';
          }
          break;
        } else if (up === 'L') {
          const x = readNum() + (rel ? cx : 0), y = readNum() + (rel ? cy : 0);
          cx = x; cy = y;
          pushPt(cx, cy);
          svgCmds += `L${r3(tx(cx))} ${r3(ty(cy))}`;
        } else if (up === 'H') {
          cx = readNum() + (rel ? cx : 0);
          pushPt(cx, cy);
          svgCmds += `L${r3(tx(cx))} ${r3(ty(cy))}`;
        } else if (up === 'V') {
          cy = readNum() + (rel ? cy : 0);
          pushPt(cx, cy);
          svgCmds += `L${r3(tx(cx))} ${r3(ty(cy))}`;
        } else if (up === 'C') {
          const x1 = readNum() + (rel ? cx : 0), y1 = readNum() + (rel ? cy : 0);
          const x2 = readNum() + (rel ? cx : 0), y2 = readNum() + (rel ? cy : 0);
          const x = readNum() + (rel ? cx : 0), y = readNum() + (rel ? cy : 0);
          if (!curPoly) pushPt(cx, cy);
          sampleCubic(tx(cx), ty(cy), tx(x1), ty(y1), tx(x2), ty(y2), tx(x), ty(y), curPoly);
          svgCmds += `C${r3(tx(x1))} ${r3(ty(y1))} ${r3(tx(x2))} ${r3(ty(y2))} ${r3(tx(x))} ${r3(ty(y))}`;
          lastC2x = x2; lastC2y = y2; cx = x; cy = y;
        } else if (up === 'S') {
          const x1 = (prevCmd === 'C' || prevCmd === 'c' || prevCmd === 'S' || prevCmd === 's') ? 2 * cx - lastC2x : cx;
          const y1 = (prevCmd === 'C' || prevCmd === 'c' || prevCmd === 'S' || prevCmd === 's') ? 2 * cy - lastC2y : cy;
          const x2 = readNum() + (rel ? cx : 0), y2 = readNum() + (rel ? cy : 0);
          const x = readNum() + (rel ? cx : 0), y = readNum() + (rel ? cy : 0);
          if (!curPoly) pushPt(cx, cy);
          sampleCubic(tx(cx), ty(cy), tx(x1), ty(y1), tx(x2), ty(y2), tx(x), ty(y), curPoly);
          svgCmds += `C${r3(tx(x1))} ${r3(ty(y1))} ${r3(tx(x2))} ${r3(ty(y2))} ${r3(tx(x))} ${r3(ty(y))}`;
          lastC2x = x2; lastC2y = y2; cx = x; cy = y;
        } else if (up === 'Q') {
          const qx = readNum() + (rel ? cx : 0), qy = readNum() + (rel ? cy : 0);
          const x = readNum() + (rel ? cx : 0), y = readNum() + (rel ? cy : 0);
          const x1 = cx + (2 / 3) * (qx - cx), y1 = cy + (2 / 3) * (qy - cy);
          const x2 = x + (2 / 3) * (qx - x), y2 = y + (2 / 3) * (qy - y);
          if (!curPoly) pushPt(cx, cy);
          sampleCubic(tx(cx), ty(cy), tx(x1), ty(y1), tx(x2), ty(y2), tx(x), ty(y), curPoly);
          svgCmds += `Q${r3(tx(qx))} ${r3(ty(qy))} ${r3(tx(x))} ${r3(ty(y))}`;
          lastQx = qx; lastQy = qy; cx = x; cy = y;
        } else if (up === 'T') {
          const qx = (prevCmd === 'Q' || prevCmd === 'q' || prevCmd === 'T' || prevCmd === 't') ? 2 * cx - lastQx : cx;
          const qy = (prevCmd === 'Q' || prevCmd === 'q' || prevCmd === 'T' || prevCmd === 't') ? 2 * cy - lastQy : cy;
          const x = readNum() + (rel ? cx : 0), y = readNum() + (rel ? cy : 0);
          const x1 = cx + (2 / 3) * (qx - cx), y1 = cy + (2 / 3) * (qy - cy);
          const x2 = x + (2 / 3) * (qx - x), y2 = y + (2 / 3) * (qy - y);
          if (!curPoly) pushPt(cx, cy);
          sampleCubic(tx(cx), ty(cy), tx(x1), ty(y1), tx(x2), ty(y2), tx(x), ty(y), curPoly);
          svgCmds += `Q${r3(tx(qx))} ${r3(ty(qy))} ${r3(tx(x))} ${r3(ty(y))}`;
          lastQx = qx; lastQy = qy; cx = x; cy = y;
        } else if (up === 'A') {
          const arx = readNum(), ary = readNum(), rot = readNum();
          const fa = readFlag(), fs = readFlag();
          const x = readNum() + (rel ? cx : 0), y = readNum() + (rel ? cy : 0);
          if (!curPoly) pushPt(cx, cy);
          const cubics = arcToCubics(cx, cy, arx, ary, rot, fa, fs, x, y);
          for (const [c1x, c1y, c2x, c2y, ex, ey] of cubics) {
            sampleCubic(tx(cx), ty(cy), tx(c1x), ty(c1y), tx(c2x), ty(c2y), tx(ex), ty(ey), curPoly);
            svgCmds += `C${r3(tx(c1x))} ${r3(ty(c1y))} ${r3(tx(c2x))} ${r3(ty(c2y))} ${r3(tx(ex))} ${r3(ty(ey))}`;
            cx = ex; cy = ey;
          }
          cx = x; cy = y;
        }
        prevCmd = cmd;
      } while (hasNum());
    }
    finishSub();

    // Normalize polygon winding by true ray-cast containment depth so .otf CFF contours & nonzero fills both work
    const meta = rawPolys.map((p) => ({ p, absA: Math.abs(area(p)) }));
    const oriented = meta.map((m, i) => {
      const p = m.p;
      const samples = [p[0], p[Math.floor(p.length / 3)], p[Math.floor((2 * p.length) / 3)]];
      let depth = 0;
      for (let j = 0; j < meta.length; j++) {
        if (i === j || meta[j].absA <= m.absA * 1.01) continue;
        let hits = 0;
        for (const sp of samples) if (pointInPoly(sp, meta[j].p)) hits++;
        if (hits >= 2) depth++;
      }
      return orient(p.slice(), depth % 2 === 0);
    });

    return { polys: oriented, svgD: svgCmds };
  }

  // ---------- stroke expander ----------
  function strokePolys(pts, closed, w, cap = 'round', join = 'round') {
    const h = Math.max(0.25, w / 2);
    const out = [];
    if (!pts.length) return out;
    if (pts.length === 1) { out.push(orient(circle(pts[0][0], pts[0][1], h))); return out; }
    const n = pts.length;
    const segCount = closed ? n : n - 1;
    const dirs = [];
    for (let i = 0; i < segCount; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      dirs.push(len < 1e-6 ? null : [dx / len, dy / len, len]);
    }
    for (let i = 0; i < segCount; i++) {
      const d = dirs[i];
      if (!d) continue;
      let a = pts[i], b = pts[(i + 1) % n];
      if (cap === 'square' && !closed) {
        if (i === 0) a = [a[0] - d[0] * h, a[1] - d[1] * h];
        if (i === segCount - 1) b = [b[0] + d[0] * h, b[1] + d[1] * h];
      }
      const nx = -d[1] * h, ny = d[0] * h;
      out.push(orient([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]));
    }
    const joinAt = (v, d1, d2) => {
      if (!d1 || !d2) return;
      const cr = d1[0] * d2[1] - d1[1] * d2[0];
      const dt = d1[0] * d2[0] + d1[1] * d2[1];
      const turn = Math.abs(Math.atan2(cr, dt)) / RAD;
      if (turn < 0.5) return;
      if (join === 'round' && turn > 22) { out.push(orient(circle(v[0], v[1], h))); return; }
      const n1 = [-d1[1] * h, d1[0] * h], n2 = [-d2[1] * h, d2[0] * h];
      out.push(orient(hull([[v[0] + n1[0], v[1] + n1[1]], [v[0] - n1[0], v[1] - n1[1]], [v[0] + n2[0], v[1] + n2[1]], [v[0] - n2[0], v[1] - n2[1]]])));
    };
    if (closed) for (let i = 0; i < n; i++) joinAt(pts[i], dirs[(i - 1 + segCount) % segCount], dirs[i]);
    else for (let i = 1; i < n - 1; i++) joinAt(pts[i], dirs[i - 1], dirs[i]);
    if (!closed && cap === 'round') {
      out.push(orient(circle(pts[0][0], pts[0][1], h)));
      out.push(orient(circle(pts[n - 1][0], pts[n - 1][1], h)));
    }
    return out;
  }

  const xf = (polys, fn) => polys.map((p) => p.map(([x, y]) => fn(x, y)));
  const move = (polys, dx, dy) => xf(polys, (x, y) => [x + dx, y + dy]);

  // ---------- defaults ----------
  const DEFAULT_STYLE = {
    // shape
    weight: 8, weightScale: 1, cap: 'round', join: 'round', fillMode: 'outline', rotate: 0, flipH: false,
    // typography anatomy & proportions
    serif: false, serifStyle: 'bracketed', serifLen: 10.5, serifThick: 0.55, bracketSize: 0.65,
    terminalBalls: 'none', // 'none' | 'ball' | 'teardrop'
    contrast: 0, stressAngle: 0, reverseContrast: false,
    slant: 0, italic: false, italicAngle: 12,
    widthScale: 1, xHeightScale: 1.15, crossbarShift: 0, spacing: 0,
    monospace: false, stencil: false, smallCaps: false,
    archetype: 'sans', scriptMode: 'none', // 'none' | 'casual' | 'formal'
    // letterform alternates
    aStyle: 'auto', gStyle: 'auto', mStyle: 'auto', rStyle: 'auto', gCapStyle: 'auto', qStyle: 'auto', yStyle: 'auto',
    iCapStyle: 'auto', lStyle: 'auto', zeroStyle: 'plain', sevenStyle: 'plain', zStyle: 'plain',
    // per-character overrides: { [ch]: { serifs: { [id]: bool }, hiddenStrokes: { [idx]: bool }, variant: string } }
    glyphOverrides: null,
    // composition
    color: '#111827', useBrandColor: false,
    badge: 'none', badgeColor: '#4f46e5', badgePad: 14, pad: 8,
    shadow: 'none', shadowColor: '#000000', shadowOpacity: 0.35, shadowAngle: 45, shadowLen: 6,
  };

  const WEIGHT_CLASSES = [
    { n: 100, name: 'Thin', w: 2.5 }, { n: 200, name: 'ExtraLight', w: 4 }, { n: 300, name: 'Light', w: 6 },
    { n: 400, name: 'Regular', w: 8 }, { n: 500, name: 'Medium', w: 10 }, { n: 600, name: 'SemiBold', w: 12 },
    { n: 700, name: 'Bold', w: 14.5 }, { n: 800, name: 'ExtraBold', w: 17 }, { n: 900, name: 'Black', w: 20 },
  ];

  const withDefaults = (s) => Object.assign({}, DEFAULT_STYLE, s || {});

  // ---------- anatomical serif polygon builders ----------
  // Builds a single serif/beak/ball polygon in un-contrasted glyph space (so broad-nib contrast won't crush thin serifs to 0)
  function buildSerifPolys(anchor, st, stemW, horizW) {
    const kind = anchor.kind;
    const x = anchor.x, y = anchor.y;
    const style = st.serifStyle === 'none' ? 'bracketed' : (st.serifStyle || 'bracketed');
    const compact = kind === 'foot-compact' ? 0.7 : 1;
    const hw = stemW / 2;
    const ext = Math.max(2.5, st.serifLen * compact);
    const ft = style === 'hairline'
      ? Math.max(1.3, Math.min(2.6, horizW * 0.65))
      : style === 'slab' || style === 'rounded-slab'
        ? Math.max(2.4, stemW * st.serifThick)
        : Math.max(1.6, Math.min(stemW * 0.65, horizW * 0.8 + stemW * st.serifThick * 0.25));
    const brH = style === 'bracketed' ? Math.max(2.5, ext * (st.bracketSize || 0.65)) : style === 'wedge' ? Math.max(2, ext * 0.45) : 0;

    if (kind === 'ball') {
      const r = Math.max(2.2, stemW * (st.terminalBalls === 'teardrop' ? 0.56 : 0.62));
      const dx = anchor.dx || 0, dy = anchor.dy || 0;
      const bx = x - dx * r * 0.45, by = y - dy * r * 0.45;
      return [orient(circle(bx, by, r, 20), true)];
    }

    if (style === 'diamond' && (kind.startsWith('foot') || kind.startsWith('cap') || kind === 'head-left')) {
      const dw = hw * 1.45, dh = Math.max(3, stemW * 0.6);
      const cy = kind.startsWith('foot') ? y - dh * 0.45 : y + dh * 0.45;
      return [orient([[x, cy - dh], [x + dw, cy], [x, cy + dh], [x - dw, cy]], true)];
    }

    // Horizontal arm beaks (E, F, L, T, Z, C, G, S, etc.)
    if (kind === 'beak-down' || kind === 'beak-up' || kind === 'beak-mid' || kind === 'arc-beak') {
      const dirY = kind === 'beak-up' ? -1 : 1;
      const bLen = kind === 'beak-mid' ? ext * 0.72 : ext * 1.08;
      const bThick = Math.max(1.6, ft * 1.05);
      const signX = anchor.sideX || 1; // +1 right end of arm, -1 left end of arm
      if (kind === 'beak-mid') {
        const xIn = x - signX * bThick;
        return [orient([
          [x, y - bLen], [x, y + bLen],
          [xIn, y + ft * 0.6], [xIn, y - ft * 0.6],
        ], true)];
      }
      if (kind === 'arc-beak') {
        return [orient([
          [x + bThick * 0.4, y - bLen * 0.85],
          [x + bThick * 0.5, y + bLen * 0.35],
          [x - bThick * 0.9, y + bLen * 0.1],
          [x - bThick * 0.5, y - bLen * 0.45],
        ], true)];
      }
      // Curved/angled bracketed beak at arm tip
      const yBase = y - dirY * (horizW / 2);
      const yTip = yBase + dirY * (horizW + bLen);
      const xOuter = x;
      const xInner = x - signX * (style === 'slab' || style === 'rounded-slab' ? bThick * 1.25 : bThick);
      const xGusset = x - signX * (bThick + brH * 0.85);
      const yInner = y + dirY * (horizW / 2);
      return [orient([
        [xOuter, yBase],
        [xOuter, yTip],
        [xInner, yTip],
        [xInner + (xGusset - xInner) * 0.35, yInner + dirY * bLen * 0.35],
        [xGusset, yInner],
        [xGusset, yBase],
      ], true)];
    }

    // Lowercase asymmetric left-pointing head wedge (b, d, h, i, j, k, l, m, n, p, q, r, u)
    if (kind === 'head-left') {
      const leftX = x - hw - ext * 0.95;
      const rightX = x + hw;
      if (style === 'hairline' || style === 'slab' || style === 'rounded-slab') {
        const ps = [orient([[leftX, y], [rightX, y], [rightX, y + ft], [leftX, y + ft]], true)];
        if (style === 'rounded-slab') ps.push(orient(circle(leftX, y + ft / 2, ft / 2, 14), true));
        return ps;
      }
      // Sloped Times/Garamond flag wedge
      const drop = Math.max(2.6, ext * 0.42);
      return [orient([
        [rightX, y],
        [rightX, y + ft + brH * 0.5],
        [x - hw, y + ft + brH * 0.65],
        [leftX, y + drop + ft * 0.85],
        [leftX, y + drop * 0.45],
      ], true)];
    }

    // Lowercase right-exit foot spur (a, d, u)
    if (kind === 'spur-right') {
      if (st.italic) {
        // Upturned italic hook
        return strokePolys([[x, y - stemW * 0.4], [x + ext * 0.45, y - ft * 0.3], [x + ext * 0.95, y - ext * 0.55]], false, Math.max(1.8, ft * 1.15), 'round', 'round');
      }
      const leftX = x - hw;
      const rightX = x + hw + ext * 0.85;
      return [orient([
        [leftX, y],
        [rightX, y],
        [rightX, y - ft],
        [x + hw + brH * 0.35, y - ft - brH * 0.2],
        [x + hw, y - ft - brH * 0.8],
        [leftX, y - ft],
      ], true)];
    }

    // Standard top (cap-both, cap-left, cap-right) or bottom (foot-both, foot-compact, foot-left, foot-right)
    const isFoot = kind.startsWith('foot');
    const dir = isFoot ? -1 : 1; // +dir goes inward along stem from outer guide y
    const hasLeft = kind !== 'cap-right' && kind !== 'foot-right';
    const hasRight = kind !== 'cap-left' && kind !== 'foot-left';
    const lx = hasLeft ? x - hw - ext : x - hw;
    const rx = hasRight ? x + hw + ext : x + hw;

    if (brH <= 0.1) {
      const ps = [orient([[lx, y], [rx, y], [rx, y + dir * ft], [lx, y + dir * ft]], true)];
      if (style === 'rounded-slab') {
        if (hasLeft) ps.push(orient(circle(lx, y + (dir * ft) / 2, ft / 2, 14), true));
        if (hasRight) ps.push(orient(circle(rx, y + (dir * ft) / 2, ft / 2, 14), true));
      }
      return ps;
    }

    // Smooth concave bracketed / wedge serif polygon
    const pts = [];
    // Walk outer baseline/capline from lx to rx (with subtle cupped arch on 'wedge')
    if (style === 'wedge') {
      pts.push([lx, y], [(lx + rx) / 2, y + dir * (ft * 0.28)], [rx, y]);
    } else {
      pts.push([lx, y], [rx, y]);
    }
    // Right inner bracket curve from [rx, y + dir*ft] to [x + hw, y + dir*(ft + brH)]
    if (hasRight) {
      pts.push([rx, y + dir * ft]);
      const steps = 5;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        // Quadratic Bezier: P0=(rx, y+dir*ft), P1=(x+hw + ext*0.18, y+dir*(ft + brH*0.12)), P2=(x+hw, y+dir*(ft+brH))
        const u = 1 - t;
        const px = u * u * rx + 2 * u * t * (x + hw + ext * 0.16) + t * t * (x + hw);
        const py = u * u * (y + dir * ft) + 2 * u * t * (y + dir * (ft + brH * 0.14)) + t * t * (y + dir * (ft + brH));
        pts.push([px, py]);
      }
    } else {
      pts.push([rx, y + dir * (ft + brH * 0.5)]);
    }
    // Left inner bracket curve from [x - hw, y + dir*(ft + brH)] to [lx, y + dir*ft]
    if (hasLeft) {
      const steps = 5;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const u = 1 - t;
        const px = u * u * (x - hw) + 2 * u * t * (x - hw - ext * 0.16) + t * t * lx;
        const py = u * u * (y + dir * (ft + brH)) + 2 * u * t * (y + dir * (ft + brH * 0.14)) + t * t * (y + dir * ft);
        pts.push([px, py]);
      }
    } else {
      pts.push([lx, y + dir * (ft + brH * 0.5)]);
    }
    return [orient(pts, true)];
  }

  // ---------- glyph resolution, diacritics & language scripts ----------
  function glyphScript(ch, g) {
    if (g && g.script) return g.script;
    const cp = ch.codePointAt(0);
    if (cp <= 0x007f) return 'latin';
    if (cp >= 0x0370 && cp <= 0x03ff) return 'greek';
    if (cp >= 0x0400 && cp <= 0x052f) return 'cyrillic';
    return 'latin-ext';
  }

  function filterGlyphsByScripts(glyphs, enabledScripts) {
    const G = getGlobal();
    const en = enabledScripts || { latin: true, 'latin-ext': true, cyrillic: true, greek: true };
    const out = {};
    for (const [ch, g] of Object.entries(glyphs || {})) {
      const sc = glyphScript(ch, g);
      if (en[sc] !== false) out[ch] = g;
    }
    if (en['latin-ext'] !== false && G.IRIS_DIACRITIC_MAP) {
      for (const [ch, spec] of Object.entries(G.IRIS_DIACRITIC_MAP)) {
        if (!out[ch] && (glyphs[spec[0]] || out[spec[0]])) {
          out[ch] = { w: (glyphs[spec[0]] || out[spec[0]]).w, script: 'latin-ext', diacritic: spec, s: (glyphs[spec[0]] || out[spec[0]]).s };
        }
      }
    }
    return out;
  }

  function resolveBaseGlyph(ch, baseGlyph, st, ov) {
    const G = getGlobal();
    const alts = (G.IRIS_GLYPH_ALTS && G.IRIS_GLYPH_ALTS[ch]) || null;
    if (ov && ov.variant && alts && alts[ov.variant]) return alts[ov.variant];

    if (st.scriptMode && st.scriptMode !== 'none' && G.IRIS_SCRIPT_GLYPHS && G.IRIS_SCRIPT_GLYPHS[ch]) {
      return G.IRIS_SCRIPT_GLYPHS[ch];
    }
    if (st.archetype === 'blackletter' && G.IRIS_BLACKLETTER_GLYPHS && G.IRIS_BLACKLETTER_GLYPHS[ch]) {
      return G.IRIS_BLACKLETTER_GLYPHS[ch];
    }

    if (alts) {
      if (st.italic && ch === 'a' && alts.cursive) return alts.cursive;
      if (st.italic && ch === 'f' && alts.italic) return alts.italic;
      const mapKey = {
        a: st.aStyle, g: st.gStyle, M: st.mStyle, R: st.rStyle, G: st.gCapStyle,
        Q: st.qStyle, y: st.yStyle, I: st.iCapStyle, l: st.lStyle, i: st.monospace ? 'barred' : 'plain',
        '0': st.zeroStyle, '7': st.sevenStyle, Z: st.zStyle, z: st.zStyle,
      }[ch];
      if (mapKey && mapKey !== 'auto' && alts[mapKey]) return alts[mapKey];
      // Smart defaults by archetype when set to 'auto'
      if (!mapKey || mapKey === 'auto') {
        const isRoman = st.serif || st.archetype === 'serif';
        const isGrotesque = st.archetype === 'grotesque';
        if (ch === 'a' && (isRoman || isGrotesque || st.monospace) && alts.double) return alts.double;
        if (ch === 'g' && isRoman && !st.monospace && alts.double) return alts.double;
        if (ch === 'R' && (isRoman || isGrotesque) && alts.curved) return alts.curved;
        if (ch === 'Q' && isRoman && alts.classic) return alts.classic;
        if (ch === 'I' && st.monospace && alts.barred) return alts.barred;
        if (ch === 'l' && st.monospace && alts.barred) return alts.barred;
        if (ch === 'G' && st.archetype === 'geometric' && alts.geometric) return alts.geometric;
        if (ch === 'M' && st.archetype === 'geometric' && alts.splayed) return alts.splayed;
        if (ch === 'y' && st.archetype === 'geometric' && alts.straight) return alts.straight;
      }
    }
    return baseGlyph;
  }

  function diacriticStrokes(accent, cx, topY, botY) {
    const y = topY - 9;
    switch (accent) {
      case 'acute': return [[[cx - 4, y + 3], [cx + 6, y - 6]]];
      case 'grave': return [[[cx - 6, y - 6], [cx + 4, y + 3]]];
      case 'circumflex': return [[[cx - 9, y + 3], [cx, y - 6], [cx + 9, y + 3]]];
      case 'caron': return [[[cx - 9, y - 6], [cx, y + 3], [cx + 9, y - 6]]];
      case 'tilde': return [[['arc', cx - 5, y - 1, 5, 3.5, 200, 360], ['arc', cx + 5, y - 1, 5, 3.5, 180, 20]]];
      case 'umlaut': return [[['arc', cx - 7, y - 1, 2.8, 2.8, 0, 360]], [['arc', cx + 7, y - 1, 2.8, 2.8, 0, 360]]];
      case 'dot': return [[['arc', cx, y - 1, 2.8, 2.8, 0, 360]]];
      case 'double-acute': return [[[cx - 8, y + 3], [cx - 1, y - 6]], [[cx + 1, y + 3], [cx + 8, y - 6]]];
      case 'ring': return [[['arc', cx, y - 2, 5.5, 5.5, 0, 360]]];
      case 'macron': return [[[cx - 10, y - 1], [cx + 10, y - 1]]];
      case 'breve': return [[['arc', cx, y - 5, 8.5, 6.5, 20, 160]]];
      case 'cedilla': return [[[cx, botY], [cx - 2, botY + 6], ['arc', cx - 2, botY + 11, 5, 4.5, 270, 485]]];
      case 'ogonek': return [[[cx + 6, botY], ['arc', cx + 10, botY + 7, 5.5, 6.5, 210, 45]]];
      default: return [];
    }
  }

  // Detect anatomical serif & terminal anchor sites for a glyph
  function detectAnchors(strokes, ch, xTop, yTopCap, yBase, yDesc, isLower) {
    const anchors = [];
    let seq = 0;
    const add = (kind, label, x, y, extra) => {
      anchors.push(Object.assign({ id: 's' + seq++, kind, label, x, y }, extra || {}));
    };

    const leftWallCaps = 'BDEFKLPRБВГЕКЛПРΒΓΕΚΠΡ';
    const leftFootOnlyCaps = 'BDELВБΕΒ';
    const compactLower = 'hmnмпншщц';
    const spurRightLower = 'adu';
    const beakCaps = 'EFLTZ2ГЕТБΖΓΕΞΠΣΤ';
    const arcBeakCaps = 'CGSsСсЄєЗзЭэ';
    const ballChars = 'cfjry';

    // Special vertex serifs on multi-segment strokes (M, N, G chin)
    strokes.forEach((s, si) => {
      if (s.closed || s.pts.length < 3) return;
      for (let k = 1; k < s.pts.length - 1; k++) {
        const [vx, vy] = s.pts[k];
        if (Math.abs(vy - yTopCap) < 2.2 && (ch === 'M' || ch === 'М' || ch === 'Μ' || ch === 'N' || ch === 'И')) {
          add(vx < 32 ? 'cap-left' : 'cap-right', vx < 32 ? 'Top-left serif' : 'Top-right serif', vx, vy, { si, endIdx: k, guideDir: -1 });
        }
        if ((ch === 'G' || ch === 'Ѓ') && vy > yTopCap + 16 && vy < yBase - 14 && vx > 42) {
          add('cap-both', 'Throat serif', vx, vy);
        }
      }
    });

    strokes.forEach((s, si) => {
      if (s.closed || s.pts.length < 2) return;
      const n = s.pts.length;
      const ends = [
        { p: s.pts[0], q: s.pts[1], idx: 0, isStart: true },
        { p: s.pts[n - 1], q: s.pts[n - 2], idx: n - 1, isStart: false },
      ];

      for (const e of ends) {
        const [px, py] = e.p;
        const [qx, qy] = e.q;
        const dx = qx - px, dy = qy - py;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;

        // Check if another segment in THIS or ANOTHER stroke meets this exact vertex (internal corner/apex)
        let meetsOther = false;
        strokes.forEach((os, osi) => {
          if (osi === si) return;
          for (const op of os.pts) {
            if (Math.hypot(op[0] - px, op[1] - py) < 2.2) meetsOther = true;
          }
        });

        const nearCap = Math.abs(py - yTopCap) < 2.2;
        const nearX = Math.abs(py - xTop) < 2.2;
        const nearBase = Math.abs(py - yBase) < 2.2;
        const nearDesc = Math.abs(py - yDesc) < 2.2;

        // 1. Steep / Vertical stem ends on horizontal guides
        if (Math.abs(dy) >= Math.abs(dx) * 1.15 && (nearCap || nearX || nearBase || nearDesc)) {
          if (ch === 't' && nearCap) continue;
          if (ch === 'T' && nearCap && meetsOther) continue;
          // Skip pointed V/W/N bottom vertices where two strokes meet
          if ((ch === 'V' || ch === 'W' || ch === 'v' || ch === 'w') && nearBase) continue;

          if (nearCap || nearX) {
            if (isLower && ch !== 'v' && ch !== 'w' && ch !== 'x' && ch !== 'y') {
              add('head-left', 'Top head serif', px, py, { si, endIdx: e.idx, guideDir: -1 });
            } else if (ch && leftWallCaps.includes(ch) && px < 24) {
              add('cap-left', 'Top-left heel serif', px, py, { si, endIdx: e.idx, guideDir: -1 });
            } else if (ch === 'M' || ch === 'М' || ch === 'Μ') {
              add(px < 35 ? 'cap-left' : 'cap-right', 'Top serif', px, py, { si, endIdx: e.idx, guideDir: -1 });
            } else if (ch === 'N' || ch === 'Н' || ch === 'И') {
              add(px < 35 && ch === 'N' ? 'cap-left' : 'cap-both', 'Top serif', px, py, { si, endIdx: e.idx, guideDir: -1 });
            } else if (!meetsOther || ch === 'K' || ch === 'R' || ch === 'P' || ch === 'F' || ch === 'H') {
              add('cap-both', 'Top serif', px, py, { si, endIdx: e.idx, guideDir: -1 });
            }
          } else {
            // Baseline or Descender foot
            if (isLower && ch && spurRightLower.includes(ch) && px > 28) {
              add('spur-right', 'Right foot spur', px, py, { si, endIdx: e.idx, guideDir: 1 });
            } else if (ch && leftFootOnlyCaps.includes(ch) && px < 24) {
              add('foot-left', 'Bottom-left heel serif', px, py, { si, endIdx: e.idx, guideDir: 1 });
            } else if (isLower && ch && compactLower.includes(ch)) {
              add('foot-compact', 'Foot serif', px, py, { si, endIdx: e.idx, guideDir: 1 });
            } else if (!meetsOther || (ch && leftWallCaps.includes(ch))) {
              add('foot-both', 'Foot serif', px, py, { si, endIdx: e.idx, guideDir: 1 });
            }
          }
          continue;
        }

        // 2. Horizontal arm ends (beaks on E, F, L, T, Z, etc.)
        if (Math.abs(dx) >= Math.abs(dy) * 1.8 && ch && beakCaps.includes(ch)) {
          const sideX = ux < 0 ? 1 : -1; // ux points inward along stroke, so -ux is outward direction
          if (nearCap || nearX) {
            if (!meetsOther || ch === 'Z' || ch === 'z' || ch === 'Σ') {
              add('beak-down', 'Top arm beak', px, py, { si, endIdx: e.idx, sideX });
            }
          } else if (nearBase) {
            if (!meetsOther || ch === 'Z' || ch === 'z' || ch === 'Σ') {
              add('beak-up', 'Bottom arm beak', px, py, { si, endIdx: e.idx, sideX });
            }
          } else if (!meetsOther && py > yTopCap + 8 && py < yBase - 8) {
            add('beak-mid', 'Crossbar serif', px, py, { si, endIdx: e.idx, sideX });
          }
          continue;
        }

        // 3. Upper/lower arc beaks on C, G, S, s
        if (ch && arcBeakCaps.includes(ch) && !meetsOther) {
          if (py < (yTopCap + yBase) * 0.56 && px > 28) {
            add('arc-beak', 'Upper arc beak', px, py, { si, endIdx: e.idx });
            continue;
          }
          if ((ch === 'S' || ch === 's' || ch === 'З' || ch === 'з') && py > (yTopCap + yBase) * 0.52 && px < 28) {
            add('beak-up', 'Lower arc beak', px, py, { si, endIdx: e.idx, sideX: -1 });
            continue;
          }
        }

        // 4. Curved ball / teardrop terminals (c, f, j, r, y, double-storey a, 2/3/5/6/9)
        const isNumBall = (ch === '2' && py < 42) || ((ch === '3' || ch === '5') && px < 22 && py > 22) || (ch === '6' && py < 30) || (ch === '9' && py > 62);
        if (!meetsOther && ((ch && ballChars.includes(ch)) || isNumBall || (ch === 'a' && py < xTop + 14 && px < 22))) {
          add('ball', 'Ball terminal', px, py, { si, endIdx: e.idx, dx: ux, dy: uy });
        }
      }
    });

    return anchors;
  }

  // ---------- Master Glyph Renderer ----------
  function glyphPolys(gIn, style, chOpt) {
    const st = withDefaults(style);
    const G = getGlobal();
    let ch = chOpt || (gIn && gIn.ch) || '';
    const allOv = st.glyphOverrides || {};
    const ov = (ch && allOv[ch]) || null;

    // Handle Latin Extended composite diacritics dynamically
    let accentSpec = (gIn && gIn.diacritic) || (ch && G.IRIS_DIACRITIC_MAP && G.IRIS_DIACRITIC_MAP[ch]) || null;
    let baseG = gIn;
    let baseCh = ch;
    if (accentSpec && G.IRIS_GLYPHS && G.IRIS_GLYPHS[accentSpec[0]]) {
      baseCh = accentSpec[0];
      baseG = G.IRIS_GLYPHS[baseCh];
    }

    // Small-caps substitution for lowercase a-z
    let isSmallCap = false;
    if (st.smallCaps && baseCh >= 'a' && baseCh <= 'z' && G.IRIS_GLYPHS && G.IRIS_GLYPHS[baseCh.toUpperCase()]) {
      baseCh = baseCh.toUpperCase();
      baseG = G.IRIS_GLYPHS[baseCh];
      isSmallCap = true;
    }

    const g = resolveBaseGlyph(baseCh, baseG, st, ov);
    if (!g || !g.s) return { polys: [], adv: 34 * st.widthScale + st.spacing, anchors: [] };

    const isScript = Boolean(st.scriptMode && st.scriptMode !== 'none' && G.IRIS_SCRIPT_GLYPHS && G.IRIS_SCRIPT_GLYPHS[baseCh] === g);
    const isLower = !isSmallCap && baseCh.toLowerCase() === baseCh && baseCh.toUpperCase() !== baseCh;

    // Vertical proportional mapping (x-height scale, small-caps scale, crossbar shift)
    const xScale = isScript ? 1.0 : (st.xHeightScale || 1.0);
    const xTop = isSmallCap ? 33 : Math.max(25, Math.min(52, BASELINE - 33 * xScale));
    const yTopCap = isSmallCap ? xTop : 15;
    const mapY = (y) => {
      if (isSmallCap) return BASELINE - ((BASELINE - y) * (BASELINE - xTop)) / 60;
      if (isScript) return y;
      if (y <= 15) return y;
      if (y <= 42) return 15 + ((y - 15) * (xTop - 15)) / 27;
      if (y <= 75) return xTop + ((y - 42) * (75 - xTop)) / 33;
      return y;
    };

    const ws = st.monospace ? st.widthScale * (58 / Math.max(42, g.w)) : st.widthScale;
    const monoShiftX = st.monospace ? (60 * st.widthScale - g.w * ws) / 2 : 0;

    // Expand skeleton strokes (and apply stencil loop splitting if st.stencil)
    const strokes = [];
    g.s.forEach((rawS, si) => {
      if (ov && ov.hiddenStrokes && ov.hiddenStrokes[si]) return;
      let items = rawS;
      if (st.stencil && items.length === 1 && Array.isArray(items[0]) && items[0][0] === 'arc' && Math.abs(items[0][6] - items[0][5]) >= 355) {
        const [, cx, cy, rx, ry] = items[0];
        const s1 = expand([['arc', cx, cy, rx, ry, 102, 258]]);
        const s2 = expand([['arc', cx, cy, rx, ry, -78, 78]]);
        strokes.push({ pts: s1.pts.map(([x, y]) => [x * ws + monoShiftX, mapY(y)]), closed: false, si });
        strokes.push({ pts: s2.pts.map(([x, y]) => [x * ws + monoShiftX, mapY(y)]), closed: false, si });
        return;
      }
      const e = expand(items);
      const isHorizMid = !e.closed && e.pts.length === 2 && Math.abs(e.pts[0][1] - e.pts[1][1]) < 1 && e.pts[0][1] > 32 && e.pts[0][1] < 60;
      const cbShift = isHorizMid ? (st.crossbarShift || 0) : 0;
      strokes.push({
        pts: e.pts.map(([x, y]) => [x * ws + monoShiftX, mapY(y) + cbShift]),
        closed: e.closed,
        si,
      });
    });

    const wBase = Math.max(1.2, st.weight * (st.weightScale || 1));
    // Stencil junction pullback on secondary strokes
    if (st.stencil && strokes.length > 1) {
      const gap = Math.max(3.2, wBase * 0.45);
      for (let i = 1; i < strokes.length; i++) {
        const s = strokes[i];
        if (s.closed || s.pts.length < 2) continue;
        const pullEnd = (endIdx, adjIdx) => {
          const p = s.pts[endIdx], q = s.pts[adjIdx];
          for (let j = 0; j < i; j++) {
            for (const op of strokes[j].pts) {
              if (Math.hypot(op[0] - p[0], op[1] - p[1]) < 4.5) {
                const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy);
                if (l > gap * 1.8) s.pts[endIdx] = [p[0] + (dx / l) * gap, p[1] + (dy / l) * gap];
                return;
              }
            }
          }
        };
        pullEnd(0, 1);
        pullEnd(s.pts.length - 1, s.pts.length - 2);
      }
    }

    // Effective contrast & horizontal bar thickness
    const cVal = Math.min(0.84, Math.max(0, st.contrast || 0));
    const horizW = st.reverseContrast ? wBase : wBase * (1 - cVal);
    const stemW = st.reverseContrast ? wBase * (1 - cVal) : wBase;

    // Detect anatomical serif & ball terminal anchors
    const rawAnchors = isScript ? [] : detectAnchors(strokes, baseCh, xTop, yTopCap, BASELINE, 95, isLower);

    // Outer baseline & cap-height alignment: align steep open stem ends flush with horizontal stroke outer bounds
    const alignExt = !isScript && (st.cap === 'butt' || st.serif) ? horizW * 0.48 : 0;
    if (alignExt > 0.05) {
      for (const a of rawAnchors) {
        if (a.guideDir && a.si !== undefined && strokes[a.si]) {
          const pt = strokes[a.si].pts[a.endIdx];
          if (pt) {
            pt[1] += a.guideDir * alignExt;
            a.y = pt[1];
          }
        }
      }
    }

    // Stroke the main skeleton with calligraphic rotated pen contrast
    const k = 1 / (1 - cVal);
    const theta = ((st.stressAngle || 0) + (st.reverseContrast ? 90 : 0)) * RAD;
    const cosT = Math.cos(theta), sinT = Math.sin(theta);

    const strokeWithContrast = (pts, closed, w, cap, join) => {
      if (k === 1) return strokePolys(pts, closed, w, cap, join);
      const stretched = pts.map(([x, y]) => {
        const dx = x - 30, dy = y - BASELINE;
        const rx = dx * cosT + dy * sinT;
        const ry = (-dx * sinT + dy * cosT) * k;
        return [30 + rx * cosT - ry * sinT, BASELINE + rx * sinT + ry * cosT];
      });
      const ps = strokePolys(stretched, closed, w, cap, join);
      return xf(ps, (x, y) => {
        const dx = x - 30, dy = y - BASELINE;
        const rx = dx * cosT + dy * sinT;
        const ry = (-dx * sinT + dy * cosT) / k;
        return [30 + rx * cosT - ry * sinT, BASELINE + rx * sinT + ry * cosT];
      });
    };

    const polys = [];
    const effCap = isScript ? 'round' : st.stencil ? 'butt' : st.cap;
    const effJoin = isScript ? 'round' : st.join;
    for (const s of strokes) {
      polys.push(...strokeWithContrast(s.pts, s.closed, wBase, effCap, effJoin));
    }

    // Add active serifs, beaks, and ball terminals (respecting per-element overrides!)
    const uiAnchors = [];
    for (const a of rawAnchors) {
      const defaultOn = a.kind === 'ball'
        ? (st.terminalBalls && st.terminalBalls !== 'none')
        : Boolean(st.serif && !st.stencil);
      const ovVal = ov && ov.serifs && typeof ov.serifs[a.id] === 'boolean' ? ov.serifs[a.id] : undefined;
      const active = ovVal !== undefined ? ovVal : defaultOn;
      if (active) {
        polys.push(...buildSerifPolys(a, st, stemW, horizW));
      }
      uiAnchors.push({ id: a.id, kind: a.kind, label: a.label, x: a.x, y: a.y, active, defaultOn, overridden: ovVal !== undefined });
    }

    // Attach parametric diacritic marks for Latin Extended characters
    if (accentSpec) {
      const accentName = accentSpec[1];
      const topGuide = (isLower && baseCh !== 'b' && baseCh !== 'd' && baseCh !== 'h' && baseCh !== 'k' && baseCh !== 'l' && baseCh !== 't') ? xTop : yTopCap;
      const dCx = st.monospace ? 30 * st.widthScale : (g.w * ws) / 2;
      const dStrokes = diacriticStrokes(accentName, dCx, topGuide - alignExt, BASELINE + alignExt);
      const dw = Math.max(2, wBase * 0.72);
      for (const ds of dStrokes) {
        const de = expand(ds);
        polys.push(...strokeWithContrast(de.pts, de.closed, dw, st.cap === 'butt' ? 'butt' : 'round', 'round'));
      }
    }

    // Advance width & italic / slant transform
    const extra = isScript || st.monospace ? 0 : Math.max(0, wBase - 8);
    let out = move(polys, extra / 2, 0);
    const totalSlant = (st.slant || 0) + (st.italic ? (st.italicAngle || 12) : 0);
    if (totalSlant) {
      const tanS = Math.tan(totalSlant * RAD);
      out = xf(out, (x, y) => [x + (BASELINE - y) * tanS, y]);
      for (const ua of uiAnchors) {
        ua.x = ua.x + extra / 2 + (BASELINE - ua.y) * tanS;
      }
    } else if (extra) {
      for (const ua of uiAnchors) ua.x += extra / 2;
    }

    const adv = st.monospace
      ? 60 * st.widthScale + st.spacing
      : g.w * ws + extra + (isScript ? st.spacing * 0.35 : st.spacing);

    return { polys: out, adv: Math.max(12, adv), anchors: uiAnchors, strokeCount: g.s.length };
  }

  // Lay out a string. Returns polys in a coordinate space where y=0..100 is line one.
  function textPolys(str, style, glyphs, opts) {
    const st = withDefaults(style);
    const lineH = (opts && opts.lineHeight) || 116;
    const lines = String(str).split('\n');
    const polys = [];
    let maxW = 0;
    const G = getGlobal();
    lines.forEach((line, li) => {
      let x = 0;
      for (const ch of line) {
        let g = glyphs && glyphs[ch];
        if (!g && G.IRIS_DIACRITIC_MAP && G.IRIS_DIACRITIC_MAP[ch] && glyphs && glyphs[G.IRIS_DIACRITIC_MAP[ch][0]]) {
          const base = glyphs[G.IRIS_DIACRITIC_MAP[ch][0]];
          g = { w: base.w, s: base.s, diacritic: G.IRIS_DIACRITIC_MAP[ch] };
        }
        if (!g) {
          x += (st.monospace ? 60 : 32) * st.widthScale + st.spacing;
          continue;
        }
        const r = glyphPolys(g, st, ch);
        polys.push(...move(r.polys, x, li * lineH));
        x += r.adv;
      }
      maxW = Math.max(maxW, x);
    });
    return { polys, frame: { x: 0, y: 0, w: Math.max(maxW, 20), h: 100 + (lines.length - 1) * lineH } };
  }

  // ---------- icons ----------
  function isBrandIcon(icon) {
    return Boolean(icon && (icon.brand || icon.c === 'Brands'));
  }

  function shapeBBox(sh) {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    const push = (x, y) => { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; };
    const t = sh[0];
    if (t === 'c') { const [, cx, cy, r] = sh; push(cx - r, cy - r); push(cx + r, cy + r); }
    else if (t === 'r') { const [, x, y, w, h] = sh; push(x, y); push(x + w, y + h); }
    else if (t === 'p') {
      const parsed = parseSvgPath(sh[1], sh[2] || 24, sh[3] || 24);
      for (const p of parsed.polys) for (const [x, y] of p) push(x, y);
    } else {
      const e = expand(sh.slice(1));
      for (const [x, y] of e.pts) push(x, y);
    }
    const isClosed = t === 'c' || t === 'r' || t === 'p' || sh[sh.length - 1] === 'z';
    const areaApprox = Math.max(0, maxX - minX) * Math.max(0, maxY - minY);
    return { minX, maxX, minY, maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, isClosed, areaApprox };
  }

  function iconPolys(icon, style) {
    if (!icon || !icon.s) return { polys: [], frame: { x: 0, y: 0, w: 100, h: 100 } };
    const brand = isBrandIcon(icon);
    // Brand icons NEVER mutate their official logo geometry! Only badge/color/shadow apply in composeSvg.
    const st = brand
      ? withDefaults({ weight: 8, cap: 'round', join: 'round', fillMode: 'outline', contrast: 0, widthScale: 1, slant: 0, rotate: 0, flipH: false })
      : withDefaults(style);

    const solid = st.fillMode === 'solid';
    const polys = [];
    let svgDParts = [];
    let allPathBased = true;
    const k = 1 / (1 - Math.min(0.85, Math.max(0, st.contrast || 0)));

    let isCutout = [];
    if (solid && !brand && icon.s.length > 1) {
      const boxes = icon.s.map(shapeBBox);
      const outerCandidates = boxes
        .map((b, i) => ({ b, i }))
        .filter((c) => c.b.isClosed && c.b.areaApprox > 150)
        .sort((a, b) => b.b.areaApprox - a.b.areaApprox);

      isCutout = new Array(icon.s.length).fill(false);
      for (let j = 0; j < boxes.length; j++) {
        const bj = boxes[j];
        for (const out of outerCandidates) {
          if (out.i !== j && out.b.areaApprox > bj.areaApprox * 1.25) {
            const pad = 3;
            if (bj.cx >= out.b.minX - pad && bj.cx <= out.b.maxX + pad &&
                bj.cy >= out.b.minY - pad && bj.cy <= out.b.maxY + pad) {
              isCutout[j] = true;
              break;
            }
          }
        }
      }
    }

    for (let si = 0; si < icon.s.length; si++) {
      const sh = icon.s[si];
      const t = sh[0];
      const cutout = isCutout[si] || false;
      const polarity = cutout ? false : true;

      if (t === 'p') {
        const parsed = parseSvgPath(sh[1], sh[2] || 24, sh[3] || 24);
        polys.push(...parsed.polys);
        if (parsed.svgD) svgDParts.push(parsed.svgD);
        continue;
      }
      allPathBased = false;

      if (t === 's') {
        const e = expand(sh.slice(1));
        if (solid && !cutout && e.closed && e.pts.length > 2) {
          polys.push(orient(e.pts.map((p) => p.slice()), true));
        } else {
          const pts = k === 1 ? e.pts : e.pts.map(([x, y]) => [x, 50 + (y - 50) * k]);
          let sp = strokePolys(pts, e.closed, st.weight, st.cap, st.join);
          if (k !== 1) sp = xf(sp, (x, y) => [x, 50 + (y - 50) / k]);
          for (const p of sp) polys.push(orient(p, polarity));
          if (solid && cutout && e.closed && e.pts.length > 2) {
            polys.push(orient(e.pts.map((p) => p.slice()), false));
          }
        }
      } else if (t === 'f') {
        const e = expand(sh.slice(1));
        if (e.pts.length > 2) polys.push(orient(e.pts.map((p) => p.slice()), polarity));
      } else if (t === 'c') {
        const [, cx, cy, r, fill] = sh;
        if (cutout) {
          polys.push(orient(circle(cx, cy, r, 48), false));
        } else {
          if (fill || solid) polys.push(orient(circle(cx, cy, r, 48), true));
          if (!fill && !solid) {
            const circ = circle(cx, cy, r, 48);
            const pts = k === 1 ? circ : circ.map(([x, y]) => [x, 50 + (y - 50) * k]);
            let sp = strokePolys(pts, true, st.weight, st.cap, st.join);
            if (k !== 1) sp = xf(sp, (x, y) => [x, 50 + (y - 50) / k]);
            for (const p of sp) polys.push(orient(p, polarity));
          }
        }
      } else if (t === 'r') {
        const [, x, y, w, h, fill] = sh;
        const rect = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
        if (cutout) {
          polys.push(orient(rect.map((p) => p.slice()), false));
        } else {
          if (fill || solid) polys.push(orient(rect.map((p) => p.slice()), true));
          if (!fill && !solid) {
            const pts = k === 1 ? rect : rect.map(([px, py]) => [px, 50 + (py - 50) * k]);
            let sp = strokePolys(pts, true, st.weight, st.cap, st.join);
            if (k !== 1) sp = xf(sp, (px, py) => [px, 50 + (py - 50) / k]);
            for (const p of sp) polys.push(orient(p, polarity));
          }
        }
      }
    }

    let out = polys;
    let exactSvgD = allPathBased && svgDParts.length ? svgDParts.join('') : '';
    if (!brand) {
      if (st.widthScale && st.widthScale !== 1) { out = xf(out, (x, y) => [50 + (x - 50) * st.widthScale, y]); exactSvgD = ''; }
      if (st.slant) {
        const t = Math.tan(st.slant * RAD);
        out = xf(out, (x, y) => [x + (50 - y) * t, y]);
        exactSvgD = '';
      }
      if (st.flipH) { out = xf(out, (x, y) => [100 - x, y]); exactSvgD = ''; }
      if (st.rotate) {
        const c = Math.cos(st.rotate * RAD), s = Math.sin(st.rotate * RAD);
        out = xf(out, (x, y) => [50 + (x - 50) * c - (y - 50) * s, 50 + (x - 50) * s + (y - 50) * c]);
        exactSvgD = '';
      }
    }
    return { polys: out, svgD: exactSvgD, isBrand: brand, hex: icon.hex || '', frame: { x: 0, y: 0, w: 100, h: 100 } };
  }

  // ---------- SVG composition ----------
  const r2 = (n) => Math.round(n * 100) / 100;
  function pathD(polys) {
    let d = '';
    for (const p of polys) {
      if (p.length < 3) continue;
      d += 'M' + p.map(([x, y]) => r2(x) + ' ' + r2(y)).join('L') + 'Z';
    }
    return d;
  }

  function sweep(polys, dx, dy) {
    const out = [];
    for (const p of polys) {
      out.push(p, move([p], dx, dy)[0]);
      for (let i = 0; i < p.length; i++) {
        const a = p[i], b = p[(i + 1) % p.length];
        out.push(orient([a.slice(), b.slice(), [b[0] + dx, b[1] + dy], [a[0] + dx, a[1] + dy]]));
      }
    }
    return out;
  }

  function badgeShape(kind, cx, cy, side) {
    const x = cx - side / 2, y = cy - side / 2;
    if (kind === 'circle') return `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(side / 2)}"`;
    if (kind === 'rounded') return `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(side)}" height="${r2(side)}" rx="${r2(side * 0.24)}"`;
    return `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(side)}" height="${r2(side)}"`;
  }

  let uid = 0;
  function composeSvg(content, style, opts) {
    const st = withDefaults(style);
    const o = opts || {};
    const f = content.frame;
    const polys = content.polys;
    const cx = f.x + f.w / 2, cy = f.y + f.h / 2;
    let minX = f.x, maxX = f.x + f.w, minY = f.y, maxY = f.y + f.h;
    for (const p of polys) {
      for (const [px, py] of p) {
        if (px < minX) minX = px; if (px > maxX) maxX = px;
        if (py < minY) minY = py; if (py > maxY) maxY = py;
      }
    }
    const effWeight = content.isBrand ? 8 : st.weight;
    const dynPad = Math.max(st.pad, Math.ceil(effWeight * 0.75) + 2);
    let vb, side = 0;
    if (st.badge !== 'none') {
      const iconSpan = Math.max(maxX - minX, maxY - minY, f.w, f.h);
      side = iconSpan + st.badgePad * 2;
      vb = [cx - side / 2, cy - side / 2, side, side];
    } else {
      const padLeft = Math.max(dynPad, f.x - minX + 2);
      const padRight = Math.max(dynPad, maxX - (f.x + f.w) + 2);
      const padTop = Math.max(dynPad, f.y - minY + 2);
      const padBottom = Math.max(dynPad, maxY - (f.y + f.h) + 2);
      vb = [f.x - padLeft, f.y - padTop, f.w + padLeft + padRight, f.h + padTop + padBottom];
    }
    const size = o.size || 0;
    const wh = size ? ` width="${size}" height="${r2((size * vb[3]) / vb[2])}"` : '';
    let body = '';
    let defs = '';
    let clipAttr = '';
    const fgColor = (content.isBrand && st.useBrandColor && content.hex && st.badge === 'none') ? content.hex : st.color;
    const bgBadgeColor = (content.isBrand && st.useBrandColor && content.hex && st.badge !== 'none') ? content.hex : st.badgeColor;

    if (st.badge !== 'none') {
      const id = 'iris-clip-' + ++uid;
      defs = `<defs><clipPath id="${id}">${badgeShape(st.badge, cx, cy, side)}/></clipPath></defs>`;
      body += `${badgeShape(st.badge, cx, cy, side)} fill="${bgBadgeColor}"/>`;
      clipAttr = ` clip-path="url(#${id})"`;
    }
    let inner = '';
    const mainD = content.svgD || pathD(polys);
    if (st.shadow !== 'none') {
      const a = st.shadowAngle * RAD;
      const dx = Math.cos(a) * st.shadowLen, dy = Math.sin(a) * st.shadowLen;
      const op = st.shadowOpacity < 1 ? ` fill-opacity="${st.shadowOpacity}"` : '';
      if (st.shadow === 'flat' && content.svgD) {
        inner += `<g transform="translate(${r2(dx)} ${r2(dy)})"><path d="${content.svgD}" fill="${st.shadowColor}"${op}/></g>`;
      } else {
        const sp = st.shadow === 'long' ? sweep(polys, dx, dy) : move(polys, dx, dy);
        inner += `<path d="${pathD(sp)}" fill="${st.shadowColor}"${op}/>`;
      }
    }
    inner += `<path d="${mainD}" fill="${fgColor}"/>`;
    body += `<g${clipAttr}>${inner}</g>`;
    const bg = o.background ? `<rect x="${r2(vb[0])}" y="${r2(vb[1])}" width="${r2(vb[2])}" height="${r2(vb[3])}" fill="${o.background}"/>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.map(r2).join(' ')}"${wh}>${defs}${bg}${body}</svg>`;
  }

  // ---------- font outlines ----------
  function toFontContours(polys, mode, xShift = 0) {
    const base = mode === 'icon' ? 80 : BASELINE;
    return polys.map((p) => {
      const isPos = area(p) >= 0;
      const q = p.map(([x, y]) => [Math.round((x + xShift) * 10), Math.round((base - y) * 10)]);
      return orient(q, isPos);
    });
  }

  return {
    DEFAULT_STYLE, WEIGHT_CLASSES, GUIDES, withDefaults, expand, parseSvgPath, strokePolys,
    glyphPolys, textPolys, glyphScript, filterGlyphsByScripts,
    isBrandIcon, iconPolys, composeSvg, pathD, toFontContours, orient, area,
  };
});
