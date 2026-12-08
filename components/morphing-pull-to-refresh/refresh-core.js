/*
 * Morphing pull to refresh — shared core (canvas/DOM demo + React Native component).
 *
 * Pull: the content slides down on a rubber band and uncovers a band with a ring indicator.
 *   The track fades in at 40–48 % of the hold height, the bright arc sweeps clockwise from 12 o'clock
 *   and closes exactly at the hold height; the chevron inside grows with the pull and flips from
 *   "down" to "up" as you cross the trigger.
 * Release past the trigger: the band settles to the hold height on an under-damped spring (ω 20, ζ 0.37:
 *   a small dip and rebound), the closed ring unwinds into a 100° arc that keeps spinning (0.75 s / turn,
 *   eased in), the chevron folds into a dot.
 * Done: the arc winds back into a full ring (0.32 s ease-out), the dot draws out into a tick
 *   (0.2 s, ease-out ^2.5), holds, then the band collapses (0.33 s ease-out, no bounce).
 * Release before the trigger: the band springs shut (critically damped, ω 18).
 *
 * All values are pure functions of (state, t); functions are Reanimated worklets.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RefreshCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var P = {
    hold: 84, trigger: 80, rubberD: 200, rubberK: 0.62,
    relW: 20, relZ: 0.37, relDelay: 0.03, cancelW: 18,
    unwind: 0.3, arcLoad: 100, turn: 0.75, fold: 0.18,
    wind: 0.32, tickAt: 0.12, tick: 0.2, hold2: 0.42, collapse: 0.334,
    ringR: 15, ringW: 2.4, glyphW: 2.2,
  };
  // collapse curve, normalised (measured ease-out, no rebound)
  var SWAP = [[0, 1], [0.017, 0.855], [0.034, 0.699], [0.05, 0.555], [0.067, 0.431], [0.084, 0.332], [0.1, 0.255], [0.117, 0.196],
    [0.15, 0.117], [0.167, 0.09], [0.184, 0.07], [0.2, 0.052], [0.217, 0.038], [0.234, 0.027], [0.25, 0.018], [0.267, 0.011], [0.3, 0.004], [0.334, 0]];
  var CHEV = [[-5.6, -2.6], [0, 3], [5.6, -2.6]];
  var TICK = [[-6.2, 0.4], [-2, 4.6], [6.6, -5.2]];

  function clamp01(x) {
    'worklet';
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }
  function sstep(a, b, v) {
    'worklet';
    var x = clamp01((v - a) / (b - a));
    return x * x * (3 - 2 * x);
  }
  function eio(x) {
    'worklet';
    x = clamp01(x);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }
  function table(tb, x) {
    'worklet';
    if (x <= tb[0][0]) return tb[0][1];
    for (var i = 1; i < tb.length; i++) if (x <= tb[i][0]) { var a = tb[i - 1], b = tb[i]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); }
    return tb[tb.length - 1][1];
  }

  function create() {
    'worklet';
    return { phase: 'idle', off: 0, off0: 0, tRel: 0, tDone: 0 };
  }
  /** finger moved: dy = distance pulled since the drag began (pt, ≥ 0) */
  function drag(st, dy) {
    'worklet';
    if (st.phase !== 'idle' && st.phase !== 'drag' && st.phase !== 'cancel') return;
    var x = Math.max(0, dy) * P.rubberK;
    st.phase = 'drag';
    st.off = P.rubberD * (1 - 1 / (x / P.rubberD + 1));
  }
  /** finger lifted at t: returns true when a refresh starts */
  function release(st, t) {
    'worklet';
    if (st.phase !== 'drag') return false;
    st.off0 = st.off; st.tRel = t;
    st.phase = st.off >= P.trigger ? 'loading' : 'cancel';
    return st.phase === 'loading';
  }
  function finish(st, t) {
    'worklet';
    if (st.phase === 'loading') { st.phase = 'done'; st.tDone = t; }
  }

  function bandAt(st, t) {
    'worklet';
    if (st.phase === 'drag') return st.off;
    if (st.phase === 'idle') return 0;
    var u = t - st.tRel - P.relDelay;
    if (u <= 0) return st.off0;
    if (st.phase === 'cancel') return st.off0 * (1 + P.cancelW * u) * Math.exp(-P.cancelW * u);
    var wd = P.relW * Math.sqrt(1 - P.relZ * P.relZ), e = Math.exp(-P.relZ * P.relW * u);
    var h = P.hold + (st.off0 - P.hold) * e * (Math.cos(wd * u) + ((P.relZ * P.relW) / wd) * Math.sin(wd * u));
    if (st.phase === 'done') {
      var c = t - st.tDone - (P.tickAt + P.tick + P.hold2);
      if (c > 0) h *= table(SWAP, c);
    }
    return h;
  }

  /**
   * Display model. Angles in degrees, 0 = 12 o'clock, clockwise.
   *   band: height of the uncovered band (= content offset); cy: indicator centre from the band top
   *   trackA: track opacity 0…1; arcFrom / arcTo: bright arc; glyph: [x0,y0,x1,y1,x2,y2] polyline
   *   idle: true once a refresh cycle has fully collapsed (caller may reset state)
   */
  function frame(st, t) {
    'worklet';
    var band = bandAt(st, t), H = P.hold;
    var reach = st.phase === 'drag' || st.phase === 'cancel' ? band : Math.max(band, H);
    var trackA = sstep(0.4 * H, 0.48 * H, reach);
    var arcFrom = 0, arcTo = 360 * clamp01((reach - 0.5 * H) / (0.5 * H));
    var pts = CHEV, rot = 180 * sstep(0.8, 0.97, reach / H), s = 0.55 + 0.45 * clamp01((reach - 0.4 * H) / (0.6 * H));
    var fold = 0, tick = 0;
    if (st.phase === 'loading' || st.phase === 'done') {
      var u = t - st.tRel;
      // spinning: head eased into constant speed, tail unwinds to a 100° arc
      var speed = 360 / P.turn, tau = 0.12;
      var head = 360 + speed * (u - tau * (1 - Math.exp(-u / tau)));
      var len = 360 - (360 - P.arcLoad) * eio(u / P.unwind);
      fold = sstep(0, P.fold, u);
      if (st.phase === 'done') {
        var d = t - st.tDone;
        len = len + (360 - len) * (1 - Math.pow(1 - clamp01(d / P.wind), 3));
        tick = 1 - Math.pow(1 - clamp01((d - P.tickAt) / P.tick), 2.5);
      }
      arcFrom = head - len; arcTo = head; rot = 180; s = 1; trackA = 1;
    }
    var cr = Math.cos((rot * Math.PI) / 180), sr = Math.sin((rot * Math.PI) / 180), g = [];
    for (var i = 0; i < 3; i++) {
      var x = pts[i][0] * s, y = pts[i][1] * s;
      var rx = x * cr - y * sr, ry = x * sr + y * cr;
      rx *= 1 - fold; ry *= 1 - fold; // fold into a dot
      g.push(rx + (TICK[i][0] - rx) * tick, ry + (TICK[i][1] - ry) * tick);
    }
    var idle = st.phase === 'idle' || (st.phase === 'cancel' && band < 0.05) ||
      (st.phase === 'done' && t - st.tDone > P.tickAt + P.tick + P.hold2 + P.collapse);
    return {
      band: idle ? 0 : band,
      cy: Math.min(band, H) - H / 2 + 0.16 * Math.max(0, band - H),
      trackA: trackA,
      arcFrom: arcFrom,
      arcTo: arcTo,
      glyph: g,
      glyphA: sstep(0.3 * H, 0.42 * H, reach),
      idle: idle,
    };
  }

  /** SVG path for an arc of radius r centred on (0,0) from a0 to a1 degrees (0 = 12 o'clock, clockwise) */
  function arcPath(r, a0, a1) {
    'worklet';
    var sweep = a1 - a0;
    if (sweep <= 0.01) return '';
    if (sweep >= 359.99) return 'M 0 ' + -r + ' A ' + r + ' ' + r + ' 0 1 1 0 ' + r + ' A ' + r + ' ' + r + ' 0 1 1 0 ' + -r;
    var p = function (a) {
      'worklet';
      var q = ((a - 90) * Math.PI) / 180;
      return (r * Math.cos(q)).toFixed(3) + ' ' + (r * Math.sin(q)).toFixed(3);
    };
    return 'M ' + p(a0) + ' A ' + r + ' ' + r + ' 0 ' + (sweep > 180 ? 1 : 0) + ' 1 ' + p(a1);
  }

  return { P: P, create: create, drag: drag, release: release, finish: finish, frame: frame, arcPath: arcPath };
});
