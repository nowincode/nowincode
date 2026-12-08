/**
 * TickGaugeFill — a half-ring of round-capped ticks that lights up, tick by tick, to a value while the
 * figure in the middle counts up in step.
 *
 * Fill: p = easeOutCubic((t − 0.25 s) / 1.35 s); lit ticks = ⌊value/max · n⌋ · p; the leading tick fades in
 * over one tick of progress so the head never pops. 45 ticks sweep 184.6° → −4.6° by default.
 * Replays whenever `value` or `playKey` changes.
 *
 * Timeline + geometry are shared with the web demo: ./gauge-core.js (UI-thread parts are worklets).
 *
 * Expo SDK 54 · @shopify/react-native-skia · react-native-reanimated.
 *
 *   <TickGaugeFill
 *     value={820} max={1000}
 *     label="Points" caption="of 1,000 this season"
 *     size={293}
 *     numberFontFamily="Newsreader_400Regular" fontFamily="InterTight_500Medium"
 *   />
 */
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { Canvas, Path, Skia } from '@shopify/react-native-skia';
import { Easing, runOnJS, useAnimatedReaction, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';

type Tick = { x1: number; y1: number; x2: number; y2: number };
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Core = require('./gauge-core.js') as {
  G: { n: number; delay: number; dur: number };
  frame: (t: number, value: number, max: number, n?: number, decimals?: number) => { p: number; lit: number; shown: number };
  tickOn: (i: number, lit: number) => number;
  ticks: (cx: number, cy: number, rIn: number, rOut: number, n?: number) => Tick[];
};

export type TickGaugeFillProps = {
  value: number;
  max?: number;
  /** number of ticks */
  count?: number;
  /** width of the gauge; the height is ≈ 0.57 × size */
  size?: number;
  /** tick length / outer radius */
  tickLength?: number;
  tickWidth?: number;
  litColor?: string;
  trackColor?: string;
  label?: string;
  caption?: string;
  decimals?: number;
  format?: (n: number) => string;
  fontFamily?: string;
  numberFontFamily?: string;
  numberSize?: number;
  textColor?: string;
  mutedColor?: string;
  playKey?: string | number;
  speed?: number;
  style?: ViewStyle;
};

const defaultFormat = (n: number) => n.toLocaleString('en-US');

export default function TickGaugeFill({
  value,
  max = 100,
  count = 45,
  size = 293,
  tickLength = 0.186,
  tickWidth = 3,
  litColor = '#1b1a17',
  trackColor = 'rgba(27,26,23,0.11)',
  label,
  caption,
  decimals = 0,
  format = defaultFormat,
  fontFamily,
  numberFontFamily,
  numberSize = 60,
  textColor = '#1b1a17',
  mutedColor = '#8d877d',
  playKey,
  speed = 1,
  style,
}: TickGaugeFillProps) {
  const rOut = size * 0.403;
  const rIn = rOut * (1 - tickLength);
  const cx = size / 2;
  const cy = rOut * 1.186; // room above the ring; the sweep dips 4.6° below the centre line on each side
  const height = Math.ceil(cy + rOut * 0.12 + tickWidth);
  const T = useMemo(() => Core.ticks(cx, cy, rIn, rOut, count), [cx, cy, rIn, rOut, count]);
  // segments as SVG strings: works with both the mutable (SDK 54) and builder-based (newer) Skia path APIs
  const seg = useMemo(() => T.map((k) => `M${k.x1.toFixed(2)} ${k.y1.toFixed(2)}L${k.x2.toFixed(2)} ${k.y2.toFixed(2)}`), [T]);
  const track = useMemo(() => Skia.Path.MakeFromSVGString(seg.join('')) ?? Skia.Path.Make(), [seg]);

  const t = useSharedValue(0);
  const total = Core.G.delay + Core.G.dur;
  useEffect(() => {
    t.value = 0;
    t.value = withTiming(total, { duration: (total * 1000) / speed, easing: Easing.linear });
  }, [value, max, playKey, speed, t, total]);

  const lit = useDerivedValue(() => Core.frame(t.value, value, max, count).lit);
  // whole ticks in one path; the leading tick is drawn separately with its fractional opacity
  const litPath = useDerivedValue(() => {
    const full = Math.min(seg.length, Math.floor(lit.value));
    let d = '';
    for (let i = 0; i < full; i++) d += seg[i];
    return (d ? Skia.Path.MakeFromSVGString(d) : null) ?? Skia.Path.Make();
  });
  const headPath = useDerivedValue(() => {
    const i = Math.floor(lit.value);
    return (i < seg.length ? Skia.Path.MakeFromSVGString(seg[i]) : null) ?? Skia.Path.Make();
  });
  const headOpacity = useDerivedValue(() => Core.tickOn(Math.floor(lit.value), lit.value));

  const [shown, setShown] = useState(0);
  useAnimatedReaction(
    () => Core.frame(t.value, value, max, count, decimals).shown,
    (n, prev) => { if (n !== prev) runOnJS(setShown)(n); },
    [value, max, count, decimals],
  );

  const small: TextStyle = { fontFamily, color: mutedColor, fontSize: 11, letterSpacing: 1.3, textTransform: 'uppercase', lineHeight: 16 };
  return (
    <View style={[{ width: size, height }, style]}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Path path={track} style="stroke" strokeWidth={tickWidth} strokeCap="round" color={trackColor} />
        <Path path={litPath} style="stroke" strokeWidth={tickWidth} strokeCap="round" color={litColor} />
        <Path path={headPath} style="stroke" strokeWidth={tickWidth} strokeCap="round" color={litColor} opacity={headOpacity} />
      </Canvas>
      <View style={[styles.mid, { top: cy - rIn * 0.73 }]}>
        {label ? <Text style={small}>{label}</Text> : null}
        <Text style={{ fontFamily: numberFontFamily, fontSize: numberSize, lineHeight: numberSize, color: textColor, letterSpacing: -numberSize * 0.02, fontVariant: ['lining-nums', 'tabular-nums'], marginTop: 4 }}>
          {format(shown)}
        </Text>
        {caption ? <Text style={{ fontFamily, fontSize: 12, lineHeight: 16, color: mutedColor, marginTop: 6 }}>{caption}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ mid: { position: 'absolute', left: 0, right: 0, alignItems: 'center' } });
