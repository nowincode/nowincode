/**
 * MorphingCodeInput — one pill that does the whole one-time-code flow.
 *
 *   "Enter code" → tap: squeezes, springs open into 6 slots; a focus ring springs slot to slot →
 *   the 6th digit auto-submits: the field squeezes into "Confirm·ing" with a spinner →
 *   wrong: springs back open, shakes, tints, digits drop out right-to-left, ring returns to slot 1;
 *   right: "Confirm·ing" → "Confirm·ed" (only the suffix swaps), spinner → check, pill fills.
 *
 * Timeline, springs and layout maths are shared with the web demo: ./morph-core.js (frame(events, t)
 * folds an event list into a render frame). It runs on the JS thread with requestAnimationFrame,
 * which is light here (a handful of views). RN has no view blur, so the web demo's smears are
 * rendered as opacity only.
 *
 * Expo SDK 54 · react-native-svg. Keyboard: a hidden TextInput (number pad) opens on tap;
 * you can also drive it from your own keypad through the ref: ref.current.key('4') / key('back').
 *
 *   const ref = useRef<MorphingCodeInputHandle>(null);
 *   <MorphingCodeInput
 *     ref={ref}
 *     onVerify={async (code) => (await api.check(code)).ok}
 *     onVerified={() => router.push('/receipt')}
 *     fontFamily="InterTight_600SemiBold" digitFontFamily="InterTight_500Medium"
 *   />
 *
 * Note: sizes and label widths live in the core's shared layout object, so all instances on screen
 * use the same labels and sizes.
 */
import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, TextInput, View, ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

type Ev = { t: number; type: string; d?: string; ok?: boolean };
type Look = { op: number; blur: number; scale?: number };
type Seg = { op: number; blur: number };
type Frame = {
  mode: string;
  status: string | null;
  code: string;
  submittedAt: number | null;
  W: number;
  x: number;
  layers: { enter: Look; otp: Look; status: Look };
  enter: { rowX: number; textX: number };
  cells: { x: number; w: number; op: number; rl: number; rr: number; bg: string }[];
  digits: { d: string; cx: number; y: number; op: number; color: string }[];
  ring: { x: number; rl: number; rr: number; op: number };
  caret: { op: number; cx: number };
  statusPill: {
    bg: string;
    fg: string;
    rowX: number;
    textX: number;
    spinner: { op: number; angle: number; arc: number };
    check: { op: number; scale: number };
    verif: Seg;
    ying: Seg;
    ied: Seg;
  };
};
type Layout = Record<string, number>;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const CI = require('./morph-core.js') as {
  L: Layout;
  C: Record<string, string>;
  configure: (o: Partial<Layout>) => Layout;
  frame: (events: Ev[], t: number) => Frame;
};

export type MorphingCodeInputHandle = { key: (k: string) => void; open: () => void; reset: () => void };
export type MorphingCodeInputProps = {
  /** true when the code is right (may be async). Default: always right. */
  onVerify?: (code: string) => boolean | Promise<boolean>;
  onVerified?: (code: string) => void;
  /** minimum time the pending state stays up (ms) */
  minVerifyMs?: number;
  /** return to the closed pill this long after success (ms); null = stay */
  autoResetMs?: number | null;
  closedLabel?: string;
  /** "Confirm" + "ing" / "ed": the shared prefix stays put while the suffix swaps */
  statusPrefix?: string;
  pendingSuffix?: string;
  doneSuffix?: string;
  fontFamily?: string;
  digitFontFamily?: string;
  labelSize?: number;
  digitSize?: number;
  /** use your own keypad (drive it through the ref) instead of the system keyboard */
  customKeypad?: boolean;
  style?: ViewStyle;
};

const ARC_R = 5.6;
const ARC_C = 2 * Math.PI * ARC_R;

