/**
 * CoverFlowCarousel — an endless horizontal strip where every card turns in its own 3D space.
 *
 * Card at offset p (pages from the centre): translateX(0.94·w·p) perspective(750) rotateY(−27°·p) scale(1 − 0.053|p|),
 * turn clamped at ±1.6 pages, so side cards show their outer edge to the viewer, shrink and fade to 0.72.
 * The strip follows the finger 1:1; release settles on a critically damped spring (ω = 10) one card in the
 * flick direction above 0.6 pages/s, otherwise on the nearest card. Once the strip rests, the pager pill
 * slides as one piece (0.27 s, cubic-bezier(.45,0,.4,1)). Needs 5+ items (the strip wraps around).
 *
 * Expo SDK 54 · react-native-gesture-handler · react-native-reanimated. Geometry and settle rules live in
 * ./flow-core.js (shared with demo.html). Wrap the app root in <GestureHandlerRootView>.
 *
 *   const products = [{ image: require('./assets/card-01-vase.png') }, { image: require('./assets/card-02-citrus.png') }, ...];
 *   <CoverFlowCarousel
 *     data={products}
 *     itemWidth={248} itemHeight={330}
 *     renderItem={(p) => <Image source={p.image} style={{ width: '100%', height: '100%' }} />}
 *     onIndexChange={(i) => setActive(i)}
 *   />
 */
import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  SharedValue,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const Core = require('./flow-core.js') as {
  FLOW: { spacing: number; persp: number; visible: number };
  SPRING_W: number;
  DOT_DUR: number;
  mod: (a: number, n: number) => number;
  offset: (i: number, scroll: number, n: number) => number;
  tile: (p: number) => { tx: number; ry: number; k: number; op: number; z: number };
  target: (scroll: number, v: number, start: number) => number;
  dotEase: (k: number) => number;
  dots: (active: number, n: number, pitch: number) => { pill: number; dots: number[] };
};

export type CoverFlowCarouselProps<T> = {
  data: T[];
  renderItem: (item: T, index: number) => React.ReactNode;
  itemWidth?: number;
  itemHeight?: number;
  radius?: number;
  initialIndex?: number;
  onIndexChange?: (index: number) => void;
  /** pager under the strip (default true) */
  pager?: boolean;
  pagerColor?: string;
  style?: ViewStyle;
};

const PITCH = 12;
const DOT = 6;
const PILL = 18;

function Card({
  i,
  n,
  scroll,
  w,
  h,
  radius,
  children,
}: {
  i: number;
  n: number;
  scroll: SharedValue<number>;
  w: number;
  h: number;
  radius: number;
  children: React.ReactNode;
}) {
  const a = useAnimatedStyle(() => {
    const p = Core.offset(i, scroll.value, n);
    if (Math.abs(p) > Core.FLOW.visible) return { opacity: 0, zIndex: 0, transform: [{ translateX: 0 }] };
    const t = Core.tile(p);
    return {
      opacity: t.op,
      zIndex: t.z,
      transform: [{ translateX: t.tx * w }, { perspective: Core.FLOW.persp }, { rotateY: `${t.ry}deg` }, { scale: t.k }],
    };
  });
  return (
    <Animated.View style={[styles.card, { width: w, height: h, borderRadius: radius, marginLeft: -w / 2, marginTop: -h / 2 }, a]}>
      <View style={[styles.clip, { borderRadius: radius }]}>{children}</View>
    </Animated.View>
  );
}

function Dot({ j, n, from, to, k, pill, color }: { j: number; n: number; from: SharedValue<number>; to: SharedValue<number>; k: SharedValue<number>; pill: boolean; color: string }) {
  const a = useAnimatedStyle(() => {
    const u = Core.dotEase(k.value);
    const A = Core.dots(from.value, n, PITCH);
    const B = Core.dots(to.value, n, PITCH);
    const x = pill ? A.pill + (B.pill - A.pill) * u : A.dots[j] + (B.dots[j] - A.dots[j]) * u;
    return { transform: [{ translateX: x }] };
  });
  return <Animated.View style={[styles.dot, { width: pill ? PILL : DOT, backgroundColor: color, opacity: pill ? 1 : 0.18 }, a]} />;
}

export default function CoverFlowCarousel<T>({
  data,
  renderItem,
  itemWidth = 248,
  itemHeight = 330,
  radius = 22,
  initialIndex = 0,
  onIndexChange,
  pager = true,
  pagerColor = '#1b1a17',
  style,
}: CoverFlowCarouselProps<T>) {
  const n = data.length;
  const page = itemWidth * Core.FLOW.spacing;
  const scroll = useSharedValue(initialIndex);
  const start = useSharedValue(initialIndex);
  const startPage = useSharedValue(initialIndex);
  const dotFrom = useSharedValue(initialIndex);
  const dotTo = useSharedValue(initialIndex);
  const dotK = useSharedValue(1);

  const pan = Gesture.Pan()
    .activeOffsetX([-6, 6])
    .onBegin(() => {
      cancelAnimation(scroll);
      start.value = scroll.value;
      startPage.value = Math.round(scroll.value);
    })
    .onUpdate((e) => {
      scroll.value = start.value - e.translationX / page;
    })
    .onFinalize((e) => {
      const v = -e.velocityX / page;
      const t = Core.target(scroll.value, v, startPage.value);
      const w = Core.SPRING_W;
      scroll.value = withSpring(t, { mass: 1, stiffness: w * w, damping: 2 * w, velocity: v }, (done) => {
        if (!done) return;
        const a = Core.mod(t, n);
        if (a === dotTo.value) return;
        dotFrom.value = dotTo.value;
        dotTo.value = a;
        dotK.value = 0;
        dotK.value = withTiming(1, { duration: Core.DOT_DUR * 1000, easing: Easing.linear });
        if (onIndexChange) runOnJS(onIndexChange)(a);
      });
    });

  const pagerW = n * PITCH + DOT;
  return (
    <View style={style}>
      <GestureDetector gesture={pan}>
        <View style={[styles.strip, { height: itemHeight + 60 }]}>
          {data.map((item, i) => (
            <Card key={i} i={i} n={n} scroll={scroll} w={itemWidth} h={itemHeight} radius={radius}>
              {renderItem(item, i)}
            </Card>
          ))}
        </View>
      </GestureDetector>
      {pager ? (
        <View style={[styles.pager, { width: pagerW }]}>
          {data.map((_, j) => (
            <Dot key={j} j={j} n={n} from={dotFrom} to={dotTo} k={dotK} pill={j === n - 1} color={pagerColor} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { width: '100%', overflow: 'visible' },
  card: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    backgroundColor: '#fff',
    shadowColor: '#28241e',
    shadowOpacity: 0.13,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 16 },
    elevation: 5,
  },
  clip: { flex: 1, overflow: 'hidden' },
  pager: { height: DOT, alignSelf: 'center', marginTop: 4 },
  dot: { position: 'absolute', top: 0, height: DOT, borderRadius: DOT / 2 },
});
