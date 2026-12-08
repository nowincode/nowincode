/**
 * ButtonLoaderSuccess — a pill button that pops on press, narrows into a circle wrapped by a progress
 * ring, and when the work is done swaps the ring for a solid disc whose check draws in on a springy
 * rebound; 1.2 s later it springs back out into a pill with a confirmation label, then resets.
 *
 * Timeline maths is shared with the web demo: ./loader-core.js (all functions are Reanimated worklets).
 * The web demo also blurs labels / icons in and out; RN draws those as opacity only.
 *
 * Expo SDK 54 · react-native-reanimated · react-native-svg.
 *
 *   <ButtonLoaderSuccess
 *     label="Add to bag" doneLabel="Added to bag" width={337}
 *     onPress={() => api.addToBag(id)}            // a promise: the ring finishes when it resolves
 *     // progress={uploadProgress}                // optional 0–1; omitted = an easing placeholder
 *     fontFamily="InterTight_500Medium"
 *   />
 */
import React, { useCallback, useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, useFrameCallback, useSharedValue, interpolateColor, type FrameInfo } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

type F = {
  w: number;
  scale: number;
  fill: number;
  idle: boolean;
  label: { op: number };
  doneLabel: { op: number };
  icon: { op: number; dy: number };
  ring: { s: number; op: number; p: number };
  disc: { op: number; s: number; check: number; checkOp: number; sheen: number };
};
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Core = require('./loader-core.js') as {
  T: { ringAt: number; collapse1: number };
  frame: (t: number, tDone: number, p: number, W: number, H: number) => F;
  end: (tDone: number) => number;
};

const ACircle = Animated.createAnimatedComponent(Circle);
const APath = Animated.createAnimatedComponent(Path);
// press time while idle: far enough back that t = now - t0 is past end(1e6) from the first frame
const IDLE = -1e9;
const CHECK_LEN = 18.8; // length of the check path below (viewBox units)

export type ButtonLoaderSuccessProps = {
  label: string;
  doneLabel: string;
  /** the work; the ring completes when the returned promise resolves (rejections reset the button) */
  onPress: () => Promise<unknown> | unknown;
  /** real progress 0–1 if you have it; otherwise a placeholder that eases toward 90 % */
  progress?: number;
  width: number;
  height?: number;
  color?: string;
  /** colour of the collapsed circle while loading */
  surface?: string;
  textColor?: string;
  ringTrack?: string;
  fontFamily?: string;
  fontSize?: number;
  /** icon shown inside the loading circle */
  icon?: React.ReactNode;
  style?: ViewStyle;
};

