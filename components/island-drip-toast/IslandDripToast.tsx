/**
 * IslandDripToast — a toast that drips out of a capsule pinned to the top of the screen.
 *
 * On show, a drop detaches from the capsule (a metaball neck stretches and snaps), falls, lightens from the
 * capsule colour to the toast colour and opens into a pill (kind="pill") or a card (kind="card", with a
 * backdrop dim). On hide the shape collapses to a ~16 pt drop, dips, rises back into the capsule and is
 * swallowed. Content stays in its final place and is uncovered by the growing shape.
 *
 * Timeline + neck geometry live in ./drip-core.js (Reanimated worklets; the same file drives demo.html).
 * The web demo blurs the content while it fades (≤ 2.5 px); RN has no view blur, so here it is opacity only.
 *
 * Expo SDK 54 · react-native-reanimated · @shopify/react-native-skia (neck).
 *
 *   const [toast, setToast] = useState<null | 'pill' | 'card'>(null);
 *   <View style={{ flex: 1 }}>
 *     <ProductPage onAdd={() => { setToast('pill'); setTimeout(() => setToast(null), 2000); }} />
 *     <IslandDripToast
 *       visible={toast != null}
 *       kind={toast ?? 'pill'}
 *       capsuleContent={<BagGlyph />}
 *       onCapsulePress={() => setToast('card')}
 *       content={toast === 'card' ? <BagCard onClose={() => setToast(null)} /> : <AddedPill />}
 *     />
 *   </View>
 */
