/**
 * FannedCardStack — a fanned picker: the chosen card sits in front, the one before tucks behind-left,
 * the one after fans out behind-right; everything springs to its new angle when the choice changes.
 *
 * Cards blend between three slots on a continuous position p: behind-left (−78.5, −19 pt, −7°, ×0.96),
 * front, behind-right (+64.5, +19 pt, +16°, ×0.94); further cards keep sliding out (60 pt, 6° per card)
 * and fade. Tap → next card (wraps to the first); drag → 1 card per 160 pt, release → nearest card.
 * p rides a critically damped spring (ω = 14).
 *
 * Expo SDK 54 · react-native-gesture-handler · react-native-reanimated. Slot geometry lives in
 * ./fan-core.js (shared with demo.html). Wrap the app root in <GestureHandlerRootView>.
 *
 *   const giftCards = [{ amount: 25, art: require('./assets/gift-25.png') }, { amount: 50, art: require('./assets/gift-50.png') }, ...];
 *   <FannedCardStack
 *     data={giftCards}
 *     width={232} height={146}
 *     renderCard={(c) => <Image source={c.art} style={{ width: '100%', height: '100%' }} />}
 *     onChange={(i) => setAmount(giftCards[i].amount)}
 *   />
 */
import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { SharedValue, cancelAnimation, runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const Core = require('./fan-core.js') as {
  OMEGA: number;
  DRAG_PT: number;
  TAP_SLOP: number;
  card: (i: number, p: number) => { x: number; y: number; rot: number; s: number; op: number; z: number; k: number };
  dragP: (p0: number, dx: number, n: number) => number;
  settle: (p: number, n: number) => number;
  next: (p: number, n: number) => number;
};

export type FannedCardStackProps<T> = {
  data: T[];
  renderCard: (item: T, index: number) => React.ReactNode;
  width?: number;
  height?: number;
  radius?: number;
  initialIndex?: number;
  onChange?: (index: number) => void;
  style?: ViewStyle;
};

function Card({ i, p, w, h, radius, children }: { i: number; p: SharedValue<number>; w: number; h: number; radius: number; children: React.ReactNode }) {
  const a = useAnimatedStyle(() => {
    const c = Core.card(i, p.value);
    return {
      zIndex: c.z,
      opacity: c.op,
      transform: [{ translateX: c.x }, { translateY: c.y }, { rotate: `${c.rot}deg` }, { scale: c.s }],
    };
  });
  return (
    <Animated.View style={[styles.card, { width: w, height: h, borderRadius: radius, marginLeft: -w / 2, marginTop: -h / 2 }, a]}>
      <View style={[styles.clip, { borderRadius: radius }]}>{children}</View>
    </Animated.View>
  );
}

export default function FannedCardStack<T>({ data, renderCard, width = 232, height = 146, radius = 16, initialIndex = 0, onChange, style }: FannedCardStackProps<T>) {
  const n = data.length;
  const p = useSharedValue(initialIndex);
  const p0 = useSharedValue(initialIndex);
  const spring = { mass: 1, stiffness: Core.OMEGA * Core.OMEGA, damping: 2 * Core.OMEGA };

  const go = (to: number, v: number) => {
    'worklet';
    p.value = withSpring(to, { ...spring, velocity: v });
    if (onChange) runOnJS(onChange)(to);
  };
  const tap = Gesture.Tap()
    .maxDistance(Core.TAP_SLOP)
    .onEnd((_e, ok) => {
      if (ok) go(Core.next(p.value, n), 0);
    });
  const pan = Gesture.Pan()
    .minDistance(Core.TAP_SLOP)
    .onBegin(() => {
      cancelAnimation(p);
      p0.value = p.value;
    })
    .onUpdate((e) => {
      p.value = Core.dragP(p0.value, e.translationX, n);
    })
    .onEnd((e) => {
      go(Core.settle(p.value, n), -e.velocityX / Core.DRAG_PT);
    });

  return (
    <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
      <View style={[{ width: width + 180, height: height + 110 }, styles.area, style]}>
        {data.map((item, i) => (
          <Card key={i} i={i} p={p} w={width} h={height} radius={radius}>
            {renderCard(item, i)}
          </Card>
        ))}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  area: { alignSelf: 'center' },
  clip: { flex: 1, overflow: 'hidden' },
  card: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    backgroundColor: '#fff',
    shadowColor: '#28241e',
    shadowOpacity: 0.14,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 12 },
    elevation: 4,
  },
});
