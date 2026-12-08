/*
 * Border beam — shared core (Canvas 2D web demo + React Native Skia component).
 *
 * A white stroke traces a rounded-rect outline clockwise from just right of the top-centre:
 *   head  0 → 0.983 s, cubic-bezier(0.4, 0, 0.6, 1) — runs the full loop;
 *   tail  0.308 → 1.008 s, cubic-bezier(0.45, 0, 0.55, 1) — chases it, both close at the start point;
 *   the whole stroke dims 0.92 → 0.15 over the head run.
 * 26 sparks are shed just behind the head (3 burst at the start), each drifting off the edge
 * (d = D·(1 − e^(−age/0.45 s))) with a little tangential slide; they fade globally 0.78 → 2.03 s.
 * The content under the outline fades in from 1.30 s over 1.58 s, cubic-bezier(0.55, 0.1, 0.55, 1).
 *
 * Geometry: g = { x, y, w, h, r, start } (start = offset of the start point right of the top centre).
 * frame(t, g, seeds) → { head, tail (loop fractions), opacity, sparks: [{x, y, r, a}], content }.
 * Every function used per frame is a Reanimated worklet; seeds() runs once.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BeamCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var HEAD = { t0: 0, dur: 0.983, b: [0.4, 0, 0.6, 1] };
  var TAIL = { t0: 0.308, dur: 0.7, b: [0.45, 0, 0.55, 1] };
  var LINE = { a0: 0.92, a1: 0.15, width: 2.67 };
  var SPARK = { n: 26, seed: 7, tau: 0.45, dMin: 10, dMax: 120, dPow: 1.3, outward: 0.55, tangent: 16, burst: 3,
    sizes: [[0.6, 1.0, 0.9], [0.8, 1.4, 0.95], [1, 1.85, 1]], delay: 0.05, fadeIn: 0.18, fadeStart: 0.78, fadeEnd: 2.03 };
  var CONTENT = { t0: 1.3, dur: 1.58, b: [0.55, 0.1, 0.55, 1] };
  var DURATION = 2.9;

  function c01(x) {
    'worklet';
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }
  function bezier(x1, y1, x2, y2, x) {
    'worklet';
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    var t = x;
    for (var i = 0; i < 12; i++) {
      var cx = 3 * x1 * t * (1 - t) * (1 - t) + 3 * x2 * t * t * (1 - t) + t * t * t;
      var dx = 3 * x1 * (1 - t) * (1 - t) + 6 * (x2 - x1) * t * (1 - t) + 3 * (1 - x2) * t * t;
      if (Math.abs(dx) < 1e-6) break;
      t = c01(t - (cx - x) / dx);
    }
    return 3 * y1 * t * (1 - t) * (1 - t) + 3 * y2 * t * t * (1 - t) + t * t * t;
  }
  function run(seg, t) {
    'worklet';
    return bezier(seg.b[0], seg.b[1], seg.b[2], seg.b[3], (t - seg.t0) / seg.dur);
  }
  function perimeter(g) {
    'worklet';
    return 2 * (g.w - 2 * g.r) + 2 * (g.h - 2 * g.r) + 2 * Math.PI * g.r;
  }
  /** point + outward normal at arc length s, clockwise from the start point */
  function pointAt(g, s) {
    'worklet';
    var L = perimeter(g), q = (Math.PI / 2) * g.r;
    var rest = ((s % L) + L) % L;
    var sx = g.x + g.w / 2 + g.start, x = g.x, y = g.y, w = g.w, h = g.h, r = g.r;
    var segs = [
      [0, x + w - r - sx, sx, y, 1, 0], [1, q, x + w - r, y + r, -Math.PI / 2], [0, h - 2 * r, x + w, y + r, 0, 1],
      [1, q, x + w - r, y + h - r, 0], [0, w - 2 * r, x + w - r, y + h, -1, 0], [1, q, x + r, y + h - r, Math.PI / 2],
      [0, h - 2 * r, x, y + h - r, 0, -1], [1, q, x + r, y + r, Math.PI], [0, sx - (x + r), x + r, y, 1, 0],
    ];
    for (var i = 0; i < segs.length; i++) {
      var sg = segs[i];
      if (rest <= sg[1] || i === segs.length - 1) {
        if (sg[0] === 0) return [sg[2] + sg[4] * rest, sg[3] + sg[5] * rest, sg[5], -sg[4]];
        var a = sg[4] + rest / r;
        return [sg[2] + r * Math.cos(a), sg[3] + r * Math.sin(a), Math.cos(a), Math.sin(a)];
      }
      rest -= sg[1];
    }
    return [sx, y, 0, -1];
  }
  /** closed outline starting at the start point (for trimming with start/end or a dash) */
  function pathD(g) {
    var x = g.x, y = g.y, w = g.w, h = g.h, r = g.r, sx = x + w / 2 + g.start;
    var f = function (v) { return +v.toFixed(3); };
    return 'M' + f(sx) + ' ' + f(y) + 'L' + f(x + w - r) + ' ' + f(y) + 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + f(x + w) + ' ' + f(y + r) +
      'L' + f(x + w) + ' ' + f(y + h - r) + 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + f(x + w - r) + ' ' + f(y + h) +
      'L' + f(x + r) + ' ' + f(y + h) + 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + f(x) + ' ' + f(y + h - r) +
      'L' + f(x) + ' ' + f(y + r) + 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + f(x + r) + ' ' + f(y) + 'Z';
  }
  function headTimeAt(p) {
    var lo = HEAD.t0, hi = HEAD.t0 + HEAD.dur;
    for (var i = 0; i < 30; i++) { var m = (lo + hi) / 2; if (run(HEAD, m) < p) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /**
   * seeds(opts): spark seeds as [p (loop fraction), t0, D, d0, T, r, alpha].
   * opts.outward = share drifting outward (default 0.55), opts.scale scales drift distances.
   */
  function seeds(opts) {
    opts = opts || {};
    var P = SPARK, rnd = mulberry32(opts.seed || P.seed), out = [], sc = opts.scale || 1;
    var outward = opts.outward == null ? P.outward : opts.outward;
    for (var i = 0; i < P.n; i++) {
      var burst = i < P.burst, k = P.n - P.burst;
      var p = burst ? 0.002 + 0.01 * rnd() : Math.min(0.995, Math.max(0.002, (i - P.burst + 0.15 + 0.7 * rnd()) / k));
      var sign = rnd() < outward ? 1 : -1;
      if (burst) sign = outward >= 0.5 ? 1 : -1;
      var D = burst ? sign * (12 + 14 * rnd()) : sign * (P.dMin + (P.dMax - P.dMin) * Math.pow(rnd(), P.dPow));
      var u = rnd(), size = P.sizes[2];
      for (var z = 0; z < P.sizes.length; z++) if (u < P.sizes[z][0]) { size = P.sizes[z]; break; }
      out.push([p, headTimeAt(p) + P.delay, D * sc, (rnd() - 0.5) * 4,
        burst ? (i - (P.burst - 1) / 2) * 20 + (rnd() - 0.5) * 6 : (rnd() * 2 - 1) * P.tangent, size[1], size[2]]);
    }
    return out;
  }

  function frame(t, g, sd) {
    'worklet';
    var head = t <= HEAD.t0 ? 0 : run(HEAD, t);
    var tail = t <= TAIL.t0 ? 0 : run(TAIL, t);
    var on = t > HEAD.t0 && head - tail > 0.0002;
    var opacity = on ? LINE.a0 + (LINE.a1 - LINE.a0) * c01((t - HEAD.t0) / HEAD.dur) : 0;
    var sparks = [], L = perimeter(g);
    var fade = 1 - c01((t - SPARK.fadeStart) / (SPARK.fadeEnd - SPARK.fadeStart));
    if (fade > 0 && t > 0) {
      for (var i = 0; i < sd.length; i++) {
        var q = sd[i], age = t - q[1];
        if (age < 0) continue;
        var k = 1 - Math.exp(-age / SPARK.tau), pt = pointAt(g, q[0] * L);
        var d = q[3] + q[2] * k, tg = q[4] * k, tx = -pt[3], ty = pt[2];
        sparks.push({ x: pt[0] + pt[2] * d + tx * tg, y: pt[1] + pt[3] * d + ty * tg, r: q[5], a: q[6] * c01(age / SPARK.fadeIn) * fade });
      }
    }
    return { head: head, tail: tail, on: on, opacity: opacity, width: LINE.width, sparks: sparks, content: t <= CONTENT.t0 ? 0 : run(CONTENT, t) };
  }

  return { HEAD: HEAD, TAIL: TAIL, LINE: LINE, SPARK: SPARK, CONTENT: CONTENT, DURATION: DURATION,
    frame: frame, seeds: seeds, pointAt: pointAt, perimeter: perimeter, pathD: pathD, bezier: bezier };
});
