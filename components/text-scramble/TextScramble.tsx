/**
 * TextScramble — a line of text that changes into a new string by scrambling slot by slot, left to
 * right: slot i starts re-rolling random glyphs (30/s) at i · 17.5 ms and locks at 280 ms + i · 35 ms.
 * Random glyphs come from the same class as the target character (capitals, lower case, digits) and
 * are picked to match the slot's width, and each slot eases from the old advance to the new one, so a
 * proportional font keeps its shape. Scrambling glyphs use `scrambleColor`. When the last slot locks,
 * a 0.16 s four-band slice glitch (up to 0.12 em sideways) settles the line.
 *
 * Timeline maths is shared with the web demo: ./scramble-core.js (all functions are worklets).
 * Drawn with a Skia Picture recorded on the UI thread each frame.
 *
 * Expo SDK 54 · @shopify/react-native-skia · react-native-reanimated.
 *
 *   const font = useFont(require('./assets/Newsreader_400Regular.ttf'), 40);
 *   <TextScramble font={font} text={['Being packed', 'On its way', 'Delivered'][step]} width={289} height={56} />
 *   // a second line that follows 140 ms later:
 *   <TextScramble font={small} text={eta} width={289} height={28} delay={0.14} seed={7} />
 */
import React, { useCallback, useEffect, useRef } from 'react';
import { ViewStyle } from 'react-native';
import { Canvas, Picture, SkFont, Skia, createPicture } from '@shopify/react-native-skia';
import { useDerivedValue, useFrameCallback, useSharedValue, type FrameInfo } from 'react-native-reanimated';

type Glyph = { ch: string; x: number; w: number; s: number; o: number };
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Core = require('./scramble-core.js') as {
  T: { bands: number };
  frame: (from: string, to: string, q: number, seed: number, adv: (ch: string) => number) => { glyphs: Glyph[]; width: number; glitch: number };
  band: (k: number, g: number, q: number, seed: number) => number;
};

export type TextScrambleProps = {
  /** the text to show; changing it scrambles from the previous value */
  text: string;
  /** Skia font (useFont); its size is the em for the glitch offset */
  font: SkFont | null;
  width: number;
  /** line box height; the text is centred on its cap height */
  height: number;
  color?: string;
  /** colour of glyphs while they scramble */
  scrambleColor?: string;
  align?: 'left' | 'center';
  /** seconds to wait after `text` changes before scrambling (for staggering several lines) */
  delay?: number;
  /** varies the random glyph sequence between lines */
  seed?: number;
  /** scramble in from empty on mount */
  scrambleOnMount?: boolean;
  style?: ViewStyle;
};

export default function TextScramble({
  text,
  font,
  width,
  height,
  color = '#1b1a17',
  scrambleColor = 'rgba(27,26,23,0.42)',
  align = 'left',
  delay = 0,
  seed = 3,
  scrambleOnMount = false,
  style,
}: TextScrambleProps) {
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
  const from = useSharedValue(scrambleOnMount ? '' : text);
  const to = useSharedValue(text);
  const t0 = useSharedValue(scrambleOnMount ? delay : -100);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    from.value = to.value;
    to.value = text;
    t0.value = now.value + delay;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const picture = useDerivedValue(() => {
    return createPicture((canvas) => {
      if (!font) return;
      const fs = font.getSize();
      const adv = (ch: string) => font.getTextWidth(ch);
      const q = now.value - t0.value;
      const f = Core.frame(from.value, to.value, q, seed, adv);
      const capH = -font.measureText('H').y || fs * 0.68;
      const base = height / 2 + capH / 2;
      const x0 = align === 'center' ? (width - f.width) / 2 : 0;
      const ink = Skia.Paint();
      ink.setColor(Skia.Color(color));
      const scr = Skia.Paint();
      scr.setColor(Skia.Color(scrambleColor));
      const drawAll = () => {
        for (let i = 0; i < f.glyphs.length; i++) {
          const G = f.glyphs[i];
          if (!G.ch || G.ch === ' ' || G.o <= 0) continue;
          const p = G.s === 1 ? scr.copy() : ink.copy();
          if (G.o < 1) p.setAlphaf(p.getAlphaf() * G.o);
          const gw = font.getTextWidth(G.ch);
          canvas.drawText(G.ch, x0 + G.x + (G.w - gw) / 2, base, p, font);
        }
      };
      if (f.glitch <= 0) {
        drawAll();
        return;
      }
      const N = Core.T.bands;
      const bh = height / N;
      for (let k = 0; k < N; k++) {
        canvas.save();
        canvas.clipRect(Skia.XYWHRect(-fs, k * bh, width + 2 * fs, bh), 1, true);
        canvas.translate(Core.band(k, f.glitch, q, seed) * fs, 0);
        drawAll();
        canvas.restore();
      }
    }, Skia.XYWHRect(0, 0, width, height));
  });

  if (!font) return null;
  return (
    <Canvas style={[{ width, height }, style]}>
      <Picture picture={picture} />
    </Canvas>
  );
}
