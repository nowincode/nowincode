/**
 * CardExpandToDetail — a card that lifts out of its list and grows into the header of a detail screen.
 *
 * Tap: the card dips to ×0.963, then becomes the shared element. Its centre travels first (0–0.46 s),
 * its size follows (0.06–0.53 s), both on cubic-bezier(.45,.1,.6,.9); the top corners square off while
 * the bottom corners keep `openBottomRadius`. The hero (e.g. a product cut-out) moves from its slot in
 * the card to `openHeroRect`. The card's own copy fades (0.03–0.40 s), the screen behind fades to
 * `backdropColor` (0.02–0.50 s), the back button eases in (0.16–0.40 s) and the detail body rises in
 * three staggered groups — wrap them in <CardExpandToDetail.Reveal step={1 | 2 | 3}>. Back plays the
 * same clock in reverse at ×1.4.
 *
 * Expo SDK 54 · react-native-reanimated. The timeline lives in ./expand-core.js (shared with demo.html).
 * The open state is drawn in a transparent <Modal>, so the card can sit anywhere in a ScrollView.
 *
 *   <CardExpandToDetail
 *     width={337} height={340} radius={26} color="#c9d4ea"
 *     hero={<Image source={require('./assets/object-chair.png')} style={{ flex: 1 }} resizeMode="contain" />}
 *     heroRect={{ x: 58.5, y: 36, w: 220, h: 220 }}           // inside the card, at rest
 *     openHeroRect={{ x: 51.5, y: 118, w: 290, h: 290 }}      // on the detail screen
 *     renderCard={() => <CardCopy />}                         // fades out as the card opens
 *     renderDetail={(close) => (
 *       <>
 *         <CardExpandToDetail.Reveal step={1}><Title /></CardExpandToDetail.Reveal>
 *         <CardExpandToDetail.Reveal step={2}><Description /></CardExpandToDetail.Reveal>
 *         <CardExpandToDetail.Reveal step={3}><AddToBag /></CardExpandToDetail.Reveal>
 *       </>
 *     )}
 *   />
 */
import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Dimensions, Modal, Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  SharedValue,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

type Drivers = { pos: number; size: number; inner: number; home: number; chrome: number; d1: number; d2: number; d3: number };
type Box = { x: number; y: number; w: number; h: number };
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Core = require('./expand-core.js') as {
  END: number;
  CLOSE_SPEED: number;
  PRESS: number;
  PRESS_TIME: number;
  drivers: (x: number) => Drivers;
  cardRect: (
    from: Box & { r: number },
    to: Box & { rTop: number; rBot: number },
    d: Drivers,
    press: number,
  ) => Box & { rTop: number; rBot: number };
  heroRect: (from: Box, to: Box, card: Box, d: Drivers, press: number) => Box;
  pressE: (k: number) => number;
};

export type Rect = Box;

export type CardExpandToDetailProps = {
  width: number;
  height: number;
  radius?: number;
  /** card fill; also the fill of the detail header */
  color: string;
  /** the shared element; it is laid out to fill its rect */
  hero: React.ReactNode;
  /** hero box inside the card at rest (card-local) */
  heroRect: Rect;
  /** hero box on the open detail screen (screen coords) */
  openHeroRect: Rect;
  /** card copy and decoration (anchored top-left, card size); fades out as the card opens */
  renderCard?: () => React.ReactNode;
  /** detail body, laid out under the header; use <CardExpandToDetail.Reveal step> for the stagger */
  renderDetail?: (close: () => void) => React.ReactNode;
  /** header height on the detail screen (default 486) */
  openHeight?: number;
  openBottomRadius?: number;
  /** screen colour behind the detail (default #f4f1ec) */
  backdropColor?: string;
  /** replaces the default round back button */
  backButton?: React.ReactNode;
  backTop?: number;
  onOpen?: () => void;
  onClose?: () => void;
  style?: ViewStyle;
};

const Clock = createContext<SharedValue<number> | null>(null);

