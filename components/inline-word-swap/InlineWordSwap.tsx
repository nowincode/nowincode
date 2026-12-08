/**
 * InlineWordSwap — one slot inside a sentence ([thumbnail + word]) swaps in place while the words
 * around it make room or close up on a spring.
 *
 *   - growing slot: neighbours move at once (ω 21, ζ 0.74, ~2 % overshoot);
 *     shrinking slot: holds 80 ms, then closes without undershoot (ζ 0.92);
 *   - old thumbnail + word rise 0.3em and fade (180 ms, word 25 ms behind); the old word is clipped
 *     to the live slot width so the closing neighbour never runs over it;
 *   - new thumbnail rises from 0.38em below and pops 0.82 → 1 (60 ms in), new word follows at 120 ms.
 * The thumbnail is centred on the cap-height midline, not the line box.
 *
 * Timeline maths is shared with the web demo: ./swap-core.js (functions are Reanimated worklets).
 * Web blurs the outgoing/incoming layers; RN has no view blur filter, so here it is rise + fade + scale.
 *
 * Expo SDK 54 · react-native-reanimated.
 *
 *   <InlineWordSwap
 *     prefix="the" suffix="you love."
 *     items={[{ label: 'lamp', thumb: require('./lamp.png') }, { label: 'armchair', thumb: require('./chair.png') }]}
 *     index={i}
 *     fontFamily="Newsreader_400Regular" italicFontFamily="Newsreader_400Regular_Italic"
 *     fontSize={32} capHeight={0.676}
 *   />
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Image, ImageSourcePropType, LayoutChangeEvent, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import Animated, { SharedValue, runOnUI, useAnimatedStyle, useFrameCallback, useSharedValue, type FrameInfo } from 'react-native-reanimated';

type Sw = { t0: number; from: number; to: number; v0: number; z: number };
type Layer = { dy: number; a: number; b: number; s: number };
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Core = require('./swap-core.js') as {
  T: { thumbEm: number; gapEm: number };
  create: (w: number) => Sw;
  retarget: (sw: Sw, t: number, to: number) => void;
  frame: (sw: Sw, t: number, t0: number, fs: number) => { width: number; out: { th: Layer; w: Layer }; in: { th: Layer; w: Layer } };
};

export type InlineWordSwapItem = { label: string; thumb: ImageSourcePropType; thumbBackground?: string };
export type InlineWordSwapProps = {
  prefix: string;
  suffix: string;
  items: InlineWordSwapItem[];
  index: number;
  fontSize?: number;
  fontFamily?: string;
  italicFontFamily?: string;
  color?: string;
  /** cap height / em of the font (Newsreader ≈ 0.676) — centres the thumbnail on the caps */
  capHeight?: number;
  /** line box height / em */
  lineHeight?: number;
  /** extra room after the swapped word, em (italic overhang) */
  tail?: number;
  style?: ViewStyle;
};

export default function InlineWordSwap({
  prefix,
  suffix,
  items,
  index,
  fontSize = 32,
  fontFamily,
  italicFontFamily,
  color = '#1b1a17',
  capHeight = 0.676,
  lineHeight = 1.22,
  tail = 0.03,
  style,
}: InlineWordSwapProps) {
  const FS = fontSize;
  const LH = lineHeight * FS;
  const thumb = FS * Core.T.thumbEm;
  const gap = FS * Core.T.gapEm;
  const text: TextStyle = { fontSize: FS, lineHeight: LH, fontFamily, color, includeFontPadding: false };
  const ital: TextStyle = { ...text, fontFamily: italicFontFamily ?? fontFamily, fontStyle: italicFontFamily ? 'normal' : 'italic' };

  // measured widths: [prefix, suffix, space, ...labels]
  const [w, setW] = useState<number[] | null>(null);
  const [boxW, setBoxW] = useState(0);
  const n = items.length + 3;
  const acc = React.useRef<number[]>(new Array(n).fill(-1));
  const onMeasure = useCallback(
    (k: number) => (e: LayoutChangeEvent) => {
      acc.current[k] = e.nativeEvent.layout.width;
      if (acc.current.every((v) => v >= 0)) setW([...acc.current]);
    },
    [],
  );
  const slotW = (i: number) => (w ? thumb + gap + w[3 + i] + tail * FS : 0);

  // clock + slot state on the UI thread
  const now = useSharedValue(0);
  // stable callback: an inline one is re-registered on every re-render, which restarts timeSinceFirstFrame at 0
  const tick = useCallback(
    (f: FrameInfo) => {
      'worklet';
      now.value = f.timeSinceFirstFrame / 1000;
    },
    [now],
  );
  useFrameCallback(tick);
  const sw = useSharedValue<Sw>(Core.create(0));
  const t0 = useSharedValue(-1e9);
  const cur = useSharedValue(index);
  const prev = useSharedValue(index);
  const ready = !!w;

  useEffect(() => {
    if (!w) return;
    const target = slotW(index);
    const first = cur.value === index && sw.value.to === 0;
    runOnUI((to: number, idx: number, init: boolean) => {
      'worklet';
      if (init) {
        sw.value = Core.create(to);
        return;
      }
      if (idx === cur.value) return;
      const s = { ...sw.value };
      Core.retarget(s, now.value, to);
      sw.value = s;
      prev.value = cur.value;
      cur.value = idx;
      t0.value = now.value;
    })(target, index, first);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, ready]);

  // baseline + cap height come from the real text layout (fallback: capHeight prop, centred ascent)
  const [metrics, setMetrics] = useState<{ base: number; cap: number } | null>(null);
  const baseline = metrics ? metrics.base : (LH - FS) / 2 + FS * 0.8;
  const cap = metrics && metrics.cap > 0 ? metrics.cap : capHeight * FS;
  const thumbTop = baseline - cap / 2 - thumb / 2;
  const words = [prefix, suffix];

  const pre = useAnimatedStyle(() => {
    const f = Core.frame(sw.value, now.value, t0.value, FS);
    const lineW = (w ? w[0] + w[1] + 2 * w[2] : 0) + f.width;
    return { transform: [{ translateX: (boxW - lineW) / 2 }] };
  });
  const suf = useAnimatedStyle(() => {
    const f = Core.frame(sw.value, now.value, t0.value, FS);
    const lineW = (w ? w[0] + w[1] + 2 * w[2] : 0) + f.width;
    const x0 = (boxW - lineW) / 2;
    return { transform: [{ translateX: x0 + (w ? w[0] + w[2] : 0) + f.width + (w ? w[2] : 0) }] };
  });

  return (
    <View style={[{ height: LH, alignSelf: 'stretch' }, style]} onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}>
      {/* measuring row (invisible) */}
      <View style={styles.measure} pointerEvents="none">
        {words.map((s, k) => (
          <Text
            key={k}
            style={text}
            onLayout={onMeasure(k)}
            onTextLayout={
              k === 0
                ? (e) => {
                    const l = e.nativeEvent.lines[0];
                    if (l) setMetrics({ base: l.y + l.ascender, cap: l.capHeight });
                  }
                : undefined
            }
          >
            {s}
          </Text>
        ))}
        <Text style={text} onLayout={onMeasure(2)}>
          {' '}
        </Text>
        {items.map((it, k) => (
          <Text key={it.label} style={ital} onLayout={onMeasure(3 + k)}>
            {it.label}
          </Text>
        ))}
      </View>
      {ready ? (
        <>
          <Animated.Text style={[text, styles.abs, pre]}>{prefix}</Animated.Text>
          {items.map((it, i) => (
            <Slot
              key={it.label}
              i={i}
              item={it}
              FS={FS}
              thumb={thumb}
              gap={gap}
              thumbTop={thumbTop}
              text={ital}
              widths={w!}
              boxW={boxW}
              sw={sw}
              now={now}
              t0={t0}
              cur={cur}
              prev={prev}
            />
          ))}
          <Animated.Text style={[text, styles.abs, suf]}>{suffix}</Animated.Text>
        </>
      ) : null}
    </View>
  );
}

