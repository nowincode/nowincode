/*
 * Scratch to reveal — shared core (web demo + React Native component). Pure JS, renderer-agnostic.
 *
 * A 15 pt brush scratches jagged, claw-edged ribbons through a foil layer (stroke points every 1.6 pt,
 * tapered ends, value-noise ragged edges). Coverage is tracked on a 46 × 62 grid over the window; flakes
 * of foil break off along the stroke and fall with drag and flutter. Once 43 % of the window is clear the
 * rest tears away on its own: a ragged front sweeps up from the bottom (0.8 s, ease-out), the card dips in
 * a small bounce (×1.03, 4° tip) and the flakes left on the prize fade. The card leans a few degrees
 * towards the finger while scratching (spring k 60, ζ 0.8).
 *
 * Coordinates are card-local pt (origin top-left of the card). Renderers draw:
 *   foil → rim highlight + dark rim along every hole → cut holes (and, during the clear, the window below
 *   the front) → flakes. See demo.html (Canvas 2D) and ScratchToReveal.tsx (Skia) for the two adapters.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ScratchCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var D2R = Math.PI / 180;
  var R_BRUSH = 15, STEP = 1.6, CLEAR_AT = 0.43, CLEAR_DUR = 0.8, GX = 46, GY = 62;

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function sat(x) { return clamp(x, 0, 1); }
  function smooth(a, b, x) { var t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }
  function mulberry(seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function hash1(n) { var s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
  function vnoise(x, seed) { var i = Math.floor(x), f = x - i; var u = f * f * (3 - 2 * f); return hash1(i + seed * 17.13) * (1 - u) + hash1(i + 1 + seed * 17.13) * u; }

  // card = {w, h, win: {x, y, w, h, r}}
  function makeSim(card, seed) {
    return { card: card, t: 0, rng: mulberry(seed || 7), strokes: [], cur: null, touch: null, grid: new Uint8Array(GX * GY), covered: 0,
      cover: 0, clearT: null, flakes: [], stuck: [], tilt: { rx: 0, ry: 0, vrx: 0, vry: 0 }, nextFlake: 0, seedN: 1, jag: null };
  }
  function inWin(sim, x, y) { var I = sim.card.win; return x > I.x - 2 && x < I.x + I.w + 2 && y > I.y - 2 && y < I.y + I.h + 2; }
  function markCover(sim, ax, ay, bx, by, r) {
    var I = sim.card.win, cw = I.w / GX, chh = I.h / GY;
    var x0 = Math.floor((Math.min(ax, bx) - r - I.x) / cw), x1 = Math.ceil((Math.max(ax, bx) + r - I.x) / cw);
    var y0 = Math.floor((Math.min(ay, by) - r - I.y) / chh), y1 = Math.ceil((Math.max(ay, by) + r - I.y) / chh);
    var dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-6;
    for (var j = Math.max(0, y0); j <= Math.min(GY - 1, y1); j++) for (var i = Math.max(0, x0); i <= Math.min(GX - 1, x1); i++) {
      var k = j * GX + i; if (sim.grid[k]) continue;
      var px = I.x + (i + 0.5) * cw, py = I.y + (j + 0.5) * chh;
      var u = clamp(((px - ax) * dx + (py - ay) * dy) / L2, 0, 1), qx = ax + dx * u - px, qy = ay + dy * u - py;
      if (qx * qx + qy * qy < r * r * 0.8) { sim.grid[k] = 1; sim.covered++; }
    }
    sim.cover = sim.covered / (GX * GY);
  }
  function spawnFlakes(sim, lx, ly, dirx, diry, dist) {
    var rng = sim.rng; sim.nextFlake += dist * 0.55;
    while (sim.nextFlake >= 1) {
      sim.nextFlake -= 1;
      var big = rng() < 0.28;
      sim.flakes.push({ x: lx + (rng() - 0.5) * 22, y: ly + (rng() - 0.5) * 16,
        vx: dirx * (30 + rng() * 70) + (rng() - 0.5) * 120, vy: diry * (20 + rng() * 40) - 20 - rng() * 70,
        a: rng() * 6.28, va: (rng() - 0.5) * 14, f: rng() * 6.28, vf: (rng() - 0.5) * 18,
        sz: big ? 1.4 + rng() * 2.2 : 0.5 + rng() * 0.8, seed: rng(), life: 0.9 + rng() * 1.5, age: 0, sh: rng() });
      if (rng() < 0.3) { // some settle on the uncovered prize
        var ang = rng() * 6.28, rr = R_BRUSH * (0.2 + rng() * 1.0), px = lx + Math.cos(ang) * rr, py = ly + Math.sin(ang) * rr;
        if (inWin(sim, px, py)) sim.stuck.push({ x: px, y: py, a: rng() * 6.28, sz: 0.5 + rng() * (rng() < 0.25 ? 1.9 : 0.8), seed: rng(), sh: rng(), born: sim.t });
      }
    }
    if (sim.flakes.length > 700) sim.flakes.splice(0, sim.flakes.length - 700);
    if (sim.stuck.length > 900) sim.stuck.splice(0, sim.stuck.length - 900);
  }
  function turn(pts) {
    var N = pts.length, a = pts[N - 1], b = pts[N - 7], c = pts[N - 13];
    var u1 = Math.atan2(a[1] - b[1], a[0] - b[0]), u0 = Math.atan2(b[1] - c[1], b[0] - c[0]);
    var d = Math.abs(u1 - u0); return d > Math.PI ? 2 * Math.PI - d : d;
  }
  // type: 'down' | 'move' | 'up'; (lx, ly) card-local pt
  function pointer(sim, type, lx, ly) {
    if (type === 'down') {
      sim.touch = { lx: lx, ly: ly };
      if (sim.clearT == null) { sim.cur = { pts: [[lx, ly]], seed: sim.seedN++, done: false }; sim.strokes.push(sim.cur); }
      return;
    }
    if (!sim.touch) return;
    var prev = sim.touch; sim.touch = { lx: lx, ly: ly };
    if (type === 'up') { if (sim.cur) sim.cur.done = true; sim.cur = null; sim.touch = null; return; }
    if (!sim.cur) return;
    var pts = sim.cur.pts, last = pts[pts.length - 1], dx = lx - last[0], dy = ly - last[1], d = Math.hypot(dx, dy);
    if (d < STEP) return;
    var n = Math.floor(d / STEP);
    for (var i = 1; i <= n; i++) pts.push([last[0] + dx * i / n, last[1] + dy * i / n]);
    markCover(sim, last[0], last[1], lx, ly, R_BRUSH);
    var sd = Math.hypot(lx - prev.lx, ly - prev.ly) || 1;
    if (inWin(sim, lx, ly) || inWin(sim, last[0], last[1])) spawnFlakes(sim, lx, ly, (lx - prev.lx) / sd, (ly - prev.ly) / sd, d);
    var N = pts.length; // split long or sharply turning strokes so every ribbon polygon stays simple
    if (N > 140 || (N > 12 && turn(pts) > 1.6)) {
      sim.cur.done = true; sim.cur.split = true;
      sim.cur = { pts: [pts[N - 1].slice()], seed: sim.seedN++, done: false, fromSplit: true }; sim.strokes.push(sim.cur);
    }
  }
  function startClear(sim) { sim.clearT = sim.t; if (sim.cur) { sim.cur.done = true; sim.cur = null; } }
  // y of the tearing front (card-local), c = seconds since the clear began
  function clearFront(sim, c) { var H = sim.card.h, p = sat(c / CLEAR_DUR); return H + 8 - (H + 30) * (1 - (1 - p) * (1 - p)); }
  function advance(sim, dt) {
    var Hs = 1 / 120, end = sim.t + dt;
    while (sim.t < end - 1e-9) {
      var h = Math.min(Hs, end - sim.t); sim.t += h;
      var tr = 0, ty = 0, C = sim.card;
      if (sim.touch && sim.cur) { tr = (3 - 4 * sat(sim.touch.ly / C.h)) * D2R; ty = clamp((sim.touch.lx / C.w - 0.5) * 6, -3, 3) * D2R; }
      var k = 60, z = 2 * 0.8 * Math.sqrt(k), T = sim.tilt;
      T.vrx += (k * (tr - T.rx) - z * T.vrx) * h; T.rx += T.vrx * h;
      T.vry += (k * (ty - T.ry) - z * T.vry) * h; T.ry += T.vry * h;
      if (sim.clearT == null && sim.cover >= CLEAR_AT) startClear(sim);
      if (sim.clearT != null) clearFlakes(sim, h);
      for (var i = sim.flakes.length - 1; i >= 0; i--) {
        var f = sim.flakes[i]; f.age += h;
        f.vx *= Math.pow(0.08, h); f.vy = 95 + (f.vy - 95) * Math.pow(0.12, h);
        f.x += f.vx * h + Math.sin(f.f) * 8 * h; f.y += f.vy * h; f.a += f.va * h; f.f += f.vf * h;
        if (f.age > f.life) sim.flakes.splice(i, 1);
      }
    }
  }
  function clearFlakes(sim, dt) {
    var c = sim.t - sim.clearT; if (c > CLEAR_DUR) return;
    var I = sim.card.win, fy = clearFront(sim, c), rng = sim.rng;
    sim.nextFlake += 110 * dt * 6;
    while (sim.nextFlake >= 1) {
      sim.nextFlake -= 1;
      var lx = I.x + rng() * I.w, ly = clamp(fy + (rng() - 0.3) * 18, I.y, I.y + I.h), big = rng() < 0.35;
      sim.flakes.push({ x: lx, y: ly, vx: (lx - sim.card.w / 2) * 0.9 + (rng() - 0.5) * 80, vy: -40 - rng() * 90, a: rng() * 6.28, va: (rng() - 0.5) * 16, f: rng() * 6.28, vf: (rng() - 0.5) * 20,
        sz: big ? 1.8 + rng() * 2.8 : 0.6 + rng() * 0.9, seed: rng(), life: 1.4 + rng() * 1.6, age: 0, sh: rng() });
    }
    if (sim.flakes.length > 900) sim.flakes.splice(0, sim.flakes.length - 900);
  }
  // card pose: finger lean + the bounce when the foil tears away
  function pose(sim) {
    var p = { rx: sim.tilt.rx, ry: sim.tilt.ry, s: 1 };
    if (sim.clearT != null) { var c = sim.t - sim.clearT; p.s += 0.03 * Math.sin(Math.PI * sat(c / 0.55)); p.rx += 4 * D2R * Math.sin(Math.PI * sat(c / 0.7)); }
    return p;
  }

  // ---- geometry ----
  function windowJag(sim) { // ragged window outline the clear leaves behind (also the clip for every scratch)
    if (sim.jag) return sim.jag;
    var pts = [], I = sim.card.win, seg = [[I.x, I.y, I.x + I.w, I.y], [I.x + I.w, I.y, I.x + I.w, I.y + I.h], [I.x + I.w, I.y + I.h, I.x, I.y + I.h], [I.x, I.y + I.h, I.x, I.y]], s = 0;
    for (var e = 0; e < 4; e++) {
      var a = seg[e], Lh = Math.hypot(a[2] - a[0], a[3] - a[1]), n = Math.round(Lh / 1.5), nx = (a[3] - a[1]) / Lh, ny = -(a[2] - a[0]) / Lh;
      for (var i = 0; i < n; i++) {
        var u = i / n; s += 1.5;
        var o = -1.5 + 7 * (vnoise(s * 0.06, 3) - 0.5) + 3 * (vnoise(s * 0.35, 4) - 0.5) + (hash1(s * 3.1) > 0.88 ? 2.6 : 0) + 5 * Math.max(0, vnoise(s * 0.03, 5) - 0.62);
        var cu = Math.min(u * Lh, (1 - u) * Lh), cr = I.r - Math.min(I.r, cu); o -= cr * cr / (2 * I.r) * 1.1;
        pts.push([a[0] + (a[2] - a[0]) * u - nx * o, a[1] + (a[3] - a[1]) * u - ny * o]);
      }
    }
    return (sim.jag = pts);
  }
  function ribbon(st) { // claw-edged polygon around a stroke centreline
    if (st.poly && st.done) return st.poly;
    var p = st.pts, N = p.length; if (N < 2) return null;
    var Lh = (N - 1) * STEP, Lp = [], Rp = [], i, k, aa, rr;
    for (i = 0; i < N; i++) {
      var a = p[Math.max(0, i - 3)], b = p[Math.min(N - 1, i + 3)], tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty) || 1;
      var nx = -ty / tl, ny = tx / tl, s = i * STEP;
      var tapA = st.fromSplit ? 1 : smooth(0, 16, s), tapB = (st.done && !st.split) ? smooth(0, 22, Lh - s) : 1;
      var r = R_BRUSH * (0.25 + 0.75 * Math.min(tapA, tapB));
      var jl = 1 + 0.34 * (vnoise(s * 0.33, st.seed) - 0.5) + 0.22 * (vnoise(s * 1.3, st.seed + 9) - 0.5) + (hash1(s * 1.7 + st.seed) > 0.86 ? 0.22 : 0);
      var jr = 1 + 0.34 * (vnoise(s * 0.33, st.seed + 31) - 0.5) + 0.22 * (vnoise(s * 1.3, st.seed + 41) - 0.5) + (hash1(s * 2.3 + st.seed) > 0.86 ? 0.22 : 0);
      Lp.push([p[i][0] + nx * r * jl, p[i][1] + ny * r * jl]); Rp.push([p[i][0] - nx * r * jr, p[i][1] - ny * r * jr]);
    }
    var out = Lp.slice(), e = p[N - 1], ea = Math.atan2(Lp[N - 1][1] - e[1], Lp[N - 1][0] - e[0]), er = Math.hypot(Lp[N - 1][0] - e[0], Lp[N - 1][1] - e[1]);
    for (k = 1; k < 8; k++) { aa = ea - Math.PI * k / 8; rr = er * (0.85 + 0.3 * hash1(st.seed * 7 + k)); out.push([e[0] + Math.cos(aa) * rr, e[1] + Math.sin(aa) * rr]); }
    for (i = N - 1; i >= 0; i--) out.push(Rp[i]);
    var b0 = p[0], ba = Math.atan2(Rp[0][1] - b0[1], Rp[0][0] - b0[0]), br = Math.hypot(Rp[0][0] - b0[0], Rp[0][1] - b0[1]);
    for (k = 1; k < 8; k++) { aa = ba - Math.PI * k / 8; rr = br * (0.85 + 0.3 * hash1(st.seed * 5 + k)); out.push([b0[0] + Math.cos(aa) * rr, b0[1] + Math.sin(aa) * rr]); }
    if (st.done) st.poly = out;
    return out;
  }
  function frontPoly(sim, fy) { var W = sim.card.w, H = sim.card.h, pts = [[-10, H + 20]]; for (var x = -10; x <= W + 10; x += 3) pts.push([x, fy + 7 * (vnoise(x * 0.08, 11) - 0.5) + 4 * (vnoise(x * 0.4, 12) - 0.5)]); pts.push([W + 10, H + 20]); return pts; }

  // flake → quad corners + shade (bright when its face turns to the light). pal = [dark, mid, light] rgb 0..1
  function flakeQuad(x, y, sz, a, flip, seed) {
    var ca = Math.cos(a), sa = Math.sin(a), fs = 0.25 + 0.75 * Math.abs(Math.cos(flip)), c = [];
    for (var i = 0; i < 4; i++) { var ang = i * Math.PI / 2 + (hash1(seed * 13 + i) - 0.5) * 0.9, rr = sz * (0.6 + 0.7 * hash1(seed * 29 + i)); var lx = Math.cos(ang) * rr, ly = Math.sin(ang) * rr * fs; c.push([x + lx * ca - ly * sa, y + lx * sa + ly * ca]); }
    return c;
  }
  function shade(pal, v, sh) {
    var A = v < 0.5 ? pal[0] : pal[1], B = v < 0.5 ? pal[1] : pal[2], u = v < 0.5 ? v * 2 : (v - 0.5) * 2;
    return [(A[0] + (B[0] - A[0]) * u) * (0.9 + 0.1 * sh), (A[1] + (B[1] - A[1]) * u) * (0.9 + 0.1 * sh), A[2] + (B[2] - A[2]) * u];
  }
  // everything a renderer needs for one frame
  function frame(sim, pal) {
    var t = sim.t, clear = sim.clearT == null ? -1 : t - sim.clearT, polys = [], i;
    for (i = 0; i < sim.strokes.length; i++) { var r = ribbon(sim.strokes[i]); if (r) polys.push(r); }
    var flakes = [], stuck = [];
    for (i = 0; i < sim.flakes.length; i++) {
      var f = sim.flakes[i], al = sat((f.life - f.age) / 0.5) * sat(f.age / 0.05), v = 0.15 + 0.85 * Math.pow(Math.abs(Math.cos(f.f + 0.6)), 1.5);
      flakes.push({ q: flakeQuad(f.x, f.y, f.sz, f.a, f.f, f.seed), c: shade(pal, v, f.sh), a: al });
    }
    var fade = clear < 0 ? 1 : 1 - smooth(0.3, 2.2, clear), fy = clear < 0 ? null : clearFront(sim, clear);
    if (fade > 0) for (i = 0; i < sim.stuck.length; i++) {
      var s = sim.stuck[i], vv = 0.3 + 0.7 * hash1(s.seed * 91 + 3), sa = sat((t - s.born) / 0.12) * fade * (0.55 + 0.45 * hash1(s.seed * 7));
      if (clear >= 0) sa *= 1 - smooth(-10, 25, fy - s.y) * 0.5;
      stuck.push({ q: flakeQuad(s.x, s.y, s.sz, s.a, 0.3, s.seed), c: shade(pal, vv, s.sh), a: sa });
    }
    var holeShadow = clear < 0 ? 1 : 1 - smooth(0, 0.5, clear);
    return { t: t, pose: pose(sim), polys: polys, clear: clear, front: fy == null ? null : frontPoly(sim, fy), done: clear >= CLEAR_DUR,
      win: windowJag(sim), flakes: flakes, stuck: stuck, holeShadow: holeShadow, cover: sim.cover };
  }

  return { R_BRUSH: R_BRUSH, CLEAR_AT: CLEAR_AT, CLEAR_DUR: CLEAR_DUR, makeSim: makeSim, pointer: pointer, advance: advance, frame: frame };
});
