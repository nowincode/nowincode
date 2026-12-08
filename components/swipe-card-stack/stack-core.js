/*
 * Swipe card stack — physics core for the web demo. The RN component (SwipeCardStack.tsx) uses the
 * same constants (P) re-expressed with Reanimated / Gesture Handler.
 *
 * Front card follows the finger and tilts 0.063°/pt. Back cards peek above (scale 1 − 0.077n,
 * raised 13n − 0.5n²) and move forward with the drag (progress = |dx| / 480). Past 96 pt — or a
 * flick faster than 520 pt/s — the card is thrown out (exponential approach, τ 0.09 s, settling at
 * rotateZ 15° and rotateY 22°), the stack promotes in 0.2 s (easeOutCubic) and the thrown card
 * rejoins at the bottom. Below the threshold it springs back (ω 15, ζ 0.72).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.StackCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var DT = 1 / 120;
  var P = {
    cardH: 320, scaleStep: 0.077, rotPerPt: 0.063, pullDist: 480, threshold: 96, flingV: 520,
    flyX: 430, flyRz: 15, flyRy: 22, flyTau: 0.09, flyRzTau: 0.13, flyLife: 0.75, promoteDur: 0.2, persp: 900,
    backOmega: 15, backZeta: 0.72, visible: 4,
  };
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function sign(x) { return x < 0 ? -1 : 1; }
  function easeOutCubic(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
  // level L (continuous): scale and vertical offset of a back card relative to the front card's centre
  function levelGeom(L) {
    var s = 1 - P.scaleStep * L, top = -(13 * L - 0.5 * L * L);
    return { s: s, y: top - ((1 - s) * P.cardH) / 2 };
  }
  function velocity(samples) {
    if (samples.length < 2) return 0;
    var last = samples[samples.length - 1], first = last;
    for (var i = samples.length - 1; i >= 0; i--) { if (last.t - samples[i].t > 0.08) break; first = samples[i]; }
    return last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0;
  }

  function Stack(n) {
    this.order = []; for (var i = 0; i < n; i++) this.order.push(i);
    this.drag = null; this.back = { x: 0, v: 0 }; this.fly = []; this.promo = null;
  }
  Stack.prototype.down = function (x, t) {
    this.drag = { x0: x - this.back.x, dx: this.back.x, samples: [{ t: t, x: x }] };
    this.back = { x: 0, v: 0 };
  };
  Stack.prototype.move = function (x, t) {
    if (!this.drag) return;
    this.drag.dx = x - this.drag.x0;
    this.drag.samples.push({ t: t, x: x });
    if (this.drag.samples.length > 24) this.drag.samples.shift();
  };
  Stack.prototype.up = function () {
    if (!this.drag) return;
    var dx = this.drag.dx, v = velocity(this.drag.samples);
    this.drag = null;
    var fling = Math.abs(dx) > P.threshold || (Math.abs(v) > P.flingV && sign(v) === sign(dx) && Math.abs(dx) > 8);
    if (fling) {
      var id = this.order.shift(); this.order.push(id);
      var pull = Math.min(Math.abs(dx) / P.pullDist, 1);
      this.fly.push({ id: id, age: 0, x0: dx, rz0: dx * P.rotPerPt, dir: sign(dx) });
      this.promo = { from: 1 - pull, age: 0 };
    } else this.back = { x: dx, v: v };
  };
  Stack.prototype.step = function (dt) {
    for (var i = 0; i < this.fly.length; i++) this.fly[i].age += dt;
    this.fly = this.fly.filter(function (f) { return f.age < P.flyLife; });
    if (this.promo) { this.promo.age += dt; if (this.promo.age >= P.promoteDur) this.promo = null; }
    if (!this.drag && (this.back.x !== 0 || this.back.v !== 0)) {
      var b = this.back, w = P.backOmega, z = P.backZeta;
      b.v += (-w * w * b.x - 2 * z * w * b.v) * dt; b.x += b.v * dt;
      if (Math.abs(b.x) < 0.01 && Math.abs(b.v) < 0.5) this.back = { x: 0, v: 0 };
    }
  };
  // [{id, x, y, s, rz, ry, op}] in paint order (bottom → top); y relative to the stack centre
  Stack.prototype.layout = function () {
    var out = [], self = this, dx = this.drag ? this.drag.dx : this.back.x;
    var pull = Math.min(Math.abs(dx) / P.pullDist, 1);
    var off = this.promo ? this.promo.from * (1 - easeOutCubic(this.promo.age / P.promoteDur)) : 0;
    var flying = {}; this.fly.forEach(function (f) { flying[f.id] = true; });
    var items = [];
    this.order.forEach(function (id, i) {
      if (flying[id]) return;
      var L = i === 0 ? (self.promo ? off : 0) : Math.max(0, i - pull + off);
      var op = clamp(P.visible - L, 0, 1);
      if (op <= 0) return;
      var g = levelGeom(L);
      items.push({ id: id, x: i === 0 ? dx : 0, y: g.y, s: g.s, rz: i === 0 ? dx * P.rotPerPt : 0, ry: 0, op: op, L: L });
    });
    items.sort(function (a, b) { return b.L - a.L; });
    out = items;
    this.fly.forEach(function (f) {
      var k = 1 - Math.exp(-f.age / P.flyTau), kr = 1 - Math.exp(-f.age / P.flyRzTau);
      out.push({ id: f.id, x: lerp(f.x0, f.dir * P.flyX, k), y: 0, s: 1, rz: lerp(f.rz0, f.dir * P.flyRz, kr), ry: f.dir * P.flyRy * kr, op: 1, L: -1 });
    });
    return out;
  };
  return { DT: DT, P: P, Stack: Stack, levelGeom: levelGeom };
});