const MorphingCodeInput = forwardRef<MorphingCodeInputHandle, MorphingCodeInputProps>(function MorphingCodeInput(
  {
    onVerify = () => true,
    onVerified,
    minVerifyMs = 1000,
    autoResetMs = 2000,
    closedLabel = 'Enter code',
    statusPrefix = 'Confirm',
    pendingSuffix = 'ing',
    doneSuffix = 'ed',
    fontFamily,
    digitFontFamily,
    labelSize = 15,
    digitSize = 22,
    customKeypad = false,
    style,
  },
  ref,
) {
  const L = CI.L;
  const C = CI.C;
  const events = useRef<Ev[]>([]);
  const t0 = useRef(Date.now());
  const now = () => Date.now() - t0.current;
  const push = useCallback((type: string, extra?: Partial<Ev>) => events.current.push({ t: now(), type, ...extra }), []);
  const [f, setF] = useState<Frame | null>(null);
  const input = useRef<React.ElementRef<typeof TextInput>>(null);

  // label widths from the real font → pill widths that hug each label
  const [w, setW] = useState<Record<string, number>>({});
  const measure = (k: string) => (e: LayoutChangeEvent) => {
    const v = e.nativeEvent.layout.width;
    setW((o) => (o[k] === v ? o : { ...o, [k]: v }));
  };
  const ready = ['closed', 'prefix', 'pending', 'done'].every((k) => w[k] > 0);
  useEffect(() => {
    if (!ready) return;
    const SIDE = 24;
    const l = CI.configure({ ENTER_TEXT_W: w.closed, PREFIX_ADV: w.prefix, VERIFYING_W: w.prefix + w.pending, VERIFIED_W: w.prefix + w.done });
    CI.configure({
      PREFIX_MID: Math.floor(statusPrefix.length / 2),
      SUFFIX_MID: statusPrefix.length + 1,
      W_ENTER: l.ICON_W + l.ENTER_GAP + l.ENTER_TEXT_W + 2 * SIDE,
      W_VERIFYING: l.ICON_BOX + l.STATUS_GAP + l.VERIFYING_W + 2 * SIDE,
      W_VERIFIED: l.ICON_BOX + l.STATUS_GAP + l.VERIFIED_W + 2 * SIDE,
    });
  }, [ready, w, statusPrefix]);

  // frame loop + verification / auto-reset
  const handled = useRef<{ submit: number | null; reset: number | null }>({ submit: null, reset: null });
  useEffect(() => {
    if (!ready) return;
    let raf = 0;
    const tick = () => {
      const t = now();
      const fr = CI.frame(events.current, t);
      if (fr.submittedAt !== null && handled.current.submit !== fr.submittedAt) {
        const at = fr.submittedAt;
        handled.current.submit = at;
        const code = fr.code;
        Promise.resolve(onVerify(code)).then((ok) => {
          events.current.push({ t: Math.max(now(), at + minVerifyMs), type: 'result', ok: !!ok });
          if (ok) onVerified?.(code);
        });
      }
      if (fr.status === 'verified' && autoResetMs != null && handled.current.reset !== fr.submittedAt) {
        handled.current.reset = fr.submittedAt;
        events.current.push({ t: t + autoResetMs, type: 'reset' });
      }
      setF(fr);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const open = useCallback(() => {
    const fr = CI.frame(events.current, now());
    if (fr.mode === 'enter') push('open');
    if (!customKeypad) input.current?.focus();
  }, [customKeypad, push]);
  const key = useCallback((k: string) => (k === 'back' ? push('back') : /^[0-9]$/.test(k) ? push('digit', { d: k }) : undefined), [push]);
  useImperativeHandle(ref, () => ({ key, open, reset: () => push('reset') }), [key, open, push]);

  const label = { fontFamily, fontSize: labelSize, fontWeight: fontFamily ? undefined : ('600' as const), includeFontPadding: false };
  const H = L.H;
  return (
    <View style={[{ height: H, alignItems: 'center', justifyContent: 'center' }, style]}>
      {/* measuring row */}
      <View style={styles.measure} pointerEvents="none">
        <Text style={label} onLayout={measure('closed')}>{closedLabel}</Text>
        <Text style={label} onLayout={measure('prefix')}>{statusPrefix}</Text>
        <Text style={label} onLayout={measure('pending')}>{pendingSuffix}</Text>
        <Text style={label} onLayout={measure('done')}>{doneSuffix}</Text>
      </View>
      {!customKeypad ? (
        <TextInput
          ref={input}
          style={styles.hidden}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          value=""
          onChangeText={(s) => s.replace(/\D/g, '').split('').forEach((d) => push('digit', { d }))}
          onKeyPress={(e) => e.nativeEvent.key === 'Backspace' && push('back')}
        />
      ) : null}
      {f ? (
        <Pressable onPress={open} style={[styles.shell, { width: f.W, height: H, borderRadius: H / 2, backgroundColor: C.shell, transform: [{ translateX: f.x }] }]}>
          <View style={[StyleSheet.absoluteFill, { borderRadius: H / 2, overflow: 'hidden' }]}>
            {/* closed pill */}
            <View style={[StyleSheet.absoluteFill, { opacity: f.layers.enter.op, transform: [{ scale: f.layers.enter.scale ?? 1 }] }]}>
              <View style={[styles.pill, { left: L.PAD, top: L.PAD, width: f.W - 2 * L.PAD, height: L.CELL_H, borderRadius: L.CELL_H / 2, backgroundColor: C.cell }]} />
              <View style={[styles.row, { left: f.enter.rowX, height: H }]}>
                <Svg width={L.ICON_W} height={L.ICON_H} viewBox="0 0 14 11" fill="none" style={{ position: 'absolute', left: 0, top: (H - L.ICON_H) / 2 }}>
                  <Rect x={0.7} y={0.7} width={12.6} height={9.6} rx={2} stroke={C.ink} strokeWidth={1.4} />
                  <Path d="M1.4 1.6 7 6l5.6-4.4" stroke={C.ink} strokeWidth={1.4} strokeLinejoin="round" />
                </Svg>
                <Text style={[label, styles.txt, { left: f.enter.textX, height: H, lineHeight: H, color: C.ink }]}>{closedLabel}</Text>
              </View>
            </View>
            {/* status pill */}
            <View style={[StyleSheet.absoluteFill, { opacity: f.layers.status.op }]}>
              <View style={[styles.pill, { left: L.PAD, top: L.PAD, width: f.W - 2 * L.PAD, height: L.CELL_H, borderRadius: L.CELL_H / 2, backgroundColor: f.statusPill.bg }]} />
              <View style={[styles.row, { left: f.statusPill.rowX, height: H }]}>
                <Svg width={L.ICON_BOX} height={L.ICON_BOX} viewBox="0 0 13 13" fill="none" style={{ position: 'absolute', left: 0, top: (H - L.ICON_BOX) / 2, opacity: f.statusPill.spinner.op }}>
                  <Circle cx={6.5} cy={6.5} r={ARC_R} stroke={C.spinTrack} strokeWidth={1.6} />
                  <Circle
                    cx={6.5}
                    cy={6.5}
                    r={ARC_R}
                    stroke={C.spinArc}
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    strokeDasharray={`${(f.statusPill.spinner.arc / 360) * ARC_C} ${ARC_C}`}
                    transform={`rotate(${f.statusPill.spinner.angle - 90} 6.5 6.5)`}
                  />
                </Svg>
                <Svg
                  width={L.ICON_BOX}
                  height={L.ICON_BOX}
                  viewBox="0 0 13 13"
                  fill="none"
                  style={{ position: 'absolute', left: 0, top: (H - L.ICON_BOX) / 2, opacity: f.statusPill.check.op, transform: [{ scale: f.statusPill.check.scale }] }}
                >
                  <Path d="M1.9 7 5 9.9 11.1 3.2" stroke={f.statusPill.fg} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
                <Text style={[label, styles.txt, { left: f.statusPill.textX, height: H, lineHeight: H, color: f.statusPill.fg, opacity: f.statusPill.verif.op }]}>{statusPrefix}</Text>
                <Text style={[label, styles.txt, { left: f.statusPill.textX + L.PREFIX_ADV, height: H, lineHeight: H, color: f.statusPill.fg, opacity: f.statusPill.ying.op }]}>
                  {pendingSuffix}
                </Text>
                <Text style={[label, styles.txt, { left: f.statusPill.textX + L.PREFIX_ADV, height: H, lineHeight: H, color: f.statusPill.fg, opacity: f.statusPill.ied.op }]}>
                  {doneSuffix}
                </Text>
              </View>
            </View>
            {/* slots */}
            <View style={[StyleSheet.absoluteFill, { opacity: f.layers.otp.op }]} pointerEvents="none">
              {f.cells.map((c, i) => (
                <View
                  key={i}
                  style={{
                    position: 'absolute',
                    left: c.x,
                    top: L.PAD,
                    width: c.w,
                    height: L.CELL_H,
                    opacity: c.op,
                    backgroundColor: c.bg,
                    borderTopLeftRadius: c.rl,
                    borderBottomLeftRadius: c.rl,
                    borderTopRightRadius: c.rr,
                    borderBottomRightRadius: c.rr,
                  }}
                />
              ))}
              {f.digits.map((d, i) => (
                <Text
                  key={i}
                  style={[
                    styles.digit,
                    { left: d.cx - 15, height: H, lineHeight: H, fontFamily: digitFontFamily, fontSize: digitSize, color: d.color, opacity: d.op, transform: [{ translateY: d.y }] },
                  ]}
                >
                  {d.d}
                </Text>
              ))}
              <View
                style={{
                  position: 'absolute',
                  left: f.ring.x,
                  top: L.PAD,
                  width: L.CELL_W,
                  height: L.CELL_H,
                  opacity: f.ring.op,
                  borderWidth: L.RING_W,
                  borderColor: C.ring,
                  borderTopLeftRadius: f.ring.rl,
                  borderBottomLeftRadius: f.ring.rl,
                  borderTopRightRadius: f.ring.rr,
                  borderBottomRightRadius: f.ring.rr,
                }}
              />
              <View style={{ position: 'absolute', left: f.caret.cx - L.CARET_W / 2, top: (H - L.CARET_H) / 2, width: L.CARET_W, height: L.CARET_H, borderRadius: 1, backgroundColor: C.ring, opacity: f.caret.op }} />
            </View>
          </View>
        </Pressable>
      ) : null}
    </View>
  );
});
export default MorphingCodeInput;

const styles = StyleSheet.create({
  measure: { position: 'absolute', left: -9999, flexDirection: 'row', opacity: 0 },
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  shell: { shadowColor: '#28241e', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 3, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(27,26,23,0.08)' },
  pill: { position: 'absolute' },
  row: { position: 'absolute', top: 0 },
  txt: { position: 'absolute', top: 0 },
  digit: { position: 'absolute', top: 0, width: 30, textAlign: 'center', fontVariant: ['tabular-nums'], includeFontPadding: false },
});
