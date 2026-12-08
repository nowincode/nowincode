/**
 * SwipeCardStack — a peeking stack you throw cards off, left or right; thrown cards rejoin at the bottom.
 *
 * Front card follows the finger and tilts 0.063°/pt. Back cards peek above (scale 1 − 0.077n,
 * raised 13n − 0.5n² pt) and move forward with the drag (progress = |dx| / 480). Past 96 pt — or a
 * flick faster than 520 pt/s — the card is thrown (exponential approach τ 0.09 s, easing into
 * rotateZ 15° / rotateY 22°), the stack promotes in 0.2 s (easeOutCubic) and the card returns to the
 * bottom. Short drags spring back (ω 15, ζ 0.72).
 *
 * Expo SDK 54 · react-native-gesture-handler · react-native-reanimated. All state lives on the UI
 * thread; the app root must be wrapped in <GestureHandlerRootView>.
 *
 *   <SwipeCardStack
 *     data={items}
 *     renderCard={(item) => <MyCard item={item} />}
 *     onSwipe={(index, dir) => {}}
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

export const STACK = {
  scaleStep: 0.077,
  rotPerPt: 0.063,
  pullDist: 480,
  threshold: 96,
  flingV: 520,
  flyX: 430,
  flyRz: 15,
  flyRy: 22,
  flyTau: 0.09,
  flyRzTau: 0.13,
  flyLife: 0.75,
  promoteDur: 0.2,
  persp: 900,
  backOmega: 15,
  backZeta: 0.72,
  visible: 4,
};

type Fly = { id: number; x0: number; rz0: number; dir: number } | null;

export type SwipeCardStackProps<T> = {
  data: T[];
  renderCard: (item: T, index: number) => React.ReactNode;
  width?: number;
  height?: number;
  radius?: number;
  onSwipe?: (index: number, direction: 'left' | 'right') => void;
  style?: ViewStyle;
};

function Card({
  id,
  order,
  dx,
  off,
  fly,
  flyT,
  height,
  children,
  cardStyle,
}: {
  id: number;
  order: SharedValue<number[]>;
  dx: SharedValue<number>;
  off: SharedValue<number>;
  fly: SharedValue<Fly>;
  flyT: SharedValue<number>;
  height: number;
  children: React.ReactNode;
  cardStyle: ViewStyle;
}) {
  const style = useAnimatedStyle(() => {
    const S = STACK;
    const f = fly.value;
    if (f && f.id === id && flyT.value < S.flyLife) {
      const t = flyT.value;
      const k = 1 - Math.exp(-t / S.flyTau);
      const kr = 1 - Math.exp(-t / S.flyRzTau);
      return {
        zIndex: 1000,
        opacity: 1,
        transform: [
          { perspective: S.persp },
          { translateX: f.x0 + (f.dir * S.flyX - f.x0) * k },
          { translateY: 0 },
          { rotateY: `${f.dir * S.flyRy * kr}deg` },
          { rotateZ: `${f.rz0 + (f.dir * S.flyRz - f.rz0) * kr}deg` },
          { scale: 1 },
        ],
      };
    }
    const i = order.value.indexOf(id);
    const d = dx.value;
    const pull = Math.min(Math.abs(d) / S.pullDist, 1);
    const L = i === 0 ? off.value : Math.max(0, i - pull + off.value);
    const s = 1 - S.scaleStep * L;
    const y = -(13 * L - 0.5 * L * L) - ((1 - s) * height) / 2;
    const op = Math.min(1, Math.max(0, S.visible - L));
    return {
      zIndex: Math.round(100 - L * 10),
      opacity: op,
      transform: [
        { perspective: S.persp },
        { translateX: i === 0 ? d : 0 },
        { translateY: y },
        { rotateY: '0deg' },
        { rotateZ: `${i === 0 ? d * S.rotPerPt : 0}deg` },
        { scale: s },
      ],
    };
  });
  return (
    <Animated.View style={[styles.card, cardStyle, style]}>
      <View style={[styles.clip, { borderRadius: cardStyle.borderRadius }]}>{children}</View>
    </Animated.View>
  );
}

export default function SwipeCardStack<T>({ data, renderCard, width = 236, height = 312, radius = 24, onSwipe, style }: SwipeCardStackProps<T>) {
  const n = data.length;
  const order = useSharedValue<number[]>(data.map((_, i) => i));
  const dx = useSharedValue(0);
  const start = useSharedValue(0);
  const off = useSharedValue(0);
  const fly = useSharedValue<Fly>(null);
  const flyT = useSharedValue(STACK.flyLife);

  const pan = Gesture.Pan()
    .minDistance(4)
    .onBegin(() => {
      cancelAnimation(dx);
      start.value = dx.value;
    })
    .onUpdate((e) => {
      dx.value = start.value + e.translationX;
    })
    .onFinalize((e) => {
      const S = STACK;
      const d = dx.value;
      const v = e.velocityX;
      const dir = d < 0 ? -1 : 1;
      const fling = Math.abs(d) > S.threshold || (Math.abs(v) > S.flingV && (v < 0 ? -1 : 1) === dir && Math.abs(d) > 8);
      if (fling && n > 1) {
        const o = order.value;
        const id = o[0];
        order.value = [...o.slice(1), id];
        const pull = Math.min(Math.abs(d) / S.pullDist, 1);
        fly.value = { id, x0: d, rz0: d * S.rotPerPt, dir };
        flyT.value = 0;
        flyT.value = withTiming(S.flyLife, { duration: S.flyLife * 1000, easing: Easing.linear });
        off.value = 1 - pull;
        off.value = withTiming(0, { duration: S.promoteDur * 1000, easing: Easing.out(Easing.cubic) });
        dx.value = 0;
        if (onSwipe) runOnJS(onSwipe)(id, dir < 0 ? 'left' : 'right');
      } else {
        dx.value = withSpring(0, {
          mass: 1,
          stiffness: S.backOmega * S.backOmega,
          damping: 2 * S.backZeta * S.backOmega,
          velocity: v,
        });
      }
    });

  const cardStyle: ViewStyle = { width, height, borderRadius: radius, marginLeft: -width / 2, marginTop: -height / 2 };
  return (
    <GestureDetector gesture={pan}>
      <View style={[{ width: width + 40, height: height + 80 }, styles.area, style]}>
        {data.map((item, i) => (
          <Card key={i} id={i} order={order} dx={dx} off={off} fly={fly} flyT={flyT} height={height} cardStyle={cardStyle}>
            {renderCard(item, i)}
          </Card>
        ))}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  clip: { flex: 1, overflow: 'hidden' },
  area: { alignItems: 'center', justifyContent: 'center' },
  card: {
    position: 'absolute',
    left: '50%',
    top: '55%',
    backgroundColor: '#fff',
    shadowColor: '#28241e',
    shadowOpacity: 0.1,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 12 },
    elevation: 4,
  },
});
