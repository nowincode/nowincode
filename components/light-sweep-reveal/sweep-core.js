/*
 * Light sweep reveal — shared core (WebGL demo + React Native Skia component).
 *
 * A soft light wakes at the top edge of the card, spreads into a full-width bowed band and sweeps
 * down; the next image is revealed behind the band. The light is screen-blended (bright areas go
 * white, dark areas pick up a cool tint), the card lifts ×1.068 during the sweep and settles back.
 *
 * Time unit inside the timeline is F = t·60 (frames at 60 fps), t = seconds since the transition started.
 * The shader body is written once in the GLSL ES1 / SkSL common subset; glsl()/sksl() add wrappers.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SweepCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DURATION = 4.0; // s, transition fully settled
  var LIFT = 0.068;
  // band centre in card-normalised v (0 = top, 1 = bottom), F → v
  var BAND_C = [
    [0, 0.06], [42, 0.06], [48, 0.07], [52, 0.085], [55, 0.1], [58, 0.125], [60, 0.155], [62, 0.187],
    [64, 0.222], [66, 0.26], [68, 0.299], [70, 0.345], [72, 0.387], [74, 0.434], [76, 0.479], [78, 0.53],
    [80, 0.577], [82, 0.627], [84, 0.674], [86, 0.72], [88, 0.771], [90, 0.825], [92, 0.875], [94, 0.93],
    [96, 0.98], [98, 1.03], [102, 1.11], [108, 1.2], [116, 1.27], [130, 1.37], [146, 1.45], [240, 1.45],
  ];
  // horizontal gaussian half-width of the light (u): a top-centre glow that widens into a band
  var BAND_WX = [[0, 0.25], [16, 0.25], [22, 0.4], [25, 0.5], [28, 0.8], [34, 1.0], [40, 1.6], [46, 4.0], [240, 4.0]];

  function clamp01(x) {
    'worklet';
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }
  function slope(tab, i) {
    'worklet';
    var h0 = tab[i][0] - tab[i - 1][0], h1 = tab[i + 1][0] - tab[i][0];
    var d0 = (tab[i][1] - tab[i - 1][1]) / h0, d1 = (tab[i + 1][1] - tab[i][1]) / h1;
    if (d0 * d1 <= 0) return 0;
    return (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
  }
  // monotone cubic interpolation over [[x, y], ...]
  function mono(tab, x) {
    'worklet';
    var n = tab.length;
    if (x <= tab[0][0]) return tab[0][1];
    if (x >= tab[n - 1][0]) return tab[n - 1][1];
    var i = 0;
    while (i < n - 2 && x > tab[i + 1][0]) i++;
    var x0 = tab[i][0], x1 = tab[i + 1][0], y0 = tab[i][1], y1 = tab[i + 1][1];
    var h = x1 - x0, d = (y1 - y0) / h;
    var m0 = i > 0 ? slope(tab, i) : d, m1 = i + 1 < n - 1 ? slope(tab, i + 1) : d;
    if (d === 0) { m0 = 0; m1 = 0; }
    var s = (x - x0) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * y0 + (s3 - 2 * s2 + s) * h * m0 + (-2 * s3 + 3 * s2) * y1 + (s3 - s2) * h * m1;
  }

  /** frame(t): t = seconds since the transition began (negative / huge = idle). */
  function frame(t) {
    'worklet';
    var F = t * 60;
    if (!(F >= 0) || F > 240) F = 240;
    var up = clamp01((F - 16) / 24);
    up = 1 - (1 - up) * (1 - up); // easeOutQuad
    var dn = clamp01((F - 96) / 54);
    dn = (1 - Math.cos(Math.PI * dn)) / 2; // easeInOutSine
    var k = up * (1 - dn);
    var a = clamp01((F - 1.5) / 9.5);
    var f = clamp01((F - 132) / 16);
    a = a * (1 - f * f);
    var c = mono(BAND_C, F);
    // reveal front: held above the card while the light wakes, joins the band once it starts moving
    var g = clamp01((F - 48) / 14);
    g = g * g * (3 - 2 * g);
    return { scale: 1 + LIFT * k, lift: k, amp: a, c: c, wx: mono(BAND_WX, F), r: c - 0.2 * (1 - g) };
  }

  var BODY = [
    // per-channel light profile above (d < 0) / below the band centre, softly saturated
    'float3 bandProfile(float d) {',
    '  float a = abs(d);',
    '  float3 A = d < 0.0 ? float3(1.40, 1.75, 1.15) : float3(1.05, 1.55, 1.45);',
    '  float3 s = d < 0.0 ? float3(0.170, 0.105, 0.310) : float3(0.200, 0.095, 0.140);',
    '  float3 p = d < 0.0 ? float3(0.95, 0.80, 1.70) : float3(1.45, 0.90, 1.05);',
    '  float3 x = A * exp(-pow(float3(a) / s + 1.0e-6, p));',
    '  return x / pow(1.0 + pow(x, float3(10.0)), float3(0.1));',
    '}',
    'float4 shade(float2 uv) {',
    '  float3 before = imgFrom(uv).rgb;',
    '  float3 after = imgTo(uv).rgb;',
    // bowed front: the centre runs 0.07 card-heights below the edges
    '  float bx = (uv.x - 0.5) / 0.28;',
    '  float bow = 0.07 * exp(-bx * bx);',
    '  float cy = uBand.y + bow;',
    '  float cr = uBand.w + bow;',
    '  float reveal = smoothstep(cr - 0.01, cr - 0.05, uv.y);',
    '  float3 base = mix(before, after, reveal);',
    '  float hq = (uv.x - 0.5) / uBand.z;',
    '  float hx = exp(-hq * hq);',
    '  float3 g = clamp(uBand.x * hx * bandProfile(uv.y - cy), 0.0, 1.0);',
    '  return float4(1.0 - (1.0 - base) * (1.0 - g), 1.0);',
    '}',
  ].join('\n');

  function glsl() {
    return [
      'precision highp float;', '#define float2 vec2', '#define float3 vec3', '#define float4 vec4',
      'uniform vec2 uRes;', 'uniform vec4 uBand;', 'uniform sampler2D uFrom;', 'uniform sampler2D uTo;',
      'vec4 imgFrom(vec2 uv) { return texture2D(uFrom, uv); }',
      'vec4 imgTo(vec2 uv) { return texture2D(uTo, uv); }',
      BODY,
      'void main() { gl_FragColor = shade(vec2(gl_FragCoord.x / uRes.x, 1.0 - gl_FragCoord.y / uRes.y)); }',
    ].join('\n');
  }
  // SkSL: canvas units; children are image shaders already fitted to the card rect
  function sksl() {
    return [
      'uniform float2 uRes;', 'uniform float4 uBand;', 'uniform shader uFrom;', 'uniform shader uTo;',
      'float4 imgFrom(float2 uv) { return uFrom.eval(uv * uRes); }',
      'float4 imgTo(float2 uv) { return uTo.eval(uv * uRes); }',
      BODY,
      'half4 main(float2 fc) { return half4(shade(fc / uRes)); }',
    ].join('\n');
  }

  return { DURATION: DURATION, LIFT: LIFT, BAND_C: BAND_C, BAND_WX: BAND_WX, frame: frame, mono: mono, glsl: glsl, sksl: sksl };
});
