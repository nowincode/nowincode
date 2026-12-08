/**
 * MeshGradientBackground — a slowly flowing, domain-warped colour field (four colours + paper grain)
 * to sit behind content.
 *
 * Two low-octave noise fields warp the sample point; fbm of the warped point blends base → mid, a second
 * fbm lays in the light colour and a soft "vein" picks up the highlight. The noise offsets run closed
 * circles, so the field returns to its start every `period` seconds (seamless). Changing `colors` blends
 * the palette over `transition` ms instead of cutting.
 *
 * Shader body is shared with the web demo: ./mesh-core.js (GLSL ES 1 / SkSL common subset).
 *
 * Expo SDK 54 · @shopify/react-native-skia · react-native-reanimated.
 *
 *   <MeshGradientBackground width={264} height={352} radius={22}
 *     colors={['#253127', '#4c6844', '#a9a058', '#eadc9c']}>
 *     {...your product card content...}
 *   </MeshGradientBackground>
 */
import React, { ReactNode, useEffect, useRef } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import { Easing, useDerivedValue, useFrameCallback, useSharedValue, withTiming } from 'react-native-reanimated';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const Core = require('./mesh-core.js') as {
  DEFAULTS: { period: number; scale: number; warp: number; grain: number };
  sksl: () => string;
  mixPalette: (a: string[], b: string[], k: number) => number[][];
  phase: (t: number, period?: number) => number;
};

const effect = Skia.RuntimeEffect.Make(Core.sksl());

export type MeshGradientBackgroundProps = {
  width: number;
  height: number;
  /** [base, mid, light, highlight] as #rrggbb */
  colors: string[];
  radius?: number;
  /** seconds for one full, seamless cycle of the flow */
  period?: number;
  /** noise zoom (higher = smaller blobs) */
  scale?: number;
  warp?: number;
  grain?: number;
  /** palette blend time when `colors` changes, ms */
  transition?: number;
  paused?: boolean;
  children?: ReactNode;
  style?: ViewStyle;
};

export default function MeshGradientBackground({
  width,
  height,
  colors,
  radius = 0,
  period = Core.DEFAULTS.period,
  scale = Core.DEFAULTS.scale,
  warp = Core.DEFAULTS.warp,
  grain = Core.DEFAULTS.grain,
  transition = 900,
  paused = false,
  children,
  style,
}: MeshGradientBackgroundProps) {
  const time = useSharedValue(0);
  useFrameCallback((fi) => {
    if (!paused) time.value += (fi.timeSincePreviousFrame ?? 16) / 1000;
  });

  const from = useSharedValue<string[]>(colors);
  const to = useSharedValue<string[]>(colors);
  const k = useSharedValue(1);
  const last = useRef(colors.join());
  useEffect(() => {
    const key = colors.join();
    if (key === last.current) return;
    last.current = key;
    // a blend interrupted half-way restarts from its target
    from.value = to.value;
    to.value = colors;
    k.value = 0;
    k.value = withTiming(1, { duration: transition, easing: Easing.inOut(Easing.cubic) });
  }, [colors, transition, from, to, k]);

  const uniforms = useDerivedValue(() => {
    const pal = Core.mixPalette(from.value, to.value, k.value);
    return {
      uRes: [width, height],
      uPhase: Core.phase(time.value, period),
      uParams: [scale, warp, grain],
      uC0: pal[0], uC1: pal[1], uC2: pal[2], uC3: pal[3],
    };
  });

  return (
    <View style={[{ width, height, borderRadius: radius, overflow: 'hidden' }, style]}>
      {effect ? (
        <Canvas style={StyleSheet.absoluteFill}>
          <Fill>
            <Shader source={effect} uniforms={uniforms} />
          </Fill>
        </Canvas>
      ) : null}
      {children}
    </View>
  );
}
