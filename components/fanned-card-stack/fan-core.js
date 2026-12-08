/*
 * Fanned card stack — shared core (web demo + React Native component).
 *
 * The cards sit on one continuous position p (index of the card in front). A card at offset s = i − p
 * blends between three slots: behind-left (s = −1: x −78.5, y −19, −7°, ×0.96), front (s = 0) and
 * behind-right (s = +1: x +64.5, y +19, +16°, ×0.94). Past ±1 it keeps sliding out (60 pt and 6° per
 * card) and fades. p is driven by a critically damped spring (ω = 14): tap → next card (wrapping to the
 * first), drag → p follows 1 card per 160 pt, release → nearest card.
 *
 * Functions marked 'worklet' are safe on the Reanimated UI thread.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FanCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SLOT = { prev: { x: -78.5, y: -19, rot: -7, s: 0.96 }, next: { x: 64.5, y: 19, rot: 16, s: 0.94 } };
  var OUT = { x: 60, rot: 6 };
  var OMEGA = 14, DRAG_PT = 160, OVERDRAG = 0.4, TAP_SLOP = 6;

  function lerp(a, b, t) {
    'worklet';
    return a + (b - a) * t;
  }
  // transform of card i when the front position is p
  function card(i, p) {
    'worklet';
    var s = i - p;
    var cl = s < -1 ? -1 : s > 1 ? 1 : s;
    var a = cl < 0 ? SLOT.prev : SLOT.next, k = Math.abs(cl);
    var over = Math.max(0, Math.abs(s) - 1), dir = s < 0 ? -1 : 1;
    return {
      x: lerp(0, a.x, k) + dir * over * OUT.x,
      y: lerp(0, a.y, k),
      rot: lerp(0, a.rot, k) + dir * over * OUT.rot,
      s: lerp(1, a.s, k),
      op: Math.max(0, 1 - over),
      z: 10 - Math.round(Math.abs(s) * 4),
      k: k,
    };
  }
  // drag: p under the finger
  function dragP(p0, dx, n) {
    'worklet';
    var p = p0 - dx / DRAG_PT;
    return p < -OVERDRAG ? -OVERDRAG : p > n - 1 + OVERDRAG ? n - 1 + OVERDRAG : p;
  }
  function settle(p, n) {
    'worklet';
    var r = Math.round(p);
    return r < 0 ? 0 : r > n - 1 ? n - 1 : r;
  }
  function next(p, n) {
    'worklet';
    return (Math.round(p) + 1) % n;
  }
  // exact critically damped step
  function step(st, dt) {
    var d = st.p - st.to, e = Math.exp(-OMEGA * dt);
    st.p = st.to + (d + (st.v + OMEGA * d) * dt) * e;
    st.v = (st.v - (st.v + OMEGA * d) * OMEGA * dt) * e;
  }
  return { SLOT: SLOT, OMEGA: OMEGA, DRAG_PT: DRAG_PT, TAP_SLOP: TAP_SLOP, card: card, dragP: dragP, settle: settle, next: next, step: step };
});
