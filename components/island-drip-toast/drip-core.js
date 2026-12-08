/*
 * Island drip toast — shared core (DOM/SVG demo + React Native component).
 *
 * A drop of ink detaches from a capsule anchored at the top of the screen (a metaball neck stretches
 * and snaps), falls, lightens from the capsule colour to the toast colour, and opens into
 *   - a pill toast (lands, squashes wide, then expands — width ω 26, height ω 21.75), or
 *   - a card (falls ~83 pt, then width ω 18.25 / height ω 12.75 / centre ω 14, content fades in at 22).
 * On hide the shape collapses back to a ~16 pt drop (fast, ω 33–39), dips, then rises into the
 * capsule and is swallowed (darkening on the way up). The card variant dims the page behind it.
 * crit(dt, ω) = critically damped step response; each channel has its own start delay and ω.
 *
 * Geometry is relative to the capsule: cx = capsule centre x, top = capsule top y, h = capsule height.
 * Every function is a Reanimated worklet so the RN component runs it on the UI thread.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DripCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function clamp01(x) {
    'worklet';
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }
  function lerp(a, b, k) {
    'worklet';
    return a + (b - a) * k;
  }
  function smooth(x) {
    'worklet';
    x = clamp01(x);
    return x * x * (3 - 2 * x);
  }
  function crit(dt, w) {
    'worklet';
    if (dt <= 0) return 0;
    var x = dt * w;
    return 1 - (1 + x) * Math.exp(-x);
  }

  /**
   * Geometry for a capsule at (cx, top) of height h, a pill toast of pillW × pillH and a card of cardW × cardH
   * (card top = cardTop). Offsets keep the proportions measured on the reference.
   */
  function geometry(o) {
    'worklet';
    var r = o.h / 2, cy0 = o.top + r, bottom = o.top + o.h;
    return {
      cx: o.cx, capCy: cy0, capR: r, capBottom: bottom,
      home: cy0 + 0.27 * o.h,       // drop centre while hidden inside the capsule
      riseTo: cy0 + 0.16 * o.h,     // rise target (inside the capsule: swallowed, not parked)
      fall: bottom + 83,            // card: the free fall ends here and the expansion takes over
      pill: { w: o.pillW, h: o.pillH, cy: bottom + o.pillGap + o.pillH / 2 },
      card: { x: o.cx - o.cardW / 2, y: o.cardTop, w: o.cardW, h: o.cardH, r: o.cardR },
    };
  }

  // ── metaball neck between the capsule end (≈ circle of radius r1) and the drop
  function vec(c0, c1, a, r) {
    'worklet';
    return [c0 + Math.cos(a) * r, c1 + Math.sin(a) * r];
  }
  function f2(p) {
    'worklet';
    return p[0].toFixed(2) + ' ' + p[1].toFixed(2);
  }
  function neckPath(r1, c1x, c1y, r2, c2x, c2y) {
    'worklet';
    var handle = 2.4, v = 0.5;
    var d = Math.sqrt((c1x - c2x) * (c1x - c2x) + (c1y - c2y) * (c1y - c2y));
    var maxDist = r1 + r2 * 1.6;
    if (r2 <= 0.5 || d > maxDist || d <= Math.abs(r1 - r2)) return '';
    var u1 = 0, u2 = 0;
    if (d < r1 + r2) {
      u1 = Math.acos((r1 * r1 + d * d - r2 * r2) / (2 * r1 * d));
      u2 = Math.acos((r2 * r2 + d * d - r1 * r1) / (2 * r2 * d));
    }
    var ang = Math.atan2(c2y - c1y, c2x - c1x);
    var spread = Math.acos((r1 - r2) / d);
    var a1 = ang + u1 + (spread - u1) * v, a2 = ang - u1 - (spread - u1) * v;
    var a3 = ang + Math.PI - u2 - (Math.PI - u2 - spread) * v, a4 = ang - Math.PI + u2 + (Math.PI - u2 - spread) * v;
    var p1 = vec(c1x, c1y, a1, r1), p2 = vec(c1x, c1y, a2, r1), p3 = vec(c2x, c2y, a3, r2), p4 = vec(c2x, c2y, a4, r2);
    var total = r1 + r2;
    var dp = Math.sqrt((p1[0] - p3[0]) * (p1[0] - p3[0]) + (p1[1] - p3[1]) * (p1[1] - p3[1]));
    var d2 = Math.min(v * handle, dp / total) * Math.min(1, (d * 2) / total);
    var hp = Math.PI / 2;
    var h1 = vec(p1[0], p1[1], a1 - hp, r1 * d2), h2 = vec(p2[0], p2[1], a2 + hp, r1 * d2);
    var h3 = vec(p3[0], p3[1], a3 + hp, r2 * d2), h4 = vec(p4[0], p4[1], a4 - hp, r2 * d2);
    return 'M ' + f2(p1) + ' C ' + f2(h1) + ' ' + f2(h3) + ' ' + f2(p3) + ' L ' + f2(p4) + ' C ' + f2(h4) + ' ' + f2(h2) + ' ' + f2(p2) + ' Z';
  }
  function neck(G, cy, d) {
    'worklet';
    if (!(cy - d / 2 < G.capBottom + 22 && d < 20)) return '';
    return neckPath(G.capR, G.cx, G.capCy, d / 2, G.cx, cy);
  }

  /**
   * tau = seconds since show (negative / null → hidden), sigma = seconds since hide (null → still open).
   * Returns null when nothing is drawn, else
   *   { dim, x, y, w, h, r, lum (0 = capsule colour … 1 = toast colour), neck (SVG path or ''), op, blur }
   */
  function card(G, tau, sigma) {
    'worklet';
    if (tau == null || tau < 0) return null;
    var C = G.card;
    var dim = crit(tau - 0.01, 21.5);
    var dropCy = Math.min(G.fall, G.home + (G.fall - G.home + 20) * crit(tau - 0.03, 11));
    var dropD = 12 + 4 * smooth((tau - 0.05) / 0.2);
    var lum = crit(tau + 0.02, 13);
    var kw = crit(tau - 0.292, 18.25), kh = crit(tau - 0.322, 12.75), kc = crit(tau - 0.319, 14);
    var w = lerp(dropD, C.w, kw), h = lerp(dropD, C.h, kh);
    var cy = dropCy + (C.y + C.h / 2 - G.fall) * kc;
    var op = crit(tau - 0.325, 22);
    var blur = 1.2 * (1 - crit(tau - 0.3, 16));
    if (sigma != null && sigma >= 0) {
      op *= 1 - clamp01(sigma / 0.17);
      var sw = crit(sigma - 0.088, 33), sh = crit(sigma - 0.088, 39), sc = crit(sigma - 0.088, 37.25);
      w = lerp(w, 15.5, sw); h = lerp(h, 15.5, sh); cy = lerp(cy, G.fall - 2.5, sc);
      cy += 11 * crit(sigma - 0.332, 30);
      var kr = crit(sigma - 0.486, 27.25);
      cy = lerp(cy, G.riseTo, kr);
      var s = lerp(1, 12 / 15.5, kr); w *= s; h *= s;
      lum = Math.min(lum, 1 - Math.pow(kr, 1.4));
      dim *= 1 - crit(sigma - 0.421, 18.25);
      if (cy < G.capBottom - 4) return dim < 0.002 ? null : { dim: dim, x: 0, y: 0, w: 0, h: 0, r: 0, lum: 0, neck: '', op: 0, blur: 0 };
    }
    var d = Math.min(w, h);
    return { dim: dim, x: G.cx - w / 2, y: cy - h / 2, w: w, h: h, r: Math.min(C.r, d / 2), lum: lum, neck: neck(G, cy, d), op: clamp01(op), blur: blur };
  }

  function pill(G, tau, sigma) {
    'worklet';
    if (tau == null || tau < 0) return null;
    var P = G.pill;
    var cy = G.home + (P.cy - G.home) * crit(tau - 0.005, 16.25);
    var d0 = lerp(13, 16, smooth(tau / 0.15));
    var kw = crit(tau - 0.152, 26), kh = crit(tau - 0.137, 21.75);
    // landing squash: the drop widens before the pill expansion kicks in
    var w = lerp(d0 + 20 * smooth((tau - 0.1) / 0.07), P.w, kw), h = lerp(d0, P.h, kh);
    var lum = smooth((tau - 0.03) / 0.3) * 0.6 + clamp01((tau - 0.03) / 0.3) * 0.4;
    var op = smooth((tau - 0.17) / 0.2);
    var blur = 2.5 * (1 - smooth((tau - 0.17) / 0.2));
    if (sigma != null && sigma >= 0) {
      var fo = clamp01(sigma / 0.17);
      op *= 1 - fo; blur = Math.max(blur, 2.5 * fo);
      var sw = crit(sigma - 0.09, 37), sh = crit(sigma - 0.084, 35.25);
      w = lerp(w, 16.5, sw); h = lerp(h, 16.5, sh); cy = lerp(cy, P.cy - 1.6, crit(sigma - 0.084, 13));
      // gravity-like ease-in rise back into the capsule
      var kr = Math.pow(clamp01((sigma - 0.285) / 0.193), 2);
      cy = lerp(cy, G.riseTo, kr);
      var s = lerp(1, 12 / 16.5, kr); w *= s; h *= s;
      lum = Math.min(lum, 1 - Math.pow(kr, 1.4));
      if (cy < G.capBottom - 4) return null;
    }
    var d = Math.min(w, h);
    return { dim: 0, x: G.cx - w / 2, y: cy - h / 2, w: w, h: h, r: d / 2, lum: lum, neck: neck(G, cy, d), op: clamp01(op), blur: blur };
  }

  function frame(kind, G, tau, sigma) {
    'worklet';
    return kind === 'pill' ? pill(G, tau, sigma) : card(G, tau, sigma);
  }
  /** mix two '#rrggbb' colours */
  function mixHex(a, b, k) {
    'worklet';
    k = clamp01(k);
    var out = '#';
    for (var i = 1; i < 7; i += 2) {
      var x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16);
      var v = Math.round(x + (y - x) * k);
      out += (v < 16 ? '0' : '') + v.toString(16);
    }
    return out;
  }

  return { geometry: geometry, frame: frame, pill: pill, card: card, crit: crit, mixHex: mixHex, neckPath: neckPath };
});
