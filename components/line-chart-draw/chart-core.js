/*
 * Line chart draw — shared core (SVG web demo + React Native Skia component).
 *
 * Two series draw in from the left. A hollow dot rides the main line by arc length; on the steep
 * middle stretch the stroke runs ahead of it (the dot is "left behind"), then the dot catches up at the
 * end point and pops ×1.18. The area under the main line is revealed by a vertical front that eases
 * in and out; axis labels fade up (8 pt rise) as the front passes them.
 *
 * All progress tables are arc-length fractions against time (seconds, 60 fps source timing), interpolated
 * with a monotone cubic. Total draw ≈ 0.83 s; `speed` in the components scales it.
 * Every function used on the UI thread is a Reanimated worklet.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ChartCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // frame number (60 fps, source clock) -> seconds since the draw started
  function fr(f) { return (f + 5.5) / 60; }
  function tab(rows) { return rows.map(function (r) { return [fr(r[0]), r[1]]; }); }

  var T = {
    // dot on the main line: steady, slows after ~0.5 s, arrives at 0.83 s
    head: tab([[-5.5, 0], [2, 0.185], [6, 0.282], [10, 0.388], [14, 0.502], [18, 0.606], [22, 0.705], [26, 0.794], [30, 0.877], [34, 0.937], [38, 0.972], [41, 0.99], [44, 1]]),
    // main stroke: matches the dot, then surges ahead through the middle and finishes before it
    line: tab([[-5.5, 0], [2, 0.19], [6, 0.287], [10, 0.393], [14, 0.508], [16, 0.565], [18, 0.638], [19, 0.686], [20, 0.727], [21, 0.762], [22, 0.791], [23, 0.815], [24, 0.835], [25, 0.853], [29, 0.92], [33, 0.97], [37, 0.995], [40, 1]]),
    // comparison stroke
    second: tab([[-5.5, 0], [2, 0.183], [6, 0.269], [10, 0.361], [13, 0.424], [18, 0.614], [20, 0.668], [24, 0.775], [28, 0.864], [30, 0.905], [33, 0.948], [36, 0.976], [39, 0.992], [41, 1]]),
    // area reveal front, fraction of plot width (starts a hair left of the plot)
    fill: tab([[-5.5, -0.008], [1, 0.089], [3, 0.146], [5, 0.196], [7, 0.256], [9, 0.324], [11, 0.408], [13, 0.491], [15, 0.575], [17, 0.646], [19, 0.711], [21, 0.741], [23, 0.770], [25, 0.813], [27, 0.866], [29, 0.899], [31, 0.937], [33, 0.956], [35, 0.975], [37, 0.985], [41, 1.0]]),
    // end-dot pop when the dot arrives
    pop: tab([[-5.5, 1], [41.5, 1], [44, 1.18], [46, 1.07], [48, 1]]),
    labelDur: 17 / 60, labelRise: 8,
  };
  var DRAW = fr(48); // dot settled
  var DONE = fr(78); // last label in (used by the demo's idle state)

  function clamp01(x) {
    'worklet';
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }
  function slope(tb, i) {
    'worklet';
    var h0 = tb[i][0] - tb[i - 1][0], h1 = tb[i + 1][0] - tb[i][0];
    var d0 = (tb[i][1] - tb[i - 1][1]) / h0, d1 = (tb[i + 1][1] - tb[i][1]) / h1;
    if (d0 * d1 <= 0) return 0;
    return (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
  }
  // monotone cubic (Fritsch–Butland) over [[x, y], ...]
  function mono(tb, x) {
    'worklet';
    var n = tb.length;
    if (x <= tb[0][0]) return tb[0][1];
    if (x >= tb[n - 1][0]) return tb[n - 1][1];
    var i = 0;
    while (i < n - 2 && x > tb[i + 1][0]) i++;
    var x0 = tb[i][0], x1 = tb[i + 1][0], y0 = tb[i][1], y1 = tb[i + 1][1];
    var h = x1 - x0, d = (y1 - y0) / h;
    var m0 = i > 0 ? slope(tb, i) : d, m1 = i + 1 < n - 1 ? slope(tb, i + 1) : d;
    if (d === 0) { m0 = 0; m1 = 0; }
    var s = (x - x0) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * y0 + (s3 - 2 * s2 + s) * h * m0 + (-2 * s3 + 3 * s2) * y1 + (s3 - s2) * h * m1;
  }

  /** frame(t): t = seconds since the draw started (idle / finished: any t ≥ DRAW). */
  function frame(t) {
    'worklet';
    if (!(t >= 0)) t = 0;
    var head = mono(T.head, t);
    return {
      head: head,
      line: Math.max(mono(T.line, t), head),
      second: mono(T.second, t),
      fill: mono(T.fill, t),
      pop: mono(T.pop, t),
    };
  }
  // label fade: opacity ease-in-out-sine, rise ease-out-cubic, starting at `at` seconds
  function label(t, at) {
    'worklet';
    var u = clamp01((t - at) / T.labelDur), v = 1 - u;
    return { o: 0.5 - 0.5 * Math.cos(Math.PI * u), dy: T.labelRise * v * v * v };
  }
  // time at which the area front reaches fraction u of the plot width (labels key off it)
  function fillTime(u) {
    var lo = 0, hi = DRAW;
    for (var k = 0; k < 30; k++) { var m = (lo + hi) / 2; if (mono(T.fill, m) < u) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }

  // ---- geometry -----------------------------------------------------------------------------
  function monoFn(xs, ys) {
    var n = xs.length, d = [], m = [], i;
    for (i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
    m.push(d[0]);
    for (i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
    m.push(d[n - 2]);
    for (i = 0; i < n - 1; i++) {
      if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
      var a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b;
      if (h > 9) { var tt = 3 / Math.sqrt(h); m[i] = tt * a * d[i]; m[i + 1] = tt * b * d[i]; }
    }
    return function (x) {
      if (x <= xs[0]) return ys[0];
      if (x >= xs[n - 1]) return ys[n - 1];
      var k = 0;
      while (k < n - 2 && x > xs[k + 1]) k++;
      var hh = xs[k + 1] - xs[k], u = (x - xs[k]) / hh, u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * ys[k] + (u3 - 2 * u2 + u) * hh * m[k] + (-2 * u3 + 3 * u2) * ys[k + 1] + (u3 - u2) * hh * m[k + 1];
    };
  }
  function r2(v) { return Math.round(v * 100) / 100; }

  /**
   * layout(series, w, h, opts) → plot geometry in px.
   * series: [[v0, v1, ...], ...] (same length; first = main line). opts.pad = [top, right, bottom, left].
   * The value range is shared; the lowest value sits 30 % up the plot so the lines read as a trend, not a floor.
   */
  function layout(series, w, h, opts) {
    opts = opts || {};
    var pad = opts.pad || [10, 8, 4, 8];
    var all = [].concat.apply([], series), lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
    var span = hi - lo || 1;
    var vMin = opts.min != null ? opts.min : lo - span * 0.42, vMax = opts.max != null ? opts.max : hi + span * 0.06;
    var x0 = pad[3], x1 = w - pad[1], y0 = pad[0], y1 = h - pad[2];
    var n = series[0].length, xs = [];
    for (var i = 0; i < n; i++) xs.push(x0 + ((x1 - x0) * i) / (n - 1));
    var curves = series.map(function (vals) {
      var ys = vals.map(function (v) { return y1 - ((v - vMin) / (vMax - vMin)) * (y1 - y0); });
      var f = monoFn(xs, ys), pts = [], cum = [0], STEP = 0.5, x;
      for (x = x0; x < x1; x += STEP) pts.push([r2(x), r2(f(x))]);
      pts.push([x1, r2(f(x1))]);
      for (var k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
      var d = 'M' + pts[0][0] + ' ' + pts[0][1];
      for (k = 2; k < pts.length; k += 2) d += 'L' + pts[k][0] + ' ' + pts[k][1];
      d += 'L' + pts[pts.length - 1][0] + ' ' + pts[pts.length - 1][1];
      var area = d + 'L' + x1 + ' ' + y1 + 'L' + x0 + ' ' + y1 + 'Z';
      return { pts: pts, cum: cum, len: cum[cum.length - 1], d: d, area: area, ys: ys };
    });
    return { x0: x0, x1: x1, y0: y0, y1: y1, xs: xs, curves: curves, vMin: vMin, vMax: vMax,
      labelAt: xs.map(function (x) { return fillTime((x - x0) / (x1 - x0) - 0.04); }) };
  }

  // point at arc-length fraction s along a curve's polyline
  function pointAt(pts, cum, s) {
    'worklet';
    s = clamp01(s);
    var target = s * cum[cum.length - 1], lo = 1, hi = cum.length - 1;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (cum[mid] < target) lo = mid + 1; else hi = mid; }
    var seg = cum[lo] - cum[lo - 1], u = seg > 0 ? (target - cum[lo - 1]) / seg : 0;
    return [pts[lo - 1][0] + (pts[lo][0] - pts[lo - 1][0]) * u, pts[lo - 1][1] + (pts[lo][1] - pts[lo - 1][1]) * u];
  }
  // SVG path of the first fraction s of a curve (web demo; RN trims with Skia's `end`)
  function partial(c, s) {
    if (s <= 0) return '';
    if (s >= 1) return c.d;
    var target = s * c.len, i = 1;
    while (i < c.cum.length - 1 && c.cum[i] < target) i++;
    var p = pointAt(c.pts, c.cum, s), d = 'M' + c.pts[0][0] + ' ' + c.pts[0][1];
    for (var k = 2; k < i; k += 2) d += 'L' + c.pts[k][0] + ' ' + c.pts[k][1];
    return d + 'L' + r2(p[0]) + ' ' + r2(p[1]);
  }

  return { T: T, DRAW: DRAW, DONE: DONE, frame: frame, label: label, fillTime: fillTime, layout: layout, pointAt: pointAt, partial: partial, mono: mono };
});