function Slot({
  i,
  item,
  FS,
  thumb,
  gap,
  thumbTop,
  text,
  widths,
  boxW,
  sw,
  now,
  t0,
  cur,
  prev,
}: {
  i: number;
  item: InlineWordSwapItem;
  FS: number;
  thumb: number;
  gap: number;
  thumbTop: number;
  text: TextStyle;
  widths: number[];
  boxW: number;
  sw: SharedValue<Sw>;
  now: SharedValue<number>;
  t0: SharedValue<number>;
  cur: SharedValue<number>;
  prev: SharedValue<number>;
}) {
  const fixed = widths[0] + widths[1] + 2 * widths[2];
  // the styles pass `sv` in so Reanimated tracks these shared values (reads inside a nested worklet are not tracked)
  const sv = { sw, now, t0, cur, prev };
  const layer = (k: typeof sv, part: 'th' | 'w') => {
    'worklet';
    const f = Core.frame(k.sw.value, k.now.value, k.t0.value, FS);
    const role = i === k.cur.value ? f.in : i === k.prev.value && k.prev.value !== k.cur.value ? f.out : null;
    const sx = (boxW - (fixed + f.width)) / 2 + widths[0] + widths[2];
    return { f, L: role ? role[part] : null, sx, out: role === f.out };
  };
  const th = useAnimatedStyle(() => {
    const { L, sx } = layer(sv, 'th');
    if (!L) return { opacity: 0, transform: [{ translateX: 0 }, { translateY: thumbTop }, { scale: 1 }] };
    return { opacity: L.a, transform: [{ translateX: sx }, { translateY: thumbTop + L.dy }, { scale: L.s }] };
  });
  const wd = useAnimatedStyle(() => {
    const { L, sx, f, out } = layer(sv, 'w');
    if (!L) return { opacity: 0, width: 0, transform: [{ translateX: 0 }, { translateY: 0 }] };
    // the outgoing word is clipped to the live slot width
    return {
      opacity: L.a,
      width: out ? Math.max(0, f.width - thumb - gap) : widths[3 + i] + FS,
      transform: [{ translateX: sx + thumb + gap }, { translateY: L.dy }],
    };
  });
  return (
    <>
      <Animated.View style={[styles.abs, { width: thumb, height: thumb, borderRadius: thumb * 0.23, backgroundColor: item.thumbBackground }, styles.thumb, th]}>
        <Image source={item.thumb} style={{ width: thumb, height: thumb }} resizeMode="cover" />
      </Animated.View>
      <Animated.View style={[styles.abs, { overflow: 'hidden' }, wd]}>
        <Text style={text} numberOfLines={1}>
          {item.label}
        </Text>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', left: 0, top: 0 },
  measure: { position: 'absolute', opacity: 0, flexDirection: 'row', flexWrap: 'nowrap', left: -9999 },
  thumb: { overflow: 'hidden', shadowColor: '#1b1a17', shadowOpacity: 0.1, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } },
});
