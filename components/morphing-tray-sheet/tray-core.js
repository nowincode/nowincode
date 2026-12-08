/*
 * Morphing tray sheet — shared core (DOM demo + React Native component).
 *
 * A floating tray whose bottom edge is pinned; switching content moves only the top edge, on a
 * critically damped spring (ζ 1, ω 18.25 rad/s growing, ω 20 shrinking). The tray clips its content,
 * and every page is pinned to the tray top, so a taller page is uncovered from the top down while the
 * tray grows, and a shorter page is already in place while the tray closes over the old one.
 * Content cross-fades out of step with the motion:
 *   grow:   new page starts 35 ms after the tray, opaque by +80 ms, blur 2.6 px clears by +160 ms;
 *           old page fades out linearly in 90 ms (softens to 0.8 px).
 *   shrink: swap starts 70 ms in, new opaque by +40 ms (clear by +120 ms), old out in 50 ms.
 * The backdrop dim follows the same spring.
 *
 * Every value is a pure function of (state, t): springs are solved in closed form from the position and
 * velocity at the moment of the last retarget, so the functions are also Reanimated worklets.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TrayCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var T = {
    wGrow: 18.25, wShrink: 20,
    fade: {
      grow: { delay: 0.035, inn: 0.08, out: 0.09, clear: 0.16 },
      shrink: { delay: 0.07, inn: 0.04, out: 0.05, clear: 0.12 },
    },
    blurIn: 2.6, blurOut: 0.8, fadeMax: 0.3,
  };

  function clamp01(x) {
    'worklet';
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }
  // critically damped spring, closed form: [x, v] at time dt after leaving (x0, v0) towards `to`
  function crit(x0, v0, to, w, dt) {
    'worklet';
    if (dt <= 0) return [x0, v0];
    var x = x0 - to, c = v0 + w * x, e = Math.exp(-w * dt);
    return [to + (x + c * dt) * e, (v0 - w * c * dt) * e];
  }

  /** height: initial tray height, dim: initial backdrop dim (0…1), key: initial page id */
  function create(key, height, dim) {
    'worklet';
    return {
      h: { t0: -1e9, x0: height, v0: 0, to: height, w: T.wGrow },
      d: { t0: -1e9, x0: dim, v0: 0, to: dim, w: T.wGrow },
      cur: key, prev: null, t0: -1e9, fx: 'grow',
    };
  }
  function springAt(s, t) {
    'worklet';
    return crit(s.x0, s.v0, s.to, s.w, t - s.t0);
  }
  function retarget(s, t, to, w) {
    'worklet';
    var now = springAt(s, t);
    s.t0 = t; s.x0 = now[0]; s.v0 = now[1]; s.to = to; s.w = w;
  }
  /** Show page `key` with tray height `height` and backdrop dim `dim` at time t (seconds). */
  function show(st, key, height, dim, t) {
    'worklet';
    if (key === st.cur) return;
    var cur = springAt(st.h, t)[0];
    var grow = height >= cur;
    var w = grow ? T.wGrow : T.wShrink;
    retarget(st.h, t, height, w);
    retarget(st.d, t, dim, w);
    st.prev = st.cur; st.cur = key; st.t0 = t; st.fx = grow ? 'grow' : 'shrink';
  }

  /** Display model: tray height, dim, and alpha / blur for the current and previous page. */
  function frame(st, t) {
    'worklet';
    var F = T.fade[st.fx], u = t - st.t0 - F.delay;
    var c = 1 - clamp01(u / F.clear);
    var o = clamp01(u / F.out);
    return {
      height: springAt(st.h, t)[0],
      dim: Math.max(0, springAt(st.d, t)[0]),
      cur: st.cur,
      prev: st.prev && t - st.t0 < T.fadeMax ? st.prev : null,
      inA: clamp01(u / F.inn),
      inBlur: T.blurIn * c * c,
      outA: 1 - o,
      outBlur: T.blurOut * o,
      moving: t - st.t0 < 1.2,
    };
  }

  return { T: T, create: create, show: show, frame: frame, crit: crit };
});
