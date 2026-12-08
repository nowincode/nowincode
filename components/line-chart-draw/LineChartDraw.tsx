/**
 * LineChartDraw — a two-series line chart that draws itself in.
 *
 * The main line and the comparison line trace in from the left. A hollow dot rides the main line by arc
 * length; through the steep middle the stroke runs ahead of it, then the dot catches up at the last point
 * and pops ×1.18. The area under the main line is revealed by a front that eases in and out, and each
 * x-axis label fades up 8 pt as the front passes it. Whole draw ≈ 0.83 s (scale with `speed`).
 *
 * Timeline tables + geometry are shared with the web demo: ./chart-core.js (UI-thread parts are worklets).
 *
 * Expo SDK 54 · @shopify/react-native-skia · react-native-reanimated.
 *
 *   <LineChartDraw
 *     width={293} height={170}
 *     series={[{ values: [142, 168, 190, 236, 254, 294] }, { values: [120, 131, 150, 149, 170, 182], color: '#c9b8a2' }]}
 *     xLabels={['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']}
 *     ticks={[100, 200, 300]} min={40} max={336}
 *     fontFamily="InterTight_500Medium"
 *     playKey={productId}            // change it to redraw
 *   />
 */
import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Canvas, Circle, DashPathEffect, Group, Line, LinearGradient, Path, Skia, rect, vec } from '@shopify/react-native-skia';
import Animated, { Easing, SharedValue, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';

type Curve = { pts: number[][]; cum: number[]; len: number; d: string; area: string; ys: number[] };
type Layout = { x0: number; x1: number; y0: number; y1: number; xs: number[]; curves: Curve[]; vMin: number; vMax: number; labelAt: number[] };
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Core = require('./chart-core.js') as {
  DONE: number;
  frame: (t: number) => { head: number; line: number; second: number; fill: number; pop: number };
  label: (t: number, at: number) => { o: number; dy: number };
  layout: (series: number[][], w: number, h: number, opts?: { pad?: number[]; min?: number; max?: number }) => Layout;
  pointAt: (pts: number[][], cum: number[], s: number) => number[];
};

export type LineSeries = { values: number[]; color?: string; width?: number };
export type LineChartDrawProps = {
  /** [main, comparison?] — same number of points; the main line gets the dot and the area */
  series: LineSeries[];
  width?: number;
  height?: number;
  xLabels?: string[];
  /** gridline values (labelled in a left gutter) */
  ticks?: number[];
  min?: number;
  max?: number;
  /** changing this replays the draw (defaults to the data itself) */
  playKey?: string | number;
  speed?: number;
  fontFamily?: string;
  labelColor?: string;
  gridColor?: string;
  axisColor?: string;
  /** fill inside the hollow dots — match the card background */
  surface?: string;
  dotRadius?: number;
  style?: ViewStyle;
};

const LABEL_ROW = 22;

export default function LineChartDraw({
  series,
  width = 293,
  height = 170,
  xLabels = [],
  ticks = [],
  min,
  max,
  playKey,
  speed = 1,
  fontFamily,
  labelColor = '#8d877d',
  gridColor = 'rgba(27,26,23,0.12)',
  axisColor = 'rgba(27,26,23,0.28)',
  surface = '#fbfaf7',
  dotRadius = 4.6,
  style,
}: LineChartDrawProps) {
  const mainColor = series[0]?.color ?? '#1b1a17';
  const gutter = ticks.length ? 40 : 8;
  const L = useMemo(
    () => Core.layout(series.map((s) => s.values), width, height - (xLabels.length ? LABEL_ROW : 0), { pad: [8, 10, 0, gutter], min, max }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(series.map((s) => s.values)), width, height, xLabels.length, gutter, min, max],
  );
  const paths = useMemo(() => L.curves.map((c) => ({ line: Skia.Path.MakeFromSVGString(c.d), area: Skia.Path.MakeFromSVGString(c.area) })), [L]);
  const key = playKey ?? JSON.stringify(series.map((s) => s.values));

  const t = useSharedValue(0);
  useEffect(() => {
    t.value = 0;
    t.value = withTiming(Core.DONE, { duration: (Core.DONE * 1000) / speed, easing: Easing.linear });
  }, [key, speed, t]);

  const f = useDerivedValue(() => Core.frame(t.value));
  const mainEnd = useDerivedValue(() => f.value.line);
  const secondEnd = useDerivedValue(() => f.value.second);
  const c0 = L.curves[0];
  const pts = c0.pts, cum = c0.cum;
  const headX = useDerivedValue(() => Core.pointAt(pts, cum, f.value.head)[0]);
  const headY = useDerivedValue(() => Core.pointAt(pts, cum, f.value.head)[1]);
  const headR = useDerivedValue(() => dotRadius * f.value.pop);
  const headW = useDerivedValue(() => 1.8 * f.value.pop);
  const x0 = L.x0, x1 = L.x1;
  const front = useDerivedValue(() => rect(0, -10, Math.max(0, x0 + f.value.fill * (x1 - x0)), height + 20));

  const yOf = (v: number) => L.y1 - ((v - L.vMin) / (L.vMax - L.vMin)) * (L.y1 - L.y0);
  const text = { fontFamily, color: labelColor, fontSize: 10.5, letterSpacing: 0.4 };
  const p0 = c0.pts[0];

  return (
    <View style={[{ width, height }, style]}>
      <Canvas style={StyleSheet.absoluteFill}>
        {ticks.map((v) => {
          const y = Math.round(yOf(v)) + 0.5;
          return (
            <Line key={v} p1={vec(L.x0 - 6, y)} p2={vec(L.x1 + 6, y)} color={gridColor} strokeWidth={1} style="stroke">
              <DashPathEffect intervals={[2, 3]} />
            </Line>
          );
        })}
        <Line p1={vec(L.x0 - 6, L.y1 + 0.5)} p2={vec(L.x1 + 6, L.y1 + 0.5)} color={axisColor} strokeWidth={1} style="stroke" />
        {paths[0].area ? (
          <Group clip={front}>
            <Path path={paths[0].area}>
              <LinearGradient start={vec(0, L.y0)} end={vec(0, L.y1)} colors={[withAlpha(mainColor, 0.085), withAlpha(mainColor, 0)]} />
            </Path>
          </Group>
        ) : null}
        {series[1] && paths[1]?.line ? (
          <Path path={paths[1].line} style="stroke" strokeWidth={series[1].width ?? 1.8} strokeCap="round" strokeJoin="round" color={series[1].color ?? '#c9b8a2'} end={secondEnd} />
        ) : null}
        {paths[0].line ? (
          <Path path={paths[0].line} style="stroke" strokeWidth={series[0].width ?? 2.2} strokeCap="round" strokeJoin="round" color={mainColor} end={mainEnd} />
        ) : null}
        <Circle cx={p0[0]} cy={p0[1]} r={dotRadius} color={surface} />
        <Circle cx={p0[0]} cy={p0[1]} r={dotRadius} color={mainColor} style="stroke" strokeWidth={1.8} />
        <Circle cx={headX} cy={headY} r={headR} color={surface} />
        <Circle cx={headX} cy={headY} r={headR} color={mainColor} style="stroke" strokeWidth={headW} />
      </Canvas>
      {ticks.map((v) => (
        <Text key={v} style={[text, styles.abs, { left: 0, top: Math.round(yOf(v)) - 7, lineHeight: 14 }]}>{v}</Text>
      ))}
      {xLabels.map((s, i) => (
        <AxisLabel key={s + i} t={t} at={L.labelAt[i]} x={L.xs[i]} y={height - 15} text={s} style={text} />
      ))}
    </View>
  );
}

function AxisLabel({ t, at, x, y, text, style }: { t: SharedValue<number>; at: number; x: number; y: number; text: string; style: object }) {
  const a = useAnimatedStyle(() => {
    const l = Core.label(t.value, at);
    return { opacity: l.o, transform: [{ translateY: l.dy }] };
  });
  return (
    <Animated.View style={[styles.abs, { left: x - 30, top: y, width: 60 }, a]}>
      <Text style={[style, { textAlign: 'center', lineHeight: 14 }]}>{text}</Text>
    </Animated.View>
  );
}

function withAlpha(color: string, a: number) {
  const c = Skia.Color(color);
  return `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`;
}

const styles = StyleSheet.create({ abs: { position: 'absolute' } });
