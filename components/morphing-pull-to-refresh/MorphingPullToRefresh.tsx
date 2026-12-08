/**
 * MorphingPullToRefresh — pull the content down to uncover a band with a ring indicator that morphs with
 * the pull, spins while loading and turns into a tick when done.
 *
 *   pull:    track fades in at 40–48 % of the hold height, the arc sweeps clockwise from 12 o'clock and
 *            closes at the hold height (84 pt); the chevron grows and flips from ↓ to ↑ past the trigger.
 *   release: the band settles to the hold height (ω 20, ζ 0.37: a small dip and rebound), the ring unwinds
 *            into a spinning 100° arc, the chevron folds into a dot.
 *   done:    arc winds back into a full ring, the dot draws out into a tick, holds, band collapses (0.33 s).
 *   short pull: springs shut (critically damped, ω 18).
 *
 * Timeline lives in ./refresh-core.js (Reanimated worklets; the same file drives demo.html).
 *
 * Expo SDK 54 · react-native-gesture-handler · react-native-reanimated · @shopify/react-native-skia.
 * The pan is attached to the wrapped content; for a long ScrollView pass `enabled={scrollY <= 0}`.
 *
 *   <MorphingPullToRefresh onRefresh={() => api.reload()}>   // promise → tick when it resolves
 *     <RestockList />
 *   </MorphingPullToRefresh>
 */
import React, { ReactNode, useCallback } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Canvas, Circle, Group, Path, Skia } from '@shopify/react-native-skia';
import Animated, { runOnJS, useAnimatedStyle, useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';

type RState = { phase: string };
type RFrame = { band: number; cy: number; trackA: number; arcFrom: number; arcTo: number; glyph: number[]; glyphA: number; idle: boolean };
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Core = require('./refresh-core.js') as {
  P: { ringR: number; ringW: number; glyphW: number };
  create: () => RState;
  drag: (st: RState, dy: number) => void;
  release: (st: RState, t: number) => boolean;
  finish: (st: RState, t: number) => void;
  frame: (st: RState, t: number) => RFrame;
  arcPath: (r: number, a0: number, a1: number) => string;
};

export type MorphingPullToRefreshProps = {
  children: ReactNode;
  /** called when a pull passes the trigger; the tick shows once the returned promise settles */
  onRefresh: () => Promise<unknown> | void;
  /** minimum time the spinner shows, ms (default 600) */
  minSpin?: number;
  enabled?: boolean;
  bandColor?: string;
  tint?: string;
  style?: ViewStyle;
};

const IND = 60;

export default function MorphingPullToRefresh({
  children,
  onRefresh,
  minSpin = 600,
  enabled = true,
  bandColor = '#ece7df',
  tint = '#1b1a17',
  style,
}: MorphingPullToRefreshProps) {
  const st = useSharedValue<RState>(Core.create());
  const clock = useSharedValue(0);
  useFrameCallback((fi) => {
    clock.value = fi.timestamp / 1000;
  });

  const finish = useCallback(() => {
    st.modify((v) => {
      'worklet';
      const n = { ...v };
      Core.finish(n, clock.value);
      return n;
    });
  }, [st, clock]);
  const startRefresh = useCallback(() => {
    const t0 = Date.now();
    Promise.resolve(onRefresh())
      .catch(() => undefined)
      .then(() => setTimeout(finish, Math.max(0, minSpin - (Date.now() - t0))));
  }, [onRefresh, minSpin, finish]);

  const pan = Gesture.Pan()
    .enabled(enabled)
    .activeOffsetY(8)
    .failOffsetX([-16, 16])
    .onBegin(() => {
      // a finished cycle that has collapsed starts over
      if (Core.frame(st.value, clock.value).idle) st.value = Core.create();
    })
    .onUpdate((e) => {
      const v = { ...st.value };
      Core.drag(v, e.translationY);
      st.value = v;
    })
    .onEnd(() => {
      const v = { ...st.value };
      const started = Core.release(v, clock.value);
      st.value = v;
      if (started) runOnJS(startRefresh)();
    });

  const frame = useDerivedValue<RFrame>(() => Core.frame(st.value, clock.value));
  const bandStyle = useAnimatedStyle(() => ({ height: frame.value.band }));
  const contentStyle = useAnimatedStyle(() => ({ transform: [{ translateY: frame.value.band }] }));
  const indStyle = useAnimatedStyle(() => ({ transform: [{ translateY: frame.value.cy - IND / 2 }] }));
  const trackOpacity = useDerivedValue(() => 0.13 * frame.value.trackA);
  const arcOpacity = useDerivedValue(() => frame.value.trackA);
  const arc = useDerivedValue(() => {
    const f = frame.value;
    return Skia.Path.MakeFromSVGString(Core.arcPath(Core.P.ringR, f.arcFrom, f.arcTo) || 'M0 0') ?? Skia.Path.Make();
  });
  const glyph = useDerivedValue(() => {
    const g = frame.value.glyph;
    return Skia.Path.MakeFromSVGString(`M ${g[0]} ${g[1]} L ${g[2]} ${g[3]} L ${g[4]} ${g[5]}`) ?? Skia.Path.Make();
  });
  const glyphOpacity = useDerivedValue(() => frame.value.glyphA);

  return (
    <View style={[styles.root, style]}>
      <Animated.View style={[styles.band, { backgroundColor: bandColor }, bandStyle]}>
        <Animated.View style={[styles.ind, indStyle]}>
          <Canvas style={{ width: IND, height: IND }}>
            <Group transform={[{ translateX: IND / 2 }, { translateY: IND / 2 }]}>
              <Circle cx={0} cy={0} r={Core.P.ringR} style="stroke" strokeWidth={Core.P.ringW} color={tint} opacity={trackOpacity} />
              <Path path={arc} style="stroke" strokeWidth={Core.P.ringW} strokeCap="round" color={tint} opacity={arcOpacity} />
              <Path path={glyph} style="stroke" strokeWidth={Core.P.glyphW} strokeCap="round" strokeJoin="round" color={tint} opacity={glyphOpacity} />
            </Group>
          </Canvas>
        </Animated.View>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={contentStyle}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden' },
  band: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
  ind: { position: 'absolute', top: 0, left: '50%', marginLeft: -IND / 2, width: IND, height: IND },
});
