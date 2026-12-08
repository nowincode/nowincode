/*
 * Button → loader → success — shared timeline (web demo + React Native component). Constants in T;
 * every function is plain maths and doubles as a Reanimated worklet.
 *
 * t = seconds since the press; tDone = seconds (since the press) when the work finished (progress hit 1),
 * or a huge number while it is still running.
 *
 *   press      the button pops to 1.05× (0.164 s ease-out), holds until 0.218 s, settles by 0.47 s;
 *   collapse   0.10 → 0.42 s: the pill narrows into a circle (ease-in-out cubic) and turns from the
 *              solid colour to the surface colour; the label blurs out in the first 0.14 s;
 *   loading    at 0.42 s a progress ring springs out from 0.74× (ζ 0.61, ω 19.8); the icon inside
 *              greys and bobs gently (0.65 s period) while the arc fills;
 *   finish     the ring pinches to 0.72× and fades (0.09 s); the icon blurs out; a solid disc
 *              springs in from 0.82× with a visible rebound (ζ 0.45, ω 17), its check draws in
 *              0.25 s, and a soft sheen crosses it;
 *   expand     1.2 s after finishing, the disc springs back out into the pill (ζ 0.72, ω 15) with a
 *              confirmation label; 1.3 s later that label swaps back to the original (reset).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LoaderCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var T = {
    popPeak: 0.164, popHold: 0.218, popEnd: 0.47, pop: 0.05,
    collapse0: 0.1, collapse1: 0.42, labelOut: 0.14, labelBlur: 4,
    ringAt: 0.42, ringS0: 0.74, ringZ: 0.61, ringW: 19.8,
    iconIn0: 0.3, iconIn1: 0.5, bobPeriod: 0.6545, bobAmp: 0.055, // bob amplitude as a fraction of the height
    ringOut: 0.09, ringPinch: 0.72,
    iconOut0: 0.055, iconOut1: 0.273,
    disc0: 0.127, discIn: 0.27, discS0: 0.82, discZ: 0.45, discW: 17,
    check0: 0.2, checkDur: 0.25,
    sheen0: 0.545, sheenDur: 0.31,
    expandAt: 1.2, expZ: 0.72, expW: 15, doneLabelAt: 0.1, doneLabelIn: 0.22,
    resetAt: 2.5, swap: 0.26,
  };
  function clamp(x) {
    'worklet';
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }
  function lin(t, a, b) {
    'worklet';
    return clamp((t - a) / (b - a));
  }
  function mix(a, b, u) {
    'worklet';
    return a + (b - a) * u;
  }
  function smooth(u) {
    'worklet';
    return u * u * (3 - 2 * u);
  }
  function eoq(u) {
    'worklet';
    return 1 - (1 - u) * (1 - u);
  }
  function eoc(u) {
    'worklet';
    return 1 - (1 - u) * (1 - u) * (1 - u);
  }
  function eio(u) {
    'worklet';
    return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  }
  // step response of an under-damped spring from s0 to 1
  function spring(tau, s0, z, w) {
    'worklet';
    if (tau <= 0) return s0;
    var wd = w * Math.sqrt(1 - z * z);
    var e = Math.exp(-z * w * tau) * (Math.cos(wd * tau) + ((z * w) / wd) * Math.sin(wd * tau));
    return 1 - (1 - s0) * e;
  }
  /** seconds from the press until the button is back to its idle state */
  function end(tDone) {
    'worklet';
    return tDone + T.expandAt + T.resetAt + T.swap * 2;
  }
  /**
   * frame(t, tDone, progress, W, H)
   * returns { w, scale, fill (0 solid → 1 surface), label, done label, icon, ring, disc }
   */
  function frame(t, tDone, progress, W, H) {
    'worklet';
    var idle = !(t >= 0) || t > end(tDone);
    if (idle) t = 1e6;
    var u = t - tDone; // time since finished
    // press pop
    var s = 1;
    if (t > 0 && t < T.popEnd) {
      if (t < T.popPeak) s = mix(1, 1 + T.pop, eoq(t / T.popPeak));
      else if (t < T.popHold) s = 1 + T.pop;
      else s = mix(1 + T.pop, 1, eio(lin(t, T.popHold, T.popEnd)));
    }
    // width: collapse, then spring back out after finishing
    var c = eio(lin(t, T.collapse0, T.collapse1));
    var w = mix(W, H, c), fill = c;
    var ex = u - T.expandAt;
    if (!idle && ex > 0) {
      w = mix(H, W, spring(ex, 0, T.expZ, T.expW));
      fill = 0;
    }
    if (idle) { w = W; fill = 0; }
    // labels: idle label out on press, back in on reset; confirmation label in on expand, out on reset
    var r = u - T.expandAt - T.resetAt; // time since the reset began
    var lo = lin(t, 0, T.labelOut);
    var label = { op: 1 - lo, blur: T.labelBlur * lo };
    if (r > 0) { var k = lin(r, T.swap * 0.6, T.swap * 1.6); label = { op: eoc(k), blur: T.labelBlur * (1 - k) }; }
    if (idle) label = { op: 1, blur: 0 };
    var dk = lin(ex, T.doneLabelAt, T.doneLabelAt + T.doneLabelIn);
    var dOut = lin(r, 0, T.swap);
    var doneLabel = { op: idle ? 0 : eoc(dk) * (1 - dOut), blur: T.labelBlur * Math.max(1 - dk, dOut) };
    // ring
    var ring = { s: 0, op: 0, blur: 0, p: clamp(progress) };
    if (!idle && t >= T.ringAt && u < T.ringOut) {
      ring.s = spring(t - T.ringAt, T.ringS0, T.ringZ, T.ringW);
      ring.op = 1;
      if (u > 0) { var q = lin(u, 0, T.ringOut); ring.s *= mix(1, T.ringPinch, q * q * q); ring.op = 1 - smooth(lin(q, 0.5, 1)); ring.blur = 3 * q; }
    }
    // icon inside the loading circle
    var io = smooth(lin(t, T.iconIn0, T.iconIn1)), iblur = 4 * (1 - io);
    if (u > T.iconOut0) { var v = lin(u, T.iconOut0, T.iconOut1); io *= 1 - v * v; iblur = 7 * Math.pow(v, 0.8); }
    var bob = smooth(lin(t, T.iconIn0, T.iconIn1 + 0.1)) * T.bobAmp * H * Math.sin((2 * Math.PI * (t - T.iconIn1)) / T.bobPeriod);
    var icon = { op: idle ? 0 : io, blur: iblur, dy: bob };
    // success disc + check
    var disc = { op: 0, blur: 0, s: 1, check: 0, sheen: -1, checkOp: 1 };
    if (!idle && u > T.disc0) {
      var dkk = lin(u, T.disc0, T.disc0 + T.discIn);
      disc.op = Math.min(1, dkk * 1.35);
      disc.blur = 4 * Math.pow(1 - dkk, 1.6);
      disc.s = spring(u - T.disc0, T.discS0, T.discZ, T.discW);
      disc.check = eoc(lin(u, T.check0, T.check0 + T.checkDur));
      disc.sheen = u > T.sheen0 && u < T.sheen0 + T.sheenDur ? lin(u, T.sheen0, T.sheen0 + T.sheenDur) : -1;
      // while the pill grows back, the round check fades into the confirmation label
      if (ex > 0) { disc.checkOp = 1 - lin(ex, 0, 0.12); disc.op *= 1 - lin(ex, 0.04, 0.14); disc.s = 1; }
    }
    return { w: w, scale: s, fill: fill, label: label, doneLabel: doneLabel, icon: icon, ring: ring, disc: disc, idle: idle };
  }
  return { T: T, frame: frame, end: end, spring: spring };
});
