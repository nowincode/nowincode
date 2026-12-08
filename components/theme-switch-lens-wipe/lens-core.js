/*
 * Theme switch lens wipe — shared core (WebGL demo + React Native Skia component).
 *
 * A crescent-shaped lens band sweeps up the whole screen (edges lead the centre). The old theme is ahead
 * of the front, the new theme behind it. Around the front the content is pulled into a meniscus: content
 * just ahead is nudged up, content at and behind the front is stretched down, with the red / blue
 * channels split a few points apart; a soft band of light trails the front and a thin bright rim
 * sits on it. The sweep takes 0.95 s; lens strength ramps in over 60 ms and out over the last 25 %.
 *
 * Units: points. frame(t) → uniforms; the shader body is written once in the GLSL ES1 / SkSL common
 * subset, glsl() / sksl() add the wrappers (same pattern as light-sweep-reveal).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LensCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DURATION = 0.95;
  var ARCH = 70; // pt the edges lead the centre by

  function clamp01(x) {
    'worklet';
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }
  /** t = seconds since the switch started (≥ DURATION or < 0 → idle). H = screen height (pt). */
  function frame(t, H) {
    'worklet';
    if (!(t >= 0) || t >= DURATION) return { front: -1e4, arch: ARCH, amp: 0, done: true };
    var u = t / DURATION;
    // quick launch off the bottom edge, steady climb, eased exit past the top
    var e = 1 - Math.pow(1 - u, 1.55);
    e = 0.82 * e + 0.18 * u;
    var front = H + 60 + (-(ARCH + 140) - (H + 60)) * e;
    var amp = clamp01(t / 0.06) * (1 - clamp01((u - 0.75) / 0.25));
    return { front: front, arch: ARCH, amp: amp, done: false };
  }

  var BODY = [
    'float4 shade(float2 p) {',
    '  float W = uRes.x;',
    '  float xn = (p.x - W * 0.5) / (W * 0.5);',
    '  float f = uBand.x - uBand.y * xn * xn;',
    '  float s = p.y - f;',
    '  float A = uBand.z;',
    // meniscus displacement (pt): ahead −, behind +, magnified around s = 0
    '  float th = 2.0 / (1.0 + exp(-2.0 * s / 26.0)) - 1.0;',
    '  float env = s < 0.0 ? exp(-(s / 80.0) * (s / 80.0)) : exp(-(s / 170.0) * (s / 170.0));',
    '  float disp = 28.0 * A * ((1.0 + th) * 0.6 - 0.2) * env;',
    '  float ck = A * exp(-(s / 46.0) * (s / 46.0));',
    '  float k = smoothstep(-1.2, 1.2, s);',
    '  float2 q = float2(p.x, p.y - disp);',
    '  float dr = disp * 0.16 * ck, db = disp * 0.22 * ck;',
    '  float3 o = float3(imgFrom(float2(q.x, q.y + dr)).r, imgFrom(q).g, imgFrom(float2(q.x, q.y - db)).b);',
    '  float3 n = float3(imgTo(float2(q.x, q.y + dr)).r, imgTo(q).g, imgTo(float2(q.x, q.y - db)).b);',
    '  float3 c = mix(o, n, k);',
    // trailing light band (screen blend) + thin rim on the front
    '  float g = A * uGlow.a * exp(-((s - 22.0) / 30.0) * ((s - 22.0) / 30.0));',
    '  float rim = A * 0.55 * exp(-(s / 1.8) * (s / 1.8));',
    '  float3 L = clamp(uGlow.rgb * g + float3(rim), 0.0, 1.0);',
    '  c = 1.0 - (1.0 - c) * (1.0 - L);',
    '  return float4(c, 1.0);',
    '}',
  ].join('\n');

  function glsl() {
    return [
      'precision highp float;', '#define float2 vec2', '#define float3 vec3', '#define float4 vec4',
      'uniform vec2 uRes;', 'uniform float uDpr;', 'uniform vec3 uBand;', 'uniform vec4 uGlow;', 'uniform sampler2D uFrom;', 'uniform sampler2D uTo;',
      'vec4 imgFrom(vec2 p) { return texture2D(uFrom, p / uRes); }',
      'vec4 imgTo(vec2 p) { return texture2D(uTo, p / uRes); }',
      BODY,
      'void main() { gl_FragColor = shade(vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr); }',
    ].join('\n');
  }
  // SkSL: canvas units = pt; children are image shaders already fitted to the screen rect
  function sksl() {
    return [
      'uniform float2 uRes;', 'uniform float3 uBand;', 'uniform float4 uGlow;', 'uniform shader uFrom;', 'uniform shader uTo;',
      'float4 imgFrom(float2 p) { return uFrom.eval(clamp(p, float2(0.5), uRes - 0.5)); }',
      'float4 imgTo(float2 p) { return uTo.eval(clamp(p, float2(0.5), uRes - 0.5)); }',
      BODY,
      'half4 main(float2 p) { return half4(shade(p)); }',
    ].join('\n');
  }

  return { DURATION: DURATION, ARCH: ARCH, frame: frame, glsl: glsl, sksl: sksl };
});
