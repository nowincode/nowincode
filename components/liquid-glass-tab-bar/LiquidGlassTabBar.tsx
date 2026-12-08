/**
 * LiquidGlassTabBar — a floating tab bar whose selection pill turns into a clear lens while it moves.
 *
 * On a tab change the pill lifts off (≈0.1 s) and becomes a lens; its leading edge springs to the new tab
 * and overshoots (ω 15.5, ζ 0.55) while the trailing edge follows critically damped (ω 13, ζ 1). Moving to
 * the first / last tab, the overshoot pulls a liquid nose out of the bar end. The bar swells 3.4 % while the
 * lens is up, the icons + labels under the lens are magnified 1.1× and pick up a red / blue fringe near the
 * rim; after 0.22 s the lens settles back into a pill. Taps mid-flight retarget from where the lens is.
 *
 * Timeline + geometry live in ./tab-core.js (Reanimated worklets; the same file drives demo.html).
 *
 * Expo SDK 54 · @shopify/react-native-skia · react-native-reanimated.
 *
 *   const labelFont = useFont(require('./assets/InterTight_500Medium.ttf'), 10.5);
 *   const [tab, setTab] = useState(0);
 *   <LiquidGlassTabBar
 *     tabs={[
 *       { label: 'Discover', icon: DISCOVER_PATH },   // SVG path, ~20 pt, centred on 0,0
 *       { label: 'Rooms', icon: ROOMS_PATH },
 *       { label: 'Saved', icon: SAVED_PATH },
 *       { label: 'Bag', icon: BAG_PATH },
 *     ]}
 *     index={tab}
 *     onChange={setTab}
 *     labelFont={labelFont}
 *     width={345}
 *   />
 * Icon paths used in the demo are exported below as DEMO_ICONS.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import {
  Canvas,
  Group,
  LinearGradient,
  Path,
  PathOp,
  Shadow,
  SkFont,
  Skia,
  Text as SkText,
  vec,
} from '@shopify/react-native-skia';
import { SharedValue, useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';

type Layout = { n: number; x0: number; x1: number; cy: number; r: number; inset: number; cell: number; pills: number[][]; centers: number[] };
type SwitchState = { tab: number; sw: { t: number } | null };
type Model = {
  active: boolean;
  lift: number;
  liftC: number;
  scale: number;
  ox: number;
  oy: number;
  mag: number;
  bar: { d: string; x0: number; x1: number; y0: number; y1: number };
  sel: { d: string; x0: number; y0: number; x1: number; y1: number; r: number; pillA: number; lensA: number };
  band: string;
  bandInner: string;
  fringeA: number;
};
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Core = require('./tab-core.js') as {
  T: { settle: number; fringeDx: number; fringeScale: number };
  layout: (n: number, x0: number, x1: number, cy: number, r: number, inset: number) => Layout;
  create: (index: number) => SwitchState;
  select: (st: SwitchState, L: Layout, to: number, t: number) => void;
  frame: (st: SwitchState, L: Layout, t: number) => Model;
};

export const DEMO_ICONS = {
  discover: 'M0 -9.2A9.2 9.2 0 1 1 0 9.2A9.2 9.2 0 1 1 0 -9.2ZM3.6 -3.6L1.3 1.3L-3.6 3.6L-1.3 -1.3Z',
  rooms: 'M-8.2 0.6V-3.6Q-8.2 -5.8 -6 -5.8H6Q8.2 -5.8 8.2 -3.6V0.6M-10 1.4Q-10 0.2 -8.8 0.2H8.8Q10 0.2 10 1.4V5Q10 6.2 8.8 6.2H-8.8Q-10 6.2 -10 5ZM-7.6 6.2V8.6M7.6 6.2V8.6',
  saved: 'M0 7.8C-5.8 4 -9.4 0.8 -9.4 -2.9C-9.4 -5.9 -7.1 -7.9 -4.6 -7.9C-2.6 -7.9 -1 -6.8 0 -5.1C1 -6.8 2.6 -7.9 4.6 -7.9C7.1 -7.9 9.4 -5.9 9.4 -2.9C9.4 0.8 5.8 4 0 7.8Z',
  bag: 'M-7.9 -3.4H7.9L7.1 7.1Q7 8.6 5.6 8.6H-5.6Q-7 8.6 -7.1 7.1ZM-3.4 -3.4V-4.9Q-3.4 -8.6 0 -8.6Q3.4 -8.6 3.4 -4.9V-3.4',
};

export type LiquidGlassTab = { label: string; /** SVG path data centred on (0,0), ~20 pt tall */ icon: string };
export type LiquidGlassTabBarColors = { bar: string; pill: string; lens: string; off: string; on: string };
export type LiquidGlassTabBarProps = {
  tabs: LiquidGlassTab[];
  index: number;
  onChange?: (index: number) => void;
  /** label font (useFont); labels are skipped while it is null */
  labelFont?: SkFont | null;
  width?: number;
  height?: number;
  colors?: Partial<LiquidGlassTabBarColors>;
  style?: ViewStyle;
};

