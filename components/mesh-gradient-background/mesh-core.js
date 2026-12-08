/*
 * Mesh gradient background — shared core (WebGL demo + React Native Skia component).
 *
 * A soft colour field made of four colours, mixed by domain-warped fbm noise: two low-octave noise
 * fields push the sample point around (the warp), a five-octave fbm of the warped point picks base → mid,
 * a second one lays in the light colour, and a narrow "vein" where the first field crosses its midpoint
 * gets a faint highlight. Static paper grain on top. The flow is driven by a phase 0..1 that moves the
 * noise offsets around closed circles, so `period` seconds later the field is exactly where it started
 * (seamless loops). The shader body is written once in the GLSL ES 1 / SkSL common subset.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MeshCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEFAULTS = { period: 10, scale: 0.95, warp: 1.1, grain: 0.03 };

  // palettes for the demo, taken from the shop's product cards: [base, mid, light, highlight, ink]
  var PALETTES = {
    lamp: ['#253127', '#4c6844', '#a9a058', '#eadc9c', '#efe8d6'],
    chair: ['#9fb2df', '#c3cff0', '#eef0f5', '#f7efe2', '#18203a'],
    citrus: ['#eba36f', '#f4c79c', '#f8e3cc', '#fff3e3', '#3a2414'],
  };

  var BODY = [
    'float hash21(float2 p) { p = fract(p * float2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }',
    'float vnoise(float2 p) {',
    '  float2 i = floor(p); float2 f = fract(p); float2 u = f * f * (3.0 - 2.0 * f);',
    '  float a = hash21(i); float b = hash21(i + float2(1.0, 0.0)); float c = hash21(i + float2(0.0, 1.0)); float d = hash21(i + float2(1.0, 1.0));',
    '  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);',
    '}',
    'float2 rot(float2 p) { return float2(1.6 * p.x - 1.2 * p.y, 1.2 * p.x + 1.6 * p.y); }',
    'float fbm3(float2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 3; i++) { v += a * vnoise(p); p = rot(p); a *= 0.5; } return v; }',
    'float4 shade(float2 fc) {',
    '  float2 uv = fc / uRes;',
    '  float2 p = (uv - 0.5) * float2(uRes.x / uRes.y, 1.0) * uParams.x;',
    '  float a = uPhase * 6.2831853;',
    // offsets travel closed circles (1× and 2× per period) so the loop is seamless
    '  float2 d1 = float2(cos(a), sin(a)) * 0.6;',
    '  float2 d2 = float2(cos(2.0 * a + 1.3), sin(2.0 * a + 1.3)) * 0.3;',
    '  float n1 = fbm3(p * 0.9 + d1);',
    '  float n2 = fbm3(p * 0.9 + float2(5.2, 1.3) - d2);',
    '  float2 w = p + uParams.y * float2(n1 - 0.45, n2 - 0.45);',
    '  float f0 = fbm3(p * 0.8 + w * 0.8 + d2 * 0.3);',
    '  float f1 = fbm3(w * 1.05 + float2(3.1, 7.7) + d1 * 0.35);',
    '  float3 col = mix(uC0, uC1, smoothstep(0.20, 0.64, f0));',
    '  col = mix(col, uC2, smoothstep(0.36, 0.74, f1) * 0.8);',
    '  float s = clamp(0.5 + (f0 - 0.5) * 1.4, 0.0, 1.0);',
    '  float vein = 1.0 - abs(2.0 * s - 1.0);',
    '  col = mix(col, uC3, pow(vein, 4.0) * 0.4);',
    '  col += (hash21(fc * 1.37 + 11.0) - 0.5) * uParams.z;',
    '  return float4(col, 1.0);',
    '}',
  ].join('\n');

  var UNIFORMS = 'uniform float2 uRes; uniform float uPhase; uniform float3 uParams; uniform float3 uC0; uniform float3 uC1; uniform float3 uC2; uniform float3 uC3;';

  function glsl() {
    return ['precision highp float;', '#define float2 vec2', '#define float3 vec3', '#define float4 vec4',
      UNIFORMS.replace(/float2/g, 'vec2').replace(/float3/g, 'vec3'), BODY,
      'void main() { gl_FragColor = shade(vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y)); }'].join('\n');
  }
  function sksl() {
    return [UNIFORMS, BODY, 'half4 main(float2 fc) { return half4(shade(fc)); }'].join('\n');
  }

  function hex(h) {
    'worklet';
    return [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
  }
  /** blend two palettes (hex strings) → 4 linear-ish rgb triplets for the uniforms */
  function mixPalette(a, b, k) {
    'worklet';
    var out = [];
    for (var i = 0; i < 4; i++) {
      var x = hex(a[i]), y = hex(b[i]);
      out.push([x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k]);
    }
    return out;
  }
  function phase(t, period) {
    'worklet';
    var p = t / (period || DEFAULTS.period);
    return p - Math.floor(p);
  }

  return { DEFAULTS: DEFAULTS, PALETTES: PALETTES, glsl: glsl, sksl: sksl, mixPalette: mixPalette, phase: phase, hex: hex };
});
