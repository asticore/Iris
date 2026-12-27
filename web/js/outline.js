/*
 * Iris outline optimizer: merges the overlapping polygons the engine draws into clean contours,
 * then fits lines and cubic curves to them. Used for everything that is exported; the on-screen
 * grid keeps the faster raw polygons.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../vendor/clipper.min.js'));
  else root.IrisOutline = factory(root.ClipperLib);
})(typeof self !== 'undefined' ? self : this, function (ClipperLib) {
  'use strict';

  const SCALE = 1000;
  const CORNER = Math.cos((25 * Math.PI) / 180);
  const TOL = 0.06; // max distance from the drawn points, in 1/100 em
  const MID_TOL = 0.17; // max distance from the middle of a drawn chord

  const SLIVER = 0.45; // specks and slits narrower than this, in 1/100 em, are dropped

  function perimeter(p) {
    let l = 0;
    for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; l += Math.hypot(q.X - p[i].X, q.Y - p[i].Y); }
    return l / SCALE;
  }

  // Drop points where the edge runs out and straight back, a spike without any width
  function noNeedles(p) {
    for (let i = 0; i < p.length && p.length > 3; i++) {
      const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length];
      const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1], l = Math.hypot(ux, uy) * Math.hypot(vx, vy);
      if (l < 1e-12 || (ux * vx + uy * vy < 0 && Math.abs(ux * vy - uy * vx) / l < 0.03)) { p.splice(i, 1); i = Math.max(-1, i - 2); }
    }
    return p;
  }

  /** Merge polygons (nonzero winding) into non-overlapping contours. */
  function union(polys) {
    const paths = [];
    for (const p of polys) {
      if (p.length < 3) continue;
      paths.push(p.map(([x, y]) => ({ X: Math.round(x * SCALE), Y: Math.round(y * SCALE) })));
    }
    if (!paths.length) return [];
    const c = new ClipperLib.Clipper();
    c.AddPaths(paths, ClipperLib.PolyType.ptSubject, true);
    const out = new ClipperLib.Paths();
    const nz = ClipperLib.PolyFillType.pftNonZero;
    c.Execute(ClipperLib.ClipType.ctUnion, out, nz, nz);
    return ClipperLib.Clipper.CleanPolygons(out, 0.025 * SCALE)
      .filter((p) => p.length >= 3 && Math.abs(ClipperLib.Clipper.Area(p)) > Math.max(0.02, SLIVER * perimeter(p) / 2) * SCALE * SCALE)
      .map((p) => noNeedles(p.map((q) => [q.X / SCALE, q.Y / SCALE])))
      .filter((p) => p.length >= 3);
  }

  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const unit = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
  const at = (b, t) => {
    const u = 1 - t, a = u * u * u, c = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
    return [a * b[0][0] + c * b[1][0] + d * b[2][0] + e * b[3][0], a * b[0][1] + c * b[1][1] + d * b[2][1] + e * b[3][1]];
  };

  function solve(pts, u, t1, t2) {
    const p0 = pts[0], p3 = pts[pts.length - 1];
    let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
    for (let i = 0; i < pts.length; i++) {
      const t = u[i], s = 1 - t;
      const b0 = s * s * s, b1 = 3 * s * s * t, b2 = 3 * s * t * t, b3 = t * t * t;
      const a1 = [t1[0] * b1, t1[1] * b1], a2 = [t2[0] * b2, t2[1] * b2];
      c00 += dot(a1, a1); c01 += dot(a1, a2); c11 += dot(a2, a2);
      const d = [
        pts[i][0] - (p0[0] * (b0 + b1) + p3[0] * (b2 + b3)),
        pts[i][1] - (p0[1] * (b0 + b1) + p3[1] * (b2 + b3)),
      ];
      x0 += dot(a1, d); x1 += dot(a2, d);
    }
    const det = c00 * c11 - c01 * c01;
    const len = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
    let l = det ? (x0 * c11 - x1 * c01) / det : 0;
    let r = det ? (c00 * x1 - c01 * x0) / det : 0;
    if (!(l > len * 0.01) || !(r > len * 0.01) || l > len * 4 || r > len * 4) l = r = len / 3;
    return [p0, [p0[0] + t1[0] * l, p0[1] + t1[1] * l], [p3[0] + t2[0] * r, p3[1] + t2[1] * r], p3];
  }

  function reparam(b, pts, u) {
    return u.map((t, i) => {
      if (i === 0 || i === u.length - 1) return t;
      const p = at(b, t), s = 1 - t;
      const d1 = [0, 1].map((k) => 3 * (s * s * (b[1][k] - b[0][k]) + 2 * s * t * (b[2][k] - b[1][k]) + t * t * (b[3][k] - b[2][k])));
      const d2 = [0, 1].map((k) => 6 * (s * (b[2][k] - 2 * b[1][k] + b[0][k]) + t * (b[3][k] - 2 * b[2][k] + b[1][k])));
      const e = sub(p, pts[i]);
      const den = dot(d1, d1) + dot(e, d2);
      return den ? Math.max(0, Math.min(1, t - dot(e, d1) / den)) : t;
    });
  }

  function worst(b, pts, u) {
    let max = 0, idx = pts.length >> 1;
    for (let i = 0; i < pts.length - 1; i++) {
      if (i) {
        const e = sub(at(b, u[i]), pts[i]), d = Math.hypot(e[0], e[1]) / TOL;
        if (d > max) { max = d; idx = i; }
      }
      const ch = sub(pts[i + 1], pts[i]), L = Math.hypot(ch[0], ch[1]);
      if (L > 1) {
        const m = at(b, (u[i] + u[i + 1]) / 2), v = sub(m, pts[i]);
        const d = Math.abs(v[0] * ch[1] - v[1] * ch[0]) / L / MID_TOL;
        if (d > max) { max = d; idx = i || 1; }
      }
    }
    return [max, Math.max(1, Math.min(pts.length - 2, idx))];
  }

  function fit(pts, t1, t2, out) {
    if (pts.length === 2) { out.push(['L', pts[1]]); return; }
    const u = [0];
    for (let i = 1; i < pts.length; i++) u.push(u[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = u[u.length - 1] || 1;
    let us = u.map((v) => v / total);
    let b = solve(pts, us, t1, t2);
    let [err, split] = worst(b, pts, us);
    for (let i = 0; i < 4 && err > 1 && err < 16; i++) {
      us = reparam(b, pts, us);
      b = solve(pts, us, t1, t2);
      [err, split] = worst(b, pts, us);
    }
    if (err <= 1) { out.push(['C', b[1], b[2], b[3]]); return; }
    const mid = unit(sub(pts[split - 1], pts[split + 1]));
    fit(pts.slice(0, split + 1), t1, mid, out);
    fit(pts.slice(split), [-mid[0], -mid[1]], t2, out);
  }

  /** One closed polygon -> { start, segs: [['L', p] | ['C', c1, c2, p]] }. */
  function fitContour(poly) {
    const n = poly.length;
    const len = [], dir = [];
    for (let i = 0; i < n; i++) {
      const v = sub(poly[(i + 1) % n], poly[i]);
      len.push(Math.hypot(v[0], v[1])); dir.push(unit(v));
    }
    const corner = poly.map((_, i) => dot(dir[(i - 1 + n) % n], dir[i]) < CORNER);
    // A chord much longer than its smooth neighbours is a straight side, not a sample of a curve.
    const line = poly.map((_, i) => {
      const j = (i + 1) % n;
      const a = corner[i] ? 0 : len[(i - 1 + n) % n], b = corner[j] ? 0 : len[j];
      return len[i] > 0.4 && len[i] > 2.2 * Math.max(a, b);
    });
    const brk = [];
    for (let i = 0; i < n; i++) if (corner[i] || line[i] || line[(i - 1 + n) % n]) brk.push(i);
    if (!brk.length) brk.push(0);
    if (brk.length === 1) brk.push((brk[0] + (n >> 1)) % n);
    const segs = [];
    // Tangent at a break: along a joining straight side, else the average of both chords, else the chord itself.
    const tangent = (i) => (line[i] ? dir[i] : line[(i - 1 + n) % n] ? dir[(i - 1 + n) % n]
      : unit([dir[i][0] + dir[(i - 1 + n) % n][0], dir[i][1] + dir[(i - 1 + n) % n][1]]));
    for (let k = 0; k < brk.length; k++) {
      const a = brk[k], b = brk[(k + 1) % brk.length];
      const count = (b - a + n) % n || n;
      if (count === 1) { segs.push(['L', poly[b]]); continue; }
      const pts = [];
      for (let i = 0; i <= count; i++) pts.push(poly[(a + i) % n]);
      const t1 = corner[a] ? dir[a] : tangent(a);
      const e = corner[b] ? dir[(b - 1 + n) % n] : tangent(b);
      fit(pts, t1, [-e[0], -e[1]], segs);
    }
    return { start: poly[brk[0]], segs };
  }

  // The font, the SVG and the sprite of one icon all ask for the same polygons
  const seen = new WeakMap();
  function contours(polys) {
    if (!seen.has(polys)) seen.set(polys, union(polys).map(fitContour));
    return seen.get(polys);
  }

  const num = (v) => {
    const s = String(Math.round(v * 100) / 100);
    return s === '-0' ? '0' : s.replace(/^(-?)0\./, '$1.');
  };
  const pair = (p) => { const y = num(p[1]); return num(p[0]) + (y[0] === '-' ? '' : ' ') + y; };

  /** Polygons -> compact SVG path data. */
  function toD(polys) {
    let d = '';
    for (const c of contours(polys)) {
      d += 'M' + pair(c.start);
      const last = c.segs.length - 1;
      c.segs.forEach((s, i) => {
        if (s[0] === 'L') { if (i !== last) d += 'L' + pair(s[1]); } else d += 'C' + s.slice(1).map(pair).join(' ');
      });
      d += 'Z';
    }
    return d;
  }

  /** Polygons -> commands on an opentype.Path. map() turns engine coordinates into font units. */
  function toFontPath(polys, path, map) {
    for (const c of contours(polys)) {
      const s = map(c.start);
      path.moveTo(s[0], s[1]);
      for (const seg of c.segs) {
        const p = seg.slice(1).map(map);
        if (seg[0] === 'L') path.lineTo(p[0][0], p[0][1]);
        else path.curveTo(p[0][0], p[0][1], p[1][0], p[1][1], p[2][0], p[2][1]);
      }
      path.close();
    }
    return path;
  }

  /** The engine's own absolute M/L/C/Q/Z path data -> commands on an opentype.Path. */
  function svgToFontPath(d, path, map) {
    const re = /([MLCQZ])([^MLCQZ]*)/g;
    let m;
    while ((m = re.exec(d))) {
      const v = (m[2].match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number);
      const p = [];
      for (let i = 0; i + 1 < v.length; i += 2) p.push(map([v[i], v[i + 1]]));
      if (m[1] === 'M') path.moveTo(p[0][0], p[0][1]);
      else if (m[1] === 'L') path.lineTo(p[0][0], p[0][1]);
      else if (m[1] === 'C') path.curveTo(p[0][0], p[0][1], p[1][0], p[1][1], p[2][0], p[2][1]);
      else if (m[1] === 'Q') path.quadraticCurveTo(p[0][0], p[0][1], p[1][0], p[1][1]);
      else path.close();
    }
    return path;
  }

  return { union, contours, toD, toFontPath, svgToFontPath };
});
