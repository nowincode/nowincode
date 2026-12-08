/*
 * Blur text reveal — shared timeline (web demo + React Native Skia component). Every constant is in T;
 * all functions are plain maths and double as Reanimated worklets.
 *
 * A headline comes in word by word. Each word starts 0.42em low, fully transparent and blurred, then
 * snaps up on a fast exponential settle (the distance halves every 52 ms), fades in over 0.24 s and
 * comes into focus over 0.46 s. Words start 0.09 s apart, so a line reads as a quick ripple rather
 * than a typewriter. While the words land, the whole block keeps drifting up 0.12em on a long
 * ease-out (1.4 s), which stops the finished line from feeling static the instant the last word lands.
 * Optional glow: a soft halo that flashes on as each word lands and decays (τ 0.3 s).
 *
 * Leaving: all words lift 0.2em, blur and fade together in 0.3 s, with a 0.018 s ripple left to right.
 *
 * Units: offsets and blur are in em (multiply by the font size).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BlurCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var T = {
    stagger: 0.09, // s between word starts
    rise: 0.42, // em, start offset below the baseline
    riseHalf: 0.052, // s, half-life of the rise (exponential settle)
    fade: 0.24, // s, opacity 0 → 1 (ease-out)
    blur: 0.3, // em, starting blur radius
    focus: 0.46, // s, blur → 0 (ease-out cubic)
    drift: 0.12, // em, whole block rises this much while revealing
    driftDur: 1.4, // s
    glowPeak: 1, // glow intensity right as a word lands
    glowTau: 0.3, // s, glow decay
    glowAt: 0.06, // s after the word starts, glow peak
    outDur: 0.3,
    outLift: 0.2, // em
    outBlur: 0.18, // em
    outStagger: 0.018,
  };
  function clamp(x) {
    'worklet';
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }
  function eo(t) {
    'worklet';
    t = clamp(t);
    return 1 - (1 - t) * (1 - t) * (1 - t);
  }
  function eo2(t) {
    'worklet';
    t = clamp(t);
    return 1 - (1 - t) * (1 - t);
  }
  /** time until the last word of an n-word headline is fully in focus */
  function total(n) {
    'worklet';
    return (n - 1) * T.stagger + T.focus;
  }
  /** block drift (em, negative = up) at time q since the reveal started */
  function drift(q) {
    'worklet';
    return T.drift * (1 - eo(q / T.driftDur)) - T.drift;
  }
  /**
   * word(q, i): state of word i at q seconds after the reveal started.
   * returns { dy: em, a: 0–1, b: em blur, g: 0–1 glow }
   */
  function word(q, i) {
    'worklet';
    var u = q - i * T.stagger;
    if (u <= 0) return { dy: T.rise, a: 0, b: T.blur, g: 0 };
    var dy = T.rise * Math.pow(0.5, u / T.riseHalf);
    var a = eo2(u / T.fade);
    var b = T.blur * (1 - eo(u / T.focus));
    var g = u < T.glowAt ? (u / T.glowAt) * T.glowPeak : T.glowPeak * Math.exp(-(u - T.glowAt) / T.glowTau);
    return { dy: dy, a: a, b: b, g: g };
  }
  /** leaving: q seconds after the exit started */
  function out(q, i) {
    'worklet';
    var p = clamp((q - i * T.outStagger) / T.outDur);
    var e = p * p; // ease-in: it accelerates away
    return { dy: -T.outLift * e, a: 1 - eo2(p * 1.1), b: T.outBlur * p, g: 0 };
  }
  /** time until an n-word headline has fully left */
  function outTotal(n) {
    'worklet';
    return (n - 1) * T.outStagger + T.outDur / 1.1;
  }
  return { T: T, word: word, out: out, drift: drift, total: total, outTotal: outTotal };
});
