/*
 * Text scramble — shared timeline (web canvas demo + React Native Skia component). Constants in T;
 * every function is plain maths and doubles as a Reanimated worklet.
 *
 * A string changes into another one character slot at a time:
 *   - slot i starts scrambling at i · 17.5 ms and locks to the new character at 280 ms + i · 35 ms,
 *     so the scramble front runs ahead of the locking front and the text resolves left to right;
 *   - while scrambling, the slot re-rolls a random glyph 30 times a second, drawn from the same class
 *     as the target character (capitals for capitals, lower case for lower case, digits for digits),
 *     so the word keeps its silhouette instead of turning into symbol noise, and only glyphs whose
 *     advance is within 22 % of the slot are used; spaces never scramble;
 *   - each slot's width eases from the old character's advance to the new one's, so a proportional
 *     font does not jitter while it scrambles ;
 *   - when the last slot locks, a 0.16 s slice glitch: the text is cut into 4 horizontal bands that
 *     jump sideways (up to 0.12 em) at 24 fps and settle.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ScrambleCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var T = {
    step: 0.035, // s between slot locks
    appear: 0.5, // scramble front speed, as a fraction of step
    lead: 0.28, // s before the first slot locks
    rate: 30, // re-rolls per second
    glitchDur: 0.16,
    glitchEm: 0.12,
    glitchFps: 24,
    bands: 4,
  };
  var POOLS = ['ABCDEFGHJKLMNPRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '0123456789', '+/-*#'];
  function hash(a, b) {
    'worklet';
    var h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  function pool(ch) {
    'worklet';
    if (ch >= 'A' && ch <= 'Z') return 0;
    if (ch >= 'a' && ch <= 'z') return 1;
    if (ch >= '0' && ch <= '9') return 2;
    return 3;
  }
  function clamp(x) {
    'worklet';
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }
  function eio(t) {
    'worklet';
    t = clamp(t);
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }
  // a random glyph whose advance is close to the slot width (within 22 %), so shapes are never squeezed;
  // falls back to the 4 nearest widths when the pool has too few
  function pick(P, w, r, adv) {
    'worklet';
    var ok = '';
    for (var j = 0; j < P.length; j++) if (Math.abs(adv(P[j]) - w) <= 0.22 * w) ok += P[j];
    if (ok.length < 3) {
      var best = P.split('').sort(function (x, y) { return Math.abs(adv(x) - w) - Math.abs(adv(y) - w); });
      ok = best.slice(0, 4).join('');
    }
    return ok[Math.floor(r * ok.length) % ok.length];
  }
  /** seconds until every slot of a from → to change has locked */
  function total(from, to) {
    'worklet';
    var n = Math.max(from.length, to.length);
    return T.lead + Math.max(0, n - 1) * T.step;
  }
  /**
   * frame(from, to, q, seed, adv): the change from `from` to `to`, q seconds in.
   * adv(ch) returns a character's advance width (the caller measures with its own font).
   * returns { glyphs: [{ ch, x, w, s, o }], width, glitch } — s: 0 old, 1 scrambling, 2 locked; o: opacity.
   */
  function frame(from, to, q, seed, adv) {
    'worklet';
    var n = Math.max(from.length, to.length), x = 0, glyphs = [];
    var roll = Math.floor(Math.max(0, q) * T.rate);
    for (var i = 0; i < n; i++) {
      var a = i < from.length ? from[i] : '', b = i < to.length ? to[i] : '';
      var wa = a ? adv(a) : 0, wb = b ? adv(b) : 0;
      var start = i * T.step * T.appear, lock = T.lead + i * T.step;
      var ch, w, s, o = 1;
      if (q < start) { ch = a; w = wa; s = 0; }
      else if (q >= lock) { ch = b; w = wb; s = 2; }
      else if ((a === ' ' || a === '') && (b === ' ' || b === '')) { ch = b; w = wb + (wa - wb) * (1 - eio((q - start) / (lock - start))); s = 2; }
      else {
        var P = POOLS[pool(b && b !== ' ' ? b : a)];
        w = wa + (wb - wa) * eio((q - start) / (lock - start));
        ch = pick(P, w, hash(seed * 97 + i, roll), adv);
        s = 1;
        // a slot that is being removed (or added) fades with its width, so glyphs never pile up
        var full = b && b !== ' ' ? wb : wa;
        if (!b || b === ' ' || !a || a === ' ') o = clamp((w / Math.max(1e-3, full)) * 2 - 0.8);
      }
      glyphs.push({ ch: ch, x: x, w: w, s: s, o: o });
      x += w;
    }
    var e = q - total(from, to), g = 0;
    if (e > 0 && e < T.glitchDur) g = 1 - e / T.glitchDur;
    return { glyphs: glyphs, width: x, glitch: g };
  }
  /** horizontal offset (em) of glitch band k at q seconds; 0 when idle */
  function band(k, g, q, seed) {
    'worklet';
    if (g <= 0) return 0;
    var fr = Math.floor(q * T.glitchFps);
    var on = hash(k + 50 + seed, fr) > 0.35 ? 1 : 0;
    return (hash(k + seed * 13, fr) - 0.5) * 2 * T.glitchEm * g * on;
  }
  return { T: T, frame: frame, total: total, band: band, hash: hash };
});