import React, { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, ViewStyle, useWindowDimensions } from 'react-native';
import { Canvas, Path, Skia } from '@shopify/react-native-skia';
import Animated, { useAnimatedStyle, useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';

type Geo = { cx: number; capBottom: number; pill: { w: number; h: number; cy: number }; card: { x: number; y: number; w: number; h: number; r: number } };
type DripFrame = { dim: number; x: number; y: number; w: number; h: number; r: number; lum: number; neck: string; op: number; blur: number } | null;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Core = require('./drip-core.js') as {
  geometry: (o: { cx: number; top: number; h: number; pillW: number; pillH: number; pillGap: number; cardW: number; cardTop: number; cardH: number; cardR: number }) => Geo;
  frame: (kind: 'pill' | 'card', G: Geo, tau: number | null, sigma: number | null) => DripFrame;
  mixHex: (a: string, b: string, k: number) => string;
};

export type IslandDripToastProps = {
  visible: boolean;
  kind: 'pill' | 'card';
  /** toast content, laid out in the final pill / card rect */
  content?: ReactNode;
  capsuleContent?: ReactNode;
  onCapsulePress?: () => void;
  capsule?: { top?: number; width?: number; height?: number };
  pill?: { width?: number; height?: number; gap?: number };
  card?: { width?: number; top?: number; height?: number; radius?: number };
  /** capsule / drop colour and toast colour, '#rrggbb' */
  inkColor?: string;
  paperColor?: string;
  dimColor?: string;
  dimOpacity?: number;
  style?: ViewStyle;
};

type Run = { kind: 'pill' | 'card'; t0: number; t1: number | null } | null;

export default function IslandDripToast({
  visible,
  kind,
  content,
  capsuleContent,
  onCapsulePress,
  capsule,
  pill,
  card,
  inkColor = '#1b1a17',
  paperColor = '#fdfcf9',
  dimColor = '#1b1a17',
  dimOpacity = 0.32,
  style,
}: IslandDripToastProps) {
  const { width: SW, height: SH } = useWindowDimensions();
  const cap = { top: 14, width: 96, height: 30, ...capsule };
  const pl = { width: 276, height: 48, gap: 62, ...pill };
  const cd = { width: 345, top: 118, height: 430, radius: 32, ...card };
  const G = useMemo(
    () => Core.geometry({ cx: SW / 2, top: cap.top, h: cap.height, pillW: pl.width, pillH: pl.height, pillGap: pl.gap, cardW: cd.width, cardTop: cd.top, cardH: cd.height, cardR: cd.radius }),
    [SW, cap.top, cap.height, pl.width, pl.height, pl.gap, cd.width, cd.top, cd.height, cd.radius],
  );
  // final content rect for the current kind
  const R = kind === 'pill' ? { x: G.cx - G.pill.w / 2, y: G.pill.cy - G.pill.h / 2, w: G.pill.w, h: G.pill.h } : G.card;

  const run = useSharedValue<Run>(null);
  const clock = useSharedValue(0);
  useFrameCallback((fi) => {
    clock.value = fi.timestamp / 1000;
  });
  // keep the last content mounted while the shape collapses
  const [shownContent, setShownContent] = useState<ReactNode>(content);
  const was = useRef(false);
  useEffect(() => {
    if (visible) setShownContent(content);
  }, [visible, content]);
  useEffect(() => {
    if (visible === was.current) return;
    was.current = visible;
    const k = kind;
    run.modify(<T extends Run>(r: T): T => {
      'worklet';
      if (visible) return { kind: k, t0: clock.value, t1: null } as T;
      if (r && r.t1 == null) return { kind: r.kind, t0: r.t0, t1: clock.value } as T;
      return r;
    });
  }, [visible, kind, run, clock]);

  const frame = useDerivedValue<DripFrame>(() => {
    const r = run.value;
    if (!r) return null;
    const t = clock.value;
    return Core.frame(r.kind, G, t - r.t0, r.t1 == null ? null : t - r.t1);
  });
  const fill = useDerivedValue(() => Core.mixHex(inkColor, paperColor, frame.value ? frame.value.lum : 0));
  const neck = useDerivedValue(() => {
    const f = frame.value;
    return (f && f.neck && Skia.Path.MakeFromSVGString(f.neck)) || Skia.Path.Make();
  });
  const dimStyle = useAnimatedStyle(() => ({ opacity: frame.value ? dimOpacity * frame.value.dim : 0 }));
  const blobStyle = useAnimatedStyle(() => {
    const f = frame.value;
    if (!f || f.w <= 0) return { opacity: 0, left: 0, top: 0, width: 0, height: 0 };
    const sh = Math.max(0, (f.lum - 0.5) * 2) * Math.min(1, f.w / 120);
    return {
      opacity: 1,
      left: f.x,
      top: f.y,
      width: f.w,
      height: f.h,
      borderRadius: f.r,
      backgroundColor: fill.value,
      shadowOpacity: 0.14 * sh,
    };
  });
  const clipStyle = useAnimatedStyle(() => ({ borderRadius: frame.value ? frame.value.r : 0 }));
  const contentStyle = useAnimatedStyle(() => {
    const f = frame.value;
    if (!f) return { opacity: 0 };
    return { opacity: f.op, transform: [{ translateX: R.x - f.x }, { translateY: R.y - f.y }] };
  });

  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="box-none">
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: dimColor }, dimStyle]} />
      <Canvas style={[StyleSheet.absoluteFill, { height: Math.min(SH, cap.top + cap.height + 120) }]} pointerEvents="none">
        <Path path={neck} color={fill} />
      </Canvas>
      <Animated.View style={[styles.blob, blobStyle]} pointerEvents={visible ? 'box-none' : 'none'}>
        <Animated.View style={[styles.clip, clipStyle]}>
          <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: R.w, height: R.h }, contentStyle]}>{shownContent}</Animated.View>
        </Animated.View>
      </Animated.View>
      {/* the capsule sits on top: the drop is born and swallowed behind it */}
      <Pressable
        onPress={onCapsulePress}
        accessibilityRole="button"
        style={[
          styles.capsule,
          { left: SW / 2 - cap.width / 2, top: cap.top, width: cap.width, height: cap.height, borderRadius: cap.height / 2, backgroundColor: inkColor },
        ]}
      >
        {capsuleContent}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  blob: { position: 'absolute', shadowColor: '#28241e', shadowRadius: 15, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  clip: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden' },
  capsule: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
});
