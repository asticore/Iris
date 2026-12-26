/*
 * Iris core: stroke-skeleton & Bezier brand data -> outline polygons -> SVG / OpenType font paths.
 * Pure functions, no DOM. Works in the browser (window.IrisCore) and node (require).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root, require('../vendor/clipper.min.js'));
  else root.IrisCore = factory(root, root.ClipperLib);
})(typeof self !== 'undefined' ? self : this, function (root, ClipperLib) {
  'use strict';

  const getGlobal = () => (typeof window !== 'undefined' && window) || (typeof global !== 'undefined' && global) || root || {};

  const GUIDES = [15, 42, 75, 95]; // cap/asc, x-height, baseline, descender
  const BASELINE = 75;
  const RAD = Math.PI / 180;

  // ---------- geometry helpers ----------
  // Angles to sample an arc at. A short first and last step keeps its ends true to the tangent,
  // so a bowl runs into its stem without a ledge.
  function arcSteps(a0, a1) {
    const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) / 6)), out = [];
    for (let i = 0; i <= n; i++) out.push(a0 + ((a1 - a0) * i) / n);
    if (Math.abs(a1 - a0) < 359) { const e = 0.8 * Math.sign(a1 - a0); out.splice(1, 0, a0 + e); out.splice(out.length - 1, 0, a1 - e); }
    return out;
  }

  function expand(items, chamfer = 0) {
    const pts = [];
    let closed = false;
    let part = '';
    const push = (x, y) => {
      const l = pts[pts.length - 1];
      if (!l || Math.abs(l[0] - x) > 0.01 || Math.abs(l[1] - y) > 0.01) pts.push([x, y]);
    };
    for (const it of items) {
      if (it === 'z') { closed = true; continue; }
      if (typeof it === 'string' && it[0] === '@') { part = it.slice(1); continue; }
      if (it[0] === 'arc') {
        const [, cx, cy, rx, ry, a0, a1] = it;
        if (chamfer > 0.58 && rx >= 6 && ry >= 6) {
          // Cyberpunk / Mecha 45°-chamfered octagonal arc
          const dir = a1 >= a0 ? 1 : -1;
          // The two ends and every corner of the octagon between them
          const degs = [a0];
          for (let k = Math.ceil((Math.min(a0, a1) + 0.5 - 22.5) / 45); 22.5 + 45 * k < Math.max(a0, a1) - 0.5; k++) degs.push(22.5 + 45 * k);
          if (dir < 0) degs.splice(1, degs.length, ...degs.slice(1).reverse());
          degs.push(a1);
          for (const deg of degs) {
            const a = deg * RAD;
            const ca = Math.cos(a), sa = Math.sin(a);
            // Project onto regular octagon (L-infinity / L-1chamfer)
            const m = Math.max(Math.abs(ca), Math.abs(sa), (Math.abs(ca) + Math.abs(sa)) * 0.7071) || 1;
            push(cx + (rx * ca) / m, cy + (ry * sa) / m);
          }
        } else if (chamfer > 0.03 && rx >= 6 && ry >= 6) {
          // Eurostile / Alien / Star Trek superellipse (squircle) arc
          const pExp = Math.max(0.32, 1 - chamfer * 1.15);
          for (const deg of arcSteps(a0, a1)) {
            const a = deg * RAD;
            const ca = Math.cos(a), sa = Math.sin(a);
            push(
              cx + rx * Math.sign(ca) * Math.pow(Math.abs(ca), pExp),
              cy + ry * Math.sign(sa) * Math.pow(Math.abs(sa), pExp)
            );
          }
        } else {
          for (const deg of arcSteps(a0, a1)) {
            const a = deg * RAD;
            push(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
          }
        }
      } else if (it[0] === 'cub') {
        const [x0, y0] = pts[pts.length - 1], [, x1, y1, x2, y2, x3, y3] = it;
        const facets = chamfer > 0.58 ? 3 : 20;
        for (let i = 1; i <= facets; i++) {
          const t = i / facets, u = 1 - t, b0 = u * u * u, b1 = 3 * u * u * t, b2 = 3 * u * t * t, b3 = t * t * t;
          push(b0 * x0 + b1 * x1 + b2 * x2 + b3 * x3, b0 * y0 + b1 * y1 + b2 * y2 + b3 * y3);
        }
      } else push(it[0], it[1]);
    }
    if (pts.length > 2) {
      const f = pts[0], l = pts[pts.length - 1];
      if (Math.abs(f[0] - l[0]) < 0.05 && Math.abs(f[1] - l[1]) < 0.05) { pts.pop(); closed = true; }
    }
    return { pts, closed, part };
  }

  // Horizontal band clipper for the 'horizon-cut' effect
  function clipPolyY(poly, yMin, yMax) {
    const clipEdge = (pts, keepFn, intersectY) => {
      if (!pts.length) return [];
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const cur = pts[i], prev = pts[(i - 1 + pts.length) % pts.length];
        const curIn = keepFn(cur[1]), prevIn = keepFn(prev[1]);
        if (curIn !== prevIn) {
          const t = (intersectY - prev[1]) / (cur[1] - prev[1] || 1e-9);
          out.push([prev[0] + (cur[0] - prev[0]) * t, intersectY]);
        }
        if (curIn) out.push(cur);
      }
      return out;
    };
    const p1 = clipEdge(poly, (y) => y >= yMin, yMin);
    return clipEdge(p1, (y) => y <= yMax, yMax);
  }

  function sliceHorizonCut(polys, cuts) {
    let cur = polys;
    for (const [cTop, cBot] of cuts) {
      const next = [];
      for (const p of cur) {
        if (p.length < 3) continue;
        const pos = area(p) >= 0;
        const upper = clipPolyY(p, -1e4, cTop);
        const lower = clipPolyY(p, cBot, 1e4);
        if (upper.length >= 3 && Math.abs(area(upper)) > 0.2) next.push(orient(upper, pos));
        if (lower.length >= 3 && Math.abs(area(lower)) > 0.2) next.push(orient(lower, pos));
      }
      cur = next;
    }
    return cur;
  }

  // Fast pure-JS scanline rasterizer + distance transform + contour/pixel builder
  // Used by pixel mode and by the outline and inline effects
  function rasterizeMask(polys, x0, y0, w, h, step) {
    const grid = new Uint8Array(w * h);
    for (let gy = 0; gy < h; gy++) {
      const py = y0 + (gy + 0.5) * step + 1e-4;
      const xs = [];
      for (const p of polys) {
        const n = p.length;
        if (n < 3) continue;
        for (let i = 0; i < n; i++) {
          const a = p[i], b = p[(i + 1) % n];
          if ((a[1] <= py && b[1] > py) || (b[1] <= py && a[1] > py)) {
            const dir = a[1] < b[1] ? 1 : -1;
            const ix = a[0] + ((py - a[1]) * (b[0] - a[0])) / (b[1] - a[1]);
            xs.push({ x: ix, dir });
          }
        }
      }
      if (!xs.length) continue;
      xs.sort((a, b) => a.x - b.x);
      let wind = 0;
      let startX = 0;
      for (const ev of xs) {
        const prev = wind;
        wind += ev.dir;
        if (prev === 0 && wind !== 0) startX = ev.x;
        else if (prev !== 0 && wind === 0) {
          const c0 = Math.max(0, Math.floor((startX - x0) / step + 0.5));
          const c1 = Math.min(w - 1, Math.floor((ev.x - x0) / step - 0.5));
          for (let gx = c0; gx <= c1; gx++) grid[gy * w + gx] = 1;
        }
      }
    }
    return grid;
  }

  function pixelizePolys(polys, step = 4.2, grid0 = null) {
    if (!polys.length) return [];
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const p of polys) for (const [x, y] of p) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    // Letters bring the line their pixels stand on, so stems and baselines agree from letter to letter
    const x0 = (grid0 === null ? Math.floor(minX / step) * step : minX) - step;
    const y0 = (grid0 === null ? Math.floor(minY / step) * step : grid0 - Math.ceil((grid0 - minY) / step) * step) - step;
    const w = Math.max(1, Math.ceil((maxX - x0) / step) + 1);
    const h = Math.max(1, Math.ceil((maxY - y0) / step) + 1);
    const grid = rasterizeMask(polys, x0, y0, w, h, step);
    const K = 1000, L = ClipperLib, rows = [], out = new L.Paths(), nz = L.PolyFillType.pftNonZero;
    const at = (v) => Math.round(v * K);
    for (let gy = 0; gy < h; gy++) {
      let gx = 0;
      while (gx < w) {
        if (!grid[gy * w + gx]) { gx++; continue; }
        let end = gx + 1;
        while (end < w && grid[gy * w + end]) end++;
        const rx0 = at(x0 + gx * step), rx1 = at(x0 + end * step), ry0 = at(y0 + gy * step), ry1 = at(y0 + (gy + 1) * step);
        rows.push([{ X: rx0, Y: ry0 }, { X: rx1, Y: ry0 }, { X: rx1, Y: ry1 }, { X: rx0, Y: ry1 }]);
        gx = end;
      }
    }
    // One solid shape: separate rows would show hairlines between them
    const c = new L.Clipper();
    c.AddPaths(rows, L.PolyType.ptSubject, true);
    c.Execute(L.ClipType.ctUnion, out, nz, nz);
    return out.map((p) => p.map((q) => [q.X / K, q.Y / K]));
  }

  // Merges boxes into one outline
  function joinRects(rects) {
    const K = 1000, L = ClipperLib, out = new L.Paths(), nz = L.PolyFillType.pftNonZero, c = new L.Clipper();
    c.AddPaths(rects.map((r) => r.map(([x, y]) => ({ X: Math.round(x * K), Y: Math.round(y * K) }))), L.PolyType.ptSubject, true);
    c.Execute(L.ClipType.ctUnion, out, nz, nz);
    return out.map((p) => p.map((q) => [q.X / K, q.Y / K]));
  }

  // Shared directed boundary edge tracer (CW around filled 1s, CCW around interior 0 holes)
  function traceMaskContours(mask, x0, y0, w, h, step, minArea = 2.5) {
    const adj = new Map();
    const keyOf = (vx, vy) => (vy << 10) | vx;
    const addEdge = (x1, y1, x2, y2) => {
      const k1 = keyOf(x1, y1);
      let list = adj.get(k1);
      if (!list) { list = []; adj.set(k1, list); }
      list.push([x2, y2]);
    };
    const at = (x, y) => (x >= 0 && x < w && y >= 0 && y < h ? mask[y * w + x] : 0);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!mask[y * w + x]) continue;
        if (!at(x, y - 1)) addEdge(x, y, x + 1, y);
        if (!at(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1);
        if (!at(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1);
        if (!at(x - 1, y)) addEdge(x, y + 1, x, y);
      }
    }
    const contours = [];
    for (const [startK, startList] of adj.entries()) {
      while (startList.length > 0) {
        const sx = startK & 1023, sy = startK >> 10;
        const nxt = startList.pop();
        const raw = [[x0 + sx * step, y0 + sy * step]];
        let cx = nxt[0], cy = nxt[1];
        let guard = 0;
        while ((cx !== sx || cy !== sy) && guard++ < 20000) {
          raw.push([x0 + cx * step, y0 + cy * step]);
          const l = adj.get(keyOf(cx, cy));
          if (!l || !l.length) break;
          const prev = raw.length >= 2 ? raw[raw.length - 2] : raw[0];
          const pdx = Math.sign(raw[raw.length - 1][0] - prev[0]), pdy = Math.sign(raw[raw.length - 1][1] - prev[1]);
          let pickIdx = l.length - 1;
          if (l.length > 1) {
            for (let li = 0; li < l.length; li++) {
              const ndx = l[li][0] - cx, ndy = l[li][1] - cy;
              if (pdx * ndy - pdy * ndx > 0) { pickIdx = li; break; }
            }
          }
          const chosen = l.splice(pickIdx, 1)[0];
          cx = chosen[0]; cy = chosen[1];
        }
        if (raw.length < 4) continue;
        const isPos = area(raw) >= 0;
        const simp = simplifyPts(raw, true, step * 0.78);
        if (simp.length >= 3 && Math.abs(area(simp)) > minArea) {
          contours.push(orient(simp, isPos));
        }
      }
    }
    return contours;
  }

  // Merge overlapping cutout stroke quads into clean non-overlapping negative contours (prevents -1-1=-2 nonzero refill glitches!)
  function booleanUnionCutouts(polys, shells) {
    const K = 1000, L = ClipperLib, c = new L.Clipper(), cut = new L.Paths(), out = new L.Paths(), nz = L.PolyFillType.pftNonZero;
    const add = (list, type) => {
      for (const p of list) if (p.length > 2) c.AddPath(orient(p.slice(), true).map(([x, y]) => ({ X: Math.round(x * K), Y: Math.round(y * K) })), type, true);
    };
    add(polys, L.PolyType.ptSubject);
    if (!shells.length) return [];
    // Only where there is something to cut from
    for (const p of shells) if (p.length > 2) c.AddPath(p.map(([x, y]) => ({ X: Math.round(x * K), Y: Math.round(y * K) })), L.PolyType.ptClip, true);
    c.Execute(L.ClipType.ctIntersection, cut, nz, nz);
    for (const p of L.Clipper.CleanPolygons(cut, 0.02 * K)) if (p.length > 2 && Math.abs(L.Clipper.Area(p)) > 0.3 * K * K) out.push(p.map((q) => [q.X / K, q.Y / K]));
    return out.map((p) => p.reverse());
  }

  // Hollow and inline letters: the merged shape with an exact inset of itself cut out
  function unionEffectPolys(polys, effect, wallUnits = 2.4) {
    if (!polys.length || (effect !== 'outline' && effect !== 'inline')) return polys;
    const K = 1000, L = ClipperLib;
    const paths = polys.map((p) => p.map(([x, y]) => ({ X: Math.round(x * K), Y: Math.round(y * K) })));
    const c = new L.Clipper(), outer = new L.Paths();
    c.AddPaths(paths, L.PolyType.ptSubject, true);
    c.Execute(L.ClipType.ctUnion, outer, L.PolyFillType.pftNonZero, L.PolyFillType.pftNonZero);
    const off = new L.ClipperOffset(4, 0.05 * K), inner = new L.Paths();
    off.AddPaths(L.Clipper.CleanPolygons(outer, 0.02 * K), L.JoinType.jtMiter, L.EndType.etClosedPolygon);
    off.Execute(inner, -wallUnits * (effect === 'inline' ? 0.92 : 1) * K);
    // Drop slivers of the channel that would print as specks
    const back = (list, flip) => list
      .filter((p) => p.length >= 3 && Math.abs(L.Clipper.Area(p)) > (flip ? 2.5 : 0.05) * K * K)
      .map((p) => { const q = p.map((v) => [v.X / K, v.Y / K]); return flip ? q.reverse() : q; });
    return back(outer, false).concat(back(inner, true));
  }

  // Merge the strokes of a letter, and turn the small steps where one stroke runs into another into smooth curves
  function evenSteps(polys, most) {
    const K = 1000, L = ClipperLib, c = new L.Clipper(), all = new L.Paths(), nz = L.PolyFillType.pftNonZero;
    if (!polys.length) return polys;
    c.AddPaths(polys.map((p) => p.map(([x, y]) => ({ X: Math.round(x * K), Y: Math.round(y * K) }))), L.PolyType.ptSubject, true);
    c.Execute(L.ClipType.ctUnion, all, nz, nz);
    return L.Clipper.CleanPolygons(all, 0.02 * K).filter((p) => p.length > 2).map((path) => {
      let p = path.map((v) => [v.X / K, v.Y / K]);
      for (let round = 0; round < 8; round++) {
        const n = p.length, len = [], turn = [];
        for (let i = 0; i < n; i++) len.push(Math.hypot(p[(i + 1) % n][0] - p[i][0], p[(i + 1) % n][1] - p[i][1]));
        for (let i = 0; i < n; i++) {
          const a = p[(i + n - 1) % n], b = p[i], d = p[(i + 1) % n], ux = b[0] - a[0], uy = b[1] - a[1], vx = d[0] - b[0], vy = d[1] - b[1];
          turn.push(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) / RAD);
        }
        const corner = (i) => Math.abs(turn[(i + n) % n]) > 28;
        let done = true;
        for (let i = 0; i < n && done; i++) {
          if (!corner(i)) continue;
          // A step: within a short way the outline turns, and turns back to where it was heading
          let j = i, gap = 0, sum = turn[i], found = false;
          while (!found && j < i + n - 3) {
            gap += len[j % n]; j++;
            if (gap > most) break;
            sum += turn[j % n];
            found = corner(j) && turn[i] * turn[j % n] < 0 && Math.abs(sum) <= 60;
          }
          if (!found) continue;
          // Walk along both sides as far as the curve needs, but never round the next corner
          const walk = (from, dir) => {
            const want = Math.max(2.5, gap * 5); let k = from, left = want;
            for (;;) {
              const l = len[((dir > 0 ? k : k - 1) + 2 * n) % n], a = p[(k + 2 * n) % n], b = p[(k + dir + 2 * n) % n];
              if (l >= left) { const f = left / l; return { k, p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], d: [(b[0] - a[0]) / l, (b[1] - a[1]) / l], run: want }; }
              left -= l; k += dir;
              if ((corner(k) && (want - left > 0.6 || Math.abs(k - from) > 2)) || Math.abs(k - from) > n / 3) return { k: k - dir, p: b, d: [(b[0] - a[0]) / (l || 1), (b[1] - a[1]) / (l || 1)], run: want - left, end: true };
            }
          };
          const f = walk(i, -1), g = walk(j, 1);
          if (f.run < gap * 1.2 || g.run < gap * 1.2 || f.run < 0.8 || g.run < 0.8) continue;
          const reach = Math.hypot(g.p[0] - f.p[0], g.p[1] - f.p[1]) * 0.4, mid = [];
          const q1 = [f.p[0] - f.d[0] * reach, f.p[1] - f.d[1] * reach], q2 = [g.p[0] - g.d[0] * reach, g.p[1] - g.d[1] * reach];
          const parts = Math.min(f.run, g.run) < gap * 3 ? 1 : 8; // too little room for a curve: a straight line
          for (let s = 0; s <= parts; s++) {
            const u = s / parts, v = 1 - u, A = v * v * v, B = 3 * v * v * u, C = 3 * v * u * u, D = u * u * u;
            mid.push([A * f.p[0] + B * q1[0] + C * q2[0] + D * g.p[0], A * f.p[1] + B * q1[1] + C * q2[1] + D * g.p[1]]);
          }
          // Keep what lies outside both walks
          const keep = [], first = g.k + 1 + (g.end ? 1 : 0), last = f.k - 1 - (f.end ? 1 : 0) + n;
          for (let k = first; k <= last; k++) keep.push(p[(k + 2 * n) % n]);
          if (keep.length + mid.length < 4) continue;
          p = keep.concat(mid); done = false;
        }
        if (done) break;
      }
      return p;
    });
  }

  // Remove slivers thinner than t, keeping all other edges where they are
  function dropThin(polys, t) {
    const K = 1000, L = ClipperLib, c = new L.Clipper(), all = new L.Paths(), less = new L.Paths(), back = new L.Paths();
    if (!polys.length) return polys;
    c.AddPaths(polys.map((p) => p.map(([x, y]) => ({ X: Math.round(x * K), Y: Math.round(y * K) }))), L.PolyType.ptSubject, true);
    c.Execute(L.ClipType.ctUnion, all, L.PolyFillType.pftNonZero, L.PolyFillType.pftNonZero);
    const off = (from, to, d) => { const o = new L.ClipperOffset(6, 0.05 * K); o.AddPaths(from, L.JoinType.jtMiter, L.EndType.etClosedPolygon); o.Execute(to, d * K); };
    off(all, less, -t / 2);
    off(less, back, t / 2);
    return back.map((p) => p.map((v) => [v.X / K, v.Y / K]));
  }

  // Ramer-Douglas-Peucker polyline simplification for geometric corner sharpness
  function rdpOpen(pts, eps) {
    if (pts.length <= 2) return pts.slice();
    const a = pts[0], b = pts[pts.length - 1];
    const dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy;
    let maxD = -1, idx = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i];
      let d;
      if (len2 < 1e-6) d = Math.hypot(p[0] - a[0], p[1] - a[1]);
      else {
        const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
        d = Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
      }
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > eps) {
      const l = rdpOpen(pts.slice(0, idx + 1), eps);
      const r = rdpOpen(pts.slice(idx), eps);
      return l.slice(0, -1).concat(r);
    }
    return [a, b];
  }

  function simplifyPts(pts, closed, eps) {
    if (eps <= 0.02 || pts.length < 4) return pts;
    if (!closed) return rdpOpen(pts, eps);
    // Split closed loop at two farthest points so closure stays symmetric
    let i1 = 0, i2 = Math.floor(pts.length / 2), best = -1;
    for (let i = 0; i < pts.length; i += Math.max(1, Math.floor(pts.length / 12))) {
      for (let j = i + 1; j < pts.length; j += Math.max(1, Math.floor(pts.length / 12))) {
        const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
        if (d > best) { best = d; i1 = i; i2 = j; }
      }
    }
    if (i1 > i2) { const t = i1; i1 = i2; i2 = t; }
    const h1 = rdpOpen(pts.slice(i1, i2 + 1), eps);
    const h2 = rdpOpen(pts.slice(i2).concat(pts.slice(0, i1 + 1)), eps);
    const merged = h1.slice(0, -1).concat(h2.slice(0, -1));
    return merged.length >= 3 ? merged : pts;
  }

  function polyPerim(pts, closed = true) {
    let len = 0;
    const n = pts.length;
    const lim = closed ? n : n - 1;
    for (let i = 0; i < lim; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      len += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    return len;
  }

  // Collapse short rounded corner fillets between straight edges into crisp mitered corners (FA Sharp!)
  // Preserves true circles/ovals (like user head or lens) unless amount > 0.65 (Low-Poly mode).
  function sharpenContours(pts, closed, amount) {
    if (amount <= 0.02 || pts.length < 5) return pts;
    if (closed && pts.length >= 12) {
      // A circle has no corners to sharpen
      const b = polyBounds(pts), r = pts.map(([x, y]) => Math.hypot(x - b.cx, y - b.cy)), max = Math.max(...r);
      if (max - Math.min(...r) < max * 0.04) return pts;
    }
    let cur = pts;
    if (cur.length >= 6) {
      const n = cur.length;
      const minEdge = 2.6;
      const isStraightSeg = new Array(n).fill(false);
      for (let i = 0; i < (closed ? n : n - 1); i++) {
        const a = cur[i], b = cur[(i + 1) % n];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) >= minEdge) isStraightSeg[i] = true;
      }
      const segIndices = [];
      for (let i = 0; i < n; i++) if (isStraightSeg[i]) segIndices.push(i);
      if (segIndices.length >= 2) {
        const maxArcLen = 4.5 + amount * (amount >= 0.45 ? 14 : 11);
        const skip = new Set();
        const replacements = new Map();
        for (let si = 0; si < segIndices.length - (closed ? 0 : 1); si++) {
          const s1 = segIndices[si];
          const s2 = segIndices[(si + 1) % segIndices.length];
          if (s1 === s2) continue;
          // Measure fillet arc between end of s1 and start of s2
          let idx = (s1 + 1) % n;
          let arcLen = 0;
          const chain = [idx];
          while (idx !== s2) {
            const nxt = (idx + 1) % n;
            arcLen += Math.hypot(cur[nxt][0] - cur[idx][0], cur[nxt][1] - cur[idx][1]);
            idx = nxt;
            chain.push(idx);
            if (arcLen > maxArcLen) break;
          }
          if (idx === s2 && chain.length >= 2 && arcLen <= maxArcLen) {
            const p1 = cur[s1], p2 = cur[(s1 + 1) % n];
            const p3 = cur[s2], p4 = cur[(s2 + 1) % n];
            const d1x = p2[0] - p1[0], d1y = p2[1] - p1[1], l1 = Math.hypot(d1x, d1y) || 1;
            const d2x = p4[0] - p3[0], d2y = p4[1] - p3[1], l2 = Math.hypot(d2x, d2y) || 1;
            const u1x = d1x / l1, u1y = d1y / l1, u2x = d2x / l2, u2y = d2y / l2;
            const cross = u1x * u2y - u1y * u2x;
            const dot = u1x * u2x + u1y * u2y;
            const turnDeg = Math.abs(Math.atan2(cross, dot)) / RAD;
            if (turnDeg >= 22 && turnDeg <= 155 && Math.abs(cross) > 0.15) {
              const t = ((p3[0] - p1[0]) * u2y - (p3[1] - p1[1]) * u2x) / cross;
              const ix = p1[0] + u1x * t, iy = p1[1] + u1y * t;
              const mid = cur[chain[Math.floor(chain.length / 2)]];
              if (Math.hypot(ix - mid[0], iy - mid[1]) <= maxArcLen * 0.95) {
                replacements.set(chain[0], [ix, iy]);
                for (let k = 1; k < chain.length; k++) skip.add(chain[k]);
              }
            }
          }
        }
        if (replacements.size > 0) {
          const nextPts = [];
          for (let i = 0; i < n; i++) {
            if (skip.has(i)) continue;
            if (replacements.has(i)) nextPts.push(replacements.get(i));
            else nextPts.push(cur[i]);
          }
          if (nextPts.length >= 3) cur = nextPts;
        }
      }
    }
    if (amount > 0.65) {
      // Straight sides stay where they are; only the curves between them turn into facets
      const n = cur.length, eps = (amount - 0.6) * 6.5, keep = new Set(closed ? [] : [0, n - 1]);
      for (let i = 0; i < (closed ? n : n - 1); i++) {
        const j = (i + 1) % n;
        if (Math.hypot(cur[j][0] - cur[i][0], cur[j][1] - cur[i][1]) >= 7) { keep.add(i); keep.add(j); }
      }
      if (keep.size < 2) return simplifyPts(cur, closed, eps);
      const at = [...keep].sort((a, b) => a - b), out = [];
      for (let k = 0; k < at.length - (closed ? 0 : 1); k++) {
        const a = at[k], b = at[(k + 1) % at.length];
        const run = b > a ? cur.slice(a, b + 1) : cur.slice(a).concat(cur.slice(0, b + 1));
        out.push(...(run.length > 2 ? rdpOpen(run, eps) : run).slice(0, -1));
      }
      if (!closed) out.push(cur[n - 1]);
      return out.length >= (closed ? 3 : 2) ? out : cur;
    }
    return cur;
  }

  // Smooth inward/outward polygon normal offset (dist > 0 moves into interior of solid wall)
  function offsetPoly(poly, dist) {
    if (Math.abs(dist) < 0.02 || poly.length < 3) return poly;
    const n = poly.length;
    const sign = area(poly) >= 0 ? 1 : -1;
    const out = [];
    for (let i = 0; i < n; i++) {
      const prev = poly[(i - 1 + n) % n], curr = poly[i], next = poly[(i + 1) % n];
      const dx1 = curr[0] - prev[0], dy1 = curr[1] - prev[1], l1 = Math.hypot(dx1, dy1) || 1;
      const dx2 = next[0] - curr[0], dy2 = next[1] - curr[1], l2 = Math.hypot(dx2, dy2) || 1;
      const nx1 = (-dy1 / l1) * sign, ny1 = (dx1 / l1) * sign;
      const nx2 = (-dy2 / l2) * sign, ny2 = (dx2 / l2) * sign;
      let bx = nx1 + nx2, by = ny1 + ny2;
      const bl = Math.hypot(bx, by);
      if (bl < 1e-4) { bx = nx1; by = ny1; } else { bx /= bl; by /= bl; }
      const dot = Math.max(0.48, bx * nx1 + by * ny1);
      const dClamped = Math.max(-Math.abs(dist) * 1.5, Math.min(Math.abs(dist) * 1.5, dist / dot));
      out.push([curr[0] + bx * dClamped, curr[1] + by * dClamped]);
    }
    return out;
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

  function parseSvgPath(d, vbW = 24, vbH = 24, targetSpan = 76, keepOpen = false, asDrawn = false) {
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
    const subpaths = [];
    let curPoly = null;
    let curClosed = false;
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
      if (curPoly && curPoly.length >= 1) {
        const f = curPoly[0], l = curPoly[curPoly.length - 1];
        let isCl = curClosed;
        if (curPoly.length > 2 && Math.hypot(f[0] - l[0], f[1] - l[1]) < 0.05) { curPoly.pop(); isCl = true; }
        if (keepOpen) {
          subpaths.push({ pts: curPoly.slice(), closed: isCl });
        }
        if (curPoly.length >= 3 && Math.abs(area(curPoly)) > 0.02) rawPolys.push(curPoly);
      }
      curPoly = null;
      curClosed = false;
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
        curClosed = true;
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
    const meta = rawPolys.map((p) => ({ p, absA: Math.abs(area(p)), b: polyBounds(p) }));
    // Outlines that cross each other have no depth: merge them the way a browser fills them
    const crossing = rawPolys.length > 1 && meta.some((m) => meta.some((o) => {
      if (o === m || o.absA < m.absA || m.b.minX > o.b.maxX || m.b.maxX < o.b.minX || m.b.minY > o.b.maxY || m.b.maxY < o.b.minY) return false;
      let hits = 0;
      for (let k = 0; k < 16; k++) if (pointInPoly(m.p[Math.floor((k * m.p.length) / 16)], o.p)) hits++;
      return hits > 0 && hits < 16;
    }));
    let faithful = true; // do the holes also show with the winding of the source?
    const oriented = crossing ? null : meta.map((m, i) => {
      const p = m.p;
      const samples = [p[0], p[Math.floor(p.length / 3)], p[Math.floor((2 * p.length) / 3)]];
      let depth = 0, turns = Math.sign(area(p));
      for (let j = 0; j < meta.length; j++) {
        if (i === j || meta[j].absA <= m.absA * 1.01) continue;
        let hits = 0;
        for (const sp of samples) if (pointInPoly(sp, meta[j].p)) hits++;
        if (hits >= 2) { depth++; turns += Math.sign(area(meta[j].p)); }
      }
      if ((turns === 0) !== (depth % 2 === 1)) faithful = false;
      return orient(p.slice(), depth % 2 === 0);
    });
    if (crossing || (asDrawn && !faithful)) {
      const K = 1000, L = ClipperLib, c = new L.Clipper(), out = new L.Paths(), nz = L.PolyFillType.pftNonZero;
      c.AddPaths(rawPolys.map((p) => p.map(([x, y]) => ({ X: Math.round(x * K), Y: Math.round(y * K) }))), L.PolyType.ptSubject, true);
      c.Execute(L.ClipType.ctUnion, out, nz, nz);
      const merged = L.Clipper.CleanPolygons(out, 0.02 * K).filter((p) => p.length > 2 && Math.abs(L.Clipper.Area(p)) > 0.05 * K * K);
      return { polys: merged.map((p) => p.map((q) => [q.X / K, q.Y / K])), svgD: svgCmds, subpaths };
    }
    return { polys: oriented, svgD: faithful ? svgCmds : '', subpaths };
  }

  // Split polyline into dashes or dots so strokeDash works identically in SVG, PNG, and OpenType fonts!
  function dashPolyline(pts, closed, mode, w) {
    if (!pts || pts.length < 2 || (mode !== 'dashed' && mode !== 'dotted')) return [{ pts, closed }];
    const src = closed ? pts.concat([pts[0]]) : pts;
    if (mode === 'dotted') {
      const step = Math.max(3.4, w * 1.75);
      const out = [[src[0].slice()]];
      let acc = 0;
      for (let i = 0; i < src.length - 1; i++) {
        const a = src[i], b = src[i + 1];
        const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (seg < 1e-6) continue;
        let pos = step - acc;
        while (pos <= seg + 1e-6) {
          const t = Math.min(1, pos / seg);
          const px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t;
          if (!closed || Math.hypot(px - src[0][0], py - src[0][1]) > step * 0.45) {
            out.push([[px, py]]);
          }
          pos += step;
        }
        acc = seg - (pos - step);
      }
      return out.map((p) => ({ pts: p, closed: false }));
    }
    const dashLen = Math.max(4.5, w * 2.15);
    const gapLen = Math.max(3.2, w * 1.4);
    const out = [];
    let cur = [src[0].slice()];
    let on = true;
    let rem = dashLen;
    for (let i = 0; i < src.length - 1; i++) {
      let ax = src[i][0], ay = src[i][1];
      const bx = src[i + 1][0], by = src[i + 1][1];
      let seg = Math.hypot(bx - ax, by - ay);
      if (seg < 1e-6) continue;
      const ux = (bx - ax) / seg, uy = (by - ay) / seg;
      while (seg > 1e-6) {
        const take = Math.min(seg, rem);
        const nx = ax + ux * take, ny = ay + uy * take;
        if (on) cur.push([nx, ny]);
        ax = nx; ay = ny;
        seg -= take;
        rem -= take;
        if (rem <= 1e-6) {
          if (on) {
            if (cur.length >= 2) out.push({ pts: cur, closed: false });
            cur = [];
            on = false;
            rem = gapLen;
          } else {
            cur = [[ax, ay]];
            on = true;
            rem = dashLen;
          }
        }
      }
    }
    if (on && cur.length >= 2) out.push({ pts: cur, closed: false });
    return out.length ? out : [{ pts, closed }];
  }

  // ---------- stroke expander (supports round, miter [sharp 90°], and bevel joins) ----------
  function strokePolys(pts, closed, w, cap = 'round', join = 'round') {
    const h = Math.max(0.25, w / 2);
    const out = [];
    if (!pts.length) return out;
    if (pts.length === 1) {
      if (cap === 'square' || cap === 'butt') {
        const [px, py] = pts[0];
        out.push(orient([[px - h, py - h], [px + h, py - h], [px + h, py + h], [px - h, py + h]], true));
      } else {
        out.push(orient(circle(pts[0][0], pts[0][1], h)));
      }
      return out;
    }
    const n = pts.length;
    // A line without length is a dot: flat ends would leave nothing of it
    if (cap === 'butt' && !closed) {
      let len = 0;
      for (let i = 1; i < n; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (len < 0.6) return strokePolys([pts[0]], false, w, 'butt', join);
    }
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
      if (join === 'round' && turn > 18) { out.push(orient(circle(v[0], v[1], h))); return; }
      const n1 = [-d1[1], d1[0]], n2 = [-d2[1], d2[0]];
      const bevelHull = hull([
        [v[0] + n1[0] * h, v[1] + n1[1] * h], [v[0] - n1[0] * h, v[1] - n1[1] * h],
        [v[0] + n2[0] * h, v[1] + n2[1] * h], [v[0] - n2[0] * h, v[1] - n2[1] * h],
      ]);
      if (bevelHull.length >= 3) out.push(orient(bevelHull, true));
      if (join === 'miter' && turn < 108) {
        const s = cr > 0 ? -1 : 1;
        const o1x = s * n1[0], o1y = s * n1[1];
        const o2x = s * n2[0], o2y = s * n2[1];
        let bx = o1x + o2x, by = o1y + o2y;
        const bl = Math.hypot(bx, by);
        if (bl > 1e-4) {
          bx /= bl; by /= bl;
          const cosHalf = bx * o1x + by * o1y;
          if (cosHalf >= 0.58) {
            const mLen = h / cosHalf;
            const mx = v[0] + bx * mLen, my = v[1] + by * mLen;
            out.push(orient([v, [v[0] + o1x * h, v[1] + o1y * h], [mx, my], [v[0] + o2x * h, v[1] + o2y * h]], true));
          }
        }
      }
    };
    if (closed) for (let i = 0; i < n; i++) joinAt(pts[i], dirs[(i - 1 + segCount) % segCount], dirs[i]);
    else for (let i = 1; i < n - 1; i++) joinAt(pts[i], dirs[i - 1], dirs[i]);
    if (!closed && cap === 'round') {
      out.push(orient(circle(pts[0][0], pts[0][1], h)));
      out.push(orient(circle(pts[n - 1][0], pts[n - 1][1], h)));
    }
    return out;
  }

  // ---------- letter stroke builder ----------
  // Keep the part of a convex polygon on the side of the line through p that the normal n points to.
  function clipSide(poly, p, n) {
    const out = [];
    const side = (q) => (q[0] - p[0]) * n[0] + (q[1] - p[1]) * n[1];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], da = side(a), db = side(b);
      if (da >= -1e-9) out.push(a);
      if ((da > 1e-9 && db < -1e-9) || (da < -1e-9 && db > 1e-9)) {
        const t = da / (da - db);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    return out;
  }

  // Broad-nib pen: an ellipse `across` wide and `down` tall, turned by theta.
  function makePen(across, down, theta) {
    const a = across / 2, b = down / 2, ux = Math.cos(theta), uy = Math.sin(theta);
    const nib = [];
    for (let i = 0; i < 32; i++) {
      const t = (i / 32) * 2 * Math.PI, p = a * Math.cos(t), q = b * Math.sin(t);
      nib.push([p * ux - q * uy, p * uy + q * ux]);
    }
    return {
      axis: [ux, uy],
      // Half the line thickness for a stroke whose unit normal is n
      half: (n) => Math.hypot(a * (n[0] * ux + n[1] * uy), b * (n[1] * ux - n[0] * uy)),
      // The point where the nib touches the edge of that stroke
      touch: (n) => {
        const p = n[0] * ux + n[1] * uy, q = n[1] * ux - n[0] * uy, h = Math.hypot(a * p, b * q) || 1;
        const s = (a * a * p) / h, t = (b * b * q) / h;
        return [s * ux - t * uy, s * uy + t * ux];
      },
      nib,
      max: Math.max(a, b),
    };
  }

  const SMOOTH_TURN = 28; // degrees: a smaller turn is a sample of a curve, a larger one is a corner
  const MITER_MAX = 2.6; // longest corner point, in half line widths

  // Draw one skeleton line as convex pieces that meet exactly: corners are cut by each other's outer edge and
  // open ends are cut by a line, so nothing sticks out of a join.
  // o.half(n, d): half thickness. o.pen: nib for round shapes (absent when each segment has its own weight).
  // o.cap, o.join. o.ends: [start, end], each { p, u } (cut along direction u through p), { round: true },
  // { split: [u1, u2] } (sit in the crotch of two arms) or null for the plain cap.
  // o.guide(point): { y, dir } when a corner lies on a guide line and must be cut flat there; `soft` when it is only near.
  // o.miter: longest corner point allowed for this letter.
  function penStroke(raw, closed, o) {
    const pts = [];
    for (const q of raw) {
      const l = pts[pts.length - 1];
      if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > 0.02) pts.push(q);
    }
    if (closed && pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.02) pts.pop();
    const N = pts.length;
    if (!N) return [];
    const at = (p, q, t) => [p[0] + q[0] * t, p[1] + q[1] * t];
    const nibAt = (p) => (o.pen ? o.pen.nib.map((q) => [p[0] + q[0], p[1] + q[1]]) : circle(p[0], p[1], o.half([1, 0], [0, 1])));
    if (N === 1) {
      const h = o.half([1, 0], [0, 1]), v = o.half([0, 1], [1, 0]), [x, y] = pts[0];
      return [orient(o.cap === 'round' ? nibAt(pts[0]) : [[x - h, y - v], [x + h, y - v], [x + h, y + v], [x - h, y + v]])];
    }
    const S = closed ? N : N - 1;
    const segs = [];
    for (let i = 0; i < S; i++) {
      const a = pts[i], b = pts[(i + 1) % N], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
      const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n = [-d[1], d[0]];
      segs.push({ a, b, d, n, t: o.pen ? o.pen.touch(n) : null, len, h: o.half(n, d) * (o.taper ? o.taper((i + 0.5) / S) : 1), x0: 0, x1: 0, cuts: [] });
    }
    // Without a pen the edges lie square to the line, unless o.touch(n) says where a slanted nib leaves its edge
    segs.forEach((g, i) => {
      if (g.t) return;
      const k = o.touch ? o.touch(g.n) : null, f = o.taper ? o.taper((i + 0.5) / S) : 1;
      g.t = k ? [k[0] * f, k[1] * f] : [g.n[0] * g.h, g.n[1] * g.h];
    });
    const wide = o.pen ? o.pen.max : 0;
    const fills = []; // { i: index of the vertex they sit on, poly }
    const joint = (v, vi, A, B) => {
      const cr = A.d[0] * B.d[1] - A.d[1] * B.d[0], dt = A.d[0] * B.d[0] + A.d[1] * B.d[1];
      const turn = Math.abs(Math.atan2(cr, dt)) / RAD;
      // Pieces overlap a hair, so that rounding never opens a slit between them
      A.x1 = Math.max(A.x1, 0.03); B.x0 = Math.max(B.x0, 0.03);
      if (turn < 0.05 && Math.abs(A.h - B.h) < 0.01) return;
      if (turn < SMOOTH_TURN) {
        if (o.pen) {
          fills.push({ i: vi, poly: hull([at(v, A.t, 1), at(v, A.t, -1), at(v, B.t, 1), at(v, B.t, -1)]) });
          return;
        }
        // Without a pen the weight may change along the curve: both pieces share one edge here. Inside a turn
        // tighter than the line, that edge stops at the centre of the turn, or it would fray.
        const nx = A.n[0] + B.n[0], ny = A.n[1] + B.n[1], nl = Math.hypot(nx, ny), m = (A.h + B.h) / 2;
        const inner = turn > 0.5 ? Math.min(1, (A.len + B.len) / 2 / (turn * RAD) / m) : 1;
        let side = [(nx / nl) * m, (ny / nl) * m];
        if (o.touch) {
          const k = o.touch([nx / nl, ny / nl]), f = m / Math.max(1e-6, o.half([nx / nl, ny / nl], A.d));
          side = [k[0] * f, k[1] * f];
        }
        const e = [at(v, side, cr > 0 ? inner : 1), at(v, side, -(cr > 0 ? 1 : inner))];
        A.e1 = e; B.e0 = e;
        return;
      }
      const s = cr > 0 ? -1 : 1;
      const u1 = [A.n[0] * s, A.n[1] * s], u2 = [B.n[0] * s, B.n[1] * s];
      let b = [A.d[0] - B.d[0], A.d[1] - B.d[1]];
      const bl = Math.hypot(b[0], b[1]);
      b = [b[0] / bl, b[1] / bl];
      const cosHalf = Math.max(1e-3, u1[0] * b[0] + u1[1] * b[1]);
      const e1 = at(v, u1, A.h), e2 = at(v, u2, B.h);
      let tip = null; // where the two outer edges meet
      if (Math.abs(cr) > 0.05) {
        const t = ((e2[0] - e1[0]) * B.d[1] - (e2[1] - e1[1]) * B.d[0]) / cr;
        tip = at(e1, A.d, t);
      }
      const hMax = Math.max(A.h, B.h);
      let guide = o.guide ? o.guide(v) : null;
      // A line that one of the two strokes crosses is no edge of this corner
      if (guide && [A.a, B.b].some((q) => (q[1] - v[1]) * guide.dir < -0.6)) guide = null;
      const firm = guide && !guide.soft;
      const cuts = [];
      if (o.join === 'round') {
        let c = v, t1, t2;
        if (o.pen) {
          const k1 = o.pen.touch(u1), k2 = o.pen.touch(u2);
          t1 = [v[0] + k1[0], v[1] + k1[1]]; t2 = [v[0] + k2[0], v[1] + k2[1]];
          fills.push({ i: vi, poly: nibAt(v), guide });
        } else {
          const r = Math.min(A.h, B.h);
          if (tip) c = at(tip, b, -r / cosHalf);
          t1 = at(c, u1, r); t2 = at(c, u2, r);
          fills.push({ i: vi, poly: circle(c[0], c[1], r, 28), guide });
        }
        let nn = [-(t2[1] - t1[1]), t2[0] - t1[0]];
        if (nn[0] * b[0] + nn[1] * b[1] > 0) nn = [-nn[0], -nn[1]];
        cuts.push([t1, nn]);
      } else {
        const reach = tip ? (tip[0] - v[0]) * b[0] + (tip[1] - v[1]) * b[1] : Infinity;
        const most = o.miter || MITER_MAX;
        let lim = (firm ? MITER_MAX : most) * hMax;
        if (o.join === 'bevel' && !firm) lim = cosHalf * (A.h + B.h) / 2;
        else if (reach > lim && !firm) lim = Math.min(lim, 1.3 * hMax);
        if (o.pen) {
          // Never cut into the ends of the two strokes themselves
          for (const u of [u1, u2]) { const k = o.pen.touch(u); lim = Math.max(lim, k[0] * b[0] + k[1] * b[1]); }
        }
        if (reach > lim) cuts.push([at(v, b, lim), [-b[0], -b[1]]]);
      }
      if (guide) {
        let y = guide.y;
        // A corner that only just crosses the line gets a flat of a readable width instead of a nick
        if (guide.soft && tip && o.join !== 'round') {
          const over = (y - tip[1]) * guide.dir;
          if (over > 0 && over < 0.45 * hMax) y = tip[1] + guide.dir * 0.45 * hMax;
        }
        cuts.push([[v[0], y], [0, guide.dir]]);
        // Sharp corners on the line, as in Z and 2, end upright rather than in a needle
        if (firm && turn > 118 && o.join !== 'round') {
          const flat = Math.abs(A.d[1]) < Math.abs(B.d[1]) ? A : B, side = Math.sign(b[0]);
          if (Math.abs(flat.d[1]) < 0.15) cuts.push([[v[0] + side * hMax * 0.7, v[1]], [-side, 0]]);
        }
      }
      if (o.pen) {
        // One pen for the whole stroke: only the wedge outside the turn is missing
        const k1 = o.pen.touch(u1), k2 = o.pen.touch(u2);
        const wedge = [v, [v[0] + k1[0], v[1] + k1[1]], [v[0] + k2[0], v[1] + k2[1]]];
        if (tip) wedge.push(tip);
        fills.push({ i: vi, poly: hull(wedge), cuts: cuts.slice() });
        if (firm) for (const g of [A, B]) g.cuts.push(...cuts.slice(-1));
        return;
      }
      const ext = MITER_MAX * hMax * 1.6;
      A.x1 = Math.max(A.x1, ext); B.x0 = Math.max(B.x0, ext);
      A.cuts.push([e2, [-u2[0], -u2[1]]], ...cuts);
      B.cuts.push([e1, [-u1[0], -u1[1]]], ...cuts);
    };
    if (closed) for (let i = 0; i < N; i++) joint(pts[i], i, segs[(i - 1 + S) % S], segs[i]);
    else for (let i = 1; i < N - 1; i++) joint(pts[i], i, segs[i - 1], segs[i]);

    if (!closed) {
      for (const last of [false, true]) {
        const g = segs[last ? S - 1 : 0], p = last ? g.b : g.a;
        const inward = last ? [-g.d[0], -g.d[1]] : g.d;
        const e = (o.ends && o.ends[last ? 1 : 0]) || (o.cap === 'round' ? { round: true } : null);
        if (e && e.split) {
          g.split = { last, p, us: e.split };
          continue;
        }
        let cp = p, cu = g.n;
        if (e && e.round) {
          fills.push({ i: last ? N - 1 : 0, poly: o.pen ? nibAt(p) : circle(p[0], p[1], g.h, 28) });
          if (o.pen) cu = o.pen.touch(g.n);
        } else if (e) { cp = e.p; cu = e.u; } else if (o.cap === 'square') cp = at(p, inward, -g.h);
        let nn = [-cu[1], cu[0]];
        if (nn[0] * inward[0] + nn[1] * inward[1] < 0) nn = [-nn[0], -nn[1]];
        const ext = 3 * g.h + wide + Math.hypot(cp[0] - p[0], cp[1] - p[1]);
        if (last) g.x1 = ext; else g.x0 = ext;
        g.cuts.push([cp, nn]);
        if (e && e.trim) g.cuts.push(e.trim);
        if (e && e.round) continue;
        // The cut also trims the curve just behind a short last segment
        let run = 0, turned = 0;
        for (let k = 1; k < S; k++) {
          const near = segs[last ? S - k : k - 1], next = segs[last ? S - 1 - k : k];
          run += near.len;
          turned += Math.abs(Math.atan2(near.d[0] * next.d[1] - near.d[1] * next.d[0], near.d[0] * next.d[0] + near.d[1] * next.d[1])) / RAD;
          if (run > 2.4 * Math.max(g.h, wide) || turned > 75) break;
          next.cuts.push([cp, nn]);
          const vi = last ? N - 1 - k : k;
          for (const f of fills) if (f.i === vi) f.cuts = (f.cuts || []).concat([[cp, nn]]);
        }
      }
    }

    const out = [];
    const add = (poly, cuts) => {
      let q = poly;
      for (const [p, n] of cuts) { if (q.length < 3) return; q = clipSide(q, p, n); }
      if (q.length >= 3 && Math.abs(area(q)) > 1e-4) out.push(orient(q.slice(), true));
    };
    for (const g of segs) {
      const p0 = at(g.a, g.d, -g.x0), p1 = at(g.b, g.d, g.x1);
      const quad = (lo, hi, q0, q1) => [at(q0, g.t, hi), at(q1, g.t, hi), at(q1, g.t, lo), at(q0, g.t, lo)];
      if (!g.split && (g.e0 || g.e1)) {
        // An end on a curve is already placed; the other one may run on to its cuts
        const [p, m] = g.e0 || [at(p0, g.t, 1), at(p0, g.t, -1)], [q, n] = g.e1 || [at(p1, g.t, 1), at(p1, g.t, -1)];
        add(hull([p, q, n, m]), g.cuts);
        continue;
      }
      if (!g.split) { add(quad(-1, 1, p0, p1), g.cuts); continue; }
      const { last, p, us } = g.split;
      const inward = last ? [-g.d[0], -g.d[1]] : g.d;
      const q0 = last ? p0 : at(p, g.d, -4 * g.h - wide), q1 = last ? at(p, g.d, 4 * g.h + wide) : p1;
      for (const sgn of [1, -1]) {
        // The arm on this side of the stem
        const u = us.find((w) => (w[0] * g.n[0] + w[1] * g.n[1]) * sgn > 0.05) || g.n;
        let nn = [-u[1], u[0]];
        if (nn[0] * inward[0] + nn[1] * inward[1] < 0) nn = [-nn[0], -nn[1]];
        add(quad(sgn > 0 ? -0.01 : -1, sgn > 0 ? 1 : 0.01, q0, q1), g.cuts.concat([[p, nn]]));
      }
    }
    for (const f of fills) add(f.poly, (f.cuts || []).concat(f.guide ? [[[0, f.guide.y], [0, f.guide.dir]]] : []));
    return out;
  }

  const xf = (polys, fn) => polys.map((p) => p.map(([x, y]) => fn(x, y)));
  const move = (polys, dx, dy) => xf(polys, (x, y) => [x + dx, y + dy]);

  // ---------- defaults ----------
  const DEFAULT_STYLE = {
    // shape & icon anatomy
    weight: 8, weightScale: 1, cap: 'round', join: 'round', fillMode: 'outline',
    cornerSharpness: 0, bodyScale: 1, bodyWeight: 1, detailScale: 1,
    partStyle: 'unified', // 'unified' | 'duotone' | 'duotone-reverse' | 'two-color' | 'tinted-outline' | 'solid-head' | 'solid-body'
    secondaryColor: '#6366f1', secondaryOpacity: 0.38, strokeDash: 'solid',
    rotate: 0, flipH: false, flipV: false, pixelMode: false, iconOverrides: null,
    // typography anatomy & proportions
    serif: false, serifStyle: 'bracketed', serifLen: 10.5, serifThick: 0.55, bracketSize: 0.65,
    terminalBalls: 'none', // 'none' | 'ball' | 'teardrop'
    stemFlare: 0, tittleStyle: 'round', // 'round' | 'square' | 'diamond'
    contrast: 0, stressAngle: 0, reverseContrast: false,
    slant: 0, italic: false, italicAngle: 12,
    boldGain: 0.85, boldWidth: 0.5, // how fast stems and widths grow from Regular to Black
    capWeight: 1, roundWeight: 1, // how much heavier capitals and round strokes are than straight small letters
    overshoot: 1, // how far curves rise past flat letters
    fit: null, // proportions of single letters: { [ch]: [width factor, extra space left, extra space right] }
    widthScale: 1, roundness: 1, cornerChamfer: 0, taper: 0, aperture: 'auto', // 'auto' | 'closed' | 'semi' | 'open'
    xHeightScale: 1.15, ascenderScale: 1, descenderScale: 1, lineHeight: 1.16,
    crossbarShift: 0, spacing: 0,
    kerning: true, monospace: false, stencil: false, smallCaps: false, smallCapHeight: 0.7, allCaps: false,
    archetype: 'serif', scriptMode: 'none', // 'none' | 'handwritten' | 'casual' | 'formal'
    sciFiMode: 'none', // 'none' | 'galactic' | 'cyber-chamfer' | 'tube' | 'pixel-8bit' | 'lcd-7seg'
    glyphEffect: 'solid', // 'solid' | 'outline' | 'inline' | 'horizon-cut'
    spurBar: 0, topBar: 'none', // 'none' | 'overline' | 'underline' | 'frame'
    // letterform alternates
    aStyle: 'auto', gStyle: 'auto', mStyle: 'auto', rStyle: 'auto', gCapStyle: 'auto', qStyle: 'auto', yStyle: 'auto',
    iCapStyle: 'auto', lStyle: 'auto', zeroStyle: 'plain', sevenStyle: 'plain', zStyle: 'plain',
    forms: null, // alternate drawings of single letters: { [ch]: name in IRIS_GLYPH_ALTS }
    terminals: 'angled', // how open curves end: 'angled' (square to the stroke) | 'level' | 'upright'
    apex: 'flat', // tops and feet of A, M, N, V, W: 'flat' | 'pointed'
    figures: 'lining', // 'lining' | 'oldstyle'
    // per-character overrides: { [ch]: { serifs: { [id]: bool }, hiddenStrokes: { [idx]: bool }, variant: string } }
    glyphOverrides: null,
    // composition
    color: '#111827', useBrandColor: false,
    badge: 'none', badgeStyle: 'solid', badgeColor: '#4f46e5', badgePad: 14, pad: 8,
    shadow: 'none', shadowColor: '#000000', shadowOpacity: 0.35, shadowAngle: 45, shadowLen: 6,
  };

  const WEIGHT_CLASSES = [
    { n: 100, name: 'Thin', w: 2.5 }, { n: 200, name: 'ExtraLight', w: 4 }, { n: 300, name: 'Light', w: 6 },
    { n: 400, name: 'Regular', w: 8 }, { n: 500, name: 'Medium', w: 10 }, { n: 600, name: 'SemiBold', w: 12 },
    { n: 700, name: 'Bold', w: 14.5 }, { n: 800, name: 'ExtraBold', w: 17 }, { n: 900, name: 'Black', w: 20 },
  ];

  const WIDTH_CLASSES = [
    { n: 2, id: 'extra-condensed', css: 'extra-condensed', name: 'ExtraCondensed', label: 'Extra Narrow (70%)', mult: 0.70 },
    { n: 3, id: 'condensed', css: 'condensed', name: 'Condensed', label: 'Narrow / Condensed (78%)', mult: 0.78 },
    { n: 4, id: 'semi-condensed', css: 'semi-condensed', name: 'SemiCondensed', label: 'Semi-Narrow (88%)', mult: 0.88 },
    { n: 5, id: 'normal', css: 'normal', name: 'Normal', label: 'Normal (100%)', mult: 1.00 },
    { n: 6, id: 'semi-expanded', css: 'semi-expanded', name: 'SemiExpanded', label: 'Semi-Wide (112%)', mult: 1.12 },
    { n: 7, id: 'expanded', css: 'expanded', name: 'Expanded', label: 'Wide / Expanded (125%)', mult: 1.25 },
  ];

  const withDefaults = (s) => {
    const st = Object.assign({}, DEFAULT_STYLE, s || {});
    if (st.sciFiMode === 'nasa-worm') st.sciFiMode = 'tube'; // name used before 0.3.0
    return st;
  };

  // ---------- anatomical serif polygon builders ----------
  // Builds a single serif/beak/ball polygon in un-contrasted glyph space (so broad-nib contrast won't crush thin serifs to 0)
  // How far the hollow under a wedge serif reaches; the stem is cut back by the same amount
  // How deep the serif is and how far it may reach on each side of the stem
  function serifSides(anchor, st, ft, scale = 1) {
    const kind = anchor.kind, style = st.serifStyle === 'none' ? 'bracketed' : (st.serifStyle || 'bracketed');
    const ext = Math.max(2.0, st.serifLen * (kind === 'foot-compact' ? 0.68 : (anchor.compactScale || 1)) * scale);
    const brH = style === 'bracketed' ? Math.max(2.5, ext * (st.bracketSize || 0.65)) : style === 'wedge' ? Math.max(2, ext * 0.45) : 0;
    // On a slanted stem the serif reaches past the side the stem leans to
    const lean = anchor.slope || 0, drift = (kind.startsWith('foot') ? -1 : 1) * lean * (ft + brH) * 1.1;
    const wantL = ext + Math.max(0, -drift), wantR = ext + Math.max(0, drift);
    const extL = Math.min(wantL, anchor.roomL === undefined ? wantL : anchor.roomL), extR = Math.min(wantR, anchor.roomR === undefined ? wantR : anchor.roomR);
    // A side with too little room for that stays plain
    const hasLeft = kind !== 'cap-right' && kind !== 'foot-right' && extL > (extL < wantL ? Math.max(0, -drift) + 1 : 0);
    const hasRight = kind !== 'cap-left' && kind !== 'foot-left' && extR > (extR < wantR ? Math.max(0, drift) + 1 : 0);
    return { style, ext, brH, lean, extL, extR, hasLeft, hasRight };
  }

  // Cupped outer edge of the 'wedge' serifs; a stem with a serif on one side only stays flat
  function serifCup(anchor, st, ft, scale) {
    if (st.serifStyle !== 'wedge' || anchor.meets || !['cap-both', 'foot-both', 'foot-compact'].includes(anchor.kind)) return 0;
    const sides = serifSides(anchor, st, ft, scale);
    return sides.hasLeft && sides.hasRight ? ft * 0.28 : 0;
  }

  // Pen-nib lozenge of the 'diamond' serifs: half width and half height
  function lozenge(hw, ext) {
    const dw = hw + Math.max(1.8, ext * 0.4);
    return { dw, dh: Math.max(2.4, dw * 0.55) };
  }

  const serifThickness = (st, stemW, horizW) => (st.serifStyle === 'hairline'
    ? Math.max(1.3, Math.min(2.6, horizW * 0.65))
    : st.serifStyle === 'slab' || st.serifStyle === 'rounded-slab'
      ? Math.max(2.4, stemW * st.serifThick)
      : Math.max(1.6, Math.min(stemW * 0.65, horizW * 0.8 + stemW * st.serifThick * 0.25)));

  function buildSerifPolys(anchor, st, stemW, horizW, serifScale = 1) {
    const kind = anchor.kind;
    const x = anchor.x, y = anchor.y;
    const hw = (anchor.localW || stemW) / 2;
    const ft = serifThickness(st, stemW, horizW);
    const { style, ext, brH, lean, extL, extR, hasLeft, hasRight } = serifSides(anchor, st, ft, serifScale);

    if (kind === 'ball') {
      // The ball touches the outer edge of the stroke and swallows its cut end
      const h = anchor.halfW || horizW / 2;
      const r = Math.max(h * 1.18, 1.6, stemW * (st.terminalBalls === 'teardrop' ? 0.4 : 0.5));
      const b = anchor.bend || [0, 1];
      return [orient(circle(x + b[0] * (r - h) + (anchor.dx || 0) * 0.5, y + b[1] * (r - h) + (anchor.dy || 0) * 0.5, r, 32), true)];
    }

    if (style === 'diamond' && (kind.startsWith('foot') || kind.startsWith('cap') || kind === 'head-left' || kind === 'spur-right')) {
      const { dw, dh } = lozenge(hw, ext), cy = y + (kind.startsWith('foot') || kind === 'spur-right' ? -dh : dh), cx = x + (cy - y) * (anchor.slope || 0);
      const tip = 0.35; // blunt, so the points never print as spikes
      const stop = /left$/.test(kind) && kind !== 'head-left' ? cx + hw : /right$/.test(kind) ? cx - hw : null; // one-sided serifs end at the stem
      const poly = [[cx - dw * tip * 0.5, cy - dh * (1 - tip * 0.5)], [cx + dw * tip * 0.5, cy - dh * (1 - tip * 0.5)], [cx + dw, cy - dh * 0.14], [cx + dw, cy + dh * 0.14],
        [cx + dw * tip * 0.5, cy + dh * (1 - tip * 0.5)], [cx - dw * tip * 0.5, cy + dh * (1 - tip * 0.5)], [cx - dw, cy + dh * 0.14], [cx - dw, cy - dh * 0.14]]
        .map(([px, py]) => [px, cy + (py - cy) / (1 - tip * 0.5)]);
      return [orient(stop === null ? poly : clipSide(poly, [stop, cy], [stop > cx ? -1 : 1, 0]), true)];
    }

    // Horizontal arm beaks (E, F, L, T, Z, C, G, S, etc.)
    if (kind === 'beak-down' || kind === 'beak-up' || kind === 'beak-mid' || kind === 'arc-beak') {
      const dirY = kind === 'beak-up' ? -1 : 1;
      // Beaks may not close the gap between two bars
      const bLen = Math.min(kind === 'beak-mid' ? ext * 0.72 : ext * 1.08, (anchor.room || 99) * (kind === 'beak-mid' ? 0.3 : 0.46));
      const bThick = Math.max(1.6, Math.min(ft * 1.05, (anchor.arm || 99) * 0.45));
      const signX = anchor.sideX || 1; // +1 right end of arm, -1 left end of arm
      if (kind === 'beak-mid') {
        const L = bLen * 0.62 + horizW / 2, tip = bThick * 0.6, foot = bThick + brH * 0.5, h2 = horizW / 2;
        return [orient([
          [x, y - L], [x, y + L], [x - signX * tip, y + L], [x - signX * foot, y + h2 * 0.98],
          [x - signX * foot, y - h2 * 0.98], [x - signX * tip, y - L],
        ], true)];
      }
      if (kind === 'arc-beak') {
        // The curve is cut upright and the beak hangs from that cut towards the middle of the letter
        const dY = anchor.dirY || 1, run = Math.max(0.35, Math.abs(anchor.dx || 1));
        const up = (anchor.halfW || horizW / 2) / run; // half the height of the cut
        const hang = Math.max(1.4, bLen * 0.62 - Math.max(0, up - 3.4) * 1.1); // heavy curves leave less room for it
        const lean = (anchor.dy || 0) / (anchor.dx || 1);
        const thick = style === 'hairline' ? bThick : style === 'slab' || style === 'rounded-slab' ? bThick * 0.9 : bThick * 1.1;
        const back = thick + Math.max(1.2, brH * 0.5);
        const mid = (k) => { // a point on the centre of the stroke, which never rises past its top
          const real = anchor.follow ? anchor.follow(0, x - signX * k) : null;
          if (real !== null) return [x - signX * k, real];
          const rise = -signX * k * lean, most = anchor.rise === undefined ? 99 : anchor.rise;
          return [x - signX * k, y + Math.max(-most, Math.min(most, rise))];
        };
        return [orient([
          [x, y - dY * up * 0.3],
          [x, y + dY * (up + hang)],
          [x - signX * thick, y + dY * (up + hang)],
          mid(back),
          mid(back * 0.5),
        ], true)];
      }
      // Curved/angled bracketed beak at arm tip
      const yBase = y - dirY * (horizW / 2);
      const yTip = yBase + dirY * (horizW + bLen);
      const xOuter = x;
      const xInner = x - signX * (style === 'slab' || style === 'rounded-slab' ? bThick * 1.25 : bThick);
      const xGusset = x - signX * Math.max(Math.abs(x - xInner), bThick + brH * 0.85);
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
      const leftX = x - hw - Math.min(ext * 0.95, anchor.roomL === undefined ? 99 : anchor.roomL);
      const rightX = x + hw;
      if (style === 'hairline' || style === 'slab' || style === 'rounded-slab') {
        const rr = style === 'rounded-slab' ? Math.min(ft / 2, 2.2) : 0;
        const rxIn = leftX + rr;
        const ps = [orient([[rxIn, y], [rightX, y], [rightX, y + ft], [rxIn, y + ft]], true)];
        if (rr > 0.2) ps.push(orient(circle(rxIn, y + ft / 2, ft / 2, 28), true));
        return ps;
      }
      // Sloped Times/Garamond flag
      const f = headFlag(anchor, st, stemW, serifScale);
      return [orient([
        [rightX, y],
        [rightX, y + ft + brH * 0.5],
        [x - hw, y + f.drop + ft + brH * 0.5],
        [x - hw - f.ext * 0.35, y + f.drop + ft * 0.95],
        [x - hw - f.ext, y + f.drop + ft * 0.85],
        [x - hw - f.ext, y + f.drop],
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
    const sy = anchor.throatOffset ? y - horizW * 0.36 : y;
    const lx = hasLeft ? x - hw - extL : x;
    const rx = hasRight ? x + hw + extR : x;

    if (brH <= 0.1) {
      const rr = style === 'rounded-slab' ? Math.min(ft / 2, ext * 0.55, 2.2) : 0;
      const lxIn = hasLeft ? lx + rr : lx;
      const rxIn = hasRight ? rx - rr : rx;
      const ps = [orient([[lxIn, sy], [rxIn, sy], [rxIn, sy + dir * ft], [lxIn, sy + dir * ft]], true)];
      if (rr > 0.2) {
        if (hasLeft) ps.push(orient(circle(lxIn, sy + (dir * ft) / 2, ft / 2, 28), true));
        if (hasRight) ps.push(orient(circle(rxIn, sy + (dir * ft) / 2, ft / 2, 28), true));
      }
      return ps;
    }

    // How far the middle of the stem has moved sideways at a height
    const shear = (py) => {
      const real = anchor.follow ? anchor.follow(1, py) : null;
      return real === null ? (py - sy) * lean : real - x;
    };
    // Smooth concave bracketed / wedge serif polygon
    const pts = [];
    // Walk outer baseline/capline from lx to rx (with subtle cupped arch on 'wedge')
    if (style === 'wedge') {
      const cup = serifCup(anchor, st, ft, serifScale);
      for (let i = 0; i <= 10; i++) pts.push([lx + ((rx - lx) * i) / 10, sy + dir * cup * Math.sin((Math.PI * i) / 10)]);
    } else {
      pts.push([lx, sy], [rx, sy]);
    }
    // Right inner bracket curve from [rx, sy + dir*ft] to [x + hw, sy + dir*(ft + brH)]
    if (hasRight) {
      pts.push([rx, sy + dir * ft]);
      const steps = 5;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const u = 1 - t;
        const px = u * u * rx + 2 * u * t * (x + hw + extR * 0.16) + t * t * (x + hw);
        const py = u * u * (sy + dir * ft) + 2 * u * t * (sy + dir * (ft + brH * 0.14)) + t * t * (sy + dir * (ft + brH));
        pts.push([px + shear(py) * (1 - u * u), py]);
      }
    } else {
      pts.push([rx + dir * (ft + brH * 0.5) * lean, sy + dir * (ft + brH * 0.5)]);
    }
    // Left inner bracket curve from [x - hw, sy + dir*(ft + brH)] to [lx, sy + dir*ft]
    if (hasLeft) {
      const steps = 5;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const u = 1 - t;
        const px = u * u * (x - hw) + 2 * u * t * (x - hw - extL * 0.16) + t * t * lx;
        const py = u * u * (sy + dir * (ft + brH)) + 2 * u * t * (sy + dir * (ft + brH * 0.14)) + t * t * (sy + dir * ft);
        pts.push([px + shear(py) * (1 - t * t), py]);
      }
    } else {
      pts.push([lx + dir * (ft + brH * 0.5) * lean, sy + dir * (ft + brH * 0.5)]);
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
    if (G.IRIS_DIACRITIC_MAP) {
      for (const [ch, spec] of Object.entries(G.IRIS_DIACRITIC_MAP)) {
        const sc = glyphScript(ch);
        if (en[sc] === false) continue;
        if (!out[ch] && (glyphs[spec[0]] || out[spec[0]])) {
          out[ch] = { w: (glyphs[spec[0]] || out[spec[0]]).w, script: sc, diacritic: spec, s: (glyphs[spec[0]] || out[spec[0]]).s };
        }
      }
    }
    return out;
  }

  // Base drawings for the sci-fi modes: galactic A-Z and 0-9, tube A-Z, 14-segment display
  const GALACTIC_GLYPHS = {
    A: { w: 70, s: [[[9, 75], [29, 15], [41, 15], [61, 75]], [[18, 53], [52, 53]]] },
    B: { w: 66, s: [[[14, 75], [14, 15], [36, 15], ['arc', 36, 30, 14, 15, 270, 450], [14, 45], [38, 45], ['arc', 38, 60, 15, 15, 270, 450], [14, 75]]] },
    C: { w: 66, s: [[[56, 15], [27, 15], ['arc', 27, 45, 16, 30, 270, 90], [56, 75]]] },
    D: { w: 68, s: [[[15, 75], [15, 15], [34, 15], ['arc', 34, 45, 20, 30, 270, 450], [15, 75]]] },
    E: { w: 62, s: [[[53, 15], [15, 15], [15, 75], [54, 75]], [[15, 45], [44, 45]]] },
    F: { w: 58, s: [[[52, 15], [15, 15], [15, 75]], [[15, 45], [44, 45]]] },
    G: { w: 68, s: [[[56, 15], [27, 15], ['arc', 27, 45, 16, 30, 270, 90], [55, 75], [55, 46], [36, 46]]] },
    H: { w: 68, s: [[[14, 15], [14, 75]], [[54, 15], [54, 75]], [[14, 45], [54, 45]]] },
    I: { w: 32, s: [[[16, 15], [16, 75]]] },
    J: { w: 54, s: [[[40, 15], [40, 58], ['arc', 26, 58, 14, 17, 0, 180], [12, 54]]] },
    K: { w: 68, s: [[[14, 15], [14, 75]], [[53, 15], [20, 45], [55, 75]]] },
    L: { w: 56, s: [[[15, 15], [15, 75], [50, 75]]] },
    M: { w: 82, s: [[[12, 75], [17, 15], [41, 55], [65, 15], [70, 75]]] },
    N: { w: 68, s: [[[14, 75], [14, 15], [54, 75], [54, 15]]] },
    O: { w: 68, s: [[['arc', 34, 45, 22, 30, 0, 360]]] },
    P: { w: 62, s: [[[15, 75], [15, 15], [35, 15], ['arc', 35, 31, 15, 16, 270, 450], [15, 47]]] },
    Q: { w: 68, s: [[['arc', 34, 45, 22, 30, 0, 360]], [[39, 58], [59, 75]]] },
    R: { w: 68, s: [[[15, 75], [15, 15], [37, 15], ['arc', 37, 30.5, 15, 15.5, 270, 450], [15, 46]], [[34, 46], [53, 75]]] },
    S: { w: 64, s: [[[56, 15], [24, 15], ['arc', 24, 29.5, 12.5, 14.5, 270, 90], [40, 44], ['arc', 40, 59.5, 12.5, 15.5, 270, 450], [8, 75]]] },
    T: { w: 62, s: [[[6, 15], [56, 15]], [[31, 15], [31, 75]]] },
    U: { w: 66, s: [[[15, 15], [15, 55], ['arc', 33, 55, 18, 20, 180, 0], [51, 15]]] },
    V: { w: 68, s: [[[12, 15], [30, 75], [38, 75], [56, 15]]] },
    W: { w: 88, s: [[[11, 15], [26, 75], [32, 75], [44, 29], [56, 75], [62, 75], [77, 15]]] },
    X: { w: 68, s: [[[12, 15], [56, 75]], [[56, 15], [12, 75]]] },
    Y: { w: 66, s: [[[12, 15], [33, 46], [54, 15]], [[33, 46], [33, 75]]] },
    Z: { w: 62, s: [[[10, 15], [52, 15], [10, 75], [52, 75]]] },
    '0': { w: 64, s: [[['arc', 32, 45, 20, 30, 0, 360]]] },
    '1': { w: 46, s: [[[10, 22], [26, 15], [26, 75]], [[10, 75], [38, 75]]] },
    '2': { w: 62, s: [[['arc', 30, 29, 19, 14, 180, 390], [10, 75], [52, 75]]] },
    '3': { w: 62, s: [[[12, 15], [48, 15], [30, 42], ['arc', 32, 58.5, 19, 16.5, 270, 450], [10, 75]]] },
    '4': { w: 64, s: [[[44, 75], [44, 15], [10, 55], [54, 55]]] },
    '5': { w: 62, s: [[[51, 15], [15, 15], [15, 42], [33, 42], ['arc', 33, 58.5, 18, 16.5, 270, 450], [10, 75]]] },
    '6': { w: 62, s: [[[49, 15], [28, 15], ['arc', 31, 45, 19, 30, 270, 90], ['arc', 32, 58, 18, 17, 90, 450]]] },
    '7': { w: 60, s: [[[9, 15], [51, 15], [22, 75]]] },
    '8': { w: 64, s: [[['arc', 32, 29.5, 16, 14.5, 0, 360]], [['arc', 32, 59.5, 18, 15.5, 0, 360]]] },
    '9': { w: 62, s: [[['arc', 30, 31, 18, 16, 0, 360]], [[48, 31], [48, 59], ['arc', 32, 59, 16, 16, 0, 90], [13, 75]]] },
  };

  // Letters bent from one round tube (A-Z)
  const TUBE_GLYPHS = {
    A: { w: 68, s: [[[11.7, 75], ['arc', 34, 31, 16, 16, 188, 352], [56.3, 75]]] },
    B: { w: 64, s: [[[14, 75], [14, 16], [35, 16], ['arc', 35, 30, 14, 14, 270, 450], [14, 44], [37, 44], ['arc', 37, 59.5, 15, 15.5, 270, 450], [14, 75]]] },
    C: { w: 62, s: [[['arc', 32, 45, 20, 29, 325, 35]]] },
    D: { w: 66, s: [[[15, 75], [15, 16], [32, 16], ['arc', 32, 45.5, 20, 29.5, 270, 450], [15, 75]]] },
    E: { w: 58, s: [[[48, 16], [26, 16], ['arc', 26, 30, 13, 14, 270, 90], [44, 44], [26, 44], ['arc', 26, 59.5, 13, 15.5, 270, 90], [48, 75]]] },
    F: { w: 56, s: [[[48, 16], [25, 16], ['arc', 25, 30, 12, 14, 270, 180], [13, 75]], [[13, 44], [43, 44]]] },
    G: { w: 66, s: [[['arc', 32, 45, 20, 29, 325, 90], ['arc', 32, 58, 20, 16, 90, 0], [52, 47], [34, 47]]] },
    H: { w: 66, s: [[[14, 16], [14, 75]], [[52, 16], [52, 75]], [[14, 45], [52, 45]]] },
    I: { w: 30, s: [[[15, 16], [15, 75]]] },
    J: { w: 52, s: [[[39, 16], [39, 57], ['arc', 26, 57, 13, 18, 0, 180], [13, 52]]] },
    K: { w: 62, s: [[[14, 16], [14, 75]], [[50, 16], [23, 45], [51, 75]]] },
    L: { w: 54, s: [[[14, 16], [14, 59], ['arc', 27, 59, 13, 16, 180, 90], [46, 75]]] },
    M: { w: 82, s: [[[12, 75], [12, 31], ['arc', 26.5, 31, 14.5, 16, 180, 360], [41, 31], [41, 72]], [[41, 31], ['arc', 55.5, 31, 14.5, 16, 180, 360], [70, 31], [70, 75]]] },
    N: { w: 68, s: [[[14, 75], [14, 28], ['arc', 25, 28, 11, 13, 180, 349], ['arc', 54, 62, 11, 13, 169, 0], [65, 15]]] },
    O: { w: 66, s: [[['arc', 33, 45.5, 20, 29.5, 0, 360]]] },
    P: { w: 60, s: [[[15, 75], [15, 16], [33, 16], ['arc', 33, 31, 15, 15, 270, 450], [15, 46]]] },
    Q: { w: 68, s: [[['arc', 33, 45.5, 20, 29.5, 0, 360]], [[36, 56], ['arc', 48, 66, 8, 9, 270, 360], [56, 75]]] },
    R: { w: 64, s: [[[15, 75], [15, 16], [33, 16], ['arc', 33, 30.5, 14.5, 14.5, 270, 450], [15, 45]], [[32, 45], ['arc', 41, 56, 9, 11, 270, 360], [50, 75]]] },
    S: { w: 60, s: [[[48, 16], [24, 16], ['arc', 24, 30, 12.5, 14, 270, 90], [36, 44], ['arc', 36, 59.5, 12.5, 15.5, 270, 450], [11, 75]]] },
    T: { w: 58, s: [[[8, 16], [50, 16]], [[29, 16], [29, 75]]] },
    U: { w: 64, s: [[[13, 16], [13, 57], ['arc', 32, 57, 19, 18, 180, 0], [51, 16]]] },
    V: { w: 66, s: [[[7.8, 15], ['arc', 33, 63, 12, 12, 165, 15], [58.2, 15]]] },
    W: { w: 88, s: [[[8, 15], ['arc', 26, 64, 11, 11, 172, 8], [44, 15], ['arc', 62, 64, 11, 11, 172, 8], [80, 15]]] },
    X: { w: 64, s: [[[14, 16], [50, 75]], [[50, 16], [14, 75]]] },
    Y: { w: 64, s: [[[11.5, 15], ['arc', 32, 36, 14, 14, 164, 16], [52.5, 15]], [[32, 50], [32, 75]]] },
    Z: { w: 60, s: [[[12, 16], [42, 16], ['arc', 42, 22, 6, 6, 270, 395], [13.1, 65.6], ['arc', 18, 69, 6, 6, 215, 90], [48, 75]]] },
  };

  // Hexagonal beveled LED segment polygon builder (DeLorean / 14-Segment Display!)
  function lcdSegmentPoly(p0, p1, halfW) {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux;
    const tip = Math.min(halfW * 0.95, len * 0.22);
    const pts = [
      [p0[0], p0[1]],
      [p0[0] + ux * tip + nx * halfW, p0[1] + uy * tip + ny * halfW],
      [p1[0] - ux * tip + nx * halfW, p1[1] - uy * tip + ny * halfW],
      [p1[0], p1[1]],
      [p1[0] - ux * tip - nx * halfW, p1[1] - uy * tip - ny * halfW],
      [p0[0] + ux * tip - nx * halfW, p0[1] + uy * tip - ny * halfW],
    ];
    return orient(pts, true);
  }

  // 14-segment digital LED bitmask map: [T, TL, TR, ML, MR, BL, BR, B, VT, VB, DTL, DTR, DBL, DBR]
  const LCD_SEG_COORDS = [
    [[16, 15], [44, 15]], // 0: T
    [[13, 18], [13, 42]], // 1: TL
    [[47, 18], [47, 42]], // 2: TR
    [[16, 45], [28, 45]], // 3: ML
    [[32, 45], [44, 45]], // 4: MR
    [[13, 48], [13, 72]], // 5: BL
    [[47, 48], [47, 72]], // 6: BR
    [[16, 75], [44, 75]], // 7: B
    [[30, 18], [30, 42]], // 8: VT
    [[30, 48], [30, 72]], // 9: VB
    [[19, 21], [27, 41]], // 10: DTL
    [[41, 21], [33, 41]], // 11: DTR
    [[27, 49], [19, 69]], // 12: DBL
    [[33, 49], [41, 69]], // 13: DBR
  ];
  const LCD_MAP = {
    '0': [0,1,2,5,6,7,11,12], '1': [2,6], '2': [0,2,3,4,5,7], '3': [0,2,3,4,6,7], '4': [1,2,3,4,6],
    '5': [0,1,3,4,6,7], '6': [0,1,3,4,5,6,7], '7': [0,2,6], '8': [0,1,2,3,4,5,6,7], '9': [0,1,2,3,4,6,7],
    A: [0,1,2,3,4,5,6], B: [0,2,4,6,7,8,9], C: [0,1,5,7], D: [0,2,6,7,8,9], E: [0,1,3,4,5,7], F: [0,1,3,4,5],
    G: [0,1,4,5,6,7], H: [1,2,3,4,5,6], I: [0,7,8,9], J: [2,5,6,7], K: [1,3,5,11,13], L: [1,5,7],
    M: [1,2,5,6,10,11], N: [1,2,5,6,10,13], O: [0,1,2,5,6,7], P: [0,1,2,3,4,5], Q: [0,1,2,5,6,7,13],
    R: [0,1,2,3,4,5,13], S: [0,1,3,4,6,7], T: [0,8,9], U: [1,2,5,6,7],
    V: [1,5,11,12], W: [1,2,5,6,12,13], X: [10,11,12,13], Y: [10,11,9], Z: [0,7,11,12], '-': [3,4], '+': [3,4,8,9], '/': [11,12], '?': [0,2,4,9], '!': [2,6],
  };

  function resolveBaseGlyph(ch, baseGlyph, st, ov) {
    const G = getGlobal();
    const alts = (G.IRIS_GLYPH_ALTS && G.IRIS_GLYPH_ALTS[ch]) || null;
    if (ov && ov.variant && alts && alts[ov.variant]) return alts[ov.variant];
    const form = st.forms && alts && alts[st.forms[ch]];

    if (st.sciFiMode === 'lcd-7seg') {
      const uCh = ch.toUpperCase();
      if (LCD_MAP[uCh]) {
        return { w: 60, s: LCD_MAP[uCh].map((idx) => LCD_SEG_COORDS[idx]) };
      }
    }
    if (st.sciFiMode === 'galactic' && GALACTIC_GLYPHS[ch]) return GALACTIC_GLYPHS[ch];
    if (st.sciFiMode === 'tube' && TUBE_GLYPHS[ch]) return TUBE_GLYPHS[ch];

    if ((st.scriptMode === 'casual' || st.scriptMode === 'formal') && G.IRIS_SCRIPT_GLYPHS && G.IRIS_SCRIPT_GLYPHS[ch]) {
      return G.IRIS_SCRIPT_GLYPHS[ch];
    }
    if (st.archetype === 'blackletter' && G.IRIS_BLACKLETTER_GLYPHS && G.IRIS_BLACKLETTER_GLYPHS[ch]) {
      return G.IRIS_BLACKLETTER_GLYPHS[ch];
    }

    if (st.archetype === 'uncial' && G.IRIS_UNCIAL_GLYPHS && G.IRIS_UNCIAL_GLYPHS[ch]) return G.IRIS_UNCIAL_GLYPHS[ch];

    if (form) return form;
    if (alts) {
      if (st.scriptMode === 'handwritten') {
        if (ch === 'a' && alts.cursive) return alts.cursive;
        if (ch === 'g' && alts.cursive) return alts.cursive;
        if (ch === 'l' && alts.tailed) return alts.tailed;
        if (ch === 'y' && alts.curved) return alts.curved;
        if (ch === 'f' && alts.italic) return alts.italic;
      }
      const slopes = st.serif || st.archetype === 'serif' || st.archetype === 'humanist'; // these have true italics, plain sans letters only lean
      if (st.italic && slopes && ch === 'a' && alts.cursive) return alts.cursive;
      if (st.italic && slopes && ch === 'f' && alts.italic) return alts.italic;
      const mapKey = {
        a: st.aStyle, g: st.gStyle, M: st.mStyle, R: st.rStyle, G: st.gCapStyle,
        Q: st.qStyle, y: st.yStyle, I: st.iCapStyle, l: st.lStyle, i: st.monospace ? 'barred' : 'plain',
        '0': st.zeroStyle, '7': st.sevenStyle, Z: st.zStyle, z: st.zStyle,
      }[ch];
      if (mapKey && mapKey !== 'auto' && alts[mapKey]) return alts[mapKey];
      // Smart defaults by archetype when set to 'auto'
      if (!mapKey || mapKey === 'auto') {
        const isRoman = st.serif || (st.archetype === 'serif' || st.archetype === 'uncial');
        const isGrotesque = st.archetype === 'grotesque';
        const isHumanist = st.archetype === 'humanist';
        if (ch === 'a' && (isRoman || isGrotesque || isHumanist || st.monospace) && alts.double) return alts.double;
        if (ch === 'g' && (isRoman || isHumanist) && !st.monospace && alts.double) return alts.double;
        if (ch === 'R' && isGrotesque && !st.serif && alts.curved) return alts.curved;
        if (ch === 'G' && isRoman && alts.roman) return alts.roman;
        if (ch === 'Q' && isRoman && alts.classic) return alts.classic;
        if ((ch === 'S' || ch === 's') && st.serif && !st.stencil && alts.roman) return alts.roman;
        if (ch === 'I' && st.monospace && alts.barred) return alts.barred;
        if (ch === 'l' && st.monospace && alts.barred) return alts.barred;
        if (ch === 'G' && st.archetype === 'geometric' && alts.geometric) return alts.geometric;
        if (ch === 'M' && (st.archetype === 'geometric' || isHumanist) && alts.splayed) return alts.splayed;
        if (ch === 'y' && st.archetype === 'geometric' && alts.straight) return alts.straight;
      }
    }
    return baseGlyph;
  }

  // Pixel letters come from hand-set grids (data/glyphs-pixel.js), so every pixel sits where it should.
  // Lighter weights draw a thinner line through the same pixels, heavier ones widen them.
  const PIXEL = 60 / 7;
  function pixelGlyph(ch, accent, undotted, small, st) {
    const G = getGlobal();
    const read = (src, k) => { const m = /^(\d?)(.*)$/.exec(src); return m[2].split('/').map((r, i) => [i + +(m[1] || 0) + k, r]); };
    const src = (G.IRIS_PIXEL_GLYPHS || {})[undotted && ch === 'i' ? 'ı' : ch];
    if (!src) return null;
    let rows = read(src, 0);
    if (undotted && ch === 'j') rows = rows.filter(([y]) => y > 1);
    const cols = Math.max(...rows.map(([, r]) => r.length)), on = new Set(), key = (x, y) => x + ',' + y;
    const put = (list, dx) => list.forEach(([y, r]) => [...r].forEach((c, x) => { if (c === '#') on.add(key(x + dx, y)); }));
    put(rows, 0);
    let side = 0;
    const mark = accent && (G.IRIS_PIXEL_MARKS || {})[accent];
    if (mark) {
      const m = read(mark, 0), wide = Math.max(...m.map(([, r]) => r.length)), top = rows[0][0], low = rows[rows.length - 1][0];
      if (accent === 'caron-side') { put(m, ch === 'L' ? 3 : cols + 1); if (ch !== 'L') side = 2; }
      else if (accent === 'tonos-before') { put(m, -2); side = 2; }
      else {
        const below = ['cedilla', 'ogonek', 'comma-below'].includes(accent);
        const at = below ? low + (accent === 'comma-below' ? 2 : 1) : top - m.length - (m[m.length - 1][1].includes('#') ? 1 : 0);
        put(m.map(([y, r]) => [y + at, r]), accent === 'ogonek' ? cols - wide : Math.floor((cols - wide) / 2));
      }
    }
    const size = small, px = PIXEL * size * st.widthScale;
    const s = Math.max(0.26, (st.weight * (st.weightScale || 1)) / 8), thin = Math.min(1, s);
    const sx = s > 1 ? 1 + Math.min(1.5, s - 1) * 0.36 : s;
    const pitch = ((60 - PIXEL * thin) / 6) * size, cell = PIXEL * size, first = BASELINE - 60 * size + (cell * thin) / 2;
    const tie = Math.min(thin, 1.12 - thin), rects = [];
    const box = (x0, y0, x1, y1) => rects.push([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
    const X = (x) => (x + 1 + (side && accent === 'tonos-before' ? 2 : 0)) * px, Y = (y) => first + y * pitch;
    for (const k of on) {
      const [x, y] = k.split(',').map(Number), has = (a, b) => on.has(key(x + a, y + b));
      const hx = (px * sx) / 2, hy = (cell * thin) / 2;
      box(X(x) - hx, Y(y) - hy, X(x + (has(1, 0) ? 1 : 0)) + hx, Y(y) + hy);
      if (has(0, 1)) box(X(x) - hx, Y(y) - hy, X(x) + hx, Y(y + 1) + hy);
      for (const d of [-1, 1]) {
        if (thin > 0.99 || !has(d, 1) || has(d, 0) || has(0, 1)) continue; // pixels that only touch at a corner
        const mx = (X(x) + X(x + d)) / 2, tx = (px * tie) / 2, ty = (cell * tie) / 2;
        box(Math.min(X(x), mx) - tx, Y(y) - ty, Math.max(X(x), mx) + tx, Y(y) + ty);
        box(mx - tx, Y(y) - ty, mx + tx, Y(y + 1) + ty);
        box(Math.min(X(x + d), mx) - tx, Y(y + 1) - ty, Math.max(X(x + d), mx) + tx, Y(y + 1) + ty);
      }
    }
    let polys = joinRects(rects), adv = (cols + 1 + side) * px + px * (sx > 1 ? sx - 1 : 0);
    if (st.monospace) { const w = 60 * st.widthScale; polys = move(polys, (w - adv) / 2, 0); adv = w; }
    const slant = (st.slant || 0) + (st.italic ? (st.italicAngle || 12) : 0);
    if (slant) polys = xf(polys, (x, y) => [x + (BASELINE - y) * Math.tan(slant * RAD), y]);
    return { polys, adv: Math.max(12, adv + (st.spacing || 0)), anchors: [], strokeCount: 1 };
  }

  // Pen width for a weight. Designs that are already heavy at Regular gain less on the way to Black.
  function inkWeight(weight, st) {
    const k = st.weightScale || 1;
    return weight > 8 ? 8 * k + (weight - 8) * (k > 1.35 ? 1.82 / k : k) * st.boldGain : weight * k;
  }

  function diacriticStrokes(accent, cx, topY, botY) {
    const y = topY - 9;
    switch (accent) {
      case 'acute': return [[[cx - 4, y + 3], [cx + 6, y - 6]]];
      case 'grave': return [[[cx - 6, y - 6], [cx + 4, y + 3]]];
      case 'circumflex': return [[[cx - 9, y + 3], [cx, y - 6], [cx + 9, y + 3]]];
      case 'caron': return [[[cx - 9, y - 6], [cx, y + 3], [cx + 9, y - 6]]];
      case 'tilde': return [[[cx - 11.5, y + 1.2], ['cub', cx - 7.5, y - 6.2, cx - 4, y - 5.4, cx, y - 1.4], ['cub', cx + 4, y + 2.6, cx + 7.5, y + 3.4, cx + 11.5, y - 4]]];
      case 'umlaut': return [[['arc', cx - 7, y - 1, 2.8, 2.8, 0, 360]], [['arc', cx + 7, y - 1, 2.8, 2.8, 0, 360]]];
      case 'dot': return [[['arc', cx, y - 1, 2.8, 2.8, 0, 360]]];
      case 'double-acute': return [[[cx - 8, y + 3], [cx - 1, y - 6]], [[cx + 1, y + 3], [cx + 8, y - 6]]];
      case 'ring': return [[['arc', cx, y - 2, 5.5, 5.5, 0, 360]]];
      case 'macron': return [[[cx - 10, y - 1], [cx + 10, y - 1]]];
      case 'breve': return [[['arc', cx, y - 5, 8.5, 6.5, 20, 160]]];
      case 'cedilla': return [[[cx, botY - 2.5], [cx, botY + 5.6], ['cub', cx + 6.5, botY + 5.6, cx + 6.5, botY + 15, cx - 1, botY + 15], ['cub', cx - 3, botY + 15, cx - 4.5, botY + 14.4, cx - 6, botY + 13.4]]];
      case 'ogonek': return [[[cx + 6, botY], ['arc', cx + 10, botY + 7, 5.5, 6.5, 210, 45]]];
      case 'comma-above': return [[['comma', cx, y + 2.5, 1]]];
      case 'comma-below': return [[['comma', cx, botY + 8]]];
      case 'dialytika-tonos': return [[['arc', cx - 9, y - 1, 2.8, 2.8, 0, 360]], [['arc', cx + 9, y - 1, 2.8, 2.8, 0, 360]], [[cx - 1.5, y + 2], [cx + 3, y - 7]]];
      case 'tonos-before': return [[[-3, topY + 11], [3, topY]]];
      default: return [];
    }
  }

  // Detect anatomical serif & terminal anchor sites for a glyph
  function detectAnchors(strokes, ch, xTop, yTopCap, yBase, yDesc, isLower, kx = 1, ox = 0) {
    const anchors = [];
    let seq = 0;
    const add = (kind, label, x, y, extra) => {
      anchors.push(Object.assign({ id: 's' + seq++, kind, label, x, y }, extra || {}));
    };

    const leftWallCaps = 'BDEFKLPRБГЬЪҐΓЃ';
    const leftFootOnlyCaps = 'BDELБЬЪßẞвьъ';
    const compactLower = 'hmnпншщцилц';
    const spurRightLower = 'aduµμ';
    const beakCaps = 'EFLTZ2ГБΓΞΠΣҐ';
    const arcBeakCaps = 'CGSsЄЭ';
    const ballChars = 'cfjry';
    // Lowercase stems whose top runs into a bowl, and b, whose foot does
    const noHead = 'agq', noFoot = 'b';
    if ('øØQ'.includes(ch)) return anchors; // a slash or tail has no serifs

    // Serifs on the corners of M and N
    strokes.forEach((s, si) => {
      if (s.closed || s.pts.length < 3) return;
      for (let k = 1; k < s.pts.length - 1; k++) {
        const [vx, vy] = s.pts[k];
        if (ch === 'И' || ch === 'и') {
          if (k === 1) add('foot-left', 'Bottom-left serif', vx, vy, { si, endIdx: k, guideDir: 1, guide: yBase });
          else add('cap-right', 'Top-right serif', vx, vy, { si, endIdx: k, guideDir: -1, guide: isLower ? xTop : yTopCap });
        } else if (Math.abs(vy - yTopCap) < 2.2 && (ch === 'M' || ch === 'N')) {
          const left = k < s.pts.length / 2;
          add(left ? 'cap-left' : 'cap-right', left ? 'Top-left serif' : 'Top-right serif', vx, vy, { si, endIdx: k, guideDir: -1, guide: yTopCap });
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
        const [px, py] = e.p, gx = (px - ox) / kx; // gx: position in the drawing, whatever the width
        const [qx, qy] = e.q;
        const dx = qx - px, dy = qy - py;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;

        // Check if another segment in THIS or ANOTHER stroke meets this exact vertex (internal corner/apex)
        let meetsOther = false;
        strokes.forEach((os, osi) => {
          if (osi === si) return;
          const m = os.pts.length;
          for (let k = os.closed ? 0 : 1; k < m; k++) if (segDist(e.p, os.pts[(k - 1 + m) % m], os.pts[k]) < 2.2) meetsOther = true;
        });

        const nearCap = Math.abs(py - yTopCap) < 2.2;
        const nearX = isLower && Math.abs(py - xTop) < 2.2;
        const nearBase = Math.abs(py - yBase) < 2.2;
        const nearDesc = Math.abs(py - yDesc) < 2.2;

        if (ch === 'G' && e.isStart === false && !meetsOther && dy > Math.abs(dx) && py > yTopCap + 16) {
          add('cap-both', 'Throat serif', px, py, { si, endIdx: e.idx, guideDir: -1, guide: py, compactScale: 1 });
          continue;
        }

        // 1. Steep / Vertical / Diagonal stem ends on horizontal guides
        const isDiagSerifChar = ch && 'AVWXYKvwxykЖжκλΛχΧ'.includes(ch) && Math.abs(dx) > 0.5;
        const straight = len > 5 || Math.abs(dx) < Math.abs(dy) * 0.12;
        if (Math.abs(dy) >= Math.abs(dx) * 0.52 && straight && (dy > 0 ? nearCap || nearX : nearBase || nearDesc)) {
          if ((ch === 't' || ch === 'T' || ch === '4' || ch === 'Т' || ch === 'т') && (nearCap || nearX) && (meetsOther || ch === 't')) continue;
          if (ch === '1' || ch === '7' || (ch === 'y' && nearBase) || (noHead.includes(ch) && nearX) || (noFoot.includes(ch) && nearBase)) continue;
          const guide = nearCap ? yTopCap : nearX ? xTop : nearBase ? yBase : yDesc;
          // Skip pointed V/W/N bottom vertices where two strokes meet
          if ((ch === 'V' || ch === 'W' || ch === 'v' || ch === 'w') && nearBase) continue;
          const compactScale = isDiagSerifChar ? 0.72 : (ch === 'M' || ch === 'N') ? 0.80 : 1;

          if (nearCap || nearX) {
            if (isLower && /\p{Script=Cyrillic}/u.test(ch) && !'ђћј'.includes(ch)) {
              add('вгґ'.includes(ch) ? 'cap-left' : 'cap-both', 'Top serif', px, py, { si, endIdx: e.idx, guideDir: -1, compactScale: 0.8 * compactScale, guide, meets: meetsOther });
            } else if (isLower && !isDiagSerifChar) {
              add('head-left', 'Top head serif', px, py, { si, endIdx: e.idx, guideDir: -1, compactScale, guide, meets: meetsOther });
            } else if (ch && leftWallCaps.includes(ch) && gx < 24) {
              add('cap-left', 'Top-left heel serif', px, py, { si, endIdx: e.idx, guideDir: -1, compactScale, guide, meets: meetsOther });
            } else if (ch === 'M') {
              add(gx < 35 ? 'cap-left' : 'cap-right', 'Top serif', px, py, { si, endIdx: e.idx, guideDir: -1, compactScale, guide, meets: meetsOther });
            } else if (ch === 'N') {
              add(gx < 35 && ch === 'N' ? 'cap-left' : 'cap-both', 'Top serif', px, py, { si, endIdx: e.idx, guideDir: -1, compactScale, guide, meets: meetsOther });
            } else if (!meetsOther || ch === 'K' || ch === 'R' || ch === 'P' || ch === 'F' || ch === 'H') {
              add('cap-both', 'Top serif', px, py, { si, endIdx: e.idx, guideDir: -1, compactScale, guide, meets: meetsOther });
            }
          } else {
            // Baseline or Descender foot
            if (isLower && ch && spurRightLower.includes(ch) && gx > 28) {
              add('spur-right', 'Right foot spur', px, py, { si, endIdx: e.idx, guideDir: 1, compactScale, guide, meets: meetsOther });
            } else if (ch && leftFootOnlyCaps.includes(ch) && (gx < 24 || 'Ъъ'.includes(ch))) {
              add('foot-left', 'Bottom-left heel serif', px, py, { si, endIdx: e.idx, guideDir: 1, compactScale, guide, meets: meetsOther });
            } else if (isLower && ch && 'шщц'.includes(ch)) {
              // These stems stand on a bar
            } else if (isLower && ch && compactLower.includes(ch)) {
              add('foot-compact', 'Foot serif', px, py, { si, endIdx: e.idx, guideDir: 1, compactScale, guide, meets: meetsOther });
            } else if (!meetsOther || (ch && leftWallCaps.includes(ch))) {
              add('foot-both', 'Foot serif', px, py, { si, endIdx: e.idx, guideDir: 1, compactScale, guide, meets: meetsOther });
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
          if (py < (yTopCap + yBase) * 0.56 && gx > 28) {
            add('arc-beak', 'Upper arc beak', px, py, { si, endIdx: e.idx, sideX: 1, dirY: 1, dx: ux, dy: uy, compactScale: ch === 's' ? 0.7 : 1 });
            continue;
          }
          if ((ch === 'S' || ch === 's') && py > (yTopCap + yBase) * 0.52 && gx < 28) {
            add('arc-beak', 'Lower arc beak', px, py, { si, endIdx: e.idx, sideX: -1, dirY: -1, dx: ux, dy: uy, compactScale: ch === 's' ? 0.7 : 1 });
            continue;
          }
        }

        // 4. Curved ball / teardrop terminals (c, f, j, r, y, double-storey a, 2/3/5/6/9)
        const isNumBall = (ch === '2' && py < 42) || ((ch === '3' || ch === '5') && gx < 22 && py > 22) || (ch === '6' && py < 30 && gx > 24) || (ch === '9' && py > 56 && gx < 24);
        if (!meetsOther && ((ch && ballChars.includes(ch) && !(ch === 'f' && Math.abs(dy) < 0.01) && !(ch === 'c' && py > (xTop + yBase) / 2)) || isNumBall || (ch === 'a' && py < xTop + 14 && gx < 22))) {
          add('ball', 'Ball terminal', px, py, { si, endIdx: e.idx, dx: ux, dy: uy });
        }
      }
    });

    return anchors;
  }

  // Letters drawn alike in Latin, Cyrillic and Greek
  const LOOKALIKE = {};
  [['АВЕКМНОРСТХІЈЅаеорсухіјѕ', 'ABEKMHOPCTXIJSaeopcyxijs'], ['ΑΒΕΖΗΙΚΜΝΟΡΤΥΧον', 'ABEZHIKMNOPTYXov']]
    .forEach(([from, to]) => [...from].forEach((c, i) => { LOOKALIKE[c] = to[i]; }));

  // Script letters are written in one flowing movement: round off the corners of their skeleton
  function smoothScript(pts, closed) {
    if (closed || pts.length < 3) return pts;
    const out = [pts[0]], n = pts.length;
    for (let i = 1; i < n - 1; i++) {
      const [a, v, b] = [pts[i - 1], pts[i], pts[i + 1]];
      const la = Math.hypot(a[0] - v[0], a[1] - v[1]) || 1e-6, lb = Math.hypot(b[0] - v[0], b[1] - v[1]) || 1e-6;
      const cos = ((v[0] - a[0]) * (b[0] - v[0]) + (v[1] - a[1]) * (b[1] - v[1])) / (la * lb);
      const turn = Math.acos(Math.max(-1, Math.min(1, cos))) / RAD;
      if (turn < 24 || turn > 128) { out.push(v); continue; }
      // Walk back and forth along the line, so short samples of a curve are bridged too
      const walk = (dir, want) => {
        let k = i, left = want, p = v;
        while (k + dir > 0 && k + dir < n - 1) {
          const q = pts[k + dir], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (l >= left) return { p: [p[0] + ((q[0] - p[0]) * left) / l, p[1] + ((q[1] - p[1]) * left) / l], k };
          left -= l; p = q; k += dir;
        }
        const q = pts[k + dir], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-6, t = Math.min(1, Math.min(left, l * 0.5) / l);
        return { p: [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], k };
      };
      const r = 5.5, f = walk(-1, r), g = walk(1, r);
      while (out.length > 1 && f.k < i && out.length > 0 && out[out.length - 1] !== undefined && f.k < i && pts.indexOf(out[out.length - 1]) >= f.k) out.pop();
      for (let j = 0; j <= 8; j++) { const t = j / 8, u = 1 - t; out.push([u * u * f.p[0] + 2 * u * t * v[0] + t * t * g.p[0], u * u * f.p[1] + 2 * u * t * v[1] + t * t * g.p[1]]); }
      i = g.k;
    }
    out.push(pts[n - 1]);
    return out;
  }

  // How much of the extra weight of a bold pen these crowded shapes can take
  const DENSE = {
    '@': 0.35, '%': 0.3, '¼': 0.55, '½': 0.55, '¾': 0.5, 4: 0.9, A: 0.94, '&': 0.72, $: 0.66, '§': 0.55, '#': 0.6, a: 0.86, e: 0.88, s: 0.88, g: 0.86, B: 0.92, R: 0.94, 8: 0.86, 3: 0.9, 6: 0.9, 9: 0.9, 5: 0.94, S: 0.94,
    m: 0.86, w: 0.84, W: 0.86, M: 0.92, k: 0.94, x: 0.94, æ: 0.7, œ: 0.72, Æ: 0.8, Œ: 0.8, Ж: 0.76, ж: 0.68, Ш: 0.86, Щ: 0.86, ш: 0.78, щ: 0.78, Ю: 0.84, ю: 0.76, Ф: 0.84, ф: 0.72,
    Ы: 0.88, ы: 0.76, в: 0.84, э: 0.86, є: 0.86, з: 0.84, я: 0.86, Љ: 0.76, љ: 0.68, Њ: 0.78, њ: 0.7, м: 0.86, д: 0.86, Д: 0.92, Ξ: 0.9, ε: 0.86, ξ: 0.72, ζ: 0.86, ω: 0.76, ψ: 0.8, φ: 0.8, θ: 0.84, β: 0.86,
    '€': 0.72, '£': 0.86, '¥': 0.72, '¢': 0.8, '₴': 0.72, '₽': 0.78, '₹': 0.72, '₺': 0.8, '«': 0.3, '»': 0.3, '{': 0.7, '}': 0.7, '[': 0.75, ']': 0.75, '^': 0.6, '‡': 0.8, '≈': 0.45, '~': 0.8, '≤': 0.8, '≥': 0.8, '≠': 0.45, '*': 0.35, ª: 0.45, º: 0.6, '№': 0.8, '±': 0.8, ß: 0.86,
  };

  function segDist(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-9;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
    return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
  }

  // When a stroke end lands on the middle of another stroke, return the cut that hides it inside that stroke.
  function findTee(strokes, s, last, p, d) {
    let best = null;
    for (const o of strokes) {
      const n = o.pts.length;
      if (n < 2) continue;
      const free = o.closed ? [] : [o.pts[0], o.pts[n - 1]];
      if (o !== s && free.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 2.5)) continue;
      const S = o.closed ? n : n - 1;
      for (let i = 0; i < S; i++) {
        if (o === s && (last ? i > S - 6 : i < 5)) continue;
        const a = o.pts[i], b = o.pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
        const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], dist = segDist(p, a, b), cross = Math.abs(u[0] * d[1] - u[1] * d[0]);
        if (dist > 1.3) continue;
        if (o === s && free.some((q) => q !== p && Math.hypot(q[0] - p[0], q[1] - p[1]) < 2.5)) continue;
        // The crotch of two arms, as in Y
        const prev = i || o.closed ? o.pts[(i - 1 + n) % n] : null;
        if (prev && Math.hypot(a[0] - p[0], a[1] - p[1]) < 0.7) {
          const pl = Math.hypot(prev[0] - a[0], prev[1] - a[1]) || 1e-6, w = [(prev[0] - a[0]) / pl, (prev[1] - a[1]) / pl];
          const bent = Math.abs(w[0] * u[1] - w[1] * u[0]) > 0.45;
          if (bent && (w[0] * d[1] - w[1] * d[0]) * (u[0] * d[1] - u[1] * d[0]) < 0) return { split: [w, u] };
        }
        if (cross < 0.35) continue;
        if (!best || dist < best.dist - 0.01 || (Math.abs(dist - best.dist) <= 0.01 && cross > best.cross)) {
          // The cut runs along the middle of that stroke, also when this end starts a little beyond it
          const k = (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1];
          best = { dist, cross, p: [a[0] + u[0] * k, a[1] + u[1] * k], u };
        }
      }
    }
    return best;
  }

  function nickFills(strokes, pen, lines, horizW, w) {
    const out = [], limit = Math.min(2.4, 0.7 + w * 0.09);
    const stems = [];
    for (const s of strokes) for (let i = 1; i < s.pts.length; i++) {
      const [a, b] = [s.pts[i - 1], s.pts[i]];
      if (Math.abs(a[0] - b[0]) < 0.05 && Math.abs(a[1] - b[1]) > 8) stems.push({ s, x: a[0], lo: Math.min(a[1], b[1]), hi: Math.max(a[1], b[1]), h: pen.half([1, 0]) });
    }
    for (const [line, dir] of lines) {
      const y = line + (dir * horizW) / 2;
      for (const s of strokes) {
        // Outer edge of the curve on this side
        const edge = [];
        for (let i = 1; i < s.pts.length + (s.closed ? 1 : 0); i++) {
          const a = s.pts[i - 1], b = s.pts[i % s.pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          let n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
          if (n[1] * dir < 0) n = [-n[0], -n[1]];
          const k = pen.touch(n);
          if (Math.abs(n[1]) > 0.2) edge.push([(a[0] + b[0]) / 2 + k[0], (a[1] + b[1]) / 2 + k[1]]);
        }
        const tops = edge.filter((q) => (q[1] - y) * dir > -0.5 && (q[1] - y) * dir < 3.5);
        const past = tops.some((q) => (q[1] - y) * dir > 0.5); // the curve rises over the line: fill up to where it crosses
        if (edge.length < 5 || !tops.length) continue;
        for (const g of stems) {
          if ((dir < 0 ? Math.abs(g.lo - line) : Math.abs(g.hi - line)) > 2.4) continue;
          for (const side of [1, -1]) {
            const x0 = g.x + side * g.h, top = tops.filter((q) => (q[0] - x0) * side > 0.3).sort((m, k) => (past ? (m[0] - k[0]) * side : (k[1] - m[1]) * dir))[0];
            if (!top || Math.abs(top[0] - g.x) > 44) continue;
            const near = edge.filter((q) => (q[0] - x0) * side > -3 && (top[0] - q[0]) * side >= 0 && Math.abs(q[1] - y) < 5).sort((m, k) => Math.abs(m[0] - x0) - Math.abs(k[0] - x0))[0];
            const deep = near ? (y - near[1]) * dir : 0;
            if (deep < 0.03 || deep > limit) continue;
            if (past) {
              // Straight from the corner of the stem onto the curve, which it touches without a kink
              const slope = (q) => ((q[1] - y) * dir) / ((q[0] - x0) * side);
              const on = edge.filter((q) => (q[0] - x0) * side > 1 && Math.abs(q[0] - x0) < 44 && Math.abs(q[1] - y) < 5).sort((m, k) => slope(k) - slope(m))[0];
              if (on) { out.push(orient([[x0 - side * 0.5, y], [x0, y], on, [on[0], on[1] - dir * 0.8], [x0 - side * 0.5, y - dir * (deep + 0.8)]], true)); continue; }
            }
            out.push(orient([[x0 - side * 0.5, y], [top[0], y], [top[0] + side * 1.6, y - dir * 0.35], [top[0], y - dir * 0.8], [x0 - side * 0.5, y - dir * (deep + 0.8)]], true));
          }
        }
      }
    }
    return out;
  }

  // A dot, or a comma when d.tail is set (1 hangs down, -1 is the turned opening quote).
  function dotPolys(d, shape) {
    const { cx, cy, r, tail } = d;
    const out = [];
    if (shape === 'square') out.push([[cx - r, cy - (d.ry || r)], [cx + r, cy - (d.ry || r)], [cx + r, cy + (d.ry || r)], [cx - r, cy + (d.ry || r)]]);
    else if (shape === 'diamond') { const k = r * 1.25; out.push([[cx, cy - k], [cx + k * 0.9, cy], [cx, cy + k], [cx - k * 0.9, cy]]); }
    else out.push(circle(cx, cy, r, 28));
    if (tail) {
      const pts = [];
      if (shape === 'square') pts.push([1, 0], [1, 1], [0.1, 2.5], [-0.6, 2.5], [-0.05, 1], [-0.05, 0]);
      else {
        const x = shape === 'diamond' ? 1.125 : 1;
        for (let i = 0; i <= 8; i++) { const t = i / 8, u = 1 - t; pts.push([u * u * x + 2 * u * t * x + t * t * -0.55, 2 * u * t * 1.45 + t * t * 2.5]); }
        pts.push([-0.85, 2.15]);
        for (let i = 0; i <= 8; i++) { const t = i / 8, u = 1 - t; pts.push([u * u * -0.85 + 2 * u * t * 0.1 + t * t * 0.1, u * u * 2.15 + 2 * u * t * 1.6 + t * t * 0.7]); }
        pts.push([0.1, 0]);
      }
      out.push(pts.map(([x, y]) => [cx + x * r * tail, cy + y * r * tail]));
    }
    return out.map((p) => orient(p, true));
  }

  // Slope of the flag on top of b, d, h, i, k, l, n: the stem is cut along the same line
  function headFlag(anchor, st, stemW, scale) {
    const hw = (anchor.localW || stemW) / 2;
    let ext = Math.max(2.0, st.serifLen * (anchor.compactScale || 1) * scale) * 0.95;
    ext = Math.min(ext, anchor.roomL === undefined ? ext : anchor.roomL);
    return { hw, ext, drop: Math.max(2.6, ext * 0.42) * 0.7 };
  }

  // Optima-style stem end: the sides of the stem open in one long, shallow curve
  function flarePoly(a, amount, stemW) {
    const hw = (a.localW || stemW) / 2, out = Math.min(3, 0.8 + amount * 1.5 + hw * 0.12), tall = 20, dir = -a.guideDir;
    const L = [], R = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8, y = a.y + dir * tall * t, x = a.x + (y - a.y) * (a.slope || 0), w = hw + out * (1 - t) * (1 - t);
      L.push([x - w, y]); R.unshift([x + w, y]);
    }
    return orient(L.concat(R), true);
  }

  // ---------- Master Glyph Renderer ----------
  const BOLD_WIDER = 0.003, BOLD_LOOSER = 0.6; // how letters and the space beside them grow with each unit of weight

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

    // Letters that look the same in several scripts share one drawing, so they never differ on a page
    if (LOOKALIKE[baseCh] && G.IRIS_GLYPHS && G.IRIS_GLYPHS[LOOKALIKE[baseCh]]) {
      baseCh = LOOKALIKE[baseCh];
      baseG = G.IRIS_GLYPHS[baseCh];
    }

    // All-caps & small-caps substitution, in every script
    const capOf = (c) => {
      const u = c === 'ß' ? 'ẞ' : c.toUpperCase();
      return c && c !== 'µ' && u !== c && [...u].length === 1 && G.IRIS_GLYPHS && G.IRIS_GLYPHS[u] ? LOOKALIKE[u] || u : '';
    };
    let isSmallCap = false;
    if ((st.allCaps || st.smallCaps) && capOf(baseCh)) {
      isSmallCap = !st.allCaps;
      baseCh = capOf(baseCh);
      baseG = G.IRIS_GLYPHS[baseCh];
    }

    const g = resolveBaseGlyph(baseCh, baseG, st, ov);
    if (!g || !g.s) return { polys: [], adv: 34 * st.widthScale + st.spacing, anchors: [] };

    // An accent above takes the place of the dot of i and j
    const undotted = Boolean(accentSpec && 'ij'.includes(baseCh) && !['ogonek', 'cedilla', 'comma-below'].includes(accentSpec[1])) || baseCh === 'ı';
    if (st.sciFiMode === 'pixel-8bit') {
      const px = pixelGlyph(baseCh, accentSpec && accentSpec[1], undotted, isSmallCap ? Math.min(0.95, Math.max(0.6, st.smallCapHeight || 0.7)) : 1, st);
      if (px) return px;
    }
    const isScript = Boolean((st.scriptMode === 'casual' || st.scriptMode === 'formal') && G.IRIS_SCRIPT_GLYPHS && G.IRIS_SCRIPT_GLYPHS[baseCh] === g);
    const isHandwritten = st.scriptMode === 'handwritten';
    const isBlackletter = st.archetype === 'blackletter';
    const isLcd = st.sciFiMode === 'lcd-7seg';
    const smallCap = Math.min(0.95, Math.max(0.6, st.smallCapHeight || 0.7));
    const isLower = !isSmallCap && baseCh.toLowerCase() === baseCh && baseCh.toUpperCase() !== baseCh;

    const roundMult = (!isScript && !isBlackletter && st.roundness && st.roundness !== 1 && 'OCGQocbdpqe0'.includes(baseCh)) ? st.roundness : 1;
    // Rounder or narrower bowls: the whole letter is scaled sideways, so bowls keep touching their stems
    const effGw = g.w;
    // Bold letters get wider too, so their counters stay open
    const boldRoom = st.boldWidth;
    const heavy = Math.max(0, inkWeight(st.weight, st) - 8);
    const boldWide = isScript || st.monospace || isLcd ? 1 : 1 + Math.min(12, heavy) * (BOLD_WIDER * boldRoom + (baseCh === 'R' && st.serif && st.rStyle === 'curved' ? 0.014 : 0)); // a serifed R needs room between its feet
    const fit = (!isScript && st.fit && st.fit[baseCh]) || [1, 0, 0];
    const ownWidth = Math.min(2.5, Math.max(0.4, fit[0] || 1));
    const [ownLeft, ownRight] = st.monospace ? [0, 0] : [fit[1] || 0, fit[2] || 0];
    const narrowest = '%‰¼½¾*≠≈¤©®™'.includes(baseCh) && !isLcd ? 0.8 : 0; // these hold two or three signs side by side
    const wide = Math.max(st.widthScale, narrowest) * roundMult * boldWide * ownWidth * (isSmallCap ? smallCap + 0.1 : 1);
    const ws = st.monospace ? wide * (58 / Math.max(42, effGw * roundMult)) : wide;
    const monoShiftX = st.monospace ? (60 * st.widthScale - effGw * ws) / 2 : 0;

    // Resolve aperture openness ('closed' for Neo-Grotesque Helvetica/Roboto, 'open' for Humanist Open Sans/Gill/Verdana)
    let effAp = st.aperture || 'auto';
    if (effAp === 'auto') {
      if (st.archetype === 'grotesque') effAp = 'closed';
      else if (st.archetype === 'humanist') effAp = 'open';
      else effAp = 'semi';
    }

    const tweakArcItem = (it) => {
      if (!Array.isArray(it) || it[0] !== 'arc') return it;
      let [, cx, cy, rx, ry, a0, a1] = it;
      if (st.serif && !st.stencil && !isScript && !isBlackletter && 'CGSsЄЭ'.includes(baseCh)) {
        // Serifed curves stop where their beak can hang straight down
        const swap = { 325: 314, 335: 316, 515: 496, 505: 494, 215: 226 };
        return ['arc', cx, cy, rx, ry, swap[a0] || a0, swap[a1] || a1];
      }
      if (!isScript && !isBlackletter && (effAp === 'closed' || effAp === 'open')) {
        if (baseCh === 'C' && Math.abs(a0 - 35) < 8 && Math.abs(a1 - 325) < 8) {
          a0 = effAp === 'closed' ? 14 : 48;
          a1 = effAp === 'closed' ? 346 : 312;
        } else if (baseCh === 'c' && Math.abs(a0 - 38) < 8 && Math.abs(a1 - 322) < 8) {
          a0 = effAp === 'closed' ? 27 : 52;
          a1 = effAp === 'closed' ? 333 : 308;
        } else if (baseCh === 'e' && Math.abs(a0 - 356) < 8 && Math.abs(a1 - 42) < 8) {
          a1 = effAp === 'closed' ? 16 : 52;
          if (effAp === 'closed') a1 += Math.max(0, inkWeight(st.weight, st) - 8) * 2.4;
        } else if ((baseCh === 'S' || baseCh === 's') && Math.abs(a0 - 335) < 8) {
          a0 = effAp === 'closed' ? 354 : 320;
        } else if ((baseCh === 'S' || baseCh === 's') && Math.abs(a1 - 515) < 8) {
          a1 = effAp === 'closed' ? 534 : 500;
        }
      }
      if ('ftrjJ'.includes(baseCh) && !isScript && !isBlackletter && rx >= 7 && (baseCh !== 'J' || st.serif)) {
        // Heavy hooks need a wider turn than the pen
        const more = Math.max(0, inkWeight(st.weight, st) - 9) * (baseCh === 'J' ? 0.7 : 0.4);
        rx += more; cx += 'jJ'.includes(baseCh) ? -more : more;
      }
      return ['arc', cx, cy, rx, ry, a0, a1];
    };

    const effChamfer = Math.max(
      st.cornerChamfer || 0,
      st.sciFiMode === 'cyber-chamfer' ? 0.82 : st.sciFiMode === 'galactic' ? 0.34 : 0
    );

    // ----- pen -----
    const cVal = Math.min(0.84, Math.max(0, st.contrast || 0));
    const theta = (st.stressAngle || 0) * RAD;
    const isCapital = !isSmallCap && baseCh.toLowerCase() !== baseCh;
    const own = (g.k || 1) * (isCapital ? st.capWeight || 1 : 1);
    const penFor = (weight, round = 1) => {
      let w = inkWeight(weight, st) * own;
      const from = isScript || isBlackletter ? Math.max(8, inkWeight(8, st)) : 8; // the design's own Regular is never held back
      if (w > from) {
        // Bold strokes grow less in narrow letters and in letters with many strokes, so the counters stay open
        const room = Math.max(0.25, Math.min(1, (20 * (ws / ownWidth) - 8) / 12));
        w = from + (w - from) * room * (isScript ? 0.45 : isBlackletter ? 0.4 : (DENSE[baseCh] || 1) * (st.serif && 'sS'.includes(baseCh) ? 0.82 : 1));
      }
      w = Math.max(1.2, w);
      const soft = (x) => (x > 9 ? 9 + (x - 9) * (cVal < 0.3 && !st.reverseContrast ? 0.52 : 0.3) : x); // bars get heavier more slowly than stems
      // In bold weights of high-contrast designs the thin strokes hardly grow
      const plain = Math.min(w, inkWeight(8, st) * own), keep = 1 - 0.8 * Math.min(1, Math.max(0, (cVal - 0.3) / 0.25));
      const thin = Math.max(Math.min(1.2, w), (plain + (w - plain) * keep) * (1 - cVal));
      const nib = st.reverseContrast
        ? makePen(Math.min(thin, soft(w) * 0.9), soft(w), theta)
        : makePen(w * round, Math.min(w, soft(thin)), theta);
      return { w, nib, stem: 2 * nib.half([1, 0]), bar: 2 * nib.half([0, 1]) };
    };
    const { w: wBase, nib: pen, stem: stemW, bar: horizW } = penFor(st.weight);
    const roundPen = st.roundWeight && st.roundWeight !== 1 && !isScript && !isBlackletter ? penFor(st.weight, st.roundWeight).nib : pen;
    const isLcdChar = isLcd && LCD_MAP[baseCh.toUpperCase()];

    // ----- vertical proportions -----
    // Lines move in as the pen gets heavier, so every weight has the same height, x-height and baseline.
    const inset = isScript || isLcdChar ? 0 : (horizW - penFor(8).bar) / 2;
    const xScale = isScript ? Math.max(0.6, Math.min(1.1, st.xHeightScale || 1.0)) : (st.xHeightScale || 1.0);
    const ascScale = st.ascenderScale || 1.0;
    const descScale = st.descenderScale || 1.0;
    const yBase = BASELINE - inset;
    const xTop = (isSmallCap ? BASELINE - 60 * smallCap : Math.max(25, Math.min(52, BASELINE - 33 * xScale))) + inset;
    const ascTop = Math.max(3, BASELINE - 60 * ascScale) + inset;
    const yTopCap = isSmallCap ? xTop : (isLower ? ascTop : 15 + inset);
    const yDesc = BASELINE + 20 * descScale - inset;
    // Old-style figures: 0, 1 and 2 are as tall as x, 3, 4, 5, 7 and 9 hang below the line
    const oldFig = st.figures === 'oldstyle' && !isScript && !isLcdChar && !st.allCaps && !st.smallCaps && baseCh.length === 1 ? ('012'.includes(baseCh) ? 1 : '34579'.includes(baseCh) ? 2 : 0) : 0;
    const figTop = Math.max(25, Math.min(52, BASELINE - 33 * xScale)) + inset;
    const figBase = oldFig === 2 ? figTop - inset + 58 - inset : yBase;
    const zone = isLower ? (yBase - xTop) / 33 : (yBase - yTopCap) / 60;
    const mapY = (y) => {
      if (oldFig) return figTop + ((y - 15) * (figBase - figTop)) / 60;
      if ((isScript || isLcdChar) && y > 75) return 75 + (y - 75) * descScale;
      if (isScript && isLower && xScale !== 1) { const top = 75 - 33 * xScale; return y >= 42 ? 75 - (75 - y) * xScale : 10 + ((y - 10) * (top - 10)) / 32; }
      if (isScript || isLcdChar) return y;
      // The zone between the lines runs on a little past them, so a curve that rises over a line stays smooth
      if (y >= 78) return yBase + 3 * zone + ((y - 78) * (yDesc - yBase - 3 * zone)) / 17;
      if (!isLower) return y <= 15 ? yTopCap - (15 - y) * zone : yBase - (75 - y) * zone;
      if (y <= 15) return ascTop - (15 - y);
      if (y < 39) return ascTop + ((y - 15) * (xTop - 3 * zone - ascTop)) / 24;
      return yBase - (75 - y) * zone;
    };
    // Curves rise a little past the flat letters, or they would look smaller
    const over = isScript || isBlackletter || isLcdChar || effChamfer > 0.5 || st.sciFiMode === 'pixel-8bit' ? 0 : Math.max(0, st.overshoot === undefined ? 1 : st.overshoot);
    const lift = (it) => {
      if (!over || !Array.isArray(it) || it[0] !== 'arc' || it[4] <= 5) return it;
      const [, cx, cy, rx, ry, a0, a1] = it, lo = Math.min(a0, a1) + 15, hi = Math.max(a0, a1) - 15;
      const passes = (a) => [-360, 0, 360].some((k) => a + k > lo && a + k < hi);
      let top = cy - ry, bot = cy + ry;
      if (passes(270) && Math.abs(top - 15) < 0.6) top -= isLower ? over : over / zone;
      else if (passes(270) && isLower && Math.abs(top - 42) < 0.6) top -= over / zone;
      if (passes(90) && Math.abs(bot - 75) < 0.6) bot += over / zone;
      return ['arc', cx, (top + bot) / 2, rx, (bot - top) / 2, a0, a1];
    };
    const outTop = yTopCap - horizW / 2, outBase = yBase + horizW / 2;

    // The stroke of 1 with its flag, on its own and in fractions
    const isFlag1 = (q) => '1¹¼½'.includes(baseCh) && q.length === 3 && Math.abs(q[1][0] - q[2][0]) < 1 && q[0][0] < q[1][0] - 2;

    const effCapShape = isHandwritten ? 'round' : st.cap;
    // Expand skeleton strokes. Dots and commas are drawn as shapes, so the pen never distorts them.
    // The legs of a heavy A stand apart at the top, and the stem and corner of a heavy 4 move apart
    const openTriangle = (pts) => {
      const flat = (p, q) => Math.abs(p[1] - q[1]) < 0.5;
      const thick = (p, q) => wBase * Math.hypot(q[0] - p[0], q[1] - p[1]) / Math.max(1, Math.abs(q[1] - p[1])); // measured along the bar
      if (baseCh !== '4' && pts.length === 3) {
        const [l, t, r] = pts, bar = g.s[1] && !Array.isArray(g.s[1][0][0]) ? mapY(g.s[1][0][1]) + (st.crossbarShift || 0) - horizW / 2 : 0;
        if (!bar || !flat(l, r)) return;
        const f = (bar - t[1]) / (l[1] - t[1]), s = thick(l, t), gap = (r[0] - l[0]) * f - s;
        const d = Math.min(s * 0.48, (Math.max(2.4, s * 0.32) - gap) / (2 * (1 - f)));
        if (d > 0) pts.splice(1, 1, [t[0] - d, t[1]], [t[0] + d, t[1]]);
      } else if (baseCh === '4' && pts.length === 5 && flat(pts[3], pts[4])) {
        const f = (pts[3][1] - horizW / 2 - pts[2][1]) / (pts[3][1] - pts[2][1]), s = thick(pts[2], pts[3]);
        const gap = pts[0][0] - stemW / 2 - (pts[2][0] + (pts[3][0] - pts[2][0]) * f) - s / 2;
        const d = Math.min(stemW * 0.35, (Math.max(2.4, stemW * 0.36) - gap) / (1 + f));
        if (d > 0) { pts[0][0] += d; pts[1][0] += d; pts[4][0] += d; pts[3][0] -= d; }
      }
    };
    const strokes = [];
    const dots = [];
    g.s.forEach((rawS, si) => {
      if (ov && ov.hiddenStrokes && ov.hiddenStrokes[si]) return;
      const only = rawS.length === 1 && Array.isArray(rawS[0]) ? rawS[0] : null;
      if (only && only[0] === 'comma') {
        const r = Math.max(2.2, wBase * 0.56);
        dots.push({ cx: only[1] * ws + monoShiftX, cy: only[2] > 70 ? outBase - r : mapY(only[2]), r, tail: only[3] ? -1 : 1 });
        return;
      }
      if (only && only[0] === 'arc' && only[4] <= 5 && Math.abs(only[6] - only[5]) >= 355) {
        const cx = only[1] * ws + monoShiftX;
        if (undotted) return;
        if ('ijĳ'.includes(baseCh) && only[2] < 32) {
          const low = xTop - horizW / 2 - Math.max(7.6, wBase * 0.36) - (isBlackletter ? wBase * 0.35 : 0); // lowest edge of the dot
          const r = Math.max(2.2, wBase * 0.53), room = Math.max(2.2, (low - Math.max(2, ascTop - horizW / 2 - 4)) / 2);
          const ry = Math.min(r, room), rx = st.tittleStyle === 'square' ? r : Math.min(r, Math.max(ry, r * 0.8));
          dots.push({ cx, cy: isScript ? only[2] : low - Math.min(rx, ry), r: st.tittleStyle === 'square' ? r : Math.min(rx, ry), ry: st.tittleStyle === 'square' ? ry : 0 });
          if (!isScript && st.tittleStyle === 'square') dots[dots.length - 1].cy = low - ry;
        } else {
          let r = (Math.max(2.2, wBase * 0.58) * only[3]) / 3;
          if (baseCh === '0') r = Math.min(r, Math.max(1.5, (19 * ws - wBase / 2) * 0.55)); // the dotted zero keeps space around its dot
          dots.push({ cx, cy: Math.abs(only[2] - 73) < 1.5 ? outBase - r : mapY(only[2]), r });
        }
        return;
      }
      const items = rawS.map(tweakArcItem).map(lift);
      const place = (e) => e.pts.map(([x, y]) => [x * ws + monoShiftX, mapY(y)]);
      if (st.stencil && items.length === 1 && Array.isArray(items[0]) && items[0][0] === 'arc' && Math.abs(items[0][6] - items[0][5]) >= 355) {
        const [, cx, cy, rx, ry] = items[0];
        for (const a of [102, -78]) strokes.push({ pts: place(expand([['arc', cx, cy, rx, ry, a, a + 156]], effChamfer)), closed: false, si, pen: roundPen });
        return;
      }
      const e = expand(items, effChamfer);
      const isHorizMid = !e.closed && e.pts.length === 2 && Math.abs(e.pts[0][1] - e.pts[1][1]) < 1 && e.pts[0][1] > 32 && e.pts[0][1] < 60;
      const pts = isScript ? smoothScript(place(e), e.closed) : place(e);
      if (isHorizMid && st.crossbarShift && /\p{L}/u.test(baseCh)) {
        for (const q of pts) q[1] += st.crossbarShift;
        // Keep the bar of A on its slanted legs
        if ('AΆ'.includes(baseCh) && strokes[0] && strokes[0].pts.length === 3) {
          const [l, t, r] = strokes[0].pts, f = (pts[0][1] - t[1]) / (l[1] - t[1]);
          pts[0][0] = t[0] + (l[0] - t[0]) * f; pts[1][0] = t[0] + (r[0] - t[0]) * f;
        }
      }
      // Bars of f, t and 4 always show past a heavy stem
      if (e.pts.length === 2 && 'ftŧ41đðĐħĦ£€₽#ђћ¼½¾¹'.includes(baseCh) && Math.abs(e.pts[0][1] - e.pts[1][1]) < 1) {
        const more = Math.max(0, wBase - 8) * ('14đðħĦ£₽ђћ¼½¾¹'.includes(baseCh) ? 0.42 : 0.3);
        pts[0][0] -= more; pts[1][0] += more;
      }
      // A bold narrow f or t keeps a bar on both sides of its stem
      if (e.pts.length === 2 && 'ft'.includes(baseCh) && !isScript && !isBlackletter && Math.abs(e.pts[0][1] - e.pts[1][1]) < 1) {
        const stemX = (baseCh === 'f' ? 21 : g.w < 38 ? 18 : 20) * ws + monoShiftX, reach = stemW * 0.75;
        pts[0][0] = Math.min(pts[0][0], stemX - reach); pts[1][0] = Math.max(pts[1][0], stemX + reach);
      }
      // The free ends of Z, 2 and 7 keep up with their corners, which grow with the pen
      if ('Zz27'.includes(baseCh) && !e.closed && !isScript && !isBlackletter && effCapShape !== 'round' && e.pts.length > 2) {
        const more = Math.max(0, wBase - 8 * Math.min(1, ws)) * 0.35;
        if (baseCh !== '2') pts[0][0] -= more;
        if (baseCh !== '7') pts[pts.length - 1][0] += more;
      }
      // ... and so does the bar of 4 past its stem, and the foot of t past its bend
      if ('4¼¾'.includes(baseCh) && e.pts.length === 5 && !e.closed) pts[4][0] = Math.max(pts[4][0] + Math.max(0, wBase - 8) * 0.5, pts[0][0] + stemW / 2 + Math.max(2.4, wBase * 0.2));
      // The counters of A and 4 are triangles, and close first in heavy weights: open them before that
      if ('AΆ4'.includes(baseCh) && !isScript && !isBlackletter && !isHandwritten && !st.serif && !e.closed) openTriangle(pts);
      if (baseCh === 't' && e.pts.length > 4 && !isScript && !isBlackletter) pts[pts.length - 1][0] += Math.max(0, wBase - 9) * 0.5;
      if (isFlag1(pts) && !isBlackletter) pts[0][0] -= Math.max(0, wBase - 9) * (baseCh === '1' ? 0.55 : 0.9);
      const curvy = items.some((it) => Array.isArray(it) && ((it[0] === 'arc' && it[3] >= 10 && it[4] >= 8) || it[0] === 'cub'));
      strokes.push({ pts, closed: e.closed, si, pen: curvy && !(isLower && g.s.length > 1 && 'abdghmnpqruµþμηŋŉђћħ'.includes(baseCh)) ? roundPen : pen });
    });

    // The stroke of ! and ? keeps clear of its dot
    if ('!?¡¿'.includes(baseCh) && dots.length) {
      const d0 = dots[0], away = d0.r + Math.max(4.2, wBase * 0.3);
      for (const s of strokes) for (const last of [false, true]) {
        const at = () => s.pts[last ? s.pts.length - 1 : 0];
        if (Math.abs(at()[0] - d0.cx) > 1.5 || Math.abs(at()[1] - d0.cy) >= away) continue;
        const y = d0.cy + (at()[1] < d0.cy ? -away : away);
        let cutAt = at();
        while (s.pts.length > 2 && Math.abs(at()[1] - d0.cy) < away) { cutAt = at(); if (last) s.pts.pop(); else s.pts.shift(); }
        const q = at(), t = s.pts.length > 1 && cutAt !== q ? (y - q[1]) / (cutAt[1] - q[1]) : 0;
        const to = cutAt === q ? [q[0], y] : [q[0] + (cutAt[0] - q[0]) * t, y];
        if (cutAt === q || Math.abs(q[1] - d0.cy) < away) s.pts[last ? s.pts.length - 1 : 0] = to;
        else if (last) s.pts.push(to); else s.pts.unshift(to);
      }
    }
    // A bold dollar or cent sign keeps only the two ends of its bar, so the letter stays readable
    if ((baseCh === '$' || baseCh === '¢') && wBase > 9.5) {
      const bar = strokes.findIndex((s) => s.pts.length === 2), [a, b] = strokes[bar].pts, si = strokes[bar].si;
      strokes.splice(bar, 1, { pts: [a, [a[0], baseCh === '$' ? yTopCap : mapY(42)]], closed: false, si }, { pts: [[b[0], yBase], b], closed: false, si });
    }

    // Stencil junction pullback on secondary strokes
    if (st.stencil && strokes.length > 1) {
      const gap = 3.4 + Math.min(2, wBase * 0.1) + stemW / 2;
      for (let i = 1; i < strokes.length; i++) {
        const s = strokes[i];
        if (s.closed || s.pts.length < 2) continue;
        for (const [endIdx, adjIdx] of [[0, 1], [s.pts.length - 1, s.pts.length - 2]]) {
          const p = s.pts[endIdx], q = s.pts[adjIdx];
          const hit = strokes.slice(0, i).some((o) => o.pts.some((a, k) => (k || o.closed) && segDist(p, o.pts[(k || o.pts.length) - 1], a) < 1.5));
          if (!hit) continue;
          const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy);
          const run = s.pts.reduce((sum, a, k) => sum + (k ? Math.hypot(a[0] - s.pts[k - 1][0], a[1] - s.pts[k - 1][1]) : 0), 0);
          if (l > gap * 1.3 && run > gap + stemW * 1.3) s.pts[endIdx] = [p[0] + (dx / l) * gap, p[1] + (dy / l) * gap];
        }
      }
    }

    // ----- line thickness -----
    // Roman letters built from diagonals: strokes drawn downwards are thick, strokes drawn upwards are thin
    const ductus = !isLcdChar && cVal >= 0.22 && !st.reverseContrast && !isScript && !isHandwritten && !isBlackletter && ('AMNVWXYKvwxykИЙиУЖжкΛΔλνχ'.includes(baseCh) || (st.serif && 'UZz7'.includes(baseCh))) && baseCh;
    const thinW = Math.max(Math.min(1.5, wBase), wBase * (1 - cVal * 0.80));
    const half = ductus
      ? (n, d) => {
        if (Math.abs(d[1]) < 0.2) return horizW / 2;
        const thick = 'Zz7'.includes(baseCh) || (Math.abs(d[0]) < 0.06 ? d[1] > 0 : d[0] * d[1] > 0);
        const w = thick ? wBase : thinW, flatness = Math.max(0, Math.min(1, (0.72 - Math.abs(d[1])) / 0.52)); // tails turn level gradually
        return (w + (horizW - w) * flatness) / 2;
      }
      : pen.half;

    // ----- serif & terminal sites -----
    // Punctuation, symbols and small figures never take serifs
    const takesSerifs = /[\p{L}\p{N}]/u.test(baseCh || 'A') && !(g.k < 0.7);
    const rawAnchors = (isScript || isHandwritten || !takesSerifs || isLcdChar) ? [] : detectAnchors(strokes, baseCh, xTop, yTopCap, yBase, yDesc, isLower, ws, monoShiftX);
    const flared = !st.serif && !st.stencil && st.stemFlare > 0.05;
    for (const a of rawAnchors) {
      a.defaultOn = a.kind === 'ball' ? Boolean(st.terminalBalls && st.terminalBalls !== 'none') : Boolean(st.serif);
      a.ovVal = ov && ov.serifs && typeof ov.serifs[a.id] === 'boolean' ? ov.serifs[a.id] : undefined;
      a.active = a.ovVal !== undefined ? a.ovVal : a.defaultOn;
      if (a.guideDir && a.label !== 'Throat serif') a.y = (a.guide === undefined ? a.y : a.guide) + (a.guideDir * horizW) / 2;
      const s = strokes[a.si];
      if (!s || a.endIdx === undefined) continue;
      const m = s.pts.length;
      if (a.endIdx > 0 && a.endIdx < m - 1) {
        // Corner of M, N or И: the serif belongs to the upright beside it
        const v = s.pts[a.endIdx], up = [s.pts[a.endIdx - 1], s.pts[a.endIdx + 1]].sort((g1, g2) => Math.abs(g1[0] - v[0]) - Math.abs(g2[0] - v[0]))[0];
        const down = s.pts[a.endIdx + 1] === up, l = Math.hypot(up[0] - v[0], up[1] - v[1]) || 1;
        const d = [((up[0] - v[0]) / l) * (down ? 1 : -1), ((up[1] - v[1]) / l) * (down ? 1 : -1)];
        a.localW = 2 * half([-d[1], d[0]], d);
        continue;
      }
      const last = a.endIdx > 0;
      const p = s.pts[a.endIdx], q = s.pts[last ? m - 2 : 1];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
      const fwd = last ? [-d[0], -d[1]] : d;
      a.halfW = (ductus ? half : (s.pen || pen).half)([-fwd[1], fwd[0]], fwd);
      if (a.guideDir && (a.endIdx === 0 || a.endIdx === m - 1)) {
        a.slope = d[0] / d[1];
        a.x = p[0] + (a.y - p[1]) * a.slope;
        a.localW = (2 * a.halfW) / Math.abs(d[1]);
      }
      // Bars such as the one of T carry their stem in the middle
      const mid = s.pts.length === 2 && strokes.some((o) => o !== s && [o.pts[0], o.pts[o.pts.length - 1]].some((e) => segDist(e, p, q) < 1.3 && Math.hypot(e[0] - p[0], e[1] - p[1]) > 6 && Math.hypot(e[0] - q[0], e[1] - q[1]) > 6 && Math.abs(e[0] - (p[0] + q[0]) / 2) < 6));
      a.arm = Math.max(4, (mid ? len / 2 : len) - stemW / 2);
      // Where the middle of a bent stroke runs near this end: x at a height, or y at a width
      if (m > 2) a.follow = (axis, v) => {
        for (let i = 1; i < m && i < 40; i++) {
          const e = s.pts[last ? m - i : i - 1], f = s.pts[last ? m - 1 - i : i], span = f[axis] - e[axis];
          if ((v - e[axis]) * (v - f[axis]) <= 0 && Math.abs(span) > 1e-6) return e[1 - axis] + ((f[1 - axis] - e[1 - axis]) * (v - e[axis])) / span;
        }
        return null;
      };
      a.rise = Math.abs((a.dirY < 0 ? yBase : isLower ? xTop : yTopCap) - p[1]);
      a.room = Math.max(2, (yBase - (isLower ? xTop : yTopCap)) / 2 - horizW);
      if (a.kind === 'ball') {
        // The side the curve bends towards
        const far = s.pts[last ? Math.max(0, m - 6) : Math.min(m - 1, 5)];
        const c = d[0] * (far[1] - p[1]) - d[1] * (far[0] - p[0]);
        a.bend = c > 0 ? [-d[1], d[0]] : [d[1], -d[0]];
      }
    }

    // Neighbouring serifs keep a readable gap; when there is no room, the stems keep plain feet on that side
    const flat = rawAnchors.filter((a) => a.active && a.guideDir && a.localW && a.guide !== undefined);
    for (const a of flat) for (const b of flat) {
      if (a === b || a.guide !== b.guide || a.guideDir !== b.guideDir || b.x <= a.x) continue;
      const gap = b.x - b.localW / 2 - (a.x + a.localW / 2);
      const room = gap < 5.5 ? 0 : (gap - 3) / 2;
      a.roomR = Math.min(a.roomR === undefined ? 99 : a.roomR, room);
      b.roomL = Math.min(b.roomL === undefined ? 99 : b.roomL, room);
    }
    // ... and stop short of any other stroke beside them
    for (const a of flat) {
      for (const deep of [1, 2]) for (const s of strokes) for (let i = s.closed ? 0 : 1; i < s.pts.length; i++) {
        const y = a.y - a.guideDir * serifThickness(st, stemW, horizW) * deep;
        const p = s.pts[(i || s.pts.length) - 1], q = s.pts[i], dy = q[1] - p[1];
        if ((p[1] - y) * (q[1] - y) > 0 || Math.abs(dy) < 0.5) continue;
        const l = Math.hypot(q[0] - p[0], dy), d = [(q[0] - p[0]) / l, dy / l];
        const x = p[0] + ((y - p[1]) / dy) * (q[0] - p[0]), own = a.x + (y - a.y) * (a.slope || 0);
        if (Math.abs(x - own) < 1.5) continue;
        const gap = Math.abs(x - own) - a.localW / 2 - half([-d[1], d[0]], d) / Math.abs(d[1]), room = gap < 3.6 ? 0 : gap - 2;
        const k = x > own ? 'roomR' : 'roomL';
        a[k] = Math.min(a[k] === undefined ? 99 : a[k], room);
      }
    }

    // ----- strokes -----
    const polys = [];
    const effCap = (isScript || isHandwritten) ? 'round' : st.stencil ? 'butt' : st.cap;
    const effJoin = (isScript || isHandwritten) ? 'round' : st.join;
    const bandLines = isLower ? [[ascTop, -1], [xTop, -1], [yBase, 1], [yDesc, 1]] : [[yTopCap, -1], [yBase, 1]];
    // Pointed letters end in a sharp corner a little past the line
    const pointed = st.apex === 'pointed' && !st.serif && !ductus && effCap === 'butt' && 'AMNVWvw'.includes(baseCh);
    if (pointed) for (const s of strokes) {
      const was = s.pts.map((q) => q.slice());
      for (let k = 1; k < was.length - 1; k++) {
        const [a, v, b] = [was[k - 1], was[k], was[k + 1]], la = Math.hypot(a[0] - v[0], a[1] - v[1]), lb = Math.hypot(b[0] - v[0], b[1] - v[1]);
        const cosA = ((a[0] - v[0]) * (b[0] - v[0]) + (a[1] - v[1]) * (b[1] - v[1])) / (la * lb), tip = wBase / 2 / Math.sqrt(Math.max(0.01, (1 - cosA) / 2));
        const dir = Math.sign((a[1] + b[1]) / 2 - v[1]);
        if (Math.abs(v[1] - (dir > 0 ? (isLower ? xTop : yTopCap) : yBase)) < 1) s.pts[k][1] += dir * Math.min(Math.abs((a[1] + b[1]) / 2 - v[1]) * 0.35, Math.max(0, tip - horizW / 2 - 2.6));
      }
    }
    const guide = (v) => {
      if (isScript || isBlackletter || pointed) return null;
      const g0 = bandLines.find(([y]) => Math.abs(v[1] - y) < 0.6);
      if (g0) return { y: g0[0] + (g0[1] * horizW) / 2, dir: -g0[1] };
      // Other corners may not reach past the top or the baseline
      if (v[1] < bandLines[0][0] || v[1] > yBase) return null;
      const top = isLower && v[1] > xTop ? xTop : yTopCap;
      return v[1] - top < yBase - v[1] ? { y: top - horizW / 2, dir: 1, soft: true } : { y: outBase, dir: -1, soft: true };
    };
    const endOf = (s, last) => {
      const m = s.pts.length;
      const idx = last ? m - 1 : 0, p = s.pts[idx], q = s.pts[last ? m - 2 : 1];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
      const a = rawAnchors.find((r) => strokes[r.si] === s && r.endIdx === idx);
      const site = a && (a.active || (flared && a.guideDir)) ? a : null;
      if (site && site.kind === 'ball') return { p, u: [-d[1], d[0]] };
      if (site && site.kind === 'head-left' && !['hairline', 'slab', 'rounded-slab', 'diamond'].includes(st.serifStyle)) {
        const f = headFlag(site, st, stemW, serifMonoScale);
        return { p: [site.x + f.hw, site.y], u: [f.hw * 2 + f.ext, -f.drop] };
      }
      if (site && site.guideDir) {
        let back = 0; // stems stop inside a hollow or pointed serif
        if (site.active && st.serifStyle === 'wedge') back = serifCup(site, st, serifThickness(st, stemW, horizW)) * 1.02;
        else if (site.active && st.serifStyle === 'diamond') back = lozenge((site.localW || stemW) / 2, Math.max(2, st.serifLen * (site.kind === 'foot-compact' ? 0.68 : site.compactScale || 1) * serifMonoScale)).dh;
        return { p: [site.x, site.y - site.guideDir * back], u: [1, 0] };
      }
      if (site && site.kind === 'arc-beak') return { p, u: [0, 1] };
      // The flag of 1 is cut upright, so its lower corner never grazes the stem
      if (!last && isFlag1(s.pts) && effCap !== 'round') return { p, u: [0, 1] };
      if (site) return { p, u: [-d[1], d[0]] };
      // The head of t slopes in text faces
      if (baseCh === 't' && !last && m > 3 && effCap === 'butt' && (st.serif || st.terminals === 'upright')) return { p: [p[0] + stemW / 2, p[1] - horizW / 2 + (st.serif ? 2 : 0)], u: [1, -0.7] };
      if ('/\\⁄'.includes(baseCh) && effCap !== 'round') return { p, u: [1, 0] }; // slashes stand level at both ends
      const tee = isScript ? null : findTee(strokes, s, last, p, d);
      if (tee) return tee;
      if (!isScript && !isBlackletter && effCap === 'butt' && m > 6 && len < 5 && /[a-zA-Z0-9]/.test(baseCh) && !'Qg'.includes(baseCh)) {
        // Ends of open curves, as in C, S, a and 3
        const hook = 'fjrty'.includes(baseCh);
        if (st.terminals === 'level' && !hook && Math.abs(d[1]) > 0.5) {
          // In e the room under the bar is small, so a heavy tail is cut less slanted
          const most = 'eеєə'.includes(baseCh) ? 4.4 / Math.max(2, wBase / 2) : 9, k = Math.max(-most, Math.min(most, -d[0] / d[1]));
          return { p, u: [-d[1] + d[0] * k, d[0] + d[1] * k] };
        }
        if ((st.terminals === 'upright' || (hook && st.terminals === 'level')) && Math.abs(d[0]) > 0.5) {
          // Upright, but never so slanted across a heavy stroke that its corner reaches the next curve
          const most = 3.5 / Math.max(2, wBase / 2), k = Math.max(-most, Math.min(most, d[1] / d[0]));
          return { p, u: [-d[1] + d[0] * k, d[0] + d[1] * k] };
        }
      }
      if (!ductus && !isScript && effCap !== 'round') {
        // An end that runs on along the side of a bowl is cut where the pen touches that side
        const along = strokes.some((o) => o !== s && o.pts.length > 4 && o.pts.some((b, i) => {
          if (!o.closed && i === o.pts.length - 1) return false;
          const c = o.pts[(i + 1) % o.pts.length], l = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;
          return segDist(p, b, c) < 0.8 && Math.abs((c[0] - b[0]) * d[1] - (c[1] - b[1]) * d[0]) / l < 0.12;
        }));
        if (along) {
          // ... unless a slanted nib touches it so far along that the cut would open a slit
          const u = pen.touch([-d[1], d[0]]), slant = Math.abs(d[0] * u[1] - d[1] * u[0]) / (Math.hypot(u[0], u[1]) || 1);
          return { p, u: '3Зз³¾ЭэЄє'.includes(baseCh) && slant < 0.85 ? [-d[1], d[0]] : u };
        }
      }
      if (effCap === 'round') return { round: true };
      if (isBlackletter) {
        // A broad nib leaves its own angle on the end of a stroke
        const u = Math.abs(d[1]) < 0.3 ? [Math.cos(58 * RAD), Math.sin(58 * RAD)] : pen.axis;
        return Math.abs(d[0] * u[1] - d[1] * u[0]) > 0.6 ? { p, u } : null;
      }
      if (baseCh !== 'Q' && Math.abs(d[1]) >= Math.abs(d[0]) * 0.52 && (len > 5 || Math.abs(d[0]) < 0.12)) {
        const line = bandLines.find(([y, dir]) => Math.abs(p[1] - y) < 2.2 && d[1] * dir < 0);
        if (line) {
          const y = line[0] + (line[1] * horizW) / 2, end = { p: [p[0], y], u: [1, 0] };
          if (Math.abs(d[1]) < 0.78) {
            // A shallow arm cut level would end in a needle: take the very tip off
            const h = half([-d[1], d[0]], last ? [-d[0], -d[1]] : d), side = Math.sign(d[0]);
            const cx = p[0] + (y - p[1]) * (d[0] / d[1]);
            end.trim = [[cx - side * (h / Math.abs(d[1]) - 0.32 * h), y], [side, 0]];
          }
          return end;
        }
      }
      return null;
    };

    // Scale serifs for narrow and small-cap widths
    const serifMonoScale = (st.monospace
      ? Math.min(0.88, ws * 0.85)
      : Math.min(1.12, Math.max(0.58, 0.24 + 0.76 * st.widthScale))) * (isSmallCap ? 0.72 : 1);

    if (isLcdChar) {
      const lcdHalf = Math.max(1.2, Math.min(4.4, wBase * 0.32));
      for (const s of strokes) {
        if (s.pts.length >= 2) polys.push(lcdSegmentPoly(s.pts[0], s.pts[s.pts.length - 1], Math.abs(s.pts[0][0] - s.pts[s.pts.length - 1][0]) > 5 && Math.abs(s.pts[0][1] - s.pts[s.pts.length - 1][1]) > 5 ? lcdHalf * 0.75 : lcdHalf));
      }
    } else {
      for (const s of strokes) {
        const ends = s.closed || s.pts.length < 2 ? null : [endOf(s, false), endOf(s, true)];
        // Roman C, c, e and t run out in a finer line
        const fine = st.serif && cVal >= 0.3 && !st.reverseContrast && !s.closed && s.pts.length > 8 && 'CcetJjЄє'.includes(baseCh) && effCap !== 'round';
        const last = s.pts[s.pts.length - 1], tapersAtStart = fine && last[1] < s.pts[0][1];
        const taper = fine ? (t) => { const k = Math.max(0, 1 - (tapersAtStart ? t : 1 - t) / 0.3); return 1 - 0.55 * cVal * k; } : null;
        polys.push(...penStroke(s.pts, s.closed, { half: ductus ? half : (s.pen || pen).half, pen: ductus || fine ? null : s.pen || pen, touch: fine && !ductus ? (s.pen || pen).touch : null, taper, cap: effCap, join: effJoin, ends, guide, miter: baseCh === '5' ? 1.5 : pointed ? 9 : 0 }));
      }
    }

    // Where a heavy bowl or arch leaves its stem just below the top (or above the baseline), the shallow dip
    // beside the stem reads as a nick: fill it, so the edge runs on flat.
    if (!isLcdChar && !isScript && !isBlackletter && !st.stencil && !(st.serif && st.serifStyle === 'diamond') && isLower && effCap !== 'round' && 'abdghmnpqruþµμηŋђћħŉ'.includes(baseCh)) polys.push(...nickFills(strokes, pen, [[xTop, -1], [yBase, 1]], horizW, wBase));

    // Dots of i and j, full stops and commas: round, square or diamond
    const dotShape = isBlackletter ? 'diamond' : (st.tittleStyle || 'round');
    for (const d of dots) polys.push(...dotPolys(d, dotShape));

    // Serifs, beaks, ball terminals and flared stems
    const uiAnchors = [];
    for (const a of rawAnchors) {
      if (a.active) {
        polys.push(...buildSerifPolys(a, st, stemW, horizW, serifMonoScale));
      } else if (flared && a.ovVal === undefined && a.guideDir) {
        polys.push(flarePoly(a, st.stemFlare, stemW));
      }
      uiAnchors.push({ id: a.id, kind: a.kind, label: a.label, x: a.x, y: a.y, active: a.active, defaultOn: a.defaultOn, overridden: a.ovVal !== undefined });
    }

    // Attach diacritic marks
    let sideMark = 0;
    if (accentSpec) {
      const tall = isLower && 'bdfhklt'.includes(baseCh);
      const topGuide = isLower && !tall ? xTop : yTopCap;
      const dw = Math.min(wBase * 0.72, 3.4 + wBase * 0.32);
      const lift = Math.max(0, dw / 2 - 2.9);
      const dCx = st.monospace ? 30 * st.widthScale : (effGw * ws) / 2;
      if (accentSpec[1] === 'caron-side') {
        // d, l, t and L carry their caron as an apostrophe beside the stem
        const r = Math.max(2, dw * 0.52), x = baseCh === 'L' ? effGw * ws * 0.66 + wBase * 0.3 : effGw * ws + (baseCh === 't' ? -2 : 1) + r;
        polys.push(...dotPolys({ cx: x, cy: (baseCh === 't' ? Math.min(outTop + 5, ascTop + 3) : outTop) + r, r, tail: 1 }, dotShape));
        if (baseCh !== 'L') sideMark = r * 2 + 2;
      }
      const thinner = accentSpec[1] === 'tilde' ? 0.78 : 1;
      const even = accentSpec[1] === 'cedilla' || accentSpec[1] === 'breve';
      const markPen = even ? makePen(dw * 0.78, dw * 0.78, 0) : makePen(dw, Math.max(Math.min(1.2, dw), Math.min(dw, dw * (1 - cVal * 0.55) * thinner)), theta);
      const apart = Math.max(0, Math.max(2, wBase * 0.4 + 0.6) + 1.6 - 7); // heavy dots move apart
      for (const ds of diacriticStrokes(accentSpec[1], dCx, topGuide - horizW / 2 - lift, outBase + lift * 0.5)) {
        if (ds.length === 1 && ds[0][0] === 'comma') { polys.push(...dotPolys({ cx: ds[0][1], cy: ds[0][2], r: Math.max(2, dw * 0.52), tail: 1 }, dotShape)); continue; }
        if (ds.length === 1 && ds[0][0] === 'arc' && ds[0][4] < 4) { polys.push(...dotPolys({ cx: ds[0][1] + apart * Math.sign(Math.round(ds[0][1] - dCx)), cy: ds[0][2], r: Math.max(2, wBase * 0.4 + 0.6) }, dotShape)); continue; }
        const de = expand(ds);
        polys.push(...penStroke(de.pts, de.closed, { half: markPen.half, pen: markPen, cap: effCap === 'round' ? 'round' : 'butt', join: effJoin === 'round' ? 'round' : 'miter' }));
      }
    }

    // Galactic horizontal terminal ligature spurs (spurBar > 0 or sciFiMode === 'galactic'):
    // Extend ONLY genuine horizontal arms/caps flush along cap/baseline (never slap boxes onto diagonal feet or vertical backs!)
    const effSpur = Math.max(st.spurBar || 0, st.sciFiMode === 'galactic' ? 7.5 : 0);
    if (effSpur > 0.2 && !isScript && !isHandwritten) {
      const barH = Math.max(2.2, horizW);
      const topOuter = outTop, botOuter = outBase;
      const gwScaled = effGw * ws + monoShiftX;
      const wing = Math.min(5.2, effSpur * 0.48) * Math.min(1.1, Math.max(0.55, ws));
      const addBar = (x1, y1, x2, y2) => {
        if (x2 > x1 + 0.5 && y2 > y1 + 0.5) {
          polys.push(orient([[x1, y1], [x2, y1], [x2, y2], [x1, y2]], true));
        }
      };
      if ('SCGEFTZ'.includes(baseCh)) addBar(gwScaled * 0.62, topOuter, gwScaled - 3 * ws + wing, topOuter + barH);
      if (baseCh === 'T' || baseCh === 'Z' || baseCh === '7') addBar(3 * ws - wing * 0.75, topOuter, gwScaled * 0.38, topOuter + barH);
      if (baseCh === 'S') addBar(3 * ws - wing * 0.75, botOuter - barH, gwScaled * 0.42, botOuter);
      if (baseCh === 'E' || baseCh === 'L' || baseCh === 'Z' || baseCh === '2') addBar(gwScaled * 0.58, botOuter - barH, gwScaled - 3 * ws + wing, botOuter);
    }

    // Vertical wedge / perspective taper (opening crawl, top flare)
    if (st.taper && Math.abs(st.taper) > 0.01) {
      const gCenter = st.monospace ? 30 * st.widthScale : (effGw * ws) / 2;
      for (let pi = 0; pi < polys.length; pi++) {
        // Long edges are split first, so all pieces bend the same way
        const fine = polys[pi].flatMap((p, k) => {
          const q = polys[pi][(k + 1) % polys[pi].length], n = Math.max(1, Math.ceil(Math.abs(q[1] - p[1]) / 3));
          return Array.from({ length: n }, (_, j) => [p[0] + ((q[0] - p[0]) * j) / n, p[1] + ((q[1] - p[1]) * j) / n]);
        });
        polys[pi] = orient(fine.map(([x, y]) => {
          const factor = Math.max(0.45, 1 + st.taper * ((45 - y) / 36));
          return [gCenter + (x - gCenter) * factor, y];
        }), area(polys[pi]) >= 0);
      }
    }

    // Apply generative glyph effects: pixels, outline, inline, horizon cut
    const plain = !isLcd && st.sciFiMode !== 'pixel-8bit' && !st.pixelMode;
    let finalGlyphPolys = plain ? evenSteps(polys, Math.min(1.5, 0.3 + wBase * 0.12)) : polys;
    if (st.sciFiMode === 'pixel-8bit' || st.pixelMode) {
      finalGlyphPolys = pixelizePolys(finalGlyphPolys, (stemW / Math.max(1, Math.round(stemW / 4.2))) * 0.999, outBase);
    } else if (st.glyphEffect === 'outline') {
      finalGlyphPolys = unionEffectPolys(finalGlyphPolys, 'outline', Math.max(1.5, Math.min(2.2, wBase * 0.20)));
    } else if (st.glyphEffect === 'inline') {
      finalGlyphPolys = unionEffectPolys(finalGlyphPolys, 'inline', Math.max(2.1, wBase * 0.26));
    } else if (st.glyphEffect === 'horizon-cut') {
      const cutMid = isLower ? xTop + (yBase - xTop) * 0.2 : 30; // clear of the middle bars of A, B, E and H
      const bar = yTopCap + horizW / 2, first = Math.abs(cutMid - 2.6 - bar) < 2 ? bar - 0.3 : cutMid - 2.6; // never leaves a jog under a top bar
      finalGlyphPolys = sliceHorizonCut(finalGlyphPolys, [[first, cutMid + 1.4], [cutMid + 4.2, cutMid + 6.0]]);
      finalGlyphPolys = dropThin(finalGlyphPolys, 1.4); // no hairlines where a cut grazes a bar
    }

    // Organic baseline rhythm for 'handwritten' (Caveat) & 'casual' bouncy scripts (Dancing Script)
    let bounceY = 0;
    if (isHandwritten && baseCh) {
      const hc = baseCh.charCodeAt(0);
      bounceY = (((hc * 17) % 5) - 2) * 0.75;
    } else if (st.scriptMode === 'casual' && st.xHeightScale > 1.16 && baseCh) {
      const hc = baseCh.charCodeAt(0);
      bounceY = (((hc * 13) % 5) - 2) * 0.85;
    }

    // Prevent adjacent serif collisions by accounting for any serif overhang in proportional advance!
    let minPolyX = 1e9, maxPolyX = -1e9;
    if (!isScript && !st.monospace && (st.serif || st.stemFlare > 0.05) && effSpur <= 0.2) {
      for (const p of finalGlyphPolys) for (const [px] of p) { if (px < minPolyX) minPolyX = px; if (px > maxPolyX) maxPolyX = px; }
    }
    const markPad = (accentSpec && accentSpec[2] && !st.monospace) ? accentSpec[2] * ws : 0;
    const leftPad = (minPolyX < 2.5 ? (2.5 - minPolyX) : 0) + markPad;
    const rightOver = maxPolyX > effGw * ws - 2.5 ? (maxPolyX - (effGw * ws - 2.5)) : 0;

    // Advance width & italic / slant transform
    const extra = isScript || st.monospace ? 0 : Math.max(0, wBase - 8) * BOLD_LOOSER * boldRoom;
    let out = move(finalGlyphPolys, extra / 2 + leftPad + ownLeft, bounceY);
    const totalSlant = (st.slant || 0) + (st.italic ? (st.italicAngle || 12) : 0);
    if (totalSlant) {
      const tanS = Math.tan(totalSlant * RAD);
      out = xf(out, (x, y) => [x + (BASELINE - y) * tanS, y]);
      for (const ua of uiAnchors) {
        ua.x = ua.x + extra / 2 + leftPad + ownLeft + (BASELINE - ua.y) * tanS;
      }
    } else if (extra || leftPad || ownLeft) {
      for (const ua of uiAnchors) ua.x += extra / 2 + leftPad + ownLeft;
    }

    // Letters with galactic spurs stay close, so neighbouring spurs meet
    const spurKern = effSpur > 2 ? -Math.min(1.6, effSpur * 0.16) : 0;
    const adv = st.monospace
      ? 60 * st.widthScale + st.spacing
      : effGw * ws + extra + ownLeft + ownRight + leftPad + rightOver + sideMark + spurKern + (isScript ? st.spacing * 0.35 : st.spacing);

    return { polys: out, adv: Math.max(12, adv), anchors: uiAnchors, strokeCount: g.s.length };
  }

  // ---------- kerning ----------
  const KERN_BAND = 4; // height of one measuring band
  const KERN_BANDS = 30; // bands cover y = -10 .. 110
  const KERN_PUNCT = '.,-\u2013\u2014\u2019\u2018\u201D\u201C\u2026\'"';

  // Free space on both sides of a drawn glyph, band by band, measured with any slant taken out.
  function sideProfile(r, st) {
    const L = new Array(KERN_BANDS).fill(Infinity), R = new Array(KERN_BANDS).fill(Infinity);
    const slant = (st.slant || 0) + (st.italic ? (st.italicAngle || 12) : 0);
    const tan = slant ? Math.tan(slant * RAD) : 0;
    const band = (y) => Math.max(0, Math.min(KERN_BANDS - 1, Math.floor((y + 10) / KERN_BAND)));
    for (const p of r.polys) {
      for (let i = 0; i < p.length; i++) {
        const a = p[i], b = p[(i + 1) % p.length];
        const ax = a[0] - (BASELINE - a[1]) * tan, bx = b[0] - (BASELINE - b[1]) * tan;
        const lo = band(Math.min(a[1], b[1])), hi = band(Math.max(a[1], b[1]));
        for (let k = lo; k <= hi; k++) {
          for (const edge of [k * KERN_BAND - 10, (k + 1) * KERN_BAND - 10]) {
            const t = Math.abs(b[1] - a[1]) < 1e-6 ? 0 : Math.max(0, Math.min(1, (edge - a[1]) / (b[1] - a[1])));
            const x = ax + (bx - ax) * t;
            if (x < L[k]) L[k] = x;
            if (r.adv - x < R[k]) R[k] = r.adv - x;
          }
          if (lo === hi) { L[k] = Math.min(L[k], ax, bx); R[k] = Math.min(R[k], r.adv - ax, r.adv - bx); }
        }
      }
    }
    // Look one band up and down as well, so near misses count
    const near = L.map((v, k) => Math.min(v, k ? L[k - 1] : v, k < KERN_BANDS - 1 ? L[k + 1] : v));
    return { near, R, adv: r.adv };
  }

  // Smallest gap between two neighbours
  function profileGap(a, b) {
    let min = Infinity;
    for (let k = 0; k < KERN_BANDS; k++) {
      const g = a.R[k] + b.near[k];
      if (g < min) min = g;
    }
    return min;
  }

  const canKern = (st) => st.kerning !== false && !st.monospace && st.scriptMode === 'none' &&
    st.sciFiMode === 'none' && !(st.spurBar > 0) && !st.pixelMode;

  // Returns kern(left, right) in em/100 for characters whose drawn glyphs come from getGlyph(ch).
  function makeKerner(st, getGlyph) {
    if (!canKern(st)) return () => 0;
    const cache = {};
    const prof = (ch) => {
      if (ch in cache) return cache[ch];
      const r = getGlyph(ch);
      const p = r && r.polys.length ? sideProfile(r, st) : null;
      if (p) { p.kind = kind(ch); p.script = glyphScript(ch).replace('-ext', ''); }
      return (cache[ch] = p);
    };
    const kind = (ch) => {
      if (KERN_PUNCT.includes(ch)) return 'p';
      if (ch.toLowerCase() === ch.toUpperCase()) return '';
      return ch === ch.toLowerCase() ? 'l' : 'u';
    };
    const caps = prof('H'), low = prof('n');
    if (!caps || !low) return () => 0;
    const ref = { u: profileGap(caps, caps), l: profileGap(low, low) };
    return (a, b) => {
      const pa = prof(a), pb = prof(b);
      if (!pa || !pb) return 0;
      const ka = pa.kind, kb = pb.kind;
      if (!ka || !kb || (ka === 'p' && kb === 'p') || (ka === 'l' && kb === 'u')) return 0;
      if (ka !== 'p' && kb !== 'p' && pa.script !== pb.script) return 0;
      const gap = profileGap(pa, pb);
      const want = ((ref[ka] || ref[kb]) + (ref[kb] || ref[ka])) / 2;
      const floor = -0.24 * Math.min(pa.adv, pb.adv);
      if (gap === Infinity) return Math.max(floor, -8);
      let v = 0;
      if (gap > want + 1) v = Math.max(floor, (want - gap) * 0.8);
      else if (gap < 1) v = Math.min(8, 2 - gap);
      return Math.abs(v) < 1 ? 0 : v;
    };
  }

  // Lay out a string. Returns polys in a coordinate space where y=0..100 is line one.
  function textPolys(str, style, glyphs, opts) {
    const st = withDefaults(style);
    const lineH = (opts && opts.lineHeight) || Math.round(100 * (st.lineHeight || 1.16));
    const lines = String(str).split('\n');
    const polys = [];
    let maxW = 0;
    const G = getGlobal();
    const drawn = {};
    const missing = new Set();
    const kern = makeKerner(st, (ch) => drawn[ch] || (glyphs && glyphs[ch] ? glyphPolys(glyphs[ch], st, ch) : null));
    lines.forEach((line, li) => {
      let x = 0;
      let prev = '';
      const lineY = li * lineH;
      for (const ch of line) {
        let g = glyphs && glyphs[ch];
        if (!g && G.IRIS_DIACRITIC_MAP && G.IRIS_DIACRITIC_MAP[ch] && glyphs && glyphs[G.IRIS_DIACRITIC_MAP[ch][0]]) {
          const base = glyphs[G.IRIS_DIACRITIC_MAP[ch][0]];
          g = { w: base.w, s: base.s, diacritic: G.IRIS_DIACRITIC_MAP[ch] };
        }
        if (!g) {
          if (ch.trim()) missing.add(ch);
          x += (st.monospace ? 60 : 32) * st.widthScale + st.spacing;
          prev = '';
          continue;
        }
        const r = drawn[ch] || (drawn[ch] = glyphPolys(g, st, ch));
        if (prev) x += kern(prev, ch);
        prev = ch;
        polys.push(...move(r.polys, x, lineY));
        x += r.adv;
      }
      // Overline / Underline / Frame banner bars (Stranger Things on block top/bottom!)
      if (x > 4 && st.topBar && st.topBar !== 'none') {
        const bh = Math.max(2.6, st.weight * (st.weightScale || 1) * 0.36);
        let barPolys = [];
        if ((st.topBar === 'overline' || st.topBar === 'frame') && li === 0) {
          barPolys.push(orient([[0, lineY + 4], [x, lineY + 4], [x, lineY + 4 + bh], [0, lineY + 4 + bh]], true));
        }
        if ((st.topBar === 'underline' || st.topBar === 'frame') && li === lines.length - 1) {
          barPolys.push(orient([[0, lineY + 84], [x, lineY + 84], [x, lineY + 84 + bh], [0, lineY + 84 + bh]], true));
        }
        if (barPolys.length && st.glyphEffect === 'outline') barPolys = unionEffectPolys(barPolys, 'outline', Math.max(1.4, bh * 0.32));
        polys.push(...barPolys);
      }
      maxW = Math.max(maxW, x);
    });
    return { polys, missing: [...missing], frame: { x: 0, y: 0, w: Math.max(maxW, 20), h: 100 + (lines.length - 1) * lineH } };
  }

  // ---------- icons ----------
  function isBrandIcon(icon) {
    return Boolean(icon && (icon.brand || icon.c === 'Brands'));
  }

  function extractRoleTag(sh) {
    for (let i = 1; i < sh.length; i++) {
      if (typeof sh[i] === 'string' && sh[i][0] === '@') return sh[i].slice(1);
    }
    return '';
  }

  function shapeBBox(sh) {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    const push = (x, y) => { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; };
    const t = sh[0];
    if (t === 'c') { const [, cx, cy, r] = sh; push(cx - r, cy - r); push(cx + r, cy + r); }
    else if (t === 'r') { const [, x, y, w, h] = sh; push(x, y); push(x + w, y + h); }
    else if (t === 'p' || t === 'sp') {
      const vbW = typeof sh[2] === 'number' ? sh[2] : 24;
      const vbH = typeof sh[3] === 'number' ? sh[3] : 24;
      const parsed = parseSvgPath(sh[1], vbW, vbH, 76, t === 'sp');
      const list = t === 'sp' ? parsed.subpaths.map((s) => s.pts) : parsed.polys;
      for (const p of list) for (const [x, y] of p) push(x, y);
    } else {
      const e = expand(sh.slice(1));
      for (const [x, y] of e.pts) push(x, y);
    }
    if (minX > maxX) { minX = maxX = 50; minY = maxY = 50; }
    const isClosed = t === 'c' || t === 'r' || t === 'p' || sh.includes('z');
    const areaApprox = Math.max(0, maxX - minX) * Math.max(0, maxY - minY);
    return { minX, maxX, minY, maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, isClosed, areaApprox };
  }

  function polyBounds(p) {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const [x, y] of p) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    return { minX, maxX, minY, maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
  }

  function iconPolys(icon, style, iconKeyOpt) {
    if (!icon || !icon.s) return { polys: [], secPolys: [], parts: [], frame: { x: 0, y: 0, w: 100, h: 100 } };
    const brand = isBrandIcon(icon);
    // Brand icons NEVER mutate their official logo geometry! Only badge/color/shadow apply in composeSvg.
    if (brand) {
      const polys = [];
      const svgDParts = [];
      for (const sh of icon.s) {
        if (sh[0] === 'p') {
          const parsed = parseSvgPath(sh[1], typeof sh[2] === 'number' ? sh[2] : 24, typeof sh[3] === 'number' ? sh[3] : 24, undefined, false, true);
          polys.push(...parsed.polys);
          if (parsed.svgD) svgDParts.push(parsed.svgD);
        }
      }
      return { polys, secPolys: [], svgD: svgDParts.join(''), isBrand: true, hex: icon.hex || '', parts: [], frame: { x: 0, y: 0, w: 100, h: 100 } };
    }

    const st = withDefaults(style);
    const iKey = iconKeyOpt || icon.id || '';
    const ov = (iKey && st.iconOverrides && st.iconOverrides[iKey]) || null;
    const sharpAmt = Math.max(0, Math.min(1, st.cornerSharpness || 0));
    const effJoin = sharpAmt >= 0.35 && st.join === 'round' ? 'miter' : st.join;
    const k = 1 / (1 - Math.min(0.85, Math.max(0, st.contrast || 0)));

    // Step 1: Decompose icon.s into normalized semantic items with roles ('head', 'body', 'detail')
    const items = [];
    const rawSolidSvgD = [];
    let allPathsOnly = icon.s.length > 0;
    for (let si = 0; si < icon.s.length; si++) {
      const sh = icon.s[si];
      const t = sh[0];
      if (t !== 'p') allPathsOnly = false;
      const explicitRole = extractRoleTag(sh);
      if (t === 'p') {
        const vbW = typeof sh[2] === 'number' ? sh[2] : 24;
        const vbH = typeof sh[3] === 'number' ? sh[3] : 24;
        const parsed = parseSvgPath(sh[1], vbW, vbH);
        if (parsed.svgD) rawSolidSvgD.push(parsed.svgD);
        const startItemIdx = items.length;
        if (explicitRole || parsed.polys.length <= 1) {
          for (const p of parsed.polys) {
            const a = area(p);
            const role = explicitRole || (a < 0 ? 'detail' : 'head');
            items.push({ kind: 'contour', pts: p, area: a, role, parentIdx: -1, si });
          }
        } else {
          // Auto-classify multi-subpath silhouette into body, head, and detail cutouts!
          const pos = parsed.polys.map((p, idx) => ({ p, idx, a: area(p), b: polyBounds(p) })).filter((x) => x.a >= 0);
          pos.sort((a, b) => b.a - a.a);
          // Between top two positive shapes, upper/smaller focal shape is 'head' and larger/lower base is 'body'
          let bodySubIdx = -1;
          if (pos.length >= 2) {
            bodySubIdx = pos[0].idx;
            if (pos[0].a < pos[1].a * 1.6 && pos[0].b.cy < pos[1].b.cy - 6) {
              bodySubIdx = pos[1].idx;
            }
          }
          parsed.polys.forEach((p, idx) => {
            const a = area(p);
            let role = 'head';
            if (a < 0) role = 'detail';
            else if (idx === bodySubIdx) role = 'body';
            else if (pos.length >= 3 && a < pos[0].a * 0.07) role = 'detail';
            items.push({ kind: 'contour', pts: p, area: a, role, parentIdx: -1, si });
          });
        }
        // Link negative-area cutout holes to their containing positive contour so winding stays valid across layers
        for (let hi = startItemIdx; hi < items.length; hi++) {
          if (items[hi].area >= 0) continue;
          const probe = items[hi].pts[0];
          let bestParent = -1, bestArea = 1e12;
          for (let pi = startItemIdx; pi < items.length; pi++) {
            if (items[pi].area <= 0) continue;
            if (items[pi].area < bestArea && pointInPoly(probe, items[pi].pts)) {
              bestArea = items[pi].area;
              bestParent = pi;
            }
          }
          items[hi].parentIdx = bestParent;
        }
      } else if (t === 'sp') {
        const vbW = typeof sh[2] === 'number' ? sh[2] : 24;
        const vbH = typeof sh[3] === 'number' ? sh[3] : 24;
        const parsed = parseSvgPath(sh[1], vbW, vbH, 76, true);
        for (const sub of parsed.subpaths) {
          items.push({ kind: 'stroke', pts: sub.pts, closed: sub.closed, role: explicitRole || '', si });
        }
      } else if (t === 's' || t === 'f') {
        const e = expand(sh.slice(1));
        if (e.pts.length >= (t === 'f' ? 3 : 1)) {
          items.push({ kind: t === 'f' ? 'fill' : 'stroke', pts: e.pts, closed: t === 'f' ? true : e.closed, role: explicitRole || e.part || '', si });
        }
      } else if (t === 'c') {
        const [, cx, cy, r, fill] = sh;
        const cPts = circle(cx, cy, r, 40);
        const autoR = explicitRole || (fill && r <= 7 ? 'detail' : '');
        items.push({ kind: fill ? 'fill' : 'stroke', pts: cPts, closed: true, role: autoR, isSmallDot: Boolean(fill && r <= 7), isRing: !fill, si });
      } else if (t === 'r') {
        const [, x, y, w, h, fill] = sh;
        const rPts = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
        items.push({ kind: fill ? 'fill' : 'stroke', pts: rPts, closed: true, role: explicitRole || '', si });
      }
    }

    // Check containment for solid cutouts on ALL stroke/rect/circle icons (skip hollow rings so ban/clock/search strokes remain positive!)
    if (items.length >= 2) {
      const withAll = items.map((it) => ({ it, b: polyBounds(it.pts), span: 0 }));
      withAll.forEach((w) => { w.span = (w.b.maxX - w.b.minX) + (w.b.maxY - w.b.minY); });
      for (let wi = 0; wi < withAll.length; wi++) {
        const w = withAll[wi];
        if (w.it.kind === 'contour') continue;
        for (let oi = 0; oi < withAll.length; oi++) {
          const outer = withAll[oi];
          if (outer === w || outer.it.kind === 'contour' || !outer.it.closed || outer.it.isRing || outer.span <= w.span * 1.28) continue;
          if (w.b.minX > outer.b.minX + 1.5 && w.b.maxX < outer.b.maxX - 1.5 && w.b.minY > outer.b.minY + 1.5 && w.b.maxY < outer.b.maxY - 1.5) {
            w.it.isCutoutInSolid = true;
            w.it.parentIdx = oi;
            if (!w.it.role) w.it.role = 'detail';
            break;
          }
        }
      }
    }

    // Auto-assign roles for untagged multi-item stroke/shape icons
    const untagged = items.filter((it) => !it.role);
    if (untagged.length === 1 && items.length === 1) {
      untagged[0].role = 'head';
    } else if (untagged.length >= 1) {
      const rem = items.filter((it) => !it.role).map((it) => {
        const b = polyBounds(it.pts);
        return { it, b, span: (b.maxX - b.minX) + (b.maxY - b.minY) };
      });
      if (rem.length === 1) {
        rem[0].it.role = items.some((x) => x.role === 'head') ? 'body' : 'head';
      } else if (rem.length >= 2) {
        rem.sort((a, b) => a.b.cy - b.b.cy || a.span - b.span);
        const vWing = rem.find((r) => !r.it.closed && r.it.pts.length === 3);
        const shaft = rem.find((r) => !r.it.closed && r.it.pts.length === 2);
        if (vWing && shaft && rem.length === 2) {
          vWing.it.role = 'head';
          shaft.it.role = 'body';
        } else {
          rem[0].it.role = 'head';
          for (let ri = 1; ri < rem.length; ri++) rem[ri].it.role = 'body';
        }
      }
    }

    // Collect available parts summary for UI Inspector
    const roleCounts = { head: 0, body: 0, detail: 0 };
    for (const it of items) roleCounts[it.role || 'head'] = (roleCounts[it.role || 'head'] || 0) + 1;
    const partsMeta = [
      { id: 'head', label: roleCounts.body ? 'Head / Primary' : 'Primary Shape', count: roleCounts.head },
      { id: 'body', label: 'Body / Shaft', count: roleCounts.body },
      { id: 'detail', label: 'Details / Cutouts', count: roleCounts.detail },
    ].filter((pm) => pm.count > 0).map((pm) => ({
      id: pm.id,
      label: pm.label,
      count: pm.count,
      hidden: Boolean(ov && ov.hiddenParts && ov.hiddenParts[pm.id]),
      mode: (ov && ov.partModes && ov.partModes[pm.id]) || 'auto',
    }));

    // Compute junction anchor between 'head' and 'body' so bodyScale keeps parts connected!
    const effBodyScale = (ov && typeof ov.bodyScale === 'number') ? ov.bodyScale : (st.bodyScale || 1);
    const effDetailScale = st.detailScale !== undefined ? st.detailScale : 1;
    let jx = 50, jy = 50;
    if (Math.abs(effBodyScale - 1) > 0.01 && roleCounts.head && roleCounts.body) {
      let bestD = 1e9;
      const pairs = [];
      const headItems = items.filter((it) => it.role === 'head');
      const bodyItems = items.filter((it) => it.role === 'body');
      for (const hi of headItems) {
        const stepH = Math.max(1, Math.floor(hi.pts.length / 32));
        for (let a = 0; a < hi.pts.length; a += stepH) {
          const hp = hi.pts[a];
          for (const bi of bodyItems) {
            const stepB = Math.max(1, Math.floor(bi.pts.length / 32));
            for (let b = 0; b < bi.pts.length; b += stepB) {
              const bp = bi.pts[b];
              const d = Math.hypot(hp[0] - bp[0], hp[1] - bp[1]);
              if (d < bestD) bestD = d;
              pairs.push({ d, mx: (hp[0] + bp[0]) / 2, my: (hp[1] + bp[1]) / 2 });
            }
          }
        }
      }
      const near = pairs.filter((p) => p.d <= bestD + 4.5);
      if (near.length) {
        jx = near.reduce((s, p) => s + p.mx, 0) / near.length;
        jy = near.reduce((s, p) => s + p.my, 0) / near.length;
      }
    } else if (Math.abs(effBodyScale - 1) > 0.01 && roleCounts.body) {
      const allB = items.filter((it) => it.role === 'body').flatMap((it) => it.pts);
      if (allB.length) { const bb = polyBounds(allB); jx = bb.cx; jy = bb.cy; }
    }

    // Step 2: Render each item into Primary (`priPolys`) and Secondary (`secPolys`) layers
    const priPolys = [];
    const secPolys = [];
    const priCutouts = [];
    const secCutouts = [];
    const pStyle = st.partStyle || 'unified';
    const dashMode = st.strokeDash || 'solid';
    let canUseExactSvg = allPathsOnly && rawSolidSvgD.length === icon.s.length &&
      st.fillMode === 'solid' && pStyle === 'unified' && dashMode === 'solid' &&
      Math.abs((st.weight || 10) - 9.5) <= 2.2 && Math.abs((st.bodyWeight || 1) - 1) < 0.02 &&
      sharpAmt < 0.02 && k === 1 && (!st.widthScale || st.widthScale === 1) &&
      !st.slant && !st.flipH && !st.flipV && !st.rotate &&
      Math.abs(effBodyScale - 1) < 0.01 && Math.abs(effDetailScale - 1) < 0.01 && !ov;

    const strokeHelper = (ptsIn, closed, w) => {
      const simp = sharpAmt > 0.02 ? sharpenContours(ptsIn, closed, sharpAmt) : ptsIn;
      const segs = dashPolyline(simp, closed, dashMode, w);
      const out = [];
      for (const seg of segs) {
        const stretched = k === 1 ? seg.pts : seg.pts.map(([x, y]) => [x, 50 + (y - 50) * k]);
        let sp = strokePolys(stretched, seg.closed, w, st.cap, effJoin);
        if (k !== 1) sp = xf(sp, (x, y) => [x, 50 + (y - 50) / k]);
        for (const p of sp) out.push(p);
      }
      return out;
    };

    // An item's points after the body and detail size controls
    const placed = (it) => {
      const role = it.role || 'head';
      let pts = it.pts.map((p) => p.slice());
      const scaleWithParentBody = it.kind === 'contour' && it.area < 0 && it.parentIdx >= 0 && items[it.parentIdx].role === 'body';
      if ((role === 'body' || scaleWithParentBody) && Math.abs(effBodyScale - 1) > 0.01) {
        pts = pts.map(([x, y]) => [jx + (x - jx) * effBodyScale, jy + (y - jy) * effBodyScale]);
      }
      if (role === 'detail' && Math.abs(effDetailScale - 1) > 0.01) {
        const db = polyBounds(pts);
        pts = pts.map(([x, y]) => [db.cx + (x - db.cx) * effDetailScale, db.cy + (y - db.cy) * effDetailScale]);
      }
      return pts;
    };

    // Is a filled contour really a drawn line? Measure straight across it from points along its edge:
    // a line is about as wide as Font Awesome's pen (9.5 units) nearly everywhere.
    const rayHit = (loops, px, py, dx, dy) => {
      let hit = Infinity;
      for (const loop of loops) {
        for (let k = 0; k < loop.length; k++) {
          const c = loop[k], d = loop[(k + 1) % loop.length];
          const ex = d[0] - c[0], ey = d[1] - c[1];
          const den = dx * ey - dy * ex;
          if (Math.abs(den) < 1e-9) continue;
          const t = ((c[0] - px) * ey - (c[1] - py) * ex) / den;
          const v = ((c[0] - px) * dy - (c[1] - py) * dx) / den;
          if (t > 0.05 && t < hit && v >= 0 && v <= 1) hit = t;
        }
      }
      return hit;
    };
    const lineCache = {};
    const lineLike = (shellIdx) => {
      if (shellIdx in lineCache) return lineCache[shellIdx];
      const loops = items.filter((o, i) => i === shellIdx || (o.parentIdx === shellIdx && o.area < 0)).map((o) => o.pts);
      const everything = items.filter((o) => o.kind === 'contour').map((o) => o.pts);
      const total = loops.reduce((sum, p) => sum + polyPerim(p, true), 0);
      const step = total / 48;
      const widths = [], gaps = [];
      let along = step / 2;
      for (const loop of loops) {
        for (let i = 0; i < loop.length; i++) {
          const a = loop[i], b = loop[(i + 1) % loop.length];
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          for (; along < len; along += step) {
            const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
            const px = a[0] + ux * along, py = a[1] + uy * along;
            widths.push(rayHit(loops, px, py, -uy, ux));
            gaps.push(rayHit(everything, px, py, uy, -ux));
          }
          along -= len;
        }
      }
      widths.sort((x, y) => x - y);
      gaps.sort((x, y) => x - y);
      const rank = (f) => widths[Math.floor(widths.length * f)];
      const dot = loops.length === 1 && total < rank(0.5) * 4.6;
      const isLine = widths.length > 8 && rank(0.72) <= (dot ? 15 : 13) && rank(0.88) <= 20 && rank(0.25) > 2;
      return (lineCache[shellIdx] = isLine ? { width: rank(0.5), thin: Math.min(rank(0.2), rank(0.06) * 1.6), gap: gaps[Math.floor(gaps.length * 0.12)], dot } : null);
    };

    // Redraw a line at width w: the contour and its holes grow or shrink together
    const redrawLine = (shellIdx, line, w) => {
      const loops = [shellIdx];
      items.forEach((o, i) => {
        const gone = (ov && ov.hiddenParts && ov.hiddenParts[o.role || 'head']) || (o.role === 'detail' && effDetailScale <= 0.05);
        if (o.parentIdx === shellIdx && o.area < 0 && !gone) loops.push(i);
      });
      const round = st.cap === 'round' && st.join === 'round' && sharpAmt < 0.02;
      const co = new ClipperLib.ClipperOffset(3, 12);
      co.AddPaths(loops.map((i) => placed(items[i]).map(([x, y]) => ({ X: Math.round(x * 1000), Y: Math.round(y * 1000) }))),
        round ? ClipperLib.JoinType.jtRound : ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon);
      // Leave most of the gap to the neighbours open, and never thin a line away
      const least = line.dot ? line.width * 0.12 : Math.max(0, line.thin - 1.3) / 2;
      let change = Math.max(-least, Math.min(2.6, line.gap * 0.25, (w - line.width) / 2));
      let out = new ClipperLib.Paths();
      for (let tries = 0; tries < 5; tries++) {
        co.Execute(out, change * 1000);
        if (out.length === loops.length && out.filter(ClipperLib.Clipper.Orientation).length === 1) break;
        change = tries < 3 ? change / 2 : 0;
      }
      return out.map((p) => p.map((q) => [q.X / 1000, q.Y / 1000]));
    };


    const itemLayer = new Array(items.length).fill('pri');
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      const role = it.role || 'head';
      const ovMode = (ov && ov.partModes && ov.partModes[role]) || 'auto';
      const toSec = (ovMode === 'accent') ||
        (pStyle === 'duotone' && role === 'body') ||
        (pStyle === 'duotone-reverse' && role !== 'body') ||
        (pStyle === 'two-color' && role === 'body');
      itemLayer[idx] = toSec ? 'sec' : 'pri';
    }
    // Ensure cutout holes (contour holes & isCutoutInSolid shapes) inherit their parent's layer so duotone & SplitHead punch cleanly!
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      const isHole = (it.kind === 'contour' && it.area < 0) || it.isCutoutInSolid;
      if (isHole && it.parentIdx >= 0) {
        const ovMode = (ov && ov.partModes && ov.partModes[it.role || 'detail']) || 'auto';
        if (ovMode === 'auto') itemLayer[idx] = itemLayer[it.parentIdx];
      }
    }

    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      const role = it.role || 'head';
      if (ov && ov.hiddenParts && ov.hiddenParts[role]) { canUseExactSvg = false; continue; }
      if (role === 'detail' && effDetailScale <= 0.05) { canUseExactSvg = false; continue; }

      const pts = placed(it);

      const ovMode = (ov && ov.partModes && ov.partModes[role]) || 'auto';
      // Cutouts inherit their parent's solid/outline mode so eyes, drum windows & tennis seams punch cleanly in Split Solid-Head/Body!
      const isHole = (it.kind === 'contour' && it.area < 0) || it.isCutoutInSolid;
      const effectiveRole = (isHole && it.parentIdx >= 0 && ovMode === 'auto')
        ? (items[it.parentIdx].role || 'head')
        : role;
      let itemFillMode = st.fillMode;
      if (ovMode === 'solid' || ovMode === 'outline') itemFillMode = ovMode;
      else if (pStyle === 'solid-head') itemFillMode = effectiveRole === 'head' ? 'solid' : 'outline';
      else if (pStyle === 'solid-body') itemFillMode = effectiveRole === 'body' ? 'solid' : 'outline';
      else if (pStyle === 'tinted-outline') itemFillMode = 'outline';

      const isSolid = itemFillMode === 'solid';
      const wMult = role === 'body' ? (st.bodyWeight || 1) : 1;
      const effW = Math.max(1.2, st.weight * wMult);
      const targetArr = itemLayer[idx] === 'sec' ? secPolys : priPolys;

      // Tinted-outline (Phosphor style): add soft solid fill to secPolys underneath crisp outline in priPolys!
      if (pStyle === 'tinted-outline') {
        canUseExactSvg = false;
        if (it.kind === 'contour') {
          const per = polyPerim(pts, true) || 1;
          const mThick = (2 * Math.abs(it.area)) / per;
          if (it.area >= 0 && mThick >= 7.0) secPolys.push(orient(sharpAmt > 0.02 ? sharpenContours(pts, true, sharpAmt) : pts.slice(), true));
          else if (it.area < 0 && Math.abs(it.area) >= 85) secPolys.push(orient(pts.slice(), false));
        } else if (it.closed && pts.length >= 3 && role !== 'detail') {
          secPolys.push(orient(sharpAmt > 0.02 ? sharpenContours(pts, true, sharpAmt) : pts.slice(), true));
        }
      }

      if (it.kind === 'contour') {
        const per = polyPerim(pts, true) || 1;
        const meanThick = (2 * Math.abs(it.area)) / per;
        const calcRibbonThick = (cIt, cIdx) => {
          if (cIt.area < 0 && cIt.parentIdx >= 0 && items[cIt.parentIdx]) {
            return calcRibbonThick(items[cIt.parentIdx], cIt.parentIdx);
          }
          const holes = cIt.area > 0 ? items.filter((o) => o.parentIdx === cIdx && o.area < 0) : [];
          if (!holes.length) return (2 * Math.abs(cIt.area)) / (polyPerim(cIt.pts, true) || 1);
          const netA = Math.max(0, Math.abs(cIt.area) - holes.reduce((s, h) => s + Math.abs(h.area), 0));
          const netP = polyPerim(cIt.pts, true) + holes.reduce((s, h) => s + polyPerim(h.pts, true), 0);
          return (2 * netA) / (netP || 1);
        };
        const ribbonThick = calcRibbonThick(it, idx);
        // Artwork that is already a drawn line (arrows, angles, rings) rather than a filled shape.
        // Letters and figures keep their hollow look.
        const shellIdx = it.area < 0 && it.parentIdx >= 0 ? it.parentIdx : idx;
        const line = !isSolid && icon.c !== 'Alphabet & Math' && dashMode === 'solid' && shellIdx >= 0 && lineLike(shellIdx);
        if (isSolid) {
          const rawDelta = Math.abs(effW - 9.5) > 1.2 ? (effW - 9.5) * 0.25 : 0;
          const wDelta = rawDelta < 0 ? Math.max(-meanThick * 0.32, rawDelta) : Math.min(3.5, rawDelta);
          let cPts = sharpAmt > 0.02 ? sharpenContours(pts, true, sharpAmt) : pts;
          if (Math.abs(wDelta) > 0.05 && Math.abs(it.area) > 50) {
            cPts = offsetPoly(cPts, -wDelta);
            canUseExactSvg = false;
          }
          if (it.area < 0 && ovMode === 'accent') {
            secPolys.push(orient(cPts, true));
            canUseExactSvg = false;
          } else {
            targetArr.push(orient(cPts, it.area >= 0));
          }
        } else {
          // Convert Bezier silhouette contour to crisp Regular / Light / Thin outline consistently across all icons!
          canUseExactSvg = false;
          if (line) {
            // One solid stroke at the pen's own width, matching icons that are drawn as strokes. Holes come with their shell.
            if (shellIdx === idx) targetArr.push(...redrawLine(idx, line, effW));
          } else if (it.area < 0 && Math.abs(it.area) < 85) {
            // Small interior cutout (like cat/ghost/octopus eyes!) becomes a positive solid pupil inside the hollow head!
            targetArr.push(orient(pts, true));
          } else if (it.area < 0 && meanThick < 6.5 && ribbonThick >= 11.4) {
            // Thin interior slot cutout (like trash-can vertical ribs!) becomes a clean single stroke instead of a hollow loop!
            const slotShrink = Math.min(meanThick * 0.35, Math.max(0, (10 - effW) * 0.22));
            const thinSlot = sharpenContours(offsetPoly(pts, -slotShrink), true, sharpAmt);
            targetArr.push(orient(thinSlot, true));
          } else {
            // Unified vector outline across all filled glyphs & closed rings (0-9, a-z, icons), clamping wall weight on thin-walled rings!
            const baseOutW = Math.max(1.3, effW * 0.72);
            const outW = ribbonThick < 11.4 ? Math.min(ribbonThick * 0.37, baseOutW) : baseOutW;
            const insetTry = offsetPoly(pts, outW * 0.42);
            const sameSign = insetTry.length >= 3 && (it.area < 0 ? area(insetTry) < 0 : area(insetTry) > 0);
            const areaOk = sameSign && (it.area < 0 ? Math.abs(area(insetTry)) <= Math.abs(it.area) * 4 : Math.abs(area(insetTry)) >= Math.abs(it.area) * 0.12);
            const sp = strokeHelper(areaOk ? insetTry : pts, true, areaOk ? outW : outW * 0.85);
            for (const p of sp) targetArr.push(orient(p, true));
          }
        }
      } else if (it.kind === 'fill') {
        canUseExactSvg = false;
        const pol = (isSolid && it.isCutoutInSolid) ? false : true;
        const fPts = sharpAmt > 0.02 ? sharpenContours(pts, true, sharpAmt) : pts;
        if (!isSolid && !it.isSmallDot && Math.abs(area(fPts)) > 90) {
          const outW = Math.max(1.3, effW * 0.72);
          const sp = strokeHelper(offsetPoly(fPts, outW * 0.4), true, outW);
          for (const p of sp) targetArr.push(orient(p, true));
        } else {
          targetArr.push(orient(fPts, pol));
        }
      } else {
        // Stroke item (explicit hollow @ring circles keep open ring stroke even in solid mode!)
        canUseExactSvg = false;
        if (isSolid && !it.isRing && !it.isCutoutInSolid && it.closed && pts.length >= 3 && dashMode === 'solid') {
          const sPts = sharpAmt > 0.02 ? sharpenContours(pts, true, sharpAmt) : pts;
          targetArr.push(orient(sPts, true));
        } else {
          const isCut = isSolid && it.isCutoutInSolid;
          const sp = strokeHelper(pts, it.closed, effW);
          if (isCut) {
            const cutArr = itemLayer[idx] === 'sec' ? secCutouts : priCutouts;
            for (const p of sp) cutArr.push(p);
            if (it.closed && pts.length >= 3) cutArr.push(pts);
          } else {
            for (const p of sp) targetArr.push(orient(p, true));
          }
        }
      }
    }

    const priMergedCuts = priCutouts.length ? booleanUnionCutouts(priCutouts, priPolys) : [];
    const secMergedCuts = secCutouts.length ? booleanUnionCutouts(secCutouts, secPolys) : [];

    // Promote single-shell contained icons (dice-1..6, badge-$, shield-check, pi-square) into real two-layer Duotone!
    if ((pStyle === 'duotone' || pStyle === 'two-color' || pStyle === 'duotone-reverse') && secPolys.length === 0 && priMergedCuts.length > 0 && priPolys.length > 0) {
      canUseExactSvg = false;
      const bodyShells = priPolys.slice();
      const innerMarks = priMergedCuts.map((c) => orient(c.slice(), area(c) < 0));
      if (pStyle === 'duotone-reverse') {
        priPolys.length = 0; priPolys.push(...bodyShells);
        secPolys.push(...innerMarks);
      } else {
        secPolys.push(...bodyShells);
        priPolys.length = 0; priPolys.push(...innerMarks);
      }
    } else {
      if (priMergedCuts.length) priPolys.push(...priMergedCuts);
      if (secMergedCuts.length) secPolys.push(...secMergedCuts);
    }

    // Fallback for single-part icons in Duotone / Two-Color mode: frame a bold primary rim around a glowing secondary core!
    if ((pStyle === 'duotone' || pStyle === 'two-color' || pStyle === 'duotone-reverse') && secPolys.length === 0 && priPolys.length > 0) {
      canUseExactSvg = false;
      const holes = items.filter((it) => it.kind === 'contour' && it.area < 0);
      if (holes.length > 0) {
        for (const h of holes) secPolys.push(orient(h.pts.slice(), true));
      } else {
        const big = priPolys.filter((p) => area(p) > 220);
        for (const bp of big) {
          const core = offsetPoly(bp, 7.2);
          if (area(core) > 65) {
            secPolys.push(orient(bp.map((pt) => pt.slice()), true));
            priPolys.push(orient(core, false));
          }
        }
      }
    }

    const applyGlobalXf = (arr) => {
      let out = arr;
      if (st.widthScale && st.widthScale !== 1) out = xf(out, (x, y) => [50 + (x - 50) * st.widthScale, y]);
      if (st.slant) {
        const t = Math.tan(st.slant * RAD);
        out = xf(out, (x, y) => [x + (50 - y) * t, y]);
      }
      if (st.flipH) out = xf(out, (x, y) => [100 - x, y]);
      if (st.flipV) out = xf(out, (x, y) => [x, 100 - y]);
      if (st.rotate) {
        const c = Math.cos(st.rotate * RAD), s = Math.sin(st.rotate * RAD);
        out = xf(out, (x, y) => [50 + (x - 50) * c - (y - 50) * s, 50 + (x - 50) * s + (y - 50) * c]);
      }
      return out;
    };

    let finalPri = applyGlobalXf(priPolys);
    let finalSec = applyGlobalXf(secPolys);
    if (st.pixelMode) {
      canUseExactSvg = false;
      finalPri = pixelizePolys(finalPri, 3.6);
      if (finalSec.length) finalSec = pixelizePolys(finalSec, 3.6);
    }
    const exactD = canUseExactSvg && finalSec.length === 0 ? rawSolidSvgD.join('') : '';

    return {
      polys: finalPri,
      secPolys: finalSec,
      svgD: exactD,
      isBrand: false,
      hex: icon.hex || '',
      parts: partsMeta,
      frame: { x: 0, y: 0, w: 100, h: 100 },
    };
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
    const polys = content.polys || [];
    const secPolys = content.secPolys || [];
    const cx = f.x + f.w / 2, cy = f.y + f.h / 2;
    let minX = f.x, maxX = f.x + f.w, minY = f.y, maxY = f.y + f.h;
    for (const p of polys.concat(secPolys)) {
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
    const toD = o.pathOf || pathD;
    let body = '';
    let defs = '';
    let clipAttr = '';
    const bStyle = st.badgeStyle || 'solid';
    const fgColor = (content.isBrand && st.useBrandColor && content.hex && (st.badge === 'none' || bStyle !== 'solid')) ? content.hex : st.color;
    const bgBadgeColor = (content.isBrand && st.useBrandColor && content.hex && st.badge !== 'none') ? content.hex : st.badgeColor;

    if (st.badge !== 'none') {
      // Clip only when something can reach past the badge edge
      const reach = side / 2 / (st.badge === 'circle' ? Math.SQRT2 : 1);
      const spills = st.shadow !== 'none' || minX < cx - reach || maxX > cx + reach || minY < cy - reach || maxY > cy + reach;
      if (spills || !o.pathOf) {
        const id = 'iris-clip-' + ++uid;
        defs = `<defs><clipPath id="${id}">${badgeShape(st.badge, cx, cy, side)}/></clipPath></defs>`;
        clipAttr = ` clip-path="url(#${id})"`;
      }
      if (bStyle === 'outline') {
        const bw = r2(Math.max(2.5, side * 0.045));
        body += `${badgeShape(st.badge, cx, cy, side - bw)} fill="none" stroke="${bgBadgeColor}" stroke-width="${bw}"/>`;
      } else if (bStyle === 'soft') {
        body += `${badgeShape(st.badge, cx, cy, side)} fill="${bgBadgeColor}" fill-opacity="0.16"/>`;
      } else {
        body += `${badgeShape(st.badge, cx, cy, side)} fill="${bgBadgeColor}"/>`;
      }
    }
    let inner = '';
    const mainD = content.svgD || toD(polys);
    const secD = !content.isBrand && secPolys.length ? toD(secPolys) : '';
    if (st.shadow !== 'none') {
      const a = st.shadowAngle * RAD;
      const dx = Math.cos(a) * st.shadowLen, dy = Math.sin(a) * st.shadowLen;
      const op = st.shadowOpacity < 1 ? ` fill-opacity="${st.shadowOpacity}"` : '';
      if (st.shadow === 'flat' && content.svgD && !secD) {
        inner += `<g transform="translate(${r2(dx)} ${r2(dy)})"><path d="${content.svgD}" fill="${st.shadowColor}"${op}/></g>`;
      } else {
        const allShadowSrc = secPolys.length ? secPolys.concat(polys) : polys;
        const sp = st.shadow === 'long' ? sweep(allShadowSrc, dx, dy) : move(allShadowSrc, dx, dy);
        inner += `<path d="${toD(sp)}" fill="${st.shadowColor}"${op}/>`;
      }
    }
    if (secD) {
      const useSecHex = (st.partStyle === 'two-color' || (st.partStyle === 'tinted-outline' && st.secondaryColor && st.secondaryColor !== DEFAULT_STYLE.secondaryColor));
      const secCol = useSecHex ? (st.secondaryColor || fgColor) : fgColor;
      const defOp = st.partStyle === 'two-color' ? 0.92 : st.partStyle === 'tinted-outline' ? 0.22 : 0.38;
      const secOp = typeof st.secondaryOpacity === 'number' ? st.secondaryOpacity : defOp;
      const opAttr = secOp < 0.995 ? ` fill-opacity="${r2(secOp)}"` : '';
      inner += `<path d="${secD}" fill="${secCol}"${opAttr}/>`;
    }
    if (mainD) inner += `<path d="${mainD}" fill="${fgColor}"/>`;
    body += clipAttr || !o.pathOf ? `<g${clipAttr}>${inner}</g>` : inner;
    const bg = o.background ? `<rect x="${r2(vb[0])}" y="${r2(vb[1])}" width="${r2(vb[2])}" height="${r2(vb[3])}" fill="${o.background}"/>` : '';
    if (o.parts) return { viewBox: vb.map(r2).join(' '), content: defs + body };
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.map(r2).join(' ')}"${wh}>${defs}${bg}${body}</svg>`;
  }

  return {
    DEFAULT_STYLE, WEIGHT_CLASSES, WIDTH_CLASSES, GUIDES, withDefaults, expand, parseSvgPath, strokePolys,
    glyphPolys, textPolys, makeKerner, glyphScript, filterGlyphsByScripts,
    isBrandIcon, iconPolys, composeSvg, pathD, orient, area,
  };
});
