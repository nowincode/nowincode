/**
 * BorderBeam — a white beam traces the card's rounded outline once, sheds sparks, and the content surfaces.
 *
 * Head runs the full loop in 0.98 s (cubic-bezier 0.4, 0, 0.6, 1); the tail starts 0.31 s later and
 * chases it (0.7 s, 0.45, 0, 0.55, 1) so both close at the start point, just right of the top centre.
 * The stroke dims 0.92 → 0.15 as it goes. 26 sparks drift off the edge behind the head and fade by 2 s.
 * Children fade in from 1.3 s over 1.58 s on top of the sealed tile (`sealColor`, optional `sealed` node).
 * Plays whenever `playKey` changes (and on mount if `playOnMount`).
 *
 * Timeline, outline geometry and spark seeds are shared with the web demo: ./beam-core.js (worklets).
 *
 * Expo SDK 54 · @shopify/react-native-skia · react-native-reanimated.
 *
 *   <BorderBeam width={264} height={352} radius={22} playKey={item.id}
 *     sealed={<Text style={styles.caps}>New arrival</Text>}>
 *     <Image source={item.image} style={{ width: 264, height: 352 }} />
 *   </BorderBeam>
 */
import React, { ReactNode, useEffect, useMemo } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { BlurMask, Canvas, Group, PaintStyle, Path, Picture, Skia, createPicture } from '@shopify/react-native-skia';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';

type Geo = { x: number; y: number; w: number; h: number; r: number; start: number };
type Spark = { x: number; y: number; r: number; a: number };
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Core = require('./beam-core.js') as {
  DURATION: number;
  frame: (t: number, g: Geo, seeds: number[][]) => { head: number; tail: number; on: boolean; opacity: number; width: number; sparks: Spark[]; content: number };
  seeds: (o?: { outward?: number; scale?: number; seed?: number }) => number[][];
  pathD: (g: Geo) => string;
};

export type BorderBeamProps = {
  width: number;
  height: number;
  radius?: number;
  /** how far inside the edge the beam runs (0 = on the edge) */
  inset?: number;
  /** changing it plays the trace + reveal */
  playKey?: string | number;
  playOnMount?: boolean;
  sealColor?: string;
  /** shown on the sealed tile, under the beam */
  sealed?: ReactNode;
  beamColor?: string;
  /** share of sparks drifting outward (they are clipped to the card) */
  outward?: number;
  speed?: number;
  children?: ReactNode;
  style?: ViewStyle;
};

export default function BorderBeam({
  width,
  height,
  radius = 22,
  inset = 8,
  playKey,
  playOnMount = false,
  sealColor = '#1b1a17',
  sealed,
  beamColor = '#fffdf8',
  outward = 0.3,
  speed = 1,
  children,
  style,
}: BorderBeamProps) {
  const g = useMemo<Geo>(() => ({ x: inset, y: inset, w: width - 2 * inset, h: height - 2 * inset, r: Math.max(2, radius - inset), start: 9 }), [width, height, radius, inset]);
  const seeds = useMemo(() => Core.seeds({ outward, scale: 0.7 * Math.min(1, Math.min(width, height) / 264) } /* demo: 264 × 352 → 0.7 */), [outward, width, height]);
  const outline = useMemo(() => Skia.Path.MakeFromSVGString(Core.pathD(g)), [g]);

  const t = useSharedValue(playOnMount ? 0 : Core.DURATION);
  const first = React.useRef(true);
  useEffect(() => {
    if (first.current && !playOnMount) { first.current = false; return; }
    first.current = false;
    t.value = 0;
    t.value = withTiming(Core.DURATION, { duration: (Core.DURATION * 1000) / speed, easing: Easing.linear });
  }, [playKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const f = useDerivedValue(() => Core.frame(t.value, g, seeds));
  const start = useDerivedValue(() => f.value.tail);
  const end = useDerivedValue(() => (f.value.on ? f.value.head : 0));
  const lineOpacity = useDerivedValue(() => f.value.opacity);
  const sparks = useDerivedValue(() =>
    createPicture((canvas) => {
      const paint = Skia.Paint();
      paint.setAntiAlias(true);
      paint.setStyle(PaintStyle.Fill);
      paint.setColor(Skia.Color(beamColor));
      const s = f.value.sparks;
      for (let i = 0; i < s.length; i++) {
        paint.setAlphaf(s[i].a);
        canvas.drawCircle(s[i].x, s[i].y, s[i].r, paint);
      }
    }, { width, height }),
  );
  const contentStyle = useAnimatedStyle(() => ({ opacity: f.value.content }));
  const sealStyle = useAnimatedStyle(() => ({ opacity: f.value.content < 1 ? 1 : 0 }));
  const sealTextStyle = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, f.value.content * 2.2) }));

  return (
    <View style={[{ width, height, borderRadius: radius, overflow: 'hidden' }, style]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: sealColor, alignItems: 'center', justifyContent: 'center' }, sealStyle]}>
        <Animated.View style={sealTextStyle}>{sealed}</Animated.View>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, contentStyle]}>{children}</Animated.View>
      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        {outline ? (
          <Group opacity={lineOpacity}>
            <Path path={outline} style="stroke" strokeWidth={2.67} strokeJoin="round" color={beamColor} start={start} end={end} opacity={0.8}>
              <BlurMask blur={4} style="normal" />
            </Path>
            <Path path={outline} style="stroke" strokeWidth={2.67} strokeJoin="round" color={beamColor} start={start} end={end} />
          </Group>
        ) : null}
        <Picture picture={sparks} />
      </Canvas>
    </View>
  );
}
