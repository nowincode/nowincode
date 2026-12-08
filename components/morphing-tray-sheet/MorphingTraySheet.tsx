/**
 * MorphingTraySheet — a floating bottom tray that morphs its height between pages. The bottom edge stays
 * pinned; only the top edge moves, on a critically damped spring (ω 18.25 growing, ω 20 shrinking). Pages
 * are pinned to the tray top and clipped by the tray, so a taller page is uncovered from the top down and a
 * shorter one is already in place while the tray closes over the old one. Content cross-fades out of step:
 *   grow:   new page starts 35 ms after the tray, opaque by +80 ms; old page fades out in 90 ms;
 *   shrink: swap starts 70 ms in, new page opaque by +40 ms; old page out in 50 ms.
 * A backdrop dim (per page, 0…1) follows the same spring.
 *
 * Timeline maths is shared with the web demo: ./tray-core.js (Reanimated worklets). The web demo also
 * blurs the incoming page (2.6 px → 0 by 160 ms); RN has no view blur filter, so here it is opacity only.
 * Page heights are measured with onLayout — give each page its natural height, no flex: 1.
 *
 * Expo SDK 54 · react-native-reanimated.
 *
 *   const [page, setPage] = useState<'buy' | 'details' | 'added'>('buy');
 *   <View style={{ flex: 1 }}>
 *     <ProductPage />
 *     <MorphingTraySheet
 *       page={page}
 *       pages={[
 *         { key: 'buy', content: <BuyPanel onDetails={() => setPage('details')} onAdd={() => setPage('added')} /> },
 *         { key: 'details', dim: 1, content: <DetailsPanel onDone={() => setPage('buy')} /> },
 *         { key: 'added', content: <AddedPanel /> },
 *       ]}
 *     />
 *   </View>
 */
import React, { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';

type TrayState = { cur: string; t0: number };
type TrayFrame = { height: number; dim: number; cur: string; prev: string | null; inA: number; outA: number; inBlur: number; outBlur: number; moving: boolean };
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Core = require('./tray-core.js') as {
  create: (key: string, height: number, dim: number) => TrayState;
  show: (st: TrayState, key: string, height: number, dim: number, t: number) => void;
  frame: (st: TrayState, t: number) => TrayFrame;
};

export type TrayPage = { key: string; content: ReactNode; /** backdrop dim while shown, 0…1 (default 0) */ dim?: number };
export type MorphingTraySheetProps = {
  pages: TrayPage[];
  page: string;
  /** gap between the tray and the screen edges */
  inset?: number;
  radiusTop?: number;
  radiusBottom?: number;
  background?: string;
  /** colour + max opacity of the backdrop dim */
  dimColor?: string;
  dimOpacity?: number;
  style?: ViewStyle;
};

function PageLayer({ k, frame, onHeight, children }: { k: string; frame: { value: TrayFrame }; onHeight: (k: string, h: number) => void; children: ReactNode }) {
  const st = useAnimatedStyle(() => {
    const f = frame.value;
    const a = k === f.cur ? f.inA : k === f.prev ? f.outA : 0;
    return { opacity: a, zIndex: k === f.cur ? 2 : 1 };
  });
  return (
    <Animated.View
      style={[styles.page, st]}
      onLayout={(e: LayoutChangeEvent) => onHeight(k, e.nativeEvent.layout.height)}
      pointerEvents="box-none"
    >
      {children}
    </Animated.View>
  );
}

export default function MorphingTraySheet({
  pages,
  page,
  inset = 10,
  radiusTop = 30,
  radiusBottom = 38,
  background = '#fdfcf9',
  dimColor = '#1b1a17',
  dimOpacity = 0.22,
  style,
}: MorphingTraySheetProps) {
  const heights = useRef<Record<string, number>>({});
  const [ready, setReady] = useState(false);
  const st = useSharedValue<TrayState | null>(null);
  const clock = useSharedValue(0);
  const now = useSharedValue(0);
  useFrameCallback((fi) => {
    const t = fi.timestamp / 1000;
    clock.value = t;
    const s = st.value;
    if (s && t - s.t0 < 1.3) now.value = t;
  });
  const dimOf = useCallback((k: string) => pages.find((p) => p.key === k)?.dim ?? 0, [pages]);

  const onHeight = useCallback(
    (k: string, h: number) => {
      heights.current[k] = h;
      if (!ready && pages.every((p) => heights.current[p.key] != null)) {
        st.value = Core.create(page, heights.current[page], dimOf(page));
        setReady(true);
      }
    },
    [ready, pages, page, st, dimOf],
  );

  const shown = useRef(page);
  useEffect(() => {
    if (!ready || shown.current === page) return;
    shown.current = page;
    const h = heights.current[page], d = dimOf(page), key = page;
    if (h == null) return;
    st.modify((v) => {
      'worklet';
      if (!v) return v;
      const n = { ...v };
      Core.show(n, key, h, d, clock.value);
      return n;
    });
  }, [page, ready, st, clock, dimOf]);

  const frame = useDerivedValue<TrayFrame>(() => {
    const s = st.value;
    if (!s) return { height: 0, dim: 0, cur: page, prev: null, inA: 1, outA: 0, inBlur: 0, outBlur: 0, moving: false };
    return Core.frame(s, now.value);
  });
  const trayStyle = useAnimatedStyle(() => ({ height: frame.value.height, opacity: st.value ? 1 : 0 }));
  const dimStyle = useAnimatedStyle(() => ({ opacity: dimOpacity * frame.value.dim }));

  const radii = {
    borderTopLeftRadius: radiusTop,
    borderTopRightRadius: radiusTop,
    borderBottomLeftRadius: radiusBottom,
    borderBottomRightRadius: radiusBottom,
  };
  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="box-none">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: dimColor }, dimStyle]} pointerEvents="none" />
      {/* outer view carries the shadow, inner view clips the pages (iOS drops shadows on overflow: hidden) */}
      <Animated.View style={[styles.tray, { left: inset, right: inset, bottom: inset, backgroundColor: background, ...radii }, trayStyle]}>
        <View style={[StyleSheet.absoluteFill, styles.clip, radii]}>
          {pages.map((p) => (
            <PageLayer key={p.key} k={p.key} frame={frame} onHeight={onHeight}>
              {p.content}
            </PageLayer>
          ))}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  tray: {
    position: 'absolute',
    shadowColor: '#28241e',
    shadowOpacity: 0.12,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: -4 },
    elevation: 8,
  },
  clip: { overflow: 'hidden' },
  page: { position: 'absolute', left: 0, right: 0, top: 0 },
});
