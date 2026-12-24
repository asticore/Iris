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
          const span = Math.abs(a1 - a0);
          const steps = Math.max(2, Math.round(span / 45));
          for (let i = 0; i <= steps; i++) {
            const deg = a0 + dir * ((span * i) / steps);
            const a = deg * RAD;
            const ca = Math.cos(a), sa = Math.sin(a);
            // Project onto regular octagon (L-infinity / L-1chamfer)
            const m = Math.max(Math.abs(ca), Math.abs(sa), (Math.abs(ca) + Math.abs(sa)) * 0.7071) || 1;
            push(cx + (rx * ca) / (m * 0.96), cy + (ry * sa) / (m * 0.96));
          }
        } else if (chamfer > 0.03 && rx >= 6 && ry >= 6) {
          // Eurostile / Alien / Star Trek superellipse (squircle) arc
          const pExp = Math.max(0.32, 1 - chamfer * 1.15);
          const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / 6));
          for (let i = 0; i <= n; i++) {
            const a = (a0 + ((a1 - a0) * i) / n) * RAD;
            const ca = Math.cos(a), sa = Math.sin(a);
            push(
              cx + rx * Math.sign(ca) * Math.pow(Math.abs(ca), pExp),
              cy + ry * Math.sign(sa) * Math.pow(Math.abs(sa), pExp)
            );
          }
        } else {
          const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) / 6));
          for (let i = 0; i <= n; i++) {
            const a = (a0 + ((a1 - a0) * i) / n) * RAD;
            push(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
          }
        }
      } else push(it[0], it[1]);
    }
    if (pts.length > 2) {
      const f = pts[0], l = pts[pts.length - 1];
      if (Math.abs(f[0] - l[0]) < 0.05 && Math.abs(f[1] - l[1]) < 0.05) { pts.pop(); closed = true; }
    }
    return { pts, closed, part };
  }

  // Exact Sutherland-Hodgman horizontal band clipper (for Blade Runner / Synthwave horizon speed-cuts!)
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
  // Powers: 8-bit Pixel/Minecraft mode, Star Wars Hollow Boolean Outline, and Tron/Jurassic Medial Inline!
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

  function pixelizePolys(polys, step = 4.2) {
    if (!polys.length) return [];
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const p of polys) for (const [x, y] of p) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    const x0 = Math.floor(minX / step) * step - step;
    const y0 = Math.floor(minY / step) * step - step;
    const w = Math.max(1, Math.ceil((maxX - x0) / step) + 1);
    const h = Math.max(1, Math.ceil((maxY - y0) / step) + 1);
    const grid = rasterizeMask(polys, x0, y0, w, h, step);
    const out = [];
    const gap = step * 0.04; // subtle crisp pixel definition
    for (let gy = 0; gy < h; gy++) {
      let gx = 0;
      while (gx < w) {
        if (!grid[gy * w + gx]) { gx++; continue; }
        let end = gx + 1;
        while (end < w && grid[gy * w + end]) end++;
        const rx0 = x0 + gx * step + gap, rx1 = x0 + end * step - gap;
        const ry0 = y0 + gy * step + gap, ry1 = y0 + (gy + 1) * step - gap;
        out.push(orient([[rx0, ry0], [rx1, ry0], [rx1, ry1], [rx0, ry1]], true));
        gx = end;
      }
    }
    return out;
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
  function booleanUnionCutouts(polys) {
    if (!polys.length) return [];
    const posSrc = polys.map((p) => orient(p.map((pt) => pt.slice()), true));
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const p of posSrc) for (const [x, y] of p) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    const step = 0.65;
    const x0 = Math.floor(minX) - 2, y0 = Math.floor(minY) - 2;
    const w = Math.min(200, Math.max(4, Math.ceil((maxX - x0 + 2) / step)));
    const h = Math.min(200, Math.max(4, Math.ceil((maxY - y0 + 2) / step)));
    const mask = rasterizeMask(posSrc, x0, y0, w, h, step);
    const merged = traceMaskContours(mask, x0, y0, w, h, step, 1.5);
    return merged.map((c) => orient(c, area(c) < 0));
  }

  function unionEffectPolys(polys, effect, wallUnits = 2.4) {
    if (!polys.length || (effect !== 'outline' && effect !== 'inline')) return polys;
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const p of polys) for (const [x, y] of p) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    const step = 0.42;
    const x0 = Math.floor(minX) - 3, y0 = Math.floor(minY) - 3;
    const w = Math.min(360, Math.max(4, Math.ceil((maxX - x0 + 3) / step)));
    const h = Math.min(320, Math.max(4, Math.ceil((maxY - y0 + 3) / step)));
    const grid = rasterizeMask(polys, x0, y0, w, h, step);

    // 2-pass Chamfer (3,4) interior distance transform (3 = 1 grid step)
    const INF = 30000;
    const dist = new Uint16Array(w * h);
    for (let i = 0; i < w * h; i++) dist[i] = grid[i] ? INF : 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (!dist[idx]) continue;
        let d = dist[idx];
        if (x > 0 && dist[idx - 1] + 3 < d) d = dist[idx - 1] + 3;
        if (y > 0 && dist[idx - w] + 3 < d) d = dist[idx - w] + 3;
        if (x > 0 && y > 0 && dist[idx - w - 1] + 4 < d) d = dist[idx - w - 1] + 4;
        if (x + 1 < w && y > 0 && dist[idx - w + 1] + 4 < d) d = dist[idx - w + 1] + 4;
        dist[idx] = d;
      }
    }
    for (let y = h - 1; y >= 0; y--) {
      for (let x = w - 1; x >= 0; x--) {
        const idx = y * w + x;
        if (!dist[idx]) continue;
        let d = dist[idx];
        if (x + 1 < w && dist[idx + 1] + 3 < d) d = dist[idx + 1] + 3;
        if (y + 1 < h && dist[idx + w] + 3 < d) d = dist[idx + w] + 3;
        if (x + 1 < w && y + 1 < h && dist[idx + w + 1] + 4 < d) d = dist[idx + w + 1] + 4;
        if (x > 0 && y + 1 < h && dist[idx + w - 1] + 4 < d) d = dist[idx + w - 1] + 4;
        dist[idx] = d;
      }
    }

    const mask = new Uint8Array(w * h);
    const thresh = Math.max(5, Math.round((wallUnits / step) * 3));
    if (effect === 'outline') {
      for (let i = 0; i < w * h; i++) if (dist[i] > 0 && dist[i] <= thresh) mask[i] = 1;
    } else {
      const railThresh = Math.max(7, Math.round((wallUnits * 0.92 / step) * 3));
      for (let i = 0; i < w * h; i++) {
        if (dist[i] > 0 && dist[i] <= railThresh) mask[i] = 1;
      }
    }

    const contours = traceMaskContours(mask, x0, y0, w, h, step, 2.5);
    return contours.length ? contours : polys;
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
    let cur = pts;
    if (closed && cur.length >= 6) {
      const n = cur.length;
      const minEdge = 2.6;
      const isStraightSeg = new Array(n).fill(false);
      for (let i = 0; i < n; i++) {
        const a = cur[i], b = cur[(i + 1) % n];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) >= minEdge) isStraightSeg[i] = true;
      }
      const segIndices = [];
      for (let i = 0; i < n; i++) if (isStraightSeg[i]) segIndices.push(i);
      if (segIndices.length >= 2) {
        const maxArcLen = 4.5 + amount * (amount >= 0.45 ? 14 : 11);
        const skip = new Set();
        const replacements = new Map();
        for (let si = 0; si < segIndices.length; si++) {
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
      return simplifyPts(cur, closed, (amount - 0.6) * 6.5);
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

  function parseSvgPath(d, vbW = 24, vbH = 24, targetSpan = 76, keepOpen = false) {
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

    return { polys: oriented, svgD: svgCmds, subpaths };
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
    widthScale: 1, roundness: 1, cornerChamfer: 0, taper: 0, aperture: 'auto', // 'auto' | 'closed' | 'semi' | 'open'
    xHeightScale: 1.15, ascenderScale: 1, descenderScale: 1, lineHeight: 1.16,
    crossbarShift: 0, spacing: 0,
    kerning: true, monospace: false, stencil: false, smallCaps: false, allCaps: false,
    archetype: 'serif', scriptMode: 'none', // 'none' | 'handwritten' | 'casual' | 'formal'
    sciFiMode: 'none', // 'none' | 'galactic' | 'cyber-chamfer' | 'nasa-worm' | 'pixel-8bit' | 'lcd-7seg'
    glyphEffect: 'solid', // 'solid' | 'outline' | 'inline' | 'horizon-cut'
    spurBar: 0, topBar: 'none', // 'none' | 'overline' | 'underline' | 'frame'
    // letterform alternates
    aStyle: 'auto', gStyle: 'auto', mStyle: 'auto', rStyle: 'auto', gCapStyle: 'auto', qStyle: 'auto', yStyle: 'auto',
    iCapStyle: 'auto', lStyle: 'auto', zeroStyle: 'plain', sevenStyle: 'plain', zStyle: 'plain',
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

  const withDefaults = (s) => Object.assign({}, DEFAULT_STYLE, s || {});

  // ---------- anatomical serif polygon builders ----------
  // Builds a single serif/beak/ball polygon in un-contrasted glyph space (so broad-nib contrast won't crush thin serifs to 0)
  function buildSerifPolys(anchor, st, stemW, horizW, serifScale = 1) {
    const kind = anchor.kind;
    const x = anchor.x, y = anchor.y;
    const style = st.serifStyle === 'none' ? 'bracketed' : (st.serifStyle || 'bracketed');
    const compact = (kind === 'foot-compact' ? 0.68 : (anchor.compactScale || 1)) * serifScale;
    const hw = (anchor.localW || stemW) / 2;
    const ext = Math.max(2.0, st.serifLen * compact);
    const ft = style === 'hairline'
      ? Math.max(1.3, Math.min(2.6, horizW * 0.65))
      : style === 'slab' || style === 'rounded-slab'
        ? Math.max(2.4, stemW * st.serifThick)
        : Math.max(1.6, Math.min(stemW * 0.65, horizW * 0.8 + stemW * st.serifThick * 0.25));
    const brH = style === 'bracketed' ? Math.max(2.5, ext * (st.bracketSize || 0.65)) : style === 'wedge' ? Math.max(2, ext * 0.45) : 0;

    if (kind === 'ball') {
      const r = Math.max(1.8, stemW * (st.terminalBalls === 'teardrop' ? 0.38 : 0.46));
      const dx = anchor.dx || 0, dy = anchor.dy || 0;
      // Pull inward along inward vector (+dx,+dy) so terminal ball blends naturally onto stroke tip
      const bx = x + dx * r * 0.55, by = y + dy * r * 0.55;
      return [orient(circle(bx, by, r, 20), true)];
    }

    if (style === 'diamond' && (kind.startsWith('foot') || kind.startsWith('cap') || kind === 'head-left')) {
      const dw = hw + ext * 0.48;
      const dh = Math.min(stemW * 0.44, Math.max(2.0, ext * 0.34));
      const cy = kind.startsWith('foot') ? y - dh * 0.65 : y + dh * 0.65;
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
        if (style === 'slab' || style === 'rounded-slab') {
          const sx = Math.max(1.8, ft * 0.95);
          const upH = Math.max(horizW * 0.42, bLen * 0.32);
          const dnH = bLen * 0.62;
          const ps = [orient([
            [x - sx * 0.55, y - upH],
            [x + sx * 0.45, y - upH],
            [x + sx * 0.45, y + dnH],
            [x - sx * 0.55, y + dnH],
          ], true)];
          if (style === 'rounded-slab') {
            const rr = Math.min(sx * 0.45, 2.1);
            ps.push(orient(circle(x - sx * 0.05, y - upH + rr * 0.3, rr, 12), true));
            ps.push(orient(circle(x - sx * 0.05, y + dnH - rr * 0.3, rr, 12), true));
          }
          return ps;
        }
        const yTopB = y - Math.min(horizW * 0.45, 2.8);
        const yBotB = y + bLen * 0.85;
        const xR = x + Math.max(1.8, bThick * 0.45);
        const xL = x - Math.max(1.8, bThick * 0.72);
        return [orient([
          [xR, yTopB],
          [xR, yBotB],
          [x + bThick * 0.05, yBotB],
          [xL, y + horizW * 0.25],
          [xL, yTopB + 0.5],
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
        const rr = style === 'rounded-slab' ? Math.min(ft / 2, 2.2) : 0;
        const rxIn = leftX + rr;
        const ps = [orient([[rxIn, y], [rightX, y], [rightX, y + ft], [rxIn, y + ft]], true)];
        if (rr > 0.2) ps.push(orient(circle(rxIn, y + ft / 2, ft / 2, 14), true));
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
    const sy = anchor.throatOffset ? y - horizW * 0.36 : y;
    const hasLeft = kind !== 'cap-right' && kind !== 'foot-right';
    const hasRight = kind !== 'cap-left' && kind !== 'foot-left';
    const lx = hasLeft ? x - hw - ext : x - hw;
    const rx = hasRight ? x + hw + ext : x + hw;

    if (brH <= 0.1) {
      const rr = style === 'rounded-slab' ? Math.min(ft / 2, ext * 0.55, 2.2) : 0;
      const lxIn = hasLeft ? lx + rr : lx;
      const rxIn = hasRight ? rx - rr : rx;
      const ps = [orient([[lxIn, sy], [rxIn, sy], [rxIn, sy + dir * ft], [lxIn, sy + dir * ft]], true)];
      if (rr > 0.2) {
        if (hasLeft) ps.push(orient(circle(lxIn, sy + (dir * ft) / 2, ft / 2, 14), true));
        if (hasRight) ps.push(orient(circle(rxIn, sy + (dir * ft) / 2, ft / 2, 14), true));
      }
      return ps;
    }

    // Smooth concave bracketed / wedge serif polygon
    const pts = [];
    // Walk outer baseline/capline from lx to rx (with subtle cupped arch on 'wedge')
    if (style === 'wedge') {
      pts.push([lx, sy], [(lx + rx) / 2, sy + dir * (ft * 0.28)], [rx, sy]);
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
        const px = u * u * rx + 2 * u * t * (x + hw + ext * 0.16) + t * t * (x + hw);
        const py = u * u * (sy + dir * ft) + 2 * u * t * (sy + dir * (ft + brH * 0.14)) + t * t * (sy + dir * (ft + brH));
        pts.push([px, py]);
      }
    } else {
      pts.push([rx, sy + dir * (ft + brH * 0.5)]);
    }
    // Left inner bracket curve from [x - hw, sy + dir*(ft + brH)] to [lx, sy + dir*ft]
    if (hasLeft) {
      const steps = 5;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const u = 1 - t;
        const px = u * u * (x - hw) + 2 * u * t * (x - hw - ext * 0.16) + t * t * lx;
        const py = u * u * (sy + dir * (ft + brH)) + 2 * u * t * (sy + dir * (ft + brH * 0.14)) + t * t * (sy + dir * ft);
        pts.push([px, py]);
      }
    } else {
      pts.push([lx, sy + dir * (ft + brH * 0.5)]);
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

  // Sci-Fi / Pop-Culture specialized base skeletons (full Star Wars Galactic A-Z + 0-9, full NASA Worm A-Z, 14-Segment LCD)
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
    '2': { w: 62, s: [[[10, 28], ['arc', 31, 28, 19, 13, 180, 380], [10, 75], [52, 75]]] },
    '3': { w: 62, s: [[[12, 15], [48, 15], [30, 42], ['arc', 32, 58, 19, 17, 270, 500], [10, 75]]] },
    '4': { w: 64, s: [[[44, 75], [44, 15], [10, 55], [54, 55]]] },
    '5': { w: 62, s: [[[51, 15], [15, 15], [15, 42], [33, 42], ['arc', 33, 58, 18, 17, 270, 500], [10, 75]]] },
    '6': { w: 62, s: [[[49, 15], [28, 15], ['arc', 31, 45, 19, 30, 270, 90], ['arc', 32, 58, 18, 17, 90, 450]]] },
    '7': { w: 60, s: [[[9, 15], [51, 15], [22, 75]]] },
    '8': { w: 64, s: [[['arc', 32, 29.5, 16, 14.5, 0, 360]], [['arc', 32, 59.5, 18, 15.5, 0, 360]]] },
    '9': { w: 62, s: [[['arc', 30, 31, 18, 16, 0, 360]], [[48, 31], [48, 56], ['arc', 29, 59, 19, 16, 0, 145], [14, 73]]] },
  };

  // Authentic 1975 Danne & Blackburn NASA Worm continuous rounded tubular glyphs (full A-Z)
  const NASA_WORM_GLYPHS = {
    A: { w: 68, s: [[[12, 75], [18, 35], ['arc', 34, 35, 16, 20, 180, 360], [50, 35], [56, 75]]] },
    B: { w: 64, s: [[[14, 75], [14, 16], [35, 16], ['arc', 35, 30, 14, 14, 270, 450], [14, 44], [37, 44], ['arc', 37, 59.5, 15, 15.5, 270, 450], [14, 75]]] },
    C: { w: 62, s: [[[50, 22], ['arc', 32, 45, 20, 29, 325, 35]]] },
    D: { w: 66, s: [[[15, 75], [15, 16], [32, 16], ['arc', 32, 45.5, 20, 29.5, 270, 450], [15, 75]]] },
    E: { w: 58, s: [[[48, 16], [26, 16], ['arc', 26, 30, 13, 14, 270, 90], [44, 44], [26, 44], ['arc', 26, 59.5, 13, 15.5, 270, 90], [48, 75]]] },
    F: { w: 56, s: [[[48, 16], [25, 16], ['arc', 25, 30, 12, 14, 270, 180], [13, 75]], [[13, 44], [43, 44]]] },
    G: { w: 66, s: [[[50, 22], ['arc', 32, 45, 20, 29, 325, 25], [52, 47], [34, 47]]] },
    H: { w: 66, s: [[[14, 16], [14, 75]], [[52, 16], [52, 75]], [[14, 45], [52, 45]]] },
    I: { w: 30, s: [[[15, 16], [15, 75]]] },
    J: { w: 52, s: [[[39, 16], [39, 57], ['arc', 26, 57, 13, 18, 0, 180], [13, 52]]] },
    K: { w: 62, s: [[[14, 16], [14, 75]], [[50, 16], [23, 45], [51, 75]]] },
    L: { w: 54, s: [[[14, 16], [14, 59], ['arc', 27, 59, 13, 16, 180, 90], [46, 75]]] },
    M: { w: 82, s: [[[12, 75], [12, 31], ['arc', 26.5, 31, 14.5, 16, 180, 360], [41, 31], [41, 72]], [[41, 31], ['arc', 55.5, 31, 14.5, 16, 180, 360], [70, 31], [70, 75]]] },
    N: { w: 68, s: [[[14, 75], [14, 28], ['arc', 25, 28, 11, 13, 180, 335], [43, 62], ['arc', 54, 62, 11, 13, 155, 0], [65, 15]]] },
    O: { w: 66, s: [[['arc', 33, 45.5, 20, 29.5, 0, 360]]] },
    P: { w: 60, s: [[[15, 75], [15, 16], [33, 16], ['arc', 33, 31, 15, 15, 270, 450], [15, 46]]] },
    Q: { w: 68, s: [[['arc', 33, 45.5, 20, 29.5, 0, 360]], [[36, 56], ['arc', 48, 66, 8, 9, 270, 360], [56, 75]]] },
    R: { w: 64, s: [[[15, 75], [15, 16], [33, 16], ['arc', 33, 30.5, 14.5, 14.5, 270, 450], [15, 45]], [[32, 45], ['arc', 41, 56, 9, 11, 270, 360], [50, 75]]] },
    S: { w: 60, s: [[[48, 16], [24, 16], ['arc', 24, 30, 12.5, 14, 270, 90], [36, 44], ['arc', 36, 59.5, 12.5, 15.5, 270, 450], [11, 75]]] },
    T: { w: 58, s: [[[8, 16], [50, 16]], [[29, 16], [29, 75]]] },
    U: { w: 64, s: [[[13, 16], [13, 57], ['arc', 32, 57, 19, 18, 180, 0], [51, 16]]] },
    V: { w: 66, s: [[[12, 15], [22, 58], ['arc', 33, 58, 11, 17, 180, 0], [44, 58], [54, 15]]] },
    W: { w: 88, s: [[[10, 15], [16, 58], ['arc', 27.5, 58, 11.5, 17, 180, 0], [39, 26], [50.5, 58], ['arc', 62, 58, 11.5, 17, 180, 0], [73.5, 58], [78, 15]]] },
    X: { w: 64, s: [[[14, 16], [50, 75]], [[50, 16], [14, 75]]] },
    Y: { w: 64, s: [[[12, 15], [18, 36], ['arc', 32, 36, 14, 14, 180, 0], [46, 36], [52, 15]], [[32, 50], [32, 75]]] },
    Z: { w: 60, s: [[[12, 16], [42, 16], ['arc', 42, 24, 8, 8, 270, 395], [16, 67], ['arc', 16, 75, 8, 8, 145, 90], [48, 75]]] },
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
    [[17, 20], [27, 41]], // 10: DTL
    [[43, 20], [33, 41]], // 11: DTR
    [[27, 49], [17, 70]], // 12: DBL
    [[33, 49], [43, 70]], // 13: DBR
  ];
  const LCD_MAP = {
    '0': [0,1,2,5,6,7,11,12], '1': [2,6], '2': [0,2,3,4,5,7], '3': [0,2,3,4,6,7], '4': [1,2,3,4,6],
    '5': [0,1,3,4,6,7], '6': [0,1,3,4,5,6,7], '7': [0,2,6], '8': [0,1,2,3,4,5,6,7], '9': [0,1,2,3,4,6,7],
    A: [0,1,2,3,4,5,6], B: [0,2,4,6,7,8,9], C: [0,1,5,7], D: [0,2,6,7,8,9], E: [0,1,3,4,5,7], F: [0,1,3,4,5],
    G: [0,1,4,5,6,7], H: [1,2,3,4,5,6], I: [0,7,8,9], J: [2,5,6,7], K: [1,3,5,11,13], L: [1,5,7],
    M: [1,2,5,6,10,11], N: [1,2,5,6,10,13], O: [0,1,2,5,6,7], P: [0,1,2,3,4,5], Q: [0,1,2,5,6,7,13],
    R: [0,1,2,3,4,5,13], S: [0,1,3,4,6,7], T: [0,8,9], U: [1,2,5,6,7], V: [1,5,11,12],
    V: [1,5,11,12], W: [1,2,5,6,12,13], X: [10,11,12,13], Y: [10,11,9], Z: [0,7,11,12], '-': [3,4], '+': [3,4,8,9], '/': [11,12], '?': [0,2,4,9], '!': [2,6],
  };

  function resolveBaseGlyph(ch, baseGlyph, st, ov) {
    const G = getGlobal();
    const alts = (G.IRIS_GLYPH_ALTS && G.IRIS_GLYPH_ALTS[ch]) || null;
    if (ov && ov.variant && alts && alts[ov.variant]) return alts[ov.variant];

    if (st.sciFiMode === 'lcd-7seg') {
      const uCh = ch.toUpperCase();
      if (LCD_MAP[uCh]) {
        return { w: 60, s: LCD_MAP[uCh].map((idx) => LCD_SEG_COORDS[idx]) };
      }
    }
    if (st.sciFiMode === 'galactic' && GALACTIC_GLYPHS[ch]) return GALACTIC_GLYPHS[ch];
    if (st.sciFiMode === 'nasa-worm' && NASA_WORM_GLYPHS[ch]) return NASA_WORM_GLYPHS[ch];

    if ((st.scriptMode === 'casual' || st.scriptMode === 'formal') && G.IRIS_SCRIPT_GLYPHS && G.IRIS_SCRIPT_GLYPHS[ch]) {
      return G.IRIS_SCRIPT_GLYPHS[ch];
    }
    if (st.archetype === 'blackletter' && G.IRIS_BLACKLETTER_GLYPHS && G.IRIS_BLACKLETTER_GLYPHS[ch]) {
      return G.IRIS_BLACKLETTER_GLYPHS[ch];
    }

    if (alts) {
      if (st.scriptMode === 'handwritten') {
        if (ch === 'a' && alts.cursive) return alts.cursive;
        if (ch === 'g' && alts.cursive) return alts.cursive;
        if (ch === 'l' && alts.tailed) return alts.tailed;
        if (ch === 'y' && alts.curved) return alts.curved;
        if (ch === 'f' && alts.italic) return alts.italic;
      }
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
        const isHumanist = st.archetype === 'humanist';
        if (ch === 'a' && (isRoman || isGrotesque || isHumanist || st.monospace) && alts.double) return alts.double;
        if (ch === 'g' && (isRoman || isHumanist) && !st.monospace && alts.double) return alts.double;
        if (ch === 'R' && (isRoman || isGrotesque) && alts.curved) return alts.curved;
        if (ch === 'Q' && isRoman && alts.classic) return alts.classic;
        if (ch === 'I' && st.monospace && alts.barred) return alts.barred;
        if (ch === 'l' && st.monospace && alts.barred) return alts.barred;
        if (ch === 'G' && st.archetype === 'geometric' && alts.geometric) return alts.geometric;
        if (ch === 'M' && (st.archetype === 'geometric' || isHumanist) && alts.splayed) return alts.splayed;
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
      case 'comma-below': return [[[cx + 1, botY + 8], [cx - 3, botY + 17]]];
      case 'dialytika-tonos': return [[['arc', cx - 9, y - 1, 2.8, 2.8, 0, 360]], [['arc', cx + 9, y - 1, 2.8, 2.8, 0, 360]], [[cx - 1.5, y + 2], [cx + 3, y - 7]]];
      case 'tonos-before': return [[[-3, topY + 11], [3, topY]]];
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
          add('cap-right', 'Throat serif', vx, vy, { compactScale: 0.62, throatOffset: true });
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

        // 1. Steep / Vertical / Diagonal stem ends on horizontal guides
        const isDiagSerifChar = ch && 'AVWXYKvwxyk'.includes(ch);
        if (Math.abs(dy) >= Math.abs(dx) * 0.52 && (nearCap || nearX || nearBase || nearDesc)) {
          if (ch === 't' && nearCap) continue;
          if (ch === 'T' && nearCap && meetsOther) continue;
          // Skip pointed V/W/N bottom vertices where two strokes meet
          if ((ch === 'V' || ch === 'W' || ch === 'v' || ch === 'w') && nearBase) continue;
          const compactScale = isDiagSerifChar ? 0.72 : (ch === 'M' || ch === 'N') ? 0.80 : 1;

          if (nearCap || nearX) {
            if (isLower && !isDiagSerifChar) {
              add('head-left', 'Top head serif', px, py, { si, endIdx: e.idx, guideDir: -1, compactScale });
            } else if (ch && leftWallCaps.includes(ch) && px < 24) {
              add('cap-left', 'Top-left heel serif', px, py, { si, endIdx: e.idx, guideDir: -1, compactScale });
            } else if (ch === 'M' || ch === 'М' || ch === 'Μ') {
              add(px < 35 ? 'cap-left' : 'cap-right', 'Top serif', px, py, { si, endIdx: e.idx, guideDir: -1, compactScale });
            } else if (ch === 'N' || ch === 'Н' || ch === 'И') {
              add(px < 35 && ch === 'N' ? 'cap-left' : 'cap-both', 'Top serif', px, py, { si, endIdx: e.idx, guideDir: -1, compactScale });
            } else if (!meetsOther || ch === 'K' || ch === 'R' || ch === 'P' || ch === 'F' || ch === 'H') {
              add('cap-both', 'Top serif', px, py, { si, endIdx: e.idx, guideDir: -1, compactScale });
            }
          } else {
            // Baseline or Descender foot
            if (isLower && ch && spurRightLower.includes(ch) && px > 28) {
              add('spur-right', 'Right foot spur', px, py, { si, endIdx: e.idx, guideDir: 1, compactScale });
            } else if (ch && leftFootOnlyCaps.includes(ch) && px < 24) {
              add('foot-left', 'Bottom-left heel serif', px, py, { si, endIdx: e.idx, guideDir: 1, compactScale });
            } else if (isLower && ch && compactLower.includes(ch)) {
              add('foot-compact', 'Foot serif', px, py, { si, endIdx: e.idx, guideDir: 1, compactScale });
            } else if (!meetsOther || (ch && leftWallCaps.includes(ch))) {
              add('foot-both', 'Foot serif', px, py, { si, endIdx: e.idx, guideDir: 1, compactScale });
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

    // All-caps & Small-caps substitution for lowercase a-z
    let isSmallCap = false;
    if (st.allCaps && baseCh >= 'a' && baseCh <= 'z' && G.IRIS_GLYPHS && G.IRIS_GLYPHS[baseCh.toUpperCase()]) {
      baseCh = baseCh.toUpperCase();
      baseG = G.IRIS_GLYPHS[baseCh];
    } else if (st.smallCaps && baseCh >= 'a' && baseCh <= 'z' && G.IRIS_GLYPHS && G.IRIS_GLYPHS[baseCh.toUpperCase()]) {
      baseCh = baseCh.toUpperCase();
      baseG = G.IRIS_GLYPHS[baseCh];
      isSmallCap = true;
    }

    const g = resolveBaseGlyph(baseCh, baseG, st, ov);
    if (!g || !g.s) return { polys: [], adv: 34 * st.widthScale + st.spacing, anchors: [] };

    const isScript = Boolean((st.scriptMode === 'casual' || st.scriptMode === 'formal') && G.IRIS_SCRIPT_GLYPHS && G.IRIS_SCRIPT_GLYPHS[baseCh] === g);
    const isHandwritten = st.scriptMode === 'handwritten';
    const isBlackletter = st.archetype === 'blackletter';
    const isLower = !isSmallCap && baseCh.toLowerCase() === baseCh && baseCh.toUpperCase() !== baseCh;

    // Vertical proportional mapping (x-height, ascender, descender, small-caps, crossbar)
    const xScale = isScript ? 1.0 : (st.xHeightScale || 1.0);
    const ascScale = st.ascenderScale || 1.0;
    const descScale = st.descenderScale || 1.0;
    const xTop = isSmallCap ? 33 : Math.max(25, Math.min(52, BASELINE - 33 * xScale));
    const ascTop = Math.max(3, BASELINE - 60 * ascScale);
    const yTopCap = isSmallCap ? xTop : (isLower ? ascTop : 15);
    const yDesc = BASELINE + 20 * descScale;
    const mapY = (y) => {
      if (isSmallCap) return BASELINE - ((BASELINE - y) * (BASELINE - xTop)) / 60;
      if (isScript) return y > 75 ? 75 + (y - 75) * descScale : y;
      if (y <= 15) return isLower ? ascTop - (15 - y) : y;
      if (y <= 42) {
        const topRef = isLower ? ascTop : 15;
        return topRef + ((y - 15) * (xTop - topRef)) / 27;
      }
      if (y <= 75) return xTop + ((y - 42) * (75 - xTop)) / 33;
      return 75 + (y - 75) * descScale;
    };

    const roundMult = (!isScript && !isBlackletter && st.roundness && st.roundness !== 1 && 'OCGQocbdpqe0'.includes(baseCh)) ? st.roundness : 1;
    const effGw = g.w * (roundMult > 1 ? 1 + (roundMult - 1) * 0.72 : roundMult < 1 ? 1 + (roundMult - 1) * 0.5 : 1);
    const ws = st.monospace ? st.widthScale * (58 / Math.max(42, effGw)) : st.widthScale;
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
      if (roundMult !== 1 && rx >= 10) {
        const nrx = rx * roundMult;
        cx += (nrx - rx) * 0.65;
        rx = nrx;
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
        } else if ((baseCh === 'S' || baseCh === 's') && Math.abs(a0 - 335) < 8) {
          a0 = effAp === 'closed' ? 354 : 320;
        } else if ((baseCh === 'S' || baseCh === 's') && Math.abs(a1 - 515) < 8) {
          a1 = effAp === 'closed' ? 534 : 500;
        }
      }
      return ['arc', cx, cy, rx, ry, a0, a1];
    };

    const wBase = Math.max(1.2, st.weight * (st.weightScale || 1) * (g.k || 1));

    const effChamfer = Math.max(
      st.cornerChamfer || 0,
      st.sciFiMode === 'cyber-chamfer' ? 0.82 : st.sciFiMode === 'galactic' ? 0.34 : 0
    );

    // Expand skeleton strokes (preserving i/j tittles free of x-height squashing!)
    const strokes = [];
    const tittles = [];
    g.s.forEach((rawS, si) => {
      if (ov && ov.hiddenStrokes && ov.hiddenStrokes[si]) return;
      // Detect circular/diamond tittle dot on i, j, і, ј
      if (!isBlackletter && rawS.length === 1 && Array.isArray(rawS[0]) && rawS[0][0] === 'arc' && rawS[0][3] <= 4.5 && rawS[0][2] < 32 && Math.abs(rawS[0][6] - rawS[0][5]) >= 355) {
        const tCx = rawS[0][1] * ws + monoShiftX;
        const tR = Math.max(2.2, wBase * 0.52);
        const stemOuterTop = xTop - (st.cap === 'butt' || st.serif ? wBase * 0.48 : wBase * 0.5);
        const tCy = isScript ? rawS[0][2] : Math.max(3.5 + tR, stemOuterTop - Math.max(7.2, wBase * 0.95) - tR);
        tittles.push({ cx: tCx, cy: tCy, r: tR });
        return;
      }
      let items = rawS.map(tweakArcItem);
      if (st.stencil && items.length === 1 && Array.isArray(items[0]) && items[0][0] === 'arc' && Math.abs(items[0][6] - items[0][5]) >= 355) {
        const [, cx, cy, rx, ry] = items[0];
        const s1 = expand([['arc', cx, cy, rx, ry, 102, 258]], effChamfer);
        const s2 = expand([['arc', cx, cy, rx, ry, -78, 78]], effChamfer);
        strokes.push({ pts: s1.pts.map(([x, y]) => [x * ws + monoShiftX, mapY(y)]), closed: false, si });
        strokes.push({ pts: s2.pts.map(([x, y]) => [x * ws + monoShiftX, mapY(y)]), closed: false, si });
        return;
      }
      const e = expand(items, effChamfer);
      const isHorizMid = !e.closed && e.pts.length === 2 && Math.abs(e.pts[0][1] - e.pts[1][1]) < 1 && e.pts[0][1] > 32 && e.pts[0][1] < 60;
      const cbShift = isHorizMid ? (st.crossbarShift || 0) : 0;
      strokes.push({
        pts: e.pts.map(([x, y]) => [x * ws + monoShiftX, mapY(y) + cbShift]),
        closed: e.closed,
        si,
      });
    });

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
    // Punctuation, symbols and small figures never take serifs
    const takesSerifs = /[\p{L}\p{N}]/u.test(baseCh || 'A') && !(g.k < 0.7);
    const rawAnchors = (isScript || isHandwritten || !takesSerifs) ? [] : detectAnchors(strokes, baseCh, xTop, yTopCap, BASELINE, yDesc, isLower);

    // Outer baseline & cap-height alignment: align steep open stem ends flush with horizontal stroke outer bounds
    const alignExt = !(isScript || isHandwritten) && (st.cap === 'butt' || st.serif || st.stemFlare > 0.05) ? horizW * 0.48 : 0;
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

    // Stroke the main skeleton with calligraphic rotated pen contrast + Roman diagonal ductus!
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
    const effCap = (isScript || isHandwritten) ? 'round' : st.stencil ? 'butt' : st.cap;
    const effJoin = (isScript || isHandwritten) ? 'round' : st.join;
    const isLcdChar = st.sciFiMode === 'lcd-7seg' && LCD_MAP[baseCh.toUpperCase()];
    const useRomanDuctus = !isLcdChar && cVal >= 0.22 && !st.reverseContrast && !isScript && !isHandwritten && !isBlackletter && baseCh && 'AMNVWXYKvwxyk'.includes(baseCh);
    const thinDiagW = Math.max(1.5, wBase * (1 - cVal * 0.80));

    if (isLcdChar) {
      const lcdHalf = Math.max(1.8, Math.min(3.4, wBase * 0.34));
      for (const s of strokes) {
        if (s.pts.length >= 2) polys.push(lcdSegmentPoly(s.pts[0], s.pts[s.pts.length - 1], lcdHalf));
      }
    } else {
      for (const s of strokes) {
      if (useRomanDuctus && !s.closed && s.pts.length >= 2 && s.pts.length <= 6) {
        // True Latin broad-nib ductus: down-right (\) and right-stem downstrokes are full stemW; upstrokes (/, M-left, N-stems) are thin!
        for (let segIdx = 0; segIdx < s.pts.length - 1; segIdx++) {
          const p0 = s.pts[segIdx], p1 = s.pts[segIdx + 1];
          const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
          let segW = wBase;
          if (Math.abs(dy) < 1.5) {
            segW = horizW;
          } else if (Math.abs(dx) < 2.0) {
            // Vertical stem: on M (left stem dy<0) and N (both stems dy<0), upstroke is thin; on K/k/Y stem (dy>0), downstroke is thick!
            segW = dy < 0 ? thinDiagW : wBase;
          } else {
            // Diagonal: down-right (dx > 0 && dy > 0) is thick; up-right (dy < 0) or down-left (dx < 0) is thin!
            segW = (dx > 0 && dy > 0) ? wBase : thinDiagW;
          }
          polys.push(...strokePolys([p0, p1], false, segW, effCap, effJoin));
          // Clean fitted bridge at thin-thick apexes (A, M, N, V, W) without protruding corner rectangles
          if (segIdx > 0) {
            const apexR = Math.min(wBase, thinDiagW) * 0.45;
            if (effJoin === 'round') polys.push(orient(circle(p0[0], p0[1], apexR, 14), true));
          }
        }
        // Record local endpoint stem thickness on matching anchors so thin legs get delicate serifs!
        for (const a of rawAnchors) {
          if (a.si === s.si) {
            const isStart = a.endIdx === 0;
            const p0 = isStart ? s.pts[0] : s.pts[s.pts.length - 2];
            const p1 = isStart ? s.pts[1] : s.pts[s.pts.length - 1];
            const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
            const isThick = Math.abs(dx) < 2 ? dy > 0 : (dx > 0 && dy > 0);
            a.localW = isThick ? wBase : thinDiagW;
          }
        }
      } else {
        polys.push(...strokeWithContrast(s.pts, s.closed, wBase, effCap, effJoin));
      }
    }
    }

    // Render crisp, un-squashed i / j tittle dots (round, square, or diamond!)
    const effTittle = isBlackletter ? 'diamond' : (st.tittleStyle || 'round');
    for (const td of tittles) {
      const r = td.r;
      if (effTittle === 'square') {
        polys.push(orient([[td.cx - r, td.cy - r], [td.cx + r, td.cy - r], [td.cx + r, td.cy + r], [td.cx - r, td.cy + r]], true));
      } else if (effTittle === 'diamond') {
        const dr = r * 1.25;
        polys.push(orient([[td.cx, td.cy - dr], [td.cx + dr * 0.9, td.cy], [td.cx, td.cy + dr], [td.cx - dr * 0.9, td.cy]], true));
      } else {
        polys.push(orient(circle(td.cx, td.cy, r, 18), true));
      }
    }

    // Add active serifs, beaks, ball terminals, or Optima/Cinzel stem flares! Scale serifs proportionally for narrow condensed & small-cap widths.
    const serifMonoScale = (st.monospace
      ? Math.min(0.88, ws * 0.85)
      : Math.min(1.12, Math.max(0.58, 0.24 + 0.76 * ws))) * (isSmallCap ? 0.72 : 1);
    const uiAnchors = [];
    for (const a of rawAnchors) {
      const defaultOn = a.kind === 'ball'
        ? (st.terminalBalls && st.terminalBalls !== 'none')
        : Boolean(st.serif && !st.stencil);
      const ovVal = ov && ov.serifs && typeof ov.serifs[a.id] === 'boolean' ? ov.serifs[a.id] : undefined;
      const active = ovVal !== undefined ? ovVal : defaultOn;
      if (active) {
        polys.push(...buildSerifPolys(a, st, stemW, horizW, serifMonoScale));
      } else if (!st.serif && !st.stencil && st.stemFlare > 0.05 && (a.kind.startsWith('cap') || a.kind.startsWith('foot'))) {
        // Subtle Optima / Albertus concave terminal flare!
        const flareSt = Object.assign({}, st, {
          serifStyle: 'bracketed',
          serifLen: 1.5 + st.stemFlare * 3.2,
          serifThick: 0.25,
          bracketSize: 1.35,
        });
        polys.push(...buildSerifPolys(a, flareSt, stemW, horizW, serifMonoScale));
      }
      uiAnchors.push({ id: a.id, kind: a.kind, label: a.label, x: a.x, y: a.y, active, defaultOn, overridden: ovVal !== undefined });
    }

    // Attach parametric diacritic marks for Latin Extended characters
    if (accentSpec) {
      const accentName = accentSpec[1];
      const topGuide = (isLower && baseCh !== 'b' && baseCh !== 'd' && baseCh !== 'h' && baseCh !== 'k' && baseCh !== 'l' && baseCh !== 't') ? xTop : yTopCap;
      const dCx = st.monospace ? 30 * st.widthScale : (effGw * ws) / 2;
      const dStrokes = diacriticStrokes(accentName, dCx, topGuide - alignExt, BASELINE + alignExt);
      const dw = Math.max(2, wBase * 0.72);
      for (const ds of dStrokes) {
        const de = expand(ds);
        polys.push(...strokeWithContrast(de.pts, de.closed, dw, st.cap === 'butt' ? 'butt' : 'round', 'round'));
      }
    }

    // Star Wars / Galactic horizontal terminal ligature spurs (spurBar > 0 or sciFiMode === 'galactic'):
    // Extend ONLY genuine horizontal arms/caps flush along cap/baseline (never slap boxes onto diagonal feet or vertical backs!)
    const effSpur = Math.max(st.spurBar || 0, st.sciFiMode === 'galactic' ? 7.5 : 0);
    if (effSpur > 0.2 && !isScript && !isHandwritten) {
      const barH = Math.max(2.2, horizW);
      const topOuter = yTopCap - horizW * 0.5;
      const botOuter = BASELINE + horizW * 0.5;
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

    // Vertical wedge / perspective taper (Star Wars crawl perspective, Superhero top-flare, 70s Groovy bell-bottom!)
    if (st.taper && Math.abs(st.taper) > 0.01) {
      const gCenter = st.monospace ? 30 * st.widthScale : (effGw * ws) / 2;
      for (let pi = 0; pi < polys.length; pi++) {
        polys[pi] = orient(polys[pi].map(([x, y]) => {
          const factor = Math.max(0.45, 1 + st.taper * ((45 - y) / 36));
          return [gCenter + (x - gCenter) * factor, y];
        }), area(polys[pi]) >= 0);
      }
    }

    // Apply generative glyph effects: 8-bit Pixel, Boolean Hollow Outline (Star Wars Hollow!), Medial Inline (Tron/Jurassic!), Horizon Speed-Cut (Blade Runner!)
    let finalGlyphPolys = polys;
    if (st.sciFiMode === 'pixel-8bit' || st.pixelMode) {
      finalGlyphPolys = pixelizePolys(finalGlyphPolys, 4.2);
    } else if (st.glyphEffect === 'outline') {
      finalGlyphPolys = unionEffectPolys(finalGlyphPolys, 'outline', Math.max(1.5, Math.min(2.2, wBase * 0.20)));
    } else if (st.glyphEffect === 'inline') {
      finalGlyphPolys = unionEffectPolys(finalGlyphPolys, 'inline', Math.max(2.1, wBase * 0.26));
    } else if (st.glyphEffect === 'horizon-cut') {
      const cutMid = isLower ? (xTop + BASELINE) * 0.5 : 42;
      finalGlyphPolys = sliceHorizonCut(finalGlyphPolys, [[cutMid - 2.6, cutMid + 1.4], [cutMid + 4.2, cutMid + 6.0]]);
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
    const extra = isScript || st.monospace ? 0 : Math.max(0, wBase - 8);
    let out = move(finalGlyphPolys, extra / 2 + leftPad, bounceY);
    const totalSlant = (st.slant || 0) + (st.italic ? (st.italicAngle || 12) : 0);
    if (totalSlant) {
      const tanS = Math.tan(totalSlant * RAD);
      out = xf(out, (x, y) => [x + (BASELINE - y) * tanS, y]);
      for (const ua of uiAnchors) {
        ua.x = ua.x + extra / 2 + leftPad + (BASELINE - ua.y) * tanS;
      }
    } else if (extra || leftPad) {
      for (const ua of uiAnchors) ua.x += extra / 2 + leftPad;
    }

    // On Star Wars galactic spurs, keep tight tracking so neighbor spurs bridge cleanly!
    const spurKern = effSpur > 2 ? -Math.min(1.6, effSpur * 0.16) : 0;
    const adv = st.monospace
      ? 60 * st.widthScale + st.spacing
      : effGw * ws + extra + leftPad + rightOver + spurKern + (isScript ? st.spacing * 0.35 : st.spacing);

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
          const parsed = parseSvgPath(sh[1], typeof sh[2] === 'number' ? sh[2] : 24, typeof sh[3] === 'number' ? sh[3] : 24);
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

    const priMergedCuts = priCutouts.length ? booleanUnionCutouts(priCutouts) : [];
    const secMergedCuts = secCutouts.length ? booleanUnionCutouts(secCutouts) : [];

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
