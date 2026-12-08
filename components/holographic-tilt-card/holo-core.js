/*
 * Holographic tilt card — shared core (WebGL demo + React Native Skia component).
 *
 * The card tips towards the finger (up to 16°, critically damped follow, ω = 12) and its foil answers
 * the angle: a pastel rainbow (overlay blend, 0.8 strength at full tilt, 0.25 at rest) runs in diagonal bands that
 * slide across the face as the card turns, a narrow white sheen streak (screen) sweeps the other way,
 * a soft glare sits under the finger, and a scatter of glints flicker on as their angle comes round.
 * Releasing lets the card settle flat again.
 *
 * The shader body is written once in the GLSL ES1 / SkSL common subset; glsl() / sksl() add wrappers.
 * Uniforms: uRes (px), uTilt = (tx, ty, glareX, glareY) with tilt in −1..1 and glare in card uv,
 * uFx = (foil amount 0..1, glare amount 0..1, pixel ratio of uRes (1 in Skia), 0).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HoloCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var P = { maxDeg: 16, omega: 12, persp: 800, rest: 0.25, lift: 0.035 };

  // foil amount for a tilt (rest shimmer → full)
  function foil(tx, ty) {
    'worklet';
    var m = Math.sqrt(tx * tx + ty * ty);
    return P.rest + (1 - P.rest) * Math.min(1, m * 1.5);
  }
  // pointer (card-local, px) → tilt target, both axes in −1..1
  function aim(x, y, w, h) {
    'worklet';
    var tx = (x / w - 0.5) * 2, ty = (y / h - 0.5) * 2;
    return { tx: tx < -1 ? -1 : tx > 1 ? 1 : tx, ty: ty < -1 ? -1 : ty > 1 ? 1 : ty };
  }
  // critically damped follow; s = {x, v}
  function follow(s, to, dt) {
    var w = P.omega, d = s.x - to, e = Math.exp(-w * dt);
    s.x = to + (d + (s.v + w * d) * dt) * e;
    s.v = (s.v - (s.v + w * d) * w * dt) * e;
  }

  var BODY = [
    'float hash(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }',
    'float3 rainbow(float t) {',
    '  float3 c = 0.5 + 0.5 * cos(6.2831853 * (t + float3(0.0, 0.33, 0.67)));',
    '  return mix(c, float3(1.0), 0.22);',
    '}',
    'float3 overlay(float3 b, float3 f) {',
    '  float3 lo = 2.0 * b * f;',
    '  float3 hi = 1.0 - 2.0 * (1.0 - b) * (1.0 - f);',
    '  return float3(b.r < 0.5 ? lo.r : hi.r, b.g < 0.5 ? lo.g : hi.g, b.b < 0.5 ? lo.b : hi.b);',
    '}',
    'float4 shade(float2 uv) {',
    '  float4 src = img(uv);',
    '  float3 base = src.rgb;',
    '  float tx = uTilt.x;',
    '  float ty = uTilt.y;',
    '  float asp = uRes.y / uRes.x;',
    // diagonal coordinate across the face (aspect-correct), shifted by the tilt
    '  float q = uv.x * 0.78 + uv.y * asp * 0.62;',
    '  float shift = tx * 0.55 + ty * 0.38;',
    // rainbow bands, brightest in a broad diagonal swath that slides with the tilt
    '  float d = q - (0.86 + shift * 1.25);',
    '  float swath = 0.18 + 0.82 * exp(-d * d / 0.14);',
    '  float lines = 0.95 + 0.05 * sin((uv.x * 0.7 + uv.y * asp) * 190.0);',
    '  float3 rb = rainbow(q * 1.35 + shift * 1.6) * lines;',
    '  float k = uFx.x * 0.8 * swath;',
    '  float3 col = mix(base, overlay(base, rb), k);',
    // white sheen streak travelling against the bands (screen)
    '  float sd = q - (0.62 - shift * 1.6);',
    '  float sheen = exp(-sd * sd / 0.0016) * 0.5 + exp(-sd * sd / 0.02) * 0.16;',
    '  col = 1.0 - (1.0 - col) * (1.0 - float3(sheen * uFx.x));',
    // glints: one per cell, lit when the tilt brings its phase round
    '  float2 g = float2(13.0, 13.0 * asp);',
    '  float2 cell = floor(uv * g);',
    '  float h = hash(cell);',
    '  float2 c = (cell + 0.2 + 0.6 * float2(hash(cell + 3.1), hash(cell + 7.7))) / g;',
    '  float2 dp = (uv - c) * uRes / max(uFx.z, 1.0);',
    '  float ph = sin(6.2831853 * (h * 3.0 + tx * 1.3 - ty * 0.9));',
    '  float lit = pow(max(ph, 0.0), 10.0) * step(0.45, h) * uFx.x;',
    '  float r = length(dp);',
    '  float star = exp(-r * r / 2.2) + 0.5 * exp(-abs(dp.x) * 0.9) * exp(-dp.y * dp.y / 0.9) + 0.5 * exp(-abs(dp.y) * 0.9) * exp(-dp.x * dp.x / 0.9);',
    '  col = 1.0 - (1.0 - col) * (1.0 - float3(clamp(star * lit, 0.0, 1.0)));',
    // glare under the finger
    '  float2 gd = (uv - uTilt.zw) * float2(1.0, asp);',
    '  float gl = exp(-dot(gd, gd) / 0.09) * 0.32 * uFx.y;',
    '  col = 1.0 - (1.0 - col) * (1.0 - float3(gl));',
    // the edge turned away from the light darkens a touch
    '  col *= 1.0 - 0.07 * clamp((uv.x - 0.5) * tx + (uv.y - 0.5) * ty, 0.0, 1.0) * 2.0;',
    '  return float4(col * src.a, src.a);',
    '}',
  ].join('\n');

  function glsl() {
    return [
      'precision highp float;', '#define float2 vec2', '#define float3 vec3', '#define float4 vec4',
      'uniform vec2 uRes;', 'uniform vec4 uTilt;', 'uniform vec4 uFx;', 'uniform sampler2D uImg;',
      'vec4 img(vec2 uv) { return texture2D(uImg, uv); }',
      BODY,
      'void main() { gl_FragColor = shade(vec2(gl_FragCoord.x / uRes.x, 1.0 - gl_FragCoord.y / uRes.y)); }',
    ].join('\n');
  }
  function sksl() {
    return [
      'uniform float2 uRes;', 'uniform float4 uTilt;', 'uniform float4 uFx;', 'uniform shader uImg;',
      'float4 img(float2 uv) { return uImg.eval(uv * uRes); }',
      BODY,
      'half4 main(float2 fc) { return half4(shade(fc / uRes)); }',
    ].join('\n');
  }

  return { P: P, foil: foil, aim: aim, follow: follow, glsl: glsl, sksl: sksl };
});