const DEFAULT_COLORS: LiquidGlassTabBarColors = { bar: '#fbfaf7', pill: '#ebe7e0', lens: '#fefdfb', off: '#a39d93', on: '#1b1a17' };
// canvas margin around the bar: room for the shadow, the swell and the nose
const PAD_X = 22, PAD_TOP = 14, PAD_BOTTOM = 30;
const ICON_DY = -7, LABEL_Y = 16;

type Kind = 'off' | 'on' | 'red' | 'blue';

function TabContent({ i, tab, L, model, kind, color, font }: {
  i: number; tab: LiquidGlassTab; L: Layout; model: SharedValue<Model>; kind: Kind; color: string; font?: SkFont | null;
}) {
  const icon = useMemo(() => Skia.Path.MakeFromSVGString(tab.icon) ?? Skia.Path.Make(), [tab.icon]);
  const cx = L.centers[i], cy = L.cy;
  const transform = useDerivedValue(() => {
    const f = model.value;
    const fringe = kind === 'red' || kind === 'blue';
    const s = kind === 'off' ? 1 : f.mag * (fringe ? Core.T.fringeScale : 1);
    const dx = kind === 'red' ? Core.T.fringeDx : kind === 'blue' ? -Core.T.fringeDx : 0;
    return [
      { translateX: f.ox }, { translateY: f.oy }, { scale: f.scale }, { translateX: -f.ox }, { translateY: -f.oy },
      { translateX: cx + dx }, { translateY: cy }, { scale: s },
    ];
  });
  const labelX = font ? -font.getTextWidth(tab.label) / 2 : 0;
  return (
    <Group transform={transform}>
      <Group transform={[{ translateY: ICON_DY }]}>
        <Path path={icon} style="stroke" strokeWidth={1.6} strokeJoin="round" strokeCap="round" color={color} />
      </Group>
      {font ? <SkText x={labelX} y={LABEL_Y} text={tab.label} font={font} color={color} /> : null}
    </Group>
  );
}

