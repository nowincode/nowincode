/**
 * HoldToConfirm — press and hold: a warm light floods the pill from the left (2 s, linear), fine sparks
 * ride its front and the label darkens as the light passes under it. Let go early and the light drains
 * back; hold to the end and the pill turns to its light "done" surface with a check, and (kind
 * "confirm") a burst of particles leaves the outline. Resets itself after `autoResetMs`.
 *
 * Timeline, colours and the surface shader are shared with the web demo: ./hold-core.js
 * (buttonFrame(events, kind, t) folds press / release events into a frame; SHADER_SKSL draws the pill).
 * Runs on the JS thread with requestAnimationFrame while active. Label blur from the web demo is
 * drawn as opacity only.
 *
 * Expo SDK 54 · @shopify/react-native-skia · react-native-svg.
 *
 *   <HoldToConfirm
 *     width={337}
 *     labels={{ idle: 'Hold to place order', keep: 'Keep holding', done: 'Order placed' }}
 *     onComplete={placeOrder}
 *     onStage={(s) => Haptics.impactAsync(s === 'complete' ? 'heavy' : 'light')}   // optional
 *     fontFamily="InterTight_500Medium"
 *   />
 *   <HoldToConfirm kind="danger" width={337} labels={{ idle: 'Hold to cancel order', keep: 'Keep holding', done: 'Cancelled' }} />
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Canvas, Circle, Fill, Group, Shader, Skia } from '@shopify/react-native-skia';
import Svg, { Path } from 'react-native-svg';

type Kind = 'confirm' | 'danger';
type Ev = { t: number; type: 'down' | 'up' | 'reset'; id: Kind };
type LabelLayer = { key: string; text: string; check: boolean; color: string; a: number; b: number };
type BF = {
  phase: string;
  scale: number;
  done: number;
  labels: LabelLayer[];
  sparks: { x: number; y: number; r: number; a: number }[];
  burst: { x: number; y: number; r: number; a: number; col: string }[];
  completedAt: number | null;
};
// eslint-disable-next-line @typescript-eslint/no-var-requires
const HC = require('./hold-core.js') as {
  L: { W: number; H: number; CHECK_W: number; CHECK_GAP: number; CHECK_STROKE: number; CHECK_PATH: string };
  SPARK_COL: string;
  configure: (o: { W?: number; H?: number }) => void;
  buttonFrame: (ev: Ev[], kind: Kind, t: number, opt?: { text?: Labels; celebrate?: boolean }) => BF;
  uniforms: (bf: BF, px: number) => Record<string, number | number[] | number[][]>;
  SHADER_SKSL: string;
};
const EFFECT = Skia.RuntimeEffect.Make(HC.SHADER_SKSL);
const PAD = 40; // particle overlay bleed around the pill

export type Labels = { idle: string; keep: string; done: string };
export type HoldToConfirmProps = {
  kind?: Kind;
  labels?: Labels;
  width?: number;
  height?: number;
  onComplete?: () => void;
  /** hook for haptics etc. */
  onStage?: (stage: 'press' | 'release' | 'complete') => void;
  /** back to idle this long after completing (ms); null = stays done until tapped */
  autoResetMs?: number | null;
  /** particle burst on completion (default: on for confirm, off for danger) */
  celebrate?: boolean;
  fontFamily?: string;
  fontSize?: number;
  style?: ViewStyle;
};

const now = () => (globalThis.performance ? globalThis.performance.now() : Date.now());

