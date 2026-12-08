/*
 * Card expand to detail — shared timeline (web demo + React Native component).
 *
 * A card is the shared element: on tap it dips (×0.963), then lifts out of the list and grows into the
 * top of a detail screen. Its centre travels first (0–0.46 s), its size follows (0.06–0.53 s), both on
 * cubic-bezier(.45,.1,.6,.9); the top corners square off while the bottom corners keep a radius. The
 * card's own text fades out (0.03–0.40 s), the list behind fades (0.02–0.50 s), the detail chrome eases
 * in (0.16–0.40 s), then the detail body rises in three staggered groups (0.55 → 1.06 s).
 * Closing plays the same clock backwards at ×1.4 (≈0.76 s), so the body leaves first and the card
 * settles back into its slot.
 *
 * x = seconds on the transition clock (0 = closed, END = open). All functions are worklet-safe.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ExpandCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var END = 1.06; // s, open
  var CLOSE_SPEED = 1.4;
  var PRESS = 0.037; // card dips to ×0.963 under the finger
  var PRESS_TIME = 0.3; // s to reach full press depth

  function clamp(v, a, b) {
    'worklet';
    return v < a ? a : v > b ? b : v;
  }
  function seg(t, t0, t1) {
    'worklet';
    return clamp((t - t0) / (t1 - t0), 0, 1);
  }
  function lerp(a, b, k) {
    'worklet';
    return a + (b - a) * k;
  }
  // cubic-bezier(x1, y1, x2, y2) evaluated at x (bisection, 30 steps)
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
  function expandE(k) { 'worklet'; return bez(0.45, 0.1, 0.6, 0.9, k); }
  function outE(k) { 'worklet'; return bez(0.2, 0.7, 0.3, 1, k); }
  function pressE(k) { 'worklet'; return bez(0.5, 0.4, 0.5, 0.8, k); }

  // drivers for transition clock x (s)
  function drivers(x) {
    'worklet';
    return {
      pos: expandE(seg(x, 0, 0.46)), // card / hero centre
      size: expandE(seg(x, 0.06, 0.53)), // card / hero size, corner radii
      inner: seg(x, 0.03, 0.4), // card's own text fades out
      home: seg(x, 0.02, 0.5), // the list behind fades out
      chrome: outE(seg(x, 0.16, 0.4)), // back / bag buttons
      d1: outE(seg(x, 0.55, 0.95)), // detail: eyebrow + title + price
      d2: outE(seg(x, 0.63, 1.0)), // detail: description / options
      d3: outE(seg(x, 0.74, 1.06)), // detail: primary action
    };
  }

  // rect = {x, y, w, h, r} (card at rest), to = {x, y, w, h, rTop, rBot} (open), press = 0..1 (already eased)
  function cardRect(from, to, d, press) {
    'worklet';
    var s = 1 - PRESS * press;
    var fw = from.w * s, fh = from.h * s;
    var fcx = from.x + from.w / 2, fcy = from.y + from.h / 2;
    var cx = lerp(fcx, to.x + to.w / 2, d.pos), cy = lerp(fcy, to.y + to.h / 2, d.pos);
    var w = lerp(fw, to.w, d.size), h = lerp(fh, to.h, d.size);
    return { x: cx - w / 2, y: cy - h / 2, w: w, h: h, rTop: lerp(from.r * s, to.rTop, d.size), rBot: lerp(from.r * s, to.rBot, d.size) };
  }
  // shared element inside the card: box at rest (screen coords, before the press) → box when open
  function heroRect(from, to, card, d, press) {
    'worklet';
    var s = 1 - PRESS * press;
    var ccx = card.x + card.w / 2, ccy = card.y + card.h / 2;
    var fcx = ccx + (from.x + from.w / 2 - ccx) * s, fcy = ccy + (from.y + from.h / 2 - ccy) * s;
    var cx = lerp(fcx, to.x + to.w / 2, d.pos), cy = lerp(fcy, to.y + to.h / 2, d.pos);
    var w = lerp(from.w * s, to.w, d.size), h = lerp(from.h * s, to.h, d.size);
    return { x: cx - w / 2, y: cy - h / 2, w: w, h: h };
  }

  return { END: END, CLOSE_SPEED: CLOSE_SPEED, PRESS: PRESS, PRESS_TIME: PRESS_TIME, drivers: drivers, cardRect: cardRect, heroRect: heroRect, pressE: pressE, seg: seg, clamp: clamp };
});
