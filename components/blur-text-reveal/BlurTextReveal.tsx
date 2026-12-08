/**
 * BlurTextReveal — a headline that comes in word by word: each word rises from 0.42em low, fades in
 * and comes into focus from a 0.3em blur, 90 ms after the previous one; the whole block keeps
 * drifting up 0.12em while it lands. Changing `text` blurs the old headline up and away (0.3 s)
 * and reveals the new one 0.2 s later. Optional per-word glow that flashes as each word lands.
 *
 * Timeline maths is shared with the web demo: ./blur-core.js (all functions are Reanimated worklets).
 * Drawn with Skia so the blur is a real blur on iOS, Android and web.
 *
 * Expo SDK 54 · @shopify/react-native-skia · react-native-reanimated.
 *
 *   const font = useFont(require('./assets/Newsreader_400Regular.ttf'), 36);
 *   const [i, setI] = useState(0);
 *   <BlurTextReveal font={font} text={HEADLINES[i]} width={337} lineHeight={42} color="#1b1a17" />
 *   <Button title="Next" onPress={() => setI((i + 1) % HEADLINES.length)} />
 *
 *   // glow on a dark surface:
 *   <BlurTextReveal font={font} text="Light that waits up." width={300} color="#f4f1ec" glow="#ffe3a8" />
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ViewStyle } from 'react-native';
import { Blur, Canvas, Group, SkFont, Text } from '@shopify/react-native-skia';
import { SharedValue, useDerivedValue, useFrameCallback, useSharedValue, type FrameInfo } from 'react-native-reanimated';

type WordState = { dy: number; a: number; b: number; g: number };
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Core = require('./blur-core.js') as {
  T: { rise: number; blur: number; drift: number };
  word: (q: number, i: number) => WordState;
  out: (q: number, i: number) => WordState;
  drift: (q: number) => number;
  total: (n: number) => number;
  outTotal: (n: number) => number;
};

export type BlurTextRevealProps = {
  /** the headline; changing it plays the exit + the next reveal */
  text: string;
  /** Skia font (useFont) — its size is the em used by all offsets */
  font: SkFont | null;
  /** wrap width */
  width: number;
  lineHeight?: number;
  color?: string;
  align?: 'left' | 'center';
  /** halo colour; omit for no glow */
  glow?: string;
  /** play the reveal on mount (false = start fully shown) */
  revealOnMount?: boolean;
  /** seconds between the old headline starting to leave and the new one starting to arrive */
  gap?: number;
  style?: ViewStyle;
};

type Placed = { w: string; x: number; line: number };

function layout(font: SkFont, text: string, width: number, align: 'left' | 'center'): { words: Placed[]; lines: number } {
  // advance widths, not ink bounds: getTextWidth drops side bearings, which closes up the gaps at small sizes
  const adv = (t: string) => font.getGlyphWidths(font.getGlyphIDs(t)).reduce((n, v) => n + v, 0);
  const space = adv(' ');
  const out: Placed[] = [];
  const rows: { words: { w: string; x: number }[]; w: number }[] = [{ words: [], w: 0 }];
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const ww = adv(w);
    let row = rows[rows.length - 1];
    const x = row.words.length ? row.w + space : 0;
    if (row.words.length && x + ww > width) {
      row = { words: [], w: 0 };
      rows.push(row);
      row.words.push({ w, x: 0 });
      row.w = ww;
    } else {
      row.words.push({ w, x });
      row.w = x + ww;
    }
  }
  rows.forEach((r, line) => {
    const off = align === 'center' ? (width - r.w) / 2 : 0;
    r.words.forEach((p) => out.push({ w: p.w, x: p.x + off, line }));
  });
  return { words: out, lines: rows.length };
}

