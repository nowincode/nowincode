/*
 * Tick gauge fill — shared core (web demo + React Native Skia component).
 *
 * A half-ring of round-capped ticks (45 by default, sweeping 184.6° → −4.6°, i.e. a touch past a
 * semicircle) lights up tick by tick to the target value while the figure in the middle counts up in step.
 * Fill progress p = easeOutCubic((t − 0.25 s) / 1.35 s); lit = round-down(value/max · n) · p.
 * The leading tick fades in over one tick of progress (opacity = clamp(lit − i)), so the head never pops.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GaugeCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var G = { n: 45, a0: 184.6, step: -4.3, delay: 0.25, dur: 1.35 };

  function clamp01(x) {
    'worklet';
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }
  function easeOutCubic(x) {
    'worklet';
    x = clamp01(x);
    return 1 - (1 - x) * (1 - x) * (1 - x);
  }
  /** number of ticks that represent `value` out of `max` */
  function litCount(value, max, n) {
    'worklet';
    return Math.floor((value / max) * n + 1e-6);
  }
  /**
   * frame(t, value, max, n): t = seconds since the fill started.
   * → { p, lit (fractional tick count), shown (the counted figure, rounded to `decimals`) }
   */
  function frame(t, value, max, n, decimals) {
    'worklet';
    var p = easeOutCubic((t - G.delay) / G.dur);
    var k = Math.pow(10, decimals || 0);
    return { p: p, lit: litCount(value, max, n || G.n) * p, shown: Math.round(value * p * k) / k };
  }
  /** opacity of the lit layer for tick i */
  function tickOn(i, lit) {
    'worklet';
    return clamp01(lit - i);
  }
  /** tick segments around (cx, cy): [{x1, y1, x2, y2}], angle in degrees, y up */
  function ticks(cx, cy, rIn, rOut, n, a0, step) {
    n = n || G.n; a0 = a0 == null ? G.a0 : a0; step = step == null ? (G.step * (G.n - 1)) / (n - 1) : step;
    var out = [];
    for (var i = 0; i < n; i++) {
      var a = ((a0 + step * i) * Math.PI) / 180, c = Math.cos(a), s = -Math.sin(a);
      out.push({ x1: cx + c * rIn, y1: cy + s * rIn, x2: cx + c * rOut, y2: cy + s * rOut });
    }
    return out;
  }
  return { G: G, frame: frame, tickOn: tickOn, ticks: ticks, litCount: litCount, easeOutCubic: easeOutCubic };
});
