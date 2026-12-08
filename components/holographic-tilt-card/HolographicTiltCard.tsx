/**
 * HolographicTiltCard — a card that tips towards your finger while its holographic foil answers the angle.
 *
 * Press and move: the card turns up to 16° towards the touch (critically damped follow, ω = 12) and lifts
 * ×1.035. The foil is a shader over your card image: pastel rainbow bands (overlay) slide diagonally with
 * the tilt, a narrow white sheen sweeps the other way, a soft glare sits under the finger and scattered
 * glints flicker on as their angle comes round. At rest a faint shimmer remains (25 %). Release → it
 * settles flat.
 *
 * Expo SDK 54 · @shopify/react-native-skia · react-native-gesture-handler · react-native-reanimated.
 * Shader + constants live in ./holo-core.js (the same file drives the WebGL demo page).
 * Wrap the app root in <GestureHandlerRootView>.
 *
 *   const face = useImage(require('./assets/edition-card.png'));
 *   <HolographicTiltCard image={face} width={260} height={364} />
 */
import React, { useMemo } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { Canvas, Fill, Group, ImageShader, Shader, Skia, SkImage, rect, rrect } from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withSpring } from 'react-native-reanimated';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const Holo = require('./holo-core.js') as {
  P: { maxDeg: number; omega: number; persp: number; rest: number; lift: number };
  foil: (tx: number, ty: number) => number;
  aim: (x: number, y: number, w: number, h: number) => { tx: number; ty: number };
  sksl: () => string;
};

const effect = Skia.RuntimeEffect.Make(Holo.sksl());

export type HolographicTiltCardProps = {
  /** card face (e.g. from useImage); drawn with fit="cover" */
  image: SkImage | null;
  width?: number;
  height?: number;
  radius?: number;
  /** max tilt in degrees (default 16) */
  maxTilt?: number;
  style?: ViewStyle;
};

export default function HolographicTiltCard({ image, width = 260, height = 364, radius = 20, maxTilt = Holo.P.maxDeg, style }: HolographicTiltCardProps) {
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const gx = useSharedValue(0.5);
  const gy = useSharedValue(0.3);
  const ga = useSharedValue(0);
  const w = Holo.P.omega;
  const cfg = { mass: 1, stiffness: w * w, damping: 2 * w };

  const aimAt = (x: number, y: number) => {
    'worklet';
    const a = Holo.aim(x, y, width, height);
    tx.value = withSpring(a.tx, cfg);
    ty.value = withSpring(a.ty, cfg);
    gx.value = withSpring(Math.min(1, Math.max(0, x / width)), cfg);
    gy.value = withSpring(Math.min(1, Math.max(0, y / height)), cfg);
  };
  const pan = Gesture.Pan()
    .minDistance(0)
    .onBegin((e) => {
      aimAt(e.x, e.y);
      ga.value = withSpring(1, cfg);
    })
    .onUpdate((e) => {
      aimAt(e.x, e.y);
    })
    .onFinalize(() => {
      tx.value = withSpring(0, cfg);
      ty.value = withSpring(0, cfg);
      ga.value = withSpring(0, cfg);
    });

  const card = useAnimatedStyle(() => {
    const s = 1 + Holo.P.lift * ga.value;
    return {
      shadowOpacity: 0.16 + 0.06 * ga.value,
      shadowRadius: 20 + 8 * ga.value,
      shadowOffset: { width: -tx.value * 10, height: 16 + 8 * ga.value - ty.value * 6 },
      transform: [
        { perspective: Holo.P.persp },
        { rotateX: `${-ty.value * maxTilt}deg` },
        { rotateY: `${tx.value * maxTilt}deg` },
        { scale: s },
      ],
    };
  });
  const uniforms = useDerivedValue(() => ({
    uRes: [width, height],
    uTilt: [tx.value, ty.value, gx.value, gy.value],
    uFx: [Holo.foil(tx.value, ty.value), Math.max(0, ga.value), 1, 0],
  }));

  const r = useMemo(() => rect(0, 0, width, height), [width, height]);
  if (!effect) return null;
  // The tilting view sits in a flat, non-collapsable host. Without it (iOS, new arch) the tilted layer is
  // flattened into an ancestor that has a background, and the half tipping away from the viewer disappears
  // behind that background.
  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false} style={[{ width, height }, style]}>
        <Animated.View style={[styles.card, { width, height, borderRadius: radius }, card]}>
          <Canvas style={{ width, height }}>
            <Group clip={rrect(r, radius, radius)}>
              {image ? (
                <Fill>
                  <Shader source={effect} uniforms={uniforms}>
                    <ImageShader image={image} fit="cover" rect={r} />
                  </Shader>
                </Fill>
              ) : null}
            </Group>
          </Canvas>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  card: { shadowColor: '#28241e', elevation: 6, backgroundColor: 'transparent' },
});