/** Staggered entrance for the detail body: step 1 (title) → 2 (body) → 3 (action). */
function Reveal({ step, rise, children, style }: { step: 1 | 2 | 3; rise?: number; children: React.ReactNode; style?: ViewStyle }) {
  const x = useContext(Clock);
  const dy = rise ?? [18, 22, 26][step - 1];
  const a = useAnimatedStyle(() => {
    const d = Core.drivers(x ? x.value : Core.END);
    const k = step === 1 ? d.d1 : step === 2 ? d.d2 : d.d3;
    return { opacity: k, transform: [{ translateY: dy * (1 - k) }] };
  });
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

function CardExpandToDetail({
  width,
  height,
  radius = 26,
  color,
  hero,
  heroRect,
  openHeroRect,
  renderCard,
  renderDetail,
  openHeight = 486,
  openBottomRadius = 32,
  backdropColor = '#f4f1ec',
  backButton,
  backTop = 56,
  onOpen,
  onClose,
  style,
}: CardExpandToDetailProps) {
  const anchor = useRef<React.ComponentRef<typeof View>>(null);
  const [open, setOpen] = useState(false);
  const x = useSharedValue(0); // transition clock, s
  const press = useSharedValue(0); // 0..1, linear; eased in the worklets
  const pressHold = useSharedValue(0);
  const closing = useSharedValue(0);
  const origin = useSharedValue<Box>({ x: 0, y: 0, w: width, h: height });
  const screenW = Dimensions.get('window').width;

  const onPressIn = useCallback(() => {
    press.value = withTiming(1, { duration: (1 - press.value) * Core.PRESS_TIME * 1000, easing: Easing.linear });
  }, [press]);
  const onPressOut = useCallback(() => {
    if (open) return;
    press.value = withTiming(0, { duration: press.value * Core.PRESS_TIME * 1000, easing: Easing.linear });
  }, [open, press]);
  const openIt = useCallback(() => {
    anchor.current?.measureInWindow((ax: number, ay: number) => {
      origin.value = { x: ax, y: ay, w: width, h: height };
      pressHold.value = press.value;
      closing.value = 0;
      setOpen(true);
      x.value = withTiming(Core.END, { duration: (Core.END - x.value) * 1000, easing: Easing.linear });
      onOpen?.();
    });
  }, [closing, height, onOpen, origin, press, pressHold, width, x]);
  const finishClose = useCallback(() => {
    setOpen(false);
    onClose?.();
  }, [onClose]);
  const close = useCallback(() => {
    closing.value = 1;
    press.value = 0;
    pressHold.value = 0;
    x.value = withTiming(0, { duration: (x.value * 1000) / Core.CLOSE_SPEED, easing: Easing.linear }, (done) => {
      if (done) runOnJS(finishClose)();
    });
  }, [closing, finishClose, press, pressHold, x]);

  const to = { x: 0, y: 0, w: screenW, h: openHeight, rTop: 0, rBot: openBottomRadius };
  const pressNow = () => {
    'worklet';
    return closing.value ? 0 : Core.pressE(open ? pressHold.value : press.value);
  };

  // resting card in the list (hidden while its copy is in the modal)
  const restStyle = useAnimatedStyle(() => {
    const s = 1 - Core.PRESS * Core.pressE(press.value);
    return { transform: [{ scale: s }], opacity: open ? 0 : 1 };
  });
  // moving copy
  const backdrop = useAnimatedStyle(() => ({ opacity: Core.drivers(x.value).home }));
  const card = useAnimatedStyle(() => {
    const d = Core.drivers(x.value);
    const o = origin.value;
    const r = Core.cardRect({ x: o.x, y: o.y, w: o.w, h: o.h, r: radius }, to, d, pressNow());
    return {
      left: r.x,
      top: r.y,
      width: r.w,
      height: r.h,
      borderTopLeftRadius: r.rTop,
      borderTopRightRadius: r.rTop,
      borderBottomLeftRadius: r.rBot,
      borderBottomRightRadius: r.rBot,
    };
  });
  const copy = useAnimatedStyle(() => {
    const d = Core.drivers(x.value);
    return { opacity: 1 - d.inner, transform: [{ scale: 1 - Core.PRESS * pressNow() }] };
  });
  const heroStyle = useAnimatedStyle(() => {
    const d = Core.drivers(x.value);
    const o = origin.value;
    const from = { x: o.x + heroRect.x, y: o.y + heroRect.y, w: heroRect.w, h: heroRect.h };
    const r = Core.heroRect(from, openHeroRect, o, d, pressNow());
    return { left: r.x, top: r.y, width: r.w, height: r.h };
  });
  const chrome = useAnimatedStyle(() => ({ opacity: Core.drivers(x.value).chrome }));

  return (
    <>
      <Pressable ref={anchor} onPressIn={onPressIn} onPressOut={onPressOut} onPress={openIt} disabled={open} style={style}>
        <Animated.View style={[{ width, height, borderRadius: radius, backgroundColor: color }, styles.card, restStyle]}>
          {renderCard ? <View style={[styles.fill, { width, height }]}>{renderCard()}</View> : null}
          <View style={[styles.abs, { left: heroRect.x, top: heroRect.y, width: heroRect.w, height: heroRect.h }]}>{hero}</View>
        </Animated.View>
      </Pressable>
      <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={close}>
        <Clock.Provider value={x}>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: backdropColor }, backdrop]} />
          <View style={[styles.abs, { left: 0, right: 0, top: openHeight }]}>{renderDetail ? renderDetail(close) : null}</View>
          <Animated.View style={[styles.abs, styles.card, { backgroundColor: color }, card]}>
            {renderCard ? <Animated.View style={[styles.fill, { width, height }, copy]}>{renderCard()}</Animated.View> : null}
          </Animated.View>
          <Animated.View style={[styles.abs, heroStyle]} pointerEvents="none">
            {hero}
          </Animated.View>
          <Animated.View style={[styles.abs, { left: 24, top: backTop }, chrome]}>
            <Pressable onPress={close} hitSlop={12}>
              {backButton ?? (
                <View style={styles.back}>
                  <View style={styles.chev} />
                </View>
              )}
            </Pressable>
          </Animated.View>
        </Clock.Provider>
      </Modal>
    </>
  );
}

CardExpandToDetail.Reveal = Reveal;
export default CardExpandToDetail;

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  fill: { position: 'absolute', left: 0, top: 0, transformOrigin: 'top left' },
  card: {
    overflow: 'hidden',
    shadowColor: '#28241e',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 10 },
    elevation: 3,
  },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(251,249,245,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chev: {
    width: 9,
    height: 9,
    marginLeft: 3,
    borderLeftWidth: 1.6,
    borderBottomWidth: 1.6,
    borderColor: '#1b1a17',
    transform: [{ rotate: '45deg' }],
  },
});
