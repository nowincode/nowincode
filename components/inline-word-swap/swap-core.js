/*
 * Inline word swap — timeline core for the web demo. SwapCore.T holds every constant; the RN
 * component (InlineWordSwap.tsx) uses the same numbers with Reanimated springs / timings.
 *
 * One slot inside a sentence ([thumbnail + word]) changes in place:
 *   - the slot width springs to the new width (ω 21; growing ζ 0.74 → a ~2 % overshoot, shrinking ζ 0.92); the words before
 *     and after it are re-centred every frame, so the neighbours make room / close up elastically;
 *   - when the slot shrinks, the width holds 80 ms so the closing neighbour never runs over the old word,
 *     and the old word is also masked to the live slot width with a soft right edge;
 *   - the old thumbnail + word rise 0.3em, blur and fade (180 ms; the word trails the thumbnail by 25 ms);
 *   - the new thumbnail rises from 0.38em below and pops 0.82 → 1 on a lively spring (60 ms in);
 *     the new word follows 40 ms later on a calmer spring; both de-blur over 240 ms.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SwapCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var T = {
    width: { w: 21, z: 0.74 }, widthShrinkZ: 0.92,
    outDur: 0.18, shrinkDelay: 0.08, outWordLag: 0.025, outRise: 0.3, outBlur: 6, outShrink: 0.08,
    inThumbAt: 0.06, inWordAt: 0.12, inRise: 0.38, inFade: 0.16, inBlurDur: 0.24, inBlur: 6,
    inThumbSpring: { w: 24, z: 0.82 }, inWordSpring: { w: 22, z: 0.86 },
    thumbPop: { from: 0.82, w: 26, z: 0.6 },
    thumbEm: 0.86, gapEm: 0.2,
  };
  function clamp(x) {
    'worklet'; return x < 0 ? 0 : x > 1 ? 1 : x; }
  function eo(t) {
    'worklet'; t = clamp(t); return 1 - (1 - t) * (1 - t) * (1 - t); }
  // damped spring: displacement from target after t, starting at x0 with velocity v0 (ζ < 1 or ≈ 1)
  function spring(x0, v0, w, z, t) {
    'worklet';
    if (t <= 0) return [x0, v0];
    if (z < 1) {
      var wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * t), A = x0, B = (v0 + z * w * x0) / wd;
      var c = Math.cos(wd * t), s = Math.sin(wd * t);
      var x = e * (A * c + B * s);
      var v = e * ((-z * w) * (A * c + B * s) + (-A * wd * s + B * wd * c));
      return [x, v];
    }
    var e1 = Math.exp(-w * t), x1 = (x0 + (v0 + w * x0) * t) * e1;
    return [x1, (v0 - w * (v0 + w * x0) * t) * e1];
  }
  function create(w0) {
    'worklet'; return { t0: -1e9, from: w0, to: w0, v0: 0, z: T.width.z }; }
  function widthAt(sw, t) {
    'worklet';
    var r = spring(sw.from - sw.to, sw.v0, T.width.w, sw.z, t - sw.t0);
    return [sw.to + r[0], r[1]];
  }
  function retarget(sw, t, to) {
    'worklet';
    var cur = widthAt(sw, t);
    // growing: neighbours make room at once; shrinking: hold until the old word has mostly cleared
    var hold = to < cur[0] && Math.abs(cur[1]) < 1 ? T.shrinkDelay : 0;
    sw.t0 = t + hold; sw.from = cur[0]; sw.v0 = hold ? 0 : cur[1]; sw.to = to;
    // a shrinking slot must not undershoot (the closing neighbour would touch the new word)
    sw.z = to < cur[0] ? T.widthShrinkZ : T.width.z;
  }
  function metrics(FS, capH, baseline) {
    'worklet';
    var th = FS * T.thumbEm;
    // thumbnail centred on the cap-height midline, so it sits optically on the text, not the line box
    return { thumb: th, gap: FS * T.gapEm, thumbTop: baseline - capH / 2 - th / 2 };
  }
  function frame(sw, t, t0, FS) {
    'worklet';
    var q = t - t0, width = widthAt(sw, t)[0];
    var outP = function (lag) {
      'worklet';
      var p = clamp((q - lag) / T.outDur);
      return { dy: -T.outRise * FS * (1 - (1 - p) * (1 - p)), a: 1 - eo(p * 1.15), b: T.outBlur * p, s: 1 - T.outShrink * p };
    };
    var inP = function (at, sp, pop) {
      'worklet';
      var u = q - at;
      if (u <= 0) return { dy: T.inRise * FS, a: 0, b: T.inBlur, s: pop ? T.thumbPop.from : 1 };
      var dy = spring(T.inRise * FS, 0, sp.w, sp.z, u)[0];
      var s = pop ? 1 + spring(T.thumbPop.from - 1, 0, T.thumbPop.w, T.thumbPop.z, u)[0] : 1;
      return { dy: dy, a: eo(u / T.inFade), b: T.inBlur * (1 - eo(u / T.inBlurDur)), s: s };
    };
    var o1 = outP(0), o2 = outP(T.outWordLag);
    return {
      width: width,
      out: { th: o1, w: o2 },
      in: { th: inP(T.inThumbAt, T.inThumbSpring, true), w: inP(T.inWordAt, T.inWordSpring, false) },
    };
  }
  return { T: T, create: create, retarget: retarget, widthAt: widthAt, metrics: metrics, frame: frame, spring: spring };
});
