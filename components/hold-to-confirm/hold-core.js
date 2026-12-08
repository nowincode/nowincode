/*
 * Hold to confirm — shared core (web demo + React Native Skia component consume this file).
 * buttonFrame(events, kind, t, opt) is pure: it folds the event list (ms) up to t and returns everything a
 * renderer needs. The button surface is one shader (SHADER_SKSL / SHADER_GLSL): a soft idle glow under the
 * bottom edge, plus a light that floods in from the left while held (a blurred bar with a curved front),
 * mapped through a colour ramp and screen-blended over the idle surface.
 *
 *   press     the pill eases to 0.96x (200 ms) and the label blurs over to "keep holding";
 *   holding   progress is linear over 2 s; the light front advances (F = (0.036 + 0.94 p) W) and fine
 *             sparks ride it; the label turns dark as the light passes under it (p 0.53 -> 0.83);
 *   release   early: the light drains back (260 ms + 260 ms x progress) and the label returns;
 *   complete  the light floods past the right edge into the done ramp (280 ms), the label swaps to a
 *             check + done text, and (for "confirm") a burst of particles leaves the outline;
 *   reset     the done surface fades back to idle (450 ms).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HoldCore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // ---------- layout ----------
  const L = {
    W: 337, H: 56,
    PRESS_S: 0.96,
    CHECK_W: 15, CHECK_GAP: 8, CHECK_STROKE: 1.8,
    CHECK_PATH: 'M2 8.2 L5.8 12 L13.2 3.2', // 15x15 box
  };
  function configure(o) { Object.assign(L, o || {}); return L; }

  const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
  const rgb = (a) => a.map((v) => v / 255);

  // ---------- colours ----------
  // idle glow = base + lobeA*g(cxa,rxa) + lobeB*g(cxb,rxb); lobes anchored below the bottom edge
  const GLOW_SHAPE = [0.32, 0.70, 0.25, 0.26, 0.85, 1.45]; // cxa, cxb, rxa, rxb (x W), ry, cy (x H)
  // fill ramp stops at I = STOPS, values in screen-inverse space: out = 1-(1-idle)(1-ramp(I))
  const STOPS = [0, 0.2, 0.35, 0.5, 0.62, 0.74, 0.86, 1.0];
  // confirm: ink surface, warm amber glow, the light runs through bronze to cream; done = warm paper.
  // danger:  ink surface, brick glow, the light runs through rust to pale clay. Hex only (interpolated).
  const KINDS = {
    confirm: {
      base: hex('#17150f'), lobeA: rgb([92, 70, 40]), lobeB: rgb([70, 46, 26]),
      fill: ['#000000', '#000000', '#000000', '#2a2219', '#5e4a34', '#a3825b', '#e4cba2', '#fbf4e6'].map(hex),
      done: ['#e6dcc9', '#e6dcc9', '#e6dcc9', '#e6dcc9', '#e7ddca', '#ece3d2', '#efe7d8', '#f5eee2'].map(hex),
      idleText: '#f6f0e4', holdText: '#3d2f20', doneText: '#1b1a17',
    },
    danger: {
      base: hex('#17110f'), lobeA: rgb([110, 44, 28]), lobeB: rgb([84, 30, 20]),
      fill: ['#000000', '#000000', '#000000', '#2b1d18', '#64382a', '#a65a40', '#e3a58c', '#fae3d8'].map(hex),
      done: ['#ead9d0', '#ead9d0', '#ead9d0', '#ead9d0', '#ebdad1', '#efe1d9', '#f2e6df', '#f7eee9'].map(hex),
      idleText: '#f8eee8', holdText: '#4a241a', doneText: '#1b1a17',
    },
  };
  // burst palette (confirm only), chosen to read on a light page
  const BURST_COLS = ['#1b1a17', '#1b1a17', '#8d877d', '#b98a4e', '#c9a46a', '#d9b98a', '#a3825b'];
  const SPARK_COL = '#fff5e2';

  // ---------- timing (ms) ----------
  const T = {
    HOLD: 2000,                 // progress is linear over the hold
    PRESS_IN: 200, PRESS_OUT: 230,
    TXT_KEEP: 220,              // idle label -> keep label
    TXT_DONE: 300, TXT_DONE_DELAY: 120, // keep label -> check + done label
    DONE_FILL: 280, DONE_DELAY: 15, // fill floods to the done ramp
    DARK_P0: 0.53, DARK_P1: 0.83, // label light -> dark as the light passes under it
    RETRACT_MIN: 260, RETRACT_PER_P: 260, // early release: light drains back
    RESET: 450,                 // done -> idle
    BLUR: 5,                    // label blur at the swap midpoint (pt)
    SPARK_EVERY: 34, SPARK_LIFE: [450, 900],
    BURST_N: 88, BURST_LIFE: [330, 600],
  };
  // fill shape (fitted): front F=(F0+F1 p)W, blurred bar with sigma=S0+S1 F, curved front, vertical bar
  const FILL = { F0: 0.036, F1: 0.94, LAG: -24, S0: 26, S1: 0.04, INS: -8, SY: 8, A2: 0.9, CURVE: 15, DONE_OVER: 20 };

  // ---------- helpers ----------
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const easeOut = (u) => 1 - Math.pow(1 - clamp(u, 0, 1), 3);
  const easeInOut = (u) => { u = clamp(u, 0, 1); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
  const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const mixHex = (a, b, k) => {
    const A = hex(a), B = hex(b);
    return '#' + A.map((v, i) => Math.round(lerp(v, B[i], k) * 255).toString(16).padStart(2, '0')).join('');
  };

  // ---------- per-button state fold ----------
  // phases: idle | holding | releasing | done | resetting
  function fold(events, id, t) {
    let s = { phase: 'idle', t0: 0, pr: 0, tr: 0, tc: 0, ts: 0, tPress: -1e9, tUnpress: -1e9, pressFrom: 0, pressed: false,
      labels: [{ key: 'idle', t: -1e9 }] };
    const pAt = (st, tt) => {
      if (st.phase === 'holding') return clamp((tt - st.t0) / T.HOLD, 0, 1);
      if (st.phase === 'releasing') return st.pr * (1 - easeInOut((tt - st.tr) / (T.RETRACT_MIN + T.RETRACT_PER_P * st.pr)));
      if (st.phase === 'done' || st.phase === 'resetting') return 1;
      return 0;
    };
    const pressAt = (st, tt) => st.pressed ? lerp(st.pressFrom, 1, easeOut((tt - st.tPress) / T.PRESS_IN))
      : lerp(st.pressFrom, 0, easeOut((tt - st.tUnpress) / T.PRESS_OUT));
    const setLabel = (key, tt) => { if (s.labels[s.labels.length - 1].key !== key) s.labels.push({ key, t: tt }); };
    const settle = (tt) => {
      // time-driven transitions up to tt
      if (s.phase === 'holding' && tt >= s.t0 + T.HOLD) {
        s.tc = s.t0 + T.HOLD; s.phase = 'done';
        s.pressFrom = pressAt(s, s.tc); s.pressed = false; s.tUnpress = s.tc;
        setLabel('done', s.tc);
      }
      if (s.phase === 'releasing' && tt >= s.tr + T.RETRACT_MIN + T.RETRACT_PER_P * s.pr) s.phase = 'idle';
      if (s.phase === 'resetting' && tt >= s.ts + T.RESET) s.phase = 'idle';
    };
    for (const e of events) {
      if (e.t > t) break;
      if (e.id !== id) continue;
      settle(e.t);
      if (e.type === 'down' && (s.phase === 'idle' || s.phase === 'releasing')) {
        const p = pAt(s, e.t);
        s.pressFrom = pressAt(s, e.t); s.pressed = true; s.tPress = e.t;
        s.phase = 'holding'; s.t0 = e.t - p * T.HOLD;
        setLabel('keep', e.t);
      } else if (e.type === 'up' && s.phase === 'holding') {
        s.pr = pAt(s, e.t); s.tr = e.t; s.phase = 'releasing';
        s.pressFrom = pressAt(s, e.t); s.pressed = false; s.tUnpress = e.t;
        setLabel('idle', e.t);
      } else if (e.type === 'reset' && s.phase === 'done') {
        s.phase = 'resetting'; s.ts = e.t; setLabel('idle', e.t);
      }
    }
    settle(t);
    s.p = pAt(s, t); s.press = clamp(pressAt(s, t), 0, 1);
    return s;
  }

  // label stack: current label fades/blurs in, previous one out (only the latest swap is shown)
  function labelLayers(s, kind, t, txt) {
    const K = KINDS[kind];
    const text = (key) => txt[key];
    const n = s.labels.length, cur = s.labels[n - 1], prev = n > 1 ? s.labels[n - 2] : null;
    const dur = cur.key === 'done' ? T.TXT_DONE : T.TXT_KEEP, delay = cur.key === 'done' ? T.TXT_DONE_DELAY : 0;
    const u = clamp((t - cur.t - delay) / dur, 0, 1);
    const out = [];
    const darkK = easeOut((s.p - T.DARK_P0) / (T.DARK_P1 - T.DARK_P0));
    const colorOf = (key) => key === 'done' ? K.doneText : key === 'keep' ? mixHex(K.idleText, K.holdText, darkK)
      : (s.phase === 'releasing' ? mixHex(K.idleText, K.holdText, darkK) : (s.phase === 'resetting' ? mixHex(K.doneText, K.idleText, easeInOut((t - s.ts) / T.RESET)) : K.idleText));
    if (prev && u < 1) {
      const uo = clamp(u / 0.95, 0, 1);
      out.push({ key: prev.key, text: text(prev.key), check: prev.key === 'done', color: colorOf(prev.key), a: 1 - easeInOut(uo), b: T.BLUR * easeOut(uo) });
    }
    const ui = clamp((u - 0.1) / 0.9, 0, 1);
    out.push({ key: cur.key, text: text(cur.key), check: cur.key === 'done', color: colorOf(cur.key), a: prev ? easeOut(ui) : 1, b: prev ? T.BLUR * (1 - easeOut(ui)) : 0 });
    return out;
  }

  // pill perimeter point at param u in [0,1): returns position + outward normal (pill-local, centre origin)
  function perimeter(u, w, h) {
    const r = h / 2, straight = w - h, P = 2 * straight + 2 * Math.PI * r;
    let d = u * P;
    if (d < straight) return { x: -straight / 2 + d, y: -r, nx: 0, ny: -1 };
    d -= straight;
    if (d < Math.PI * r) { const a = -Math.PI / 2 + d / r; return { x: straight / 2 + Math.cos(a) * r, y: Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) }; }
    d -= Math.PI * r;
    if (d < straight) return { x: straight / 2 - d, y: r, nx: 0, ny: 1 };
    d -= straight;
    const a = Math.PI / 2 + d / r; return { x: -straight / 2 + Math.cos(a) * r, y: Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) };
  }

  // ---------- frame ----------
  function buttonFrame(events, kind, t, opt) {
    const s = fold(events, (opt && opt.id) || kind, t);
    const celebrate = opt && opt.celebrate != null ? opt.celebrate : kind === 'confirm';
    const txt = (opt && opt.text) || { idle: 'Hold to confirm', keep: 'Keep holding', done: 'Confirmed' };
    const scale = lerp(1, L.PRESS_S, s.press);
    let F = (FILL.F0 + FILL.F1 * s.p) * L.W, done = 0, fill = 1;
    if (s.phase === 'idle') fill = 0;
    if (s.phase === 'done' || s.phase === 'resetting') {
      done = easeInOut((t - s.tc - T.DONE_DELAY) / T.DONE_FILL);
      F = lerp(F, L.W + FILL.DONE_OVER, done);
    }
    if (s.phase === 'resetting') fill = 1 - easeInOut((t - s.ts) / T.RESET);

    // sparkles riding the light front (both kinds) — emitted while holding
    const sparks = [];
    if (s.phase === 'holding' || s.phase === 'releasing' || s.phase === 'done') {
      const tEnd = s.phase === 'holding' ? t : s.phase === 'releasing' ? s.tr : s.tc;
      const i0 = Math.max(0, Math.floor((t - T.SPARK_LIFE[1] - s.t0) / T.SPARK_EVERY));
      for (let i = i0; s.t0 + i * T.SPARK_EVERY <= tEnd; i++) {
        const ts = s.t0 + i * T.SPARK_EVERY, seed = i * 7.13 + (kind === 'confirm' ? 0 : 91.7);
        const life = lerp(T.SPARK_LIFE[0], T.SPARK_LIFE[1], hash(seed + 1)), age = t - ts;
        if (age < 0 || age > life) continue;
        const u = age / life, pS = clamp((ts - s.t0) / T.HOLD, 0, 1);
        const fx = (FILL.F0 + FILL.F1 * pS) * L.W + FILL.LAG * 0.5;
        const x0 = fx - 10 + 34 * hash(seed + 2), y0 = 4 + (L.H - 8) * hash(seed + 3);
        const vx = 6 + 22 * hash(seed + 4), vy = -18 + 26 * hash(seed + 5);
        sparks.push({ x: x0 + vx * age / 1000, y: y0 + vy * age / 1000, r: 0.45 + 0.65 * hash(seed + 6), a: (0.35 + 0.55 * hash(seed + 7)) * Math.sin(Math.PI * u) });
      }
    }
    // celebration burst — confirm only (destructive actions get no celebration)
    const burst = [];
    if (celebrate && (s.phase === 'done' || s.phase === 'resetting')) {
      const age = t - s.tc;
      if (age >= 0 && age < T.BURST_LIFE[1]) {
        for (let i = 0; i < T.BURST_N; i++) {
          const seed = 500 + i * 3.71, life = lerp(T.BURST_LIFE[0], T.BURST_LIFE[1], hash(seed));
          if (age > life) continue;
          const u = (i + 0.8 * hash(seed + 1)) / T.BURST_N;
          const pt = perimeter(u, L.W * scale, L.H * scale);
          const d = 2.5 + 2.5 * hash(seed + 2) + (8 + 10 * hash(seed + 3)) * (1 - Math.exp(-age / 200));
          const tang = (hash(seed + 4) - 0.5) * 6 * (age / 1000);
          burst.push({ x: L.W / 2 + pt.x + pt.nx * d - pt.ny * tang, y: L.H / 2 + pt.y + pt.ny * d + pt.nx * tang,
            r: 0.7 + 1.3 * Math.pow(hash(seed + 5), 2), a: (1 - smooth(0.45 * life, life, age)) * (0.6 + 0.4 * hash(seed + 6)),
            col: BURST_COLS[Math.floor(hash(seed + 7) * BURST_COLS.length)] });
        }
      }
    }
    return { kind, phase: s.phase, p: s.p, scale, F, fill, done, labels: labelLayers(s, kind, t, txt), sparks, burst, completedAt: s.phase === 'done' ? s.tc : null };
  }

  // ---------- shader ----------
  // Written once in SkSL style; GLSL gets a #define prelude. Coordinates: fragCoord in px, /uPx -> pt, y down.
  const SHADER_BODY = `
uniform float2 uSize;
uniform float uPx;
uniform float uF;
uniform float uFill;
uniform float uDone;
uniform float3 uBase;
uniform float3 uLobeA;
uniform float3 uLobeB;
uniform float3 uRamp[16];

float phi(float z) { return 1.0 / (1.0 + exp(-1.702 * z)); }
float3 ramp(float I, float3 r0, float3 r1, float3 r2, float3 r3, float3 r4, float3 r5, float3 r6, float3 r7) {
  if (I < 0.2) return mix(r0, r1, I / 0.2);
  if (I < 0.35) return mix(r1, r2, (I - 0.2) / 0.15);
  if (I < 0.5) return mix(r2, r3, (I - 0.35) / 0.15);
  if (I < 0.62) return mix(r3, r4, (I - 0.5) / 0.12);
  if (I < 0.74) return mix(r4, r5, (I - 0.62) / 0.12);
  if (I < 0.86) return mix(r5, r6, (I - 0.74) / 0.12);
  return mix(r6, r7, clamp((I - 0.86) / 0.14, 0.0, 1.0));
}
float4 shade(float2 fc) {
  float2 p = fc / uPx;
  float W = uSize.x, H = uSize.y, r = H * 0.5;
  float qx = max(abs(p.x - W * 0.5) - (W * 0.5 - r), 0.0);
  float sd = length(float2(qx, p.y - r)) - r;
  float cov = clamp(0.5 - sd * uPx, 0.0, 1.0);
  if (cov <= 0.0) return float4(0.0);
  // idle bottom glow
  // (no pow() on signed bases: undefined in GLSL / SkSL, NaN on Skia + Metal)
  float ax = (p.x - ${GLOW_SHAPE[0]} * W) / (${GLOW_SHAPE[2]} * W), bx = (p.x - ${GLOW_SHAPE[1]} * W) / (${GLOW_SHAPE[3]} * W);
  float gy = (p.y - ${GLOW_SHAPE[5]} * H) / (${GLOW_SHAPE[4]} * H);
  float ga = exp(-ax * ax - gy * gy);
  float gb = exp(-bx * bx - gy * gy);
  float3 idle = clamp(uBase + uLobeA * ga + uLobeB * gb, 0.0, 1.0);
  // fill light: blurred bar [INS, E(y)] x [INS, H-INS], curved front
  float sg = ${FILL.S0.toFixed(1)} + ${FILL.S1} * uF;
  float v = clamp(abs(p.y - r) / r, 0.0, 1.0);
  float E = uF - (${FILL.LAG.toFixed(1)}) - ${FILL.CURVE.toFixed(1)} * (1.0 - sqrt(1.0 - v * v));
  float hx = phi((p.x - (${FILL.INS.toFixed(1)})) / sg) - phi((p.x - E) / sg);
  float hy = phi((p.y - (${FILL.INS.toFixed(1)})) / ${FILL.SY.toFixed(1)}) - phi((p.y - (H - (${FILL.INS.toFixed(1)}))) / ${FILL.SY.toFixed(1)});
  float A = mix(1.0 - (1.0 - ${FILL.A2}) * clamp((uF - 150.0) / (W - 150.0), 0.0, 1.0), 1.0, uDone);
  float I = clamp(A * hx * hy, 0.0, 1.0);
  float3 rf = ramp(I, uRamp[0], uRamp[1], uRamp[2], uRamp[3], uRamp[4], uRamp[5], uRamp[6], uRamp[7]);
  float3 rd = ramp(I, uRamp[8], uRamp[9], uRamp[10], uRamp[11], uRamp[12], uRamp[13], uRamp[14], uRamp[15]);
  float3 lit = mix(rf, rd, uDone) * uFill;
  float3 col = 1.0 - (1.0 - idle) * (1.0 - lit);
  // 1pt rim: light on dark, faintly dark on light
  float rim = clamp(1.0 - abs(sd + 0.55) / 0.6, 0.0, 1.0);
  float lum = dot(col, float3(0.299, 0.587, 0.114));
  col = clamp(col + rim * (0.12 * (1.0 - lum) + 0.45 * (idle - uBase) * (1.0 - lum) - 0.07 * lum), 0.0, 1.0);
  return float4(col * cov, cov);
}
`;
  const SHADER_SKSL = SHADER_BODY + `
half4 main(float2 fragCoord) { return half4(shade(fragCoord)); }
`;
  const SHADER_GLSL = `precision highp float;
#define float2 vec2
#define float3 vec3
#define float4 vec4
uniform float uResY;
` + SHADER_BODY + `
void main() { gl_FragColor = shade(vec2(gl_FragCoord.x, uResY - gl_FragCoord.y)); }
`;

  // uniforms in declaration order (Skia flattens in this order)
  function uniforms(bf, px) {
    const K = KINDS[bf.kind];
    return { uSize: [L.W, L.H], uPx: px, uF: bf.F, uFill: bf.fill, uDone: bf.done, uBase: K.base, uLobeA: K.lobeA, uLobeB: K.lobeB,
      uRamp: [...K.fill, ...K.done] };
  }

  return { L, T, KINDS, FILL, STOPS, BURST_COLS, SPARK_COL, configure, buttonFrame, uniforms, SHADER_SKSL, SHADER_GLSL, perimeter };
});