export default function BlurTextReveal({
  text,
  font,
  width,
  lineHeight,
  color = '#1b1a17',
  align = 'left',
  glow,
  revealOnMount = true,
  gap = 0.2,
  style,
}: BlurTextRevealProps) {
  const now = useSharedValue(0);
  // stable callback: an inline one is re-registered on every re-render, which restarts timeSinceFirstFrame at 0
  const tick = useCallback(
    (f: FrameInfo) => {
      'worklet';
      now.value = f.timeSinceFirstFrame / 1000;
    },
    [now],
  );
  useFrameCallback(tick);
  const tIn = useSharedValue(revealOnMount ? 0 : -100);
  const tOut = useSharedValue(-100);
  const [cur, setCur] = useState(text);
  const [prev, setPrev] = useState<string | null>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (text === cur) return;
    setPrev(cur);
    setCur(text);
    tOut.value = now.value;
    tIn.value = now.value + gap;
    // drop the old headline once it has fully left
    const n = cur.split(/\s+/).filter(Boolean).length;
    const id = setTimeout(() => setPrev(null), (Core.outTotal(n) + 0.05) * 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const fs = font ? font.getSize() : 16;
  const LH = lineHeight ?? fs * 1.18;
  const pad = Math.ceil(fs * (Core.T.blur + Core.T.rise)); // room for blur bleed and the rise
  const curL = useMemo(() => (font ? layout(font, cur, width, align) : null), [font, cur, width, align]);
  const prevL = useMemo(() => (font && prev ? layout(font, prev, width, align) : null), [font, prev, width, align]);
  if (!font || !curL) return null;
  const m = font.getMetrics();
  const baseTop = (LH - (m.descent - m.ascent)) / 2 - m.ascent; // baseline centred in the line box, as CSS does
  const lines = Math.max(curL.lines, prevL ? prevL.lines : 0);
  const h = lines * LH;

  return (
    <Canvas style={[{ width: width + pad * 2, height: h + pad * 2, marginHorizontal: -pad, marginVertical: -pad }, style]}>
      <Group transform={[{ translateX: pad }, { translateY: pad }]}>
        {prevL ? (
          <Headline key={'p' + prev} L={prevL} font={font} fs={fs} LH={LH} baseTop={baseTop} color={color} glow={glow} now={now} t0={tOut} leaving />
        ) : null}
        <Headline key={'c' + cur} L={curL} font={font} fs={fs} LH={LH} baseTop={baseTop} color={color} glow={glow} now={now} t0={tIn} />
      </Group>
    </Canvas>
  );
}

function Headline({
  L,
  font,
  fs,
  LH,
  baseTop,
  color,
  glow,
  now,
  t0,
  leaving,
}: {
  L: { words: Placed[] };
  font: SkFont;
  fs: number;
  LH: number;
  baseTop: number;
  color: string;
  glow?: string;
  now: SharedValue<number>;
  t0: SharedValue<number>;
  leaving?: boolean;
}) {
  const drift = useDerivedValue(() => [{ translateY: leaving ? 0 : Core.drift(now.value - t0.value) * fs }]);
  return (
    <Group transform={drift}>
      {L.words.map((p, i) => (
        <Word key={i} i={i} p={p} font={font} fs={fs} y={p.line * LH + baseTop} color={color} glow={glow} now={now} t0={t0} leaving={leaving} />
      ))}
    </Group>
  );
}

function Word({
  i,
  p,
  font,
  fs,
  y,
  color,
  glow,
  now,
  t0,
  leaving,
}: {
  i: number;
  p: Placed;
  font: SkFont;
  fs: number;
  y: number;
  color: string;
  glow?: string;
  now: SharedValue<number>;
  t0: SharedValue<number>;
  leaving?: boolean;
}) {
  const s = useDerivedValue(() => (leaving ? Core.out(now.value - t0.value, i) : Core.word(now.value - t0.value, i)));
  const tr = useDerivedValue(() => [{ translateY: s.value.dy * fs }]);
  const op = useDerivedValue(() => s.value.a);
  const blur = useDerivedValue(() => s.value.b * fs);
  const gOp = useDerivedValue(() => s.value.a * s.value.g * 0.55);
  const gBlur = useDerivedValue(() => fs * 0.28 + s.value.b * fs);
  return (
    <Group transform={tr}>
      {glow ? (
        <Group opacity={gOp}>
          <Text x={p.x} y={y} text={p.w} font={font} color={glow}>
            <Blur blur={gBlur} />
          </Text>
        </Group>
      ) : null}
      <Group opacity={op}>
        <Text x={p.x} y={y} text={p.w} font={font} color={color}>
          <Blur blur={blur} />
        </Text>
      </Group>
    </Group>
  );
}