export default function HoldToConfirm({
  kind = 'confirm',
  labels = { idle: 'Hold to confirm', keep: 'Keep holding', done: 'Confirmed' },
  width = 337,
  height = 56,
  onComplete,
  onStage,
  autoResetMs = 1600,
  celebrate,
  fontFamily,
  fontSize = 16,
  style,
}: HoldToConfirmProps) {
  HC.configure({ W: width, H: height }); // the shader and particle maths read the shared layout
  const events = useRef<Ev[]>([]);
  const [t, setT] = useState(0);
  const raf = useRef<number | null>(null);
  const fired = useRef<number | null>(null);
  const opt = { text: labels, celebrate };
  const f = HC.buttonFrame(events.current, kind, t, opt);

  const loop = useCallback(() => {
    const tt = now();
    setT(tt);
    const bf = HC.buttonFrame(events.current, kind, tt, opt);
    const last = events.current.length ? events.current[events.current.length - 1].t : -1e9;
    if (bf.phase !== 'idle' || tt - last < 1200) raf.current = requestAnimationFrame(loop);
    else raf.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);
  const kick = () => {
    if (raf.current == null) raf.current = requestAnimationFrame(loop);
  };
  useEffect(() => () => {
    if (raf.current != null) cancelAnimationFrame(raf.current);
  }, []);

  useEffect(() => {
    if (f.completedAt == null || fired.current === f.completedAt) return;
    const at = f.completedAt;
    fired.current = at;
    onStage?.('complete');
    onComplete?.();
    if (autoResetMs != null)
      setTimeout(() => {
        if (fired.current === at) {
          events.current.push({ t: now(), type: 'reset', id: kind });
          kick();
        }
      }, autoResetMs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.completedAt]);

  const push = (type: Ev['type']) => {
    events.current.push({ t: now(), type, id: kind });
    kick();
  };
  const onPressIn = () => {
    if (f.phase === 'done') {
      fired.current = -1;
      push('reset');
      return;
    }
    onStage?.('press');
    push('down');
  };
  const onPressOut = () => {
    if (f.phase === 'holding') onStage?.('release');
    push('up');
  };

  // the shader Canvas below is pointerEvents="none": on iOS (new arch) a hit-testable Skia view under the
  // finger swallows the touch, and the Pressable's onPressIn / onPressOut never fire
  const u = HC.uniforms(f, 1);
  const uniforms = { ...u, uRamp: (u.uRamp as number[][]).flat() };
  const sx = (x: number) => PAD + width / 2 + (x - width / 2) * f.scale;
  const sy = (y: number) => PAD + height / 2 + (y - height / 2) * f.scale;
  const label = { fontSize, fontFamily, fontWeight: fontFamily ? undefined : ('500' as const), includeFontPadding: false };
  return (
    <View style={[{ width, height }, style]}>
      <Pressable onPressIn={onPressIn} onPressOut={onPressOut} style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={labels.idle}>
        <View style={[{ width, height, borderRadius: height / 2, transform: [{ scale: f.scale }] }, styles.shadow, { shadowOpacity: 0.16 - 0.08 * f.done }]}>
          {EFFECT ? (
            <Canvas style={{ width, height }} pointerEvents="none">
              <Fill>
                <Shader source={EFFECT} uniforms={uniforms} />
              </Fill>
            </Canvas>
          ) : null}
          {f.labels.map((l, i) => (
            <View key={l.key + i} style={[StyleSheet.absoluteFill, styles.center, { opacity: l.a }]} pointerEvents="none">
              {l.check ? (
                <Svg width={HC.L.CHECK_W} height={HC.L.CHECK_W} viewBox="0 0 15 15" style={{ marginRight: HC.L.CHECK_GAP }}>
                  <Path d={HC.L.CHECK_PATH} fill="none" stroke={l.color} strokeWidth={HC.L.CHECK_STROKE} strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              ) : null}
              <Text style={[label, { color: l.color }]}>{l.text}</Text>
            </View>
          ))}
        </View>
      </Pressable>
      {f.sparks.length || f.burst.length ? (
        <Canvas style={{ position: 'absolute', left: -PAD, top: -PAD, width: width + 2 * PAD, height: height + 2 * PAD }} pointerEvents="none">
          <Group>
            {f.sparks.map((p, i) => (
              <Circle key={'s' + i} cx={sx(p.x)} cy={sy(p.y)} r={p.r} color={HC.SPARK_COL} opacity={p.a} />
            ))}
            {f.burst.map((p, i) => (
              <Circle key={'b' + i} cx={PAD + p.x} cy={PAD + p.y} r={p.r} color={p.col} opacity={p.a} />
            ))}
          </Group>
        </Canvas>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { shadowColor: '#28241e', shadowRadius: 11, shadowOffset: { width: 0, height: 8 }, elevation: 4 },
  center: { alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
});
