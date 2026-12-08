/*
 * Liquid glass tab bar — shared core (canvas demo + React Native Skia component).
 *
 * On a tab change the selection pill lifts off the bar and turns into a clear lens (≈0.1 s), its leading
 * edge springs to the new tab and overshoots (ω 15.5, ζ 0.55) while the trailing edge follows critically
 * damped (ω 13, ζ 1). When the target is the first / last tab, the overshoot pushes a liquid nose out of
 * the bar end. The whole bar swells 3.4 % while the lens is up; content under the lens is magnified 1.1×
 * and gets a red / blue chromatic fringe near the rim. After 0.22 s the lens settles back into a pill.
 *
 * Every moving value is a pure function of (state, t). frame() returns plain numbers + SVG path strings;
 * renderers (canvas in demo.html, Skia in LiquidGlassTabBar.tsx) only draw them. Functions are
 * Reanimated worklets so the RN component evaluates them on the UI thread.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TabCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var T = {
    leadW: 15.5, leadZ: 0.55, trailW: 13, trailZ: 1.0, leadCap: 1.06,
    bulgeK: 0.75, bulgeMax: 0.36, // × bar radius
    liftUp: 0.1, liftDown: 0.06, liftColor: 0.12, hold: 0.22,
    swell: 0.034, mag: 0.1, settle: 1.1,
    lensGrowX: 3, lensGrowUp: 2.9, lensGrowDown: 5.2,
    fringeDx: 1.5, fringeScale: 1.14, fringeA: 0.38, bandInset: 6,
  };

  function clamp01(x) {
    'worklet';
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }
  function lerp(a, b, k) {
    'worklet';
    return a + (b - a) * k;
  }
  function sstep(a, b, v) {
    'worklet';
    var x = clamp01((v - a) / (b - a));
    return x * x * (3 - 2 * x);
  }
  // step response of a damped spring released from rest: 0 → 1
  function spring(t, w, z) {
    'worklet';
    if (t <= 0) return 0;
    if (z < 1) {
      var wd = w * Math.sqrt(1 - z * z);
      return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
    }
    return 1 - (1 + w * t) * Math.exp(-w * t);
  }
  function n2(v) {
    'worklet';
    return Math.round(v * 100) / 100;
  }

  /** Layout for a bar of `count` tabs between x0 and x1, centred on cy, radius r. */
  function layout(count, x0, x1, cy, r, inset) {
    'worklet';
    var cell = (x1 - x0 - 2 * inset) / count, pills = [], centers = [];
    for (var i = 0; i < count; i++) {
      pills.push([x0 + inset + i * cell, x0 + inset + (i + 1) * cell]);
      centers.push(x0 + inset + (i + 0.5) * cell);
    }
    return { n: count, x0: x0, x1: x1, cy: cy, r: r, inset: inset, cell: cell, pills: pills, centers: centers };
  }

  function rrect(x0, y0, x1, y1, r) {
    'worklet';
    var w = x1 - x0, h = y1 - y0;
    r = Math.min(r, w / 2, h / 2);
    return 'M' + n2(x0 + r) + ' ' + n2(y0) + 'H' + n2(x1 - r) + 'A' + n2(r) + ' ' + n2(r) + ' 0 0 1 ' + n2(x1) + ' ' + n2(y0 + r) +
      'V' + n2(y1 - r) + 'A' + n2(r) + ' ' + n2(r) + ' 0 0 1 ' + n2(x1 - r) + ' ' + n2(y1) + 'H' + n2(x0 + r) +
      'A' + n2(r) + ' ' + n2(r) + ' 0 0 1 ' + n2(x0) + ' ' + n2(y1 - r) + 'V' + n2(y0 + r) + 'A' + n2(r) + ' ' + n2(r) + ' 0 0 1 ' + n2(x0 + r) + ' ' + n2(y0) + 'Z';
  }

  // ── bar outline: stadium smooth-unioned with a nose pulled out of the end the lens hits (SDF iso-contour)
  var K_NOSE = 7;
  function noseH(r, b) {
    'worklet';
    return r * (1 - 0.47 * clamp01(b / 7));
  }
  function sdCapsule(px, py, ax, bx, cy, r) {
    'worklet';
    var qx = px < ax ? px - ax : px > bx ? px - bx : 0;
    return Math.sqrt(qx * qx + (py - cy) * (py - cy)) - r;
  }
  function smin(a, b, k) {
    'worklet';
    var h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  }
  function barSDF(g, px, py) {
    'worklet';
    var d = sdCapsule(px, py, g.x0 + g.r, g.x1 - g.r, g.cy, g.r);
    if (g.bl > 0.01) { var hl = noseH(g.r, g.bl); d = smin(d, sdCapsule(px, py, g.x0 - g.bl + hl, g.x0 + g.r, g.cy, hl), K_NOSE); }
    if (g.br > 0.01) { var hr = noseH(g.r, g.br); d = smin(d, sdCapsule(px, py, g.x1 - g.r, g.x1 + g.br - hr, g.cy, hr), K_NOSE); }
    return d;
  }
  function capPts(g, cx, a0, a1, N) {
    'worklet';
    var pts = [];
    for (var i = 0; i <= N; i++) {
      var th = a0 + (a1 - a0) * (i / N), ux = Math.cos(th), uy = Math.sin(th);
      var lo = 0, hi = g.r + Math.max(g.bl, g.br) + 12;
      for (var k = 0; k < 22; k++) { var m = (lo + hi) / 2; if (barSDF(g, cx + ux * m, g.cy + uy * m) < 0) lo = m; else hi = m; }
      pts.push([cx + ux * lo, g.cy + uy * lo]);
    }
    return pts;
  }
  function crSeg(P) {
    'worklet';
    var d = '';
    for (var i = 1; i < P.length - 2; i++) {
      var p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
      d += 'C' + n2(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + n2(p1[1] + (p2[1] - p0[1]) / 6) + ' ' +
        n2(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + n2(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + n2(p2[0]) + ' ' + n2(p2[1]);
    }
    return d;
  }
  function barPath(g) {
    'worklet';
    if (g.bl < 0.05 && g.br < 0.05) return rrect(g.x0, g.cy - g.r, g.x1, g.cy + g.r, g.r);
    var N = 14;
    var R = capPts(g, g.x1 - g.r, -Math.PI / 2, Math.PI / 2, N);
    var Lp = capPts(g, g.x0 + g.r, Math.PI / 2, 1.5 * Math.PI, N);
    var sR = R[1][0] - R[0][0], sL = Lp[1][0] - Lp[0][0];
    var d = 'M' + n2(g.x0 + g.r) + ' ' + n2(g.cy - g.r) + 'L' + n2(R[0][0]) + ' ' + n2(R[0][1]);
    d += crSeg([[R[0][0] - sR, R[0][1]]].concat(R, [[R[N][0] - sR, R[N][1]]]));
    d += 'L' + n2(Lp[0][0]) + ' ' + n2(Lp[0][1]);
    d += crSeg([[Lp[0][0] - sL, Lp[0][1]]].concat(Lp, [[Lp[N][0] - sL, Lp[N][1]]]));
    return d + 'Z';
  }

  // ── state
  function create(index) {
    'worklet';
    return { tab: index, sw: null };
  }
  /** Display model at time t. */
  function frame(st, L, t) {
    'worklet';
    var P = L.pills[st.tab];
    var x0 = P[0], x1 = P[1], lift = 0, liftC = 0, swell = 0, bl = 0, br = 0, active = false;
    var sw = st.sw;
    if (sw && t - sw.t < T.settle) {
      active = true;
      var tau = t - sw.t;
      var pl = spring(tau, T.leadW, T.leadZ), pt = spring(tau, T.trailW, T.trailZ);
      var up = sw.lift0 + (1 - sw.lift0) * sstep(0, T.liftUp, tau);
      lift = up * (1 - sstep(T.hold, T.hold + T.liftDown, tau));
      liftC = up * (1 - sstep(T.hold, T.hold + T.liftColor, tau));
      swell = T.swell * lift * (1 - 0.7 * sstep(0.06, 0.22, tau));
      var travel = Math.abs(sw.b1 - sw.a1);
      var bulge = sw.end ? Math.min(T.bulgeMax * L.r, T.bulgeK * Math.max(0, pl - 1) * travel) : 0;
      if (sw.dir > 0) { x1 = lerp(sw.a1, sw.b1, Math.min(pl, T.leadCap)); x0 = lerp(sw.a0, sw.b0, pt); br = bulge; }
      else { x0 = lerp(sw.a0, sw.b0, Math.min(pl, T.leadCap)); x1 = lerp(sw.a1, sw.b1, pt); bl = bulge; }
    }
    // bar (swells about its centre)
    var sc = 1 + swell, ocx = (L.x0 + L.x1) / 2;
    var g = { x0: ocx - (ocx - L.x0) * sc, x1: ocx + (L.x1 - ocx) * sc, cy: L.cy, r: L.r * sc, bl: bl * sc, br: br * sc };
    // selection rect: pill at rest, a slightly larger lens while lifted
    var sy0 = L.cy - L.r + L.inset - T.lensGrowUp * lift, sy1 = L.cy + L.r - L.inset + T.lensGrowDown * lift;
    var sx0 = x0 - T.lensGrowX * lift, sx1 = x1 + T.lensGrowX * lift;
    sx1 = Math.min(sx1, g.x1 - L.inset + T.lensGrowX * lift + g.br);
    sx0 = Math.max(sx0, g.x0 + L.inset - T.lensGrowX * lift - g.bl);
    var rr = (sy1 - sy0) / 2;
    var selD = rrect(sx0, sy0, sx1, sy1, rr);
    var bi = T.bandInset;
    return {
      active: active,
      lift: lift,
      liftC: liftC,
      rawX0: x0,
      rawX1: x1,
      scale: sc,
      ox: ocx,
      oy: L.cy,
      mag: 1 + T.mag * lift,
      bar: { d: barPath(g), x0: g.x0 - g.bl, x1: g.x1 + g.br, y0: g.cy - g.r, y1: g.cy + g.r },
      sel: { d: selD, x0: sx0, y0: sy0, x1: sx1, y1: sy1, r: rr, pillA: 1 - liftC, lensA: liftC },
      band: lift > 0.02 ? selD + rrect(sx0 + bi, sy0 + bi, sx1 - bi, sy1 - bi, rr - bi) : '',
      bandInner: rrect(sx0 + bi, sy0 + bi, sx1 - bi, sy1 - bi, rr - bi),
      fringeA: T.fringeA * lift,
    };
  }

  // select() calls frame(): keep frame() above it. The Reanimated worklets Babel plugin turns worklet
  // function declarations into consts in source order, so a call to a later one fails at load (TDZ).
  /** Start a switch to `to` at time t (seconds). Interrupts cleanly from wherever the lens is. */
  function select(st, L, to, t) {
    'worklet';
    if (to === st.tab && !st.sw) return;
    var cur = frame(st, L, t);
    var b = L.pills[to];
    var dir = to > st.tab ? 1 : to < st.tab ? -1 : (cur.sel.x0 + cur.sel.x1) / 2 < (b[0] + b[1]) / 2 ? 1 : -1;
    st.sw = { t: t, a0: cur.rawX0, a1: cur.rawX1, b0: b[0], b1: b[1], dir: dir, lift0: cur.lift, end: to === 0 || to === L.n - 1 };
    st.tab = to;
  }

  return { T: T, layout: layout, create: create, select: select, frame: frame, spring: spring, rrect: rrect };
});
