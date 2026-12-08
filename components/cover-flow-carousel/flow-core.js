/*
 * Cover flow carousel — shared core (web demo + React Native component).
 *
 * Each card carries its own perspective: translateX(p·spacing) perspective(750) rotateY(−27°·p) scale(1 − 0.053|p|),
 * p = card offset from the centre in pages (clamped to ±1.6 for the turn). Side cards turn their outer edge
 * towards the viewer, shrink and drop to 0.72 opacity. The strip follows the finger 1:1; on release it
 * settles with a critically damped spring (ω = 10) one page in the flick direction if the release speed is
 * over 0.6 pages/s, otherwise to the nearest card. The active dot becomes a pill that slides as one piece
 * (0.27 s, cubic-bezier(.45,0,.4,1)) once the strip has come to rest.
 *
 * Functions marked 'worklet' are safe on the Reanimated UI thread.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FlowCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FLOW = { spacing: 0.94, rot: 27, maxP: 1.6, scaleDrop: 0.053, persp: 750, opDrop: 0.28, opPow: 0.8, visible: 2.2 };
  var SPRING_W = 10, FLICK = 0.6, SETTLE_EPS = 0.0015, DOT_DUR = 0.27;

  function clamp(x, a, b) {
    'worklet';
    return x < a ? a : x > b ? b : x;
  }
  function mod(a, n) {
    'worklet';
    return ((a % n) + n) % n;
  }
  // signed offset (pages) of card i from the centre, wrapped into [−n/2, n/2)
  function offset(i, scroll, n) {
    'worklet';
    return mod(i - scroll + n / 2, n) - n / 2;
  }
  // card transform for offset p; tx in card widths (multiply by the card width)
  function tile(p) {
    'worklet';
    var ap = Math.min(Math.abs(p), FLOW.maxP);
    return {
      tx: p * FLOW.spacing,
      ry: -FLOW.rot * clamp(p, -FLOW.maxP, FLOW.maxP),
      k: 1 - FLOW.scaleDrop * ap,
      op: 1 - FLOW.opDrop * Math.pow(Math.min(ap, 1), FLOW.opPow),
      z: Math.round(100 - Math.abs(p) * 10),
    };
  }
  // where to settle after a release: scroll (pages), v (pages/s), start = page under the finger at grab
  function target(scroll, v, start) {
    'worklet';
    var t;
    if (Math.abs(v) > FLICK) t = v > 0 ? Math.floor(scroll) + 1 : Math.ceil(scroll) - 1;
    else t = Math.round(scroll);
    if (Math.abs(scroll - start) > 1.5) return Math.round(scroll); // long drags snap to nearest
    return clamp(t, start - 1, start + 1);
  }
  // exact critically damped step (ω = SPRING_W) towards target
  function step(s, dt) {
    var x0 = s.scroll - s.target, v0 = s.v, w = SPRING_W, e = Math.exp(-w * dt);
    s.scroll = s.target + (x0 + (v0 + w * x0) * dt) * e;
    s.v = (v0 - (v0 + w * x0) * w * dt) * e;
    return Math.abs(s.scroll - s.target) < SETTLE_EPS && Math.abs(s.v) < 0.05;
  }
  function bez(x1, y1, x2, y2, x) {
    'worklet';
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    var lo = 0, hi = 1, u = x;
    for (var i = 0; i < 30; i++) {
      u = (lo + hi) / 2;
      var bx = 3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u;
      if (bx < x) lo = u; else hi = u;
    }
    return 3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u;
  }
  function dotEase(k) {
    'worklet';
    return bez(0.45, 0, 0.4, 1, k);
  }
  // pagination: n − 1 dots plus one pill, in a row starting at 0. Returns x of the pill and of each dot.
  function dots(active, n, pitch) {
    'worklet';
    var a = mod(active, n), out = { pill: a * pitch, dots: [] };
    for (var j = 0; j < n - 1; j++) {
      var s = j < a ? j : j + 1;
      out.dots.push(s * pitch + (s > a ? pitch : 0));
    }
    return out;
  }

  return { FLOW: FLOW, SPRING_W: SPRING_W, FLICK: FLICK, SETTLE_EPS: SETTLE_EPS, DOT_DUR: DOT_DUR,
    clamp: clamp, mod: mod, offset: offset, tile: tile, target: target, step: step, dotEase: dotEase, dots: dots };
});
