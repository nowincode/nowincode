/**
 * ThemeLensWipe — light / dark switch where a crescent lens band sweeps up the screen. The old theme stays
 * ahead of the front, the new one is revealed behind it; around the front the content is pulled into a
 * meniscus (stretched, red / blue channels split a few points), a soft band of light trails the front and
 * a thin bright rim sits on it. 0.95 s.
 *
 * Timeline + shader body live in ./lens-core.js (the same file drives the WebGL demo page).
 *
 * Expo SDK 54 · @shopify/react-native-skia · react-native-reanimated.
 *
 * The component plays the wipe between two snapshots and then gets out of the way. Typical use:
 *
 *   const screenRef = useRef<View>(null);
 *   const [snap, setSnap] = useState<{ from: SkImage; to: SkImage | null; key: number } | null>(null);
 *   const toggle = async () => {
 *     const from = await makeImageFromView(screenRef);          // old theme
 *     if (!from) return setDark((d) => !d);
 *     setSnap({ from, to: null, key: Date.now() });              // freeze the screen on the old snapshot
 *     setDark((d) => !d);                                        // re-render in the new theme underneath
 *     requestAnimationFrame(async () => {
 *       const to = await makeImageFromView(screenRef);
 *       setSnap((s) => (s && to ? { ...s, to } : null));
 *     });
 *   };
 *   <View style={{ flex: 1 }}>
 *     <View ref={screenRef} collapsable={false} style={{ flex: 1 }}>{page}</View>
 *     {snap ? (
 *       <ThemeLensWipe from={snap.from} to={snap.to} playKey={snap.key} glow={dark ? '#fadba8' : '#ffeed1'}
 *         style={StyleSheet.absoluteFill} onDone={() => setSnap(null)} />
 *     ) : null}
 *   </View>
 */
import React, { useEffect } from 'react';
import { StyleProp, ViewStyle, useWindowDimensions } from 'react-native';
import { Canvas, Fill, ImageShader, Shader, Skia, SkImage, rect } from '@shopify/react-native-skia';
import { Easing, runOnJS, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const LensCore = require('./lens-core.js') as {
  DURATION: number;
  sksl: () => string;
  frame: (t: number, H: number) => { front: number; arch: number; amp: number; done: boolean };
};

const effect = Skia.RuntimeEffect.Make(LensCore.sksl());

export type ThemeLensWipeProps = {
  /** snapshot of the screen in the old theme */
  from: SkImage | null;
  /** snapshot in the new theme (the old snapshot is held until it arrives) */
  to: SkImage | null;
  /** change it to play the wipe again */
  playKey: number | string;
  width?: number;
  height?: number;
  /** colour of the light band trailing the front, '#rrggbb' */
  glow?: string;
  /** 0…1 strength of that band (default 0.65) */
  glowStrength?: number;
  /** play speed multiplier (1 = 0.95 s) */
  speed?: number;
  onDone?: () => void;
  /** e.g. StyleSheet.absoluteFill */
  style?: StyleProp<ViewStyle>;
};

function hexRgb(h: string): [number, number, number] {
  return [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
}

export default function ThemeLensWipe({ from, to, playKey, width, height, glow = '#ffeed1', glowStrength = 0.65, speed = 1, onDone, style }: ThemeLensWipeProps) {
  const win = useWindowDimensions();
  const W = width ?? win.width, H = height ?? win.height;
  const t = useSharedValue(-1);
  const ready = !!(from && to);

  useEffect(() => {
    if (!ready) return;
    t.value = 0;
    t.value = withTiming(LensCore.DURATION, { duration: (LensCore.DURATION * 1000) / speed, easing: Easing.linear }, (fin) => {
      if (fin && onDone) runOnJS(onDone)();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playKey, ready]);

  const g = hexRgb(glow);
  const uniforms = useDerivedValue(() => {
    // before the new snapshot arrives: hold the old one (front parked below the screen)
    const f = t.value < 0 ? { front: H + 1e4, arch: LensCore.frame(0, H).arch, amp: 0, done: false } : LensCore.frame(t.value, H);
    return { uRes: [W, H], uBand: [f.done ? -1e4 : f.front, f.arch, f.amp], uGlow: [g[0], g[1], g[2], glowStrength] };
  });
  const r = rect(0, 0, W, H);
  const a = from, b = to ?? from;
  if (!effect || !a || !b) return null;
  return (
    <Canvas style={[{ width: W, height: H }, style]} pointerEvents="none">
      <Fill>
        <Shader source={effect} uniforms={uniforms}>
          <ImageShader image={a} fit="fill" rect={r} />
          <ImageShader image={b} fit="fill" rect={r} />
        </Shader>
      </Fill>
    </Canvas>
  );
}