export default function LiquidGlassTabBar({ tabs, index, onChange, labelFont, width = 345, height = 64, colors, style }: LiquidGlassTabBarProps) {
  const C = { ...DEFAULT_COLORS, ...colors };
  const r = height / 2;
  const L = useMemo(() => Core.layout(tabs.length, PAD_X, PAD_X + width, PAD_TOP + r, r, 5), [tabs.length, width, r]);
  const st = useSharedValue<SwitchState>(Core.create(index));
  const clock = useSharedValue(0); // always ticking (cheap, nobody reads it)
  const now = useSharedValue(0); // only advances while a switch is running → idle bar does not redraw
  useFrameCallback((fi) => {
    const t = fi.timestamp / 1000;
    clock.value = t;
    const sw = st.value.sw;
    if (sw && t - sw.t < Core.T.settle + 0.05) now.value = t;
  });

  const shown = useRef(index);
  useEffect(() => {
    if (shown.current === index) return;
    shown.current = index;
    const to = index;
    st.modify((v) => {
      'worklet';
      const n = { ...v };
      Core.select(n, L, to, clock.value);
      return n;
    });
  }, [index, L, st, clock]);

  const model = useDerivedValue(() => Core.frame(st.value, L, now.value));
  const barPath = useDerivedValue(() => Skia.Path.MakeFromSVGString(model.value.bar.d) ?? Skia.Path.Make());
  const selPath = useDerivedValue(() => Skia.Path.MakeFromSVGString(model.value.sel.d) ?? Skia.Path.Make());
  // fringe band = lens minus a 6 pt inset
  const bandPath = useDerivedValue(() => {
    const f = model.value;
    if (!f.band) return Skia.Path.Make();
    const outer = Skia.Path.MakeFromSVGString(f.sel.d), inner = Skia.Path.MakeFromSVGString(f.bandInner);
    return (outer && inner && Skia.Path.MakeFromOp(outer, inner, PathOp.Difference)) || Skia.Path.Make();
  });
  const pillA = useDerivedValue(() => model.value.sel.pillA);
  const lensA = useDerivedValue(() => model.value.sel.lensA);
  const fringeA = useDerivedValue(() => model.value.fringeA);
  const lensShadow = useDerivedValue(() => `rgba(40,36,30,${(0.16 * model.value.lift).toFixed(3)})`);
  const barG0 = useDerivedValue(() => vec(0, model.value.bar.y0));
  const barG1 = useDerivedValue(() => vec(0, model.value.bar.y1));
  const selG0 = useDerivedValue(() => vec(0, model.value.sel.y0));
  const selG1 = useDerivedValue(() => vec(0, model.value.sel.y1));

  const cw = width + PAD_X * 2, ch = height + PAD_TOP + PAD_BOTTOM;
  const layer = (kind: Kind, color: string) =>
    tabs.map((tab, i) => <TabContent key={kind + i} i={i} tab={tab} L={L} model={model} kind={kind} color={color} font={labelFont} />);

  return (
    <View style={[{ width: cw, height: ch }, style]}>
      <Canvas style={StyleSheet.absoluteFill}>
        {/* bar body */}
        <Path path={barPath} color={C.bar}>
          <Shadow dx={0} dy={10} blur={13} color="rgba(40,36,30,0.11)" />
          <Shadow dx={0} dy={1} blur={1} color="rgba(40,36,30,0.05)" />
        </Path>
        <Group clip={barPath}>
          <Path path={barPath} style="stroke" strokeWidth={2.4}>
            <LinearGradient start={barG0} end={barG1} colors={['rgba(255,255,255,1)', 'rgba(255,255,255,0)', 'rgba(120,110,95,0.07)']} positions={[0, 0.5, 1]} />
          </Path>
        </Group>
        <Path path={barPath} style="stroke" strokeWidth={0.6} color="rgba(27,26,23,0.09)" />
        {/* resting pill / lifted lens */}
        <Path path={selPath} color={C.pill} opacity={pillA} />
        <Group opacity={lensA}>
          <Path path={selPath} color={C.lens}>
            <Shadow dx={0} dy={5} blur={7} color={lensShadow} />
          </Path>
        </Group>
        {/* content: muted outside the selection, ink + magnified inside, chromatic fringe near the rim */}
        <Group clip={selPath} invertClip>{layer('off', C.off)}</Group>
        <Group clip={selPath}>{layer('on', C.on)}</Group>
        <Group clip={bandPath} opacity={fringeA} blendMode="multiply">
          {layer('red', '#ff3b6b')}
          {layer('blue', '#2f7bff')}
        </Group>
        {/* lens rim */}
        <Group opacity={lensA}>
          <Group clip={selPath}>
            <Path path={selPath} style="stroke" strokeWidth={3.2}>
              <LinearGradient
                start={selG0}
                end={selG1}
                colors={['rgba(255,255,255,1)', 'rgba(255,255,255,0)', 'rgba(120,110,95,0)', 'rgba(120,110,95,0.22)']}
                positions={[0, 0.45, 0.75, 1]}
              />
            </Path>
          </Group>
          <Path path={selPath} style="stroke" strokeWidth={0.7} color="rgba(27,26,23,0.12)" />
        </Group>
      </Canvas>
      {tabs.map((tab, i) => (
        <Pressable
          key={tab.label + i}
          accessibilityRole="tab"
          accessibilityLabel={tab.label}
          accessibilityState={{ selected: i === index }}
          onPress={() => i !== index && onChange?.(i)}
          style={{ position: 'absolute', left: L.pills[i][0], width: L.cell, top: PAD_TOP, height }}
        />
      ))}
    </View>
  );
}