export default function ButtonLoaderSuccess({
  label,
  doneLabel,
  onPress,
  progress,
  width,
  height = 56,
  color = '#1b1a17',
  surface = '#fbf9f5',
  textColor = '#f4f1ec',
  ringTrack = 'rgba(27,26,23,0.12)',
  fontFamily,
  fontSize = 16,
  icon,
  style,
}: ButtonLoaderSuccessProps) {
  const H = height;
  const R = H / 2 + 7; // ring radius
  const now = useSharedValue(0);
  const t0 = useSharedValue(IDLE); // press time
  const tDone = useSharedValue(1e6); // finish time, relative to the press
  const tRes = useSharedValue(1e6); // when the work resolved, relative to the press
  const pFrom = useSharedValue(0);
  const pUser = useSharedValue(progress ?? -1);
  useEffect(() => {
    pUser.value = progress ?? -1;
  }, [progress, pUser]);
  // stable callback: an inline one is re-registered on every re-render, which restarts timeSinceFirstFrame at 0
  const tick = useCallback(
    (f: FrameInfo) => {
      'worklet';
      now.value = f.timeSinceFirstFrame / 1000;
    },
    [now],
  );
  useFrameCallback(tick);

  // progress: the user's value, or a placeholder; after the work resolves it runs to 1 in 0.25 s
  const prog = (t: number) => {
    'worklet';
    const base = pUser.value >= 0 ? pUser.value : 0.9 * (1 - Math.exp(-(t - Core.T.ringAt) / 1.1));
    if (t < tRes.value) return Math.max(0, base);
    const k = Math.min(1, (t - tRes.value) / 0.25);
    return pFrom.value + (1 - pFrom.value) * (1 - (1 - k) * (1 - k));
  };
  // every animated style below passes `clock` in, so Reanimated sees (and re-runs on) these shared values;
  // values read only inside a nested worklet function are not tracked as inputs
  const clock = useMemo(() => ({ now, t0, tDone, tRes, pFrom, pUser }), [now, t0, tDone, tRes, pFrom, pUser]);
  const frame = (k: typeof clock) => {
    'worklet';
    const t = k.now.value - k.t0.value;
    return Core.frame(t, k.tDone.value, prog(t), width, H);
  };

  const finish = useCallback(() => {
    const t = now.value - t0.value;
    const at = Math.max(t, Core.T.ringAt + 0.3); // let the ring appear before it can complete
    pFrom.value = Math.max(0, pUser.value >= 0 ? pUser.value : 0.9 * (1 - Math.exp(-(at - Core.T.ringAt) / 1.1)));
    tRes.value = at;
    tDone.value = at + 0.25;
  }, [now, t0, pFrom, pUser, tRes, tDone]);
  const fail = useCallback(() => {
    t0.value = IDLE;
  }, [t0]);
  const press = useCallback(() => {
    const t = now.value - t0.value;
    if (t >= 0 && t <= Core.end(tDone.value)) return; // busy
    t0.value = now.value;
    tDone.value = 1e6;
    tRes.value = 1e6;
    Promise.resolve()
      .then(onPress)
      .then(
        () => finish(),
        () => fail(),
      );
  }, [now, t0, tDone, tRes, onPress, finish, fail]);

  const btn = useAnimatedStyle(() => {
    const f = frame(clock);
    return {
      width: f.w,
      transform: [{ scale: f.scale }],
      backgroundColor: interpolateColor(f.fill, [0, 1], [color, surface]),
      borderColor: `rgba(27,26,23,${0.08 * f.fill})`,
    };
  });
  const l1 = useAnimatedStyle(() => ({ opacity: frame(clock).label.op }));
  const l2 = useAnimatedStyle(() => ({ opacity: frame(clock).doneLabel.op }));
  const ic = useAnimatedStyle(() => {
    const f = frame(clock);
    return { opacity: f.icon.op, transform: [{ translateY: f.icon.dy }] };
  });
  const disc = useAnimatedStyle(() => {
    const f = frame(clock);
    return { opacity: f.disc.op, transform: [{ scale: f.disc.s }] };
  });
  const discCheck = useAnimatedStyle(() => ({ opacity: frame(clock).disc.checkOp }));
  const sheen = useAnimatedStyle(() => {
    const s = frame(clock).disc.sheen;
    return { opacity: s < 0 ? 0 : 0.32 * Math.sin(Math.PI * s), transform: [{ translateX: (-1 + 2 * Math.max(0, s)) * H }, { rotate: '25deg' }] };
  });
  const ring = useAnimatedStyle(() => {
    const f = frame(clock);
    return { opacity: f.ring.op, transform: [{ scale: f.ring.s }] };
  });
  const C = 2 * Math.PI * R;
  const arcProps = useAnimatedProps(() => ({ strokeDashoffset: C * (1 - frame(clock).ring.p) }));
  const checkProps = useAnimatedProps(() => ({ strokeDashoffset: CHECK_LEN * (1 - frame(clock).disc.check) }));

  const text = { color: textColor, fontSize, fontFamily, fontWeight: fontFamily ? undefined : ('500' as const) };
  const box = R * 2 + 8;
  return (
    <View style={[{ width, height: H, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: box, height: box }, ring]}>
        <Svg width={box} height={box} viewBox={`${-box / 2} ${-box / 2} ${box} ${box}`}>
          <Circle r={R} stroke={ringTrack} strokeWidth={3} fill="none" />
          <ACircle r={R} stroke={color} strokeWidth={3} fill="none" strokeLinecap="round" strokeDasharray={`${C} ${C}`} transform="rotate(-90)" animatedProps={arcProps} />
        </Svg>
      </Animated.View>
      <Pressable onPress={press} accessibilityRole="button" accessibilityLabel={label}>
        <Animated.View style={[styles.btn, { height: H, borderRadius: H / 2 }, btn]}>
          <Animated.View style={[styles.center, l1]}>
            <Text style={text} numberOfLines={1}>
              {label}
            </Text>
          </Animated.View>
          <Animated.View style={[styles.center, styles.row, l2]}>
            <Svg width={15} height={15} viewBox="0 0 16 16" fill="none">
              <Path d="M3 8.4 6.4 11.6 13 4.6" stroke={textColor} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
            <Text style={text} numberOfLines={1}>
              {doneLabel}
            </Text>
          </Animated.View>
          <Animated.View style={[styles.center, ic]}>{icon ?? <BagIcon />}</Animated.View>
          <Animated.View style={[styles.disc, { width: H, height: H, borderRadius: H / 2, marginLeft: -H / 2, backgroundColor: color }, disc]}>
            <Animated.View style={[styles.sheen, { height: H * 2, top: -H / 2 }, sheen]} />
            <Animated.View style={[styles.center, discCheck]}>
              <Svg width={22} height={22} viewBox="0 0 22 22" fill="none">
                <APath d="M4.5 11.6 9 15.8 17.6 6.6" stroke={textColor} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${CHECK_LEN} ${CHECK_LEN}`} animatedProps={checkProps} />
              </Svg>
            </Animated.View>
          </Animated.View>
        </Animated.View>
      </Pressable>
    </View>
  );
}

function BagIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 20 20" fill="none">
      <Path d="M4.2 6.5h11.6l-.9 10.3a1.2 1.2 0 0 1-1.2 1.1H6.3a1.2 1.2 0 0 1-1.2-1.1z" stroke="#8d877d" strokeWidth={1.5} strokeLinejoin="round" />
      <Path d="M7.2 8.6V5.6a2.8 2.8 0 0 1 5.6 0v3" stroke="#8d877d" strokeWidth={1.5} strokeLinecap="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  btn: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, shadowColor: '#28241e', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 6 } },
  center: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: 8 },
  disc: { position: 'absolute', left: '50%', top: 0, overflow: 'hidden' },
  sheen: { position: 'absolute', left: 0, width: 18, backgroundColor: '#ffffff' },
});
