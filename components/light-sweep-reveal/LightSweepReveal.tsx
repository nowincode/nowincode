/**
 * LightSweepReveal — swap between images with a bowed band of light that sweeps down the card.
 *
 * When `index` changes: a soft light wakes at the top edge, spreads into a full-width band and sweeps
 * down, revealing the next image behind it. The light is screen-blended (highlights clip to white,
 * darker areas pick up a cool tint). The card lifts ×1.068 during the sweep and settles back (4 s total).
 *
 * Expo SDK 54 · @shopify/react-native-skia · react-native-reanimated.
 * Timeline + shader body live in ./sweep-core.js (the same file drives the WebGL demo page).
 *
 *   const images = [useImage(require('./assets/scene-0-chair.png')), useImage(require('./assets/scene-1-lamp.png'))];
 *   const [i, setI] = useState(0);
 *   <LightSweepReveal images={images} index={i} width={264} height={352} />
 *   <Button title="Next" onPress={() => setI((i + 1) % images.length)} />
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, ViewStyle } from 'react-native';
import { Canvas, Fill, Group, ImageShader, Shader, Skia, SkImage, rect, rrect } from '@shopify/react-native-skia';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const SweepCore = require('./sweep-core.js') as {
  DURATION: number;
  sksl: () => string;
  frame: (t: number) => { scale: number; lift: number; amp: number; c: number; wx: number; r: number };
};

const effect = Skia.RuntimeEffect.Make(SweepCore.sksl());

export type LightSweepRevealProps = {
  /** decoded images (e.g. from useImage); null entries render as transparent until loaded */
  images: (SkImage | null)[];
  /** which image to show; changing it plays the sweep from the previous image */
  index: number;
  width?: number;
  height?: number;
  radius?: number;
  /** play speed multiplier (1 = 4 s transition) */
  speed?: number;
  style?: ViewStyle;
};

export default function LightSweepReveal({ images, index, width = 264, height = 352, radius = 22, speed = 1, style }: LightSweepRevealProps) {
  const prevIndex = useRef(index);
  const fromIndex = useRef(index);
  // seconds since the current transition started; DURATION = idle
  const t = useSharedValue(SweepCore.DURATION);

  if (prevIndex.current !== index) {
    fromIndex.current = prevIndex.current;
    prevIndex.current = index;
  }
  useEffect(() => {
    if (fromIndex.current === index) return;
    t.value = 0;
    t.value = withTiming(SweepCore.DURATION, { duration: (SweepCore.DURATION * 1000) / speed, easing: Easing.linear });
  }, [index, speed, t]);

  const uniforms = useDerivedValue(() => {
    const f = SweepCore.frame(t.value);
    return { uRes: [width, height], uBand: [f.amp, f.c, f.wx, f.r] };
  });
  const lift = useAnimatedStyle(() => {
    const f = SweepCore.frame(t.value);
    return {
      transform: [{ scale: f.scale }],
      shadowOpacity: 0.1 + 0.08 * f.lift,
      shadowRadius: 14 + 11 * f.lift,
      shadowOffset: { width: 0, height: 10 + 14 * f.lift },
    };
  });

  const r = useMemo(() => rect(0, 0, width, height), [width, height]);
  const from = images[fromIndex.current] ?? null;
  const to = images[index] ?? null;
  if (!effect) return null;
  return (
    <Animated.View style={[styles.card, { width, height, borderRadius: radius }, lift, style]}>
      <Canvas style={{ width, height }}>
        <Group clip={rrect(r, radius, radius)}>
          {from && to ? (
            <Fill>
              <Shader source={effect} uniforms={uniforms}>
                <ImageShader image={from} fit="cover" rect={r} />
                <ImageShader image={to} fit="cover" rect={r} />
              </Shader>
            </Fill>
          ) : null}
        </Group>
      </Canvas>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { shadowColor: '#28241e', elevation: 6, backgroundColor: 'transparent' },
});
