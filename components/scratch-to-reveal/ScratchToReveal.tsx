/**
 * ScratchToReveal — scratch a foil layer off with your finger; past 43 % the rest tears away on its own.
 *
 * A 15 pt brush cuts jagged, claw-edged ribbons through the foil (each hole gets a bright curled rim and a
 * dark edge, and casts a soft shadow on the prize). Flakes break off along the stroke and fall; a few
 * settle on the prize. At 43 % coverage a ragged front sweeps up from the bottom (0.8 s, ease-out), the
 * card does a small bounce (×1.03, 4° tip) and the settled flakes fade. The card leans a few degrees
 * towards the finger while scratching.
 *
 * Expo SDK 54 · @shopify/react-native-skia · react-native-gesture-handler · react-native-reanimated.
 * Simulation and geometry live in ./scratch-core.js (shared with demo.html); this file is the Skia adapter.
 * The prize is ordinary RN children. Pass `foil` (an SkImage, e.g. your printed "Scratch here" art) or
 * get a plain brushed-brass foil. Change `resetKey` to cover the card again (foil fades back in 0.45 s).
 * Wrap the app root in <GestureHandlerRootView>.
 *
 *   <ScratchToReveal width={288} height={372} foil={useImage(require('./assets/foil.png'))} onReveal={() => {}}>
 *     <Prize />   // laid out in the window (16 pt inset)
 *   </ScratchToReveal>
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import {
  BlendMode,
  BlurStyle,
  Canvas,
  ClipOp,
  PaintStyle,
  Picture,
  Skia,
  SkCanvas,
  SkImage,
  SkPicture,
  StrokeJoin,
  TileMode,
} from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

type Pt = [number, number];
type Quad = { q: Pt[]; c: [number, number, number]; a: number };
type Frame = {
  pose: { rx: number; ry: number; s: number };
  polys: Pt[][];
  clear: number;
  front: Pt[] | null;
  win: Pt[];
  flakes: Quad[];
  stuck: Quad[];
  holeShadow: number;
};
type Win = { x: number; y: number; w: number; h: number; r: number };
type Sim = { clearT: number | null };
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Core = require('./scratch-core.js') as {
  makeSim: (card: { w: number; h: number; win: Win }, seed?: number) => Sim;
  pointer: (sim: Sim, type: 'down' | 'move' | 'up', x: number, y: number) => void;
  advance: (sim: Sim, dt: number) => void;
  frame: (sim: Sim, pal: number[][]) => Frame;
};

const BRASS: number[][] = [
  [0.45, 0.32, 0.12],
  [0.78, 0.62, 0.34],
  [0.98, 0.92, 0.72],
];
const FALL = 260; // extra room under the card for falling flakes

export type ScratchToRevealProps = {
  width?: number;
  height?: number;
  radius?: number;
  /** inset of the scratchable window from the card edge */
  inset?: number;
  /** foil art; drawn to fill the card */
  foil?: SkImage | null;
  /** flake colours, dark → mid → light (rgb 0..1) */
  palette?: number[][];
  /** change to cover the card again */
  resetKey?: number | string;
  onReveal?: () => void;
  children?: React.ReactNode;
  style?: ViewStyle;
};

// closed polygon (built from an SVG string: works with both the mutable and the builder-style SkPath APIs)
function poly(pts: Pt[]) {
  let d = 'M' + pts[0][0].toFixed(2) + ' ' + pts[0][1].toFixed(2);
  for (let i = 1; i < pts.length; i++) d += 'L' + pts[i][0].toFixed(2) + ' ' + pts[i][1].toFixed(2);
  return Skia.Path.MakeFromSVGString(d + 'Z') ?? Skia.Path.Make();
}
function quads(c: SkCanvas, list: Quad[]) {
  const paint = Skia.Paint();
  for (const f of list) {
    if (f.a <= 0.01) continue;
    paint.setColor(Skia.Color(`rgba(${Math.round(f.c[0] * 255)},${Math.round(f.c[1] * 255)},${Math.round(f.c[2] * 255)},${f.a})`));
    c.drawPath(poly(f.q), paint);
  }
}
// bright curled rim + dark edge around each hole, then cut the holes out of the current layer
function rims(c: SkCanvas, polys: Pt[][]) {
  const hi = Skia.Paint();
  hi.setStyle(PaintStyle.Stroke);
  hi.setStrokeWidth(6);
  hi.setStrokeJoin(StrokeJoin.Round);
  hi.setColor(Skia.Color('rgba(255,242,206,0.8)'));
  hi.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 1.4, true));
  const dk = Skia.Paint();
  dk.setStyle(PaintStyle.Stroke);
  dk.setStrokeWidth(2.2);
  dk.setStrokeJoin(StrokeJoin.Round);
  dk.setColor(Skia.Color('rgba(92,58,14,0.85)'));
  const cut = Skia.Paint();
  cut.setBlendMode(BlendMode.DstOut);
  const paths = polys.map(poly);
  paths.forEach((p) => c.drawPath(p, hi));
  paths.forEach((p) => c.drawPath(p, dk));
  paths.forEach((p) => c.drawPath(p, cut));
}
function brushedBrass(w: number, h: number, r: number): SkImage | null {
  const surf = Skia.Surface.Make(Math.round(w * 2), Math.round(h * 2));
  if (!surf) return null;
  const c = surf.getCanvas();
  c.scale(2, 2);
  c.clipRRect(Skia.RRectXY(Skia.XYWHRect(0, 0, w, h), r, r), ClipOp.Intersect, true);
  const g = Skia.Paint();
  g.setShader(
    Skia.Shader.MakeLinearGradient(
      { x: 0, y: 0 },
      { x: w, y: h },
      ['#d6bd86', '#efe0b9', '#c6a56a', '#e6d3a4', '#b8975e'].map((s) => Skia.Color(s)),
      [0, 0.26, 0.5, 0.74, 1],
      TileMode.Clamp,
    ),
  );
  c.drawRect(Skia.XYWHRect(0, 0, w, h), g);
  const line = Skia.Paint();
  let seed = 42;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < h; y += 0.5) {
    line.setColor(Skia.Color(rnd() < 0.5 ? `rgba(255,248,225,${rnd() * 0.16})` : `rgba(90,62,20,${rnd() * 0.08})`));
    c.drawRect(Skia.XYWHRect(0, y, w, 0.5), line);
  }
  const rule = Skia.Paint();
  rule.setStyle(PaintStyle.Stroke);
  rule.setStrokeWidth(0.75);
  rule.setColor(Skia.Color('rgba(98,70,28,0.4)'));
  c.drawRRect(Skia.RRectXY(Skia.XYWHRect(9.5, 9.5, w - 19, h - 19), 14, 14), rule);
  surf.flush();
  return surf.makeImageSnapshot();
}

export default function ScratchToReveal({
  width = 288,
  height = 372,
  radius = 20,
  inset = 16,
  foil,
  palette = BRASS,
  resetKey,
  onReveal,
  children,
  style,
}: ScratchToRevealProps) {
  const card = useMemo(() => ({ w: width, h: height, win: { x: inset, y: inset, w: width - inset * 2, h: height - inset * 2, r: 12 } }), [width, height, inset]);
  const sim = useRef<Sim>(Core.makeSim(card));
  const revealed = useRef(false);
  const foilIn = useRef(1);
  const defaultFoil = useMemo(() => brushedBrass(width, height, radius), [width, height, radius]);
  // a recorder must begin before it can finish (finishing an unstarted recorder crashes natively on iOS)
  const empty = useMemo(() => {
    const r = Skia.PictureRecorder();
    r.beginRecording(Skia.XYWHRect(0, 0, 1, 1));
    return r.finishRecordingAsPicture();
  }, []);
  const top = useSharedValue<SkPicture>(empty); // foil, holes, settled flakes (tilts with the card)
  const fall = useSharedValue<SkPicture>(empty); // falling flakes (screen)
  const rx = useSharedValue(0);
  const ry = useSharedValue(0);
  const sc = useSharedValue(1);

  useEffect(() => {
    sim.current = Core.makeSim(card);
    revealed.current = false;
    foilIn.current = resetKey === undefined ? 1 : 0;
  }, [card, resetKey]);

  useEffect(() => {
    let raf = 0;
    let last = 0;
    const img = foil ?? defaultFoil;
    const loop = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      const s = sim.current;
      Core.advance(s, dt);
      foilIn.current = Math.min(1, foilIn.current + dt / 0.45);
      if (s.clearT != null && !revealed.current) {
        revealed.current = true;
        onReveal?.();
      }
      const F = Core.frame(s, palette);
      rx.value = F.pose.rx;
      ry.value = F.pose.ry;
      sc.value = F.pose.s;

      const rec = Skia.PictureRecorder();
      const c = rec.beginRecording(Skia.XYWHRect(0, 0, width, height));
      // hole shadows on the prize (inside the window, above the tearing front)
      if (F.polys.length && F.holeShadow > 0.01) {
        c.save();
        c.clipPath(poly(F.win), ClipOp.Intersect, true);
        if (F.front) c.clipPath(poly([...F.front.slice(1, -1), [width + 10, -20], [-10, -20]]), ClipOp.Intersect, true);
        const sh = Skia.Paint();
        sh.setStyle(PaintStyle.Stroke);
        sh.setStrokeWidth(5);
        sh.setColor(Skia.Color(`rgba(30,34,24,${0.2 * F.holeShadow})`));
        sh.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 2, true));
        F.polys.forEach((p) => c.drawPath(poly(p), sh));
        c.restore();
      }
      const layer = Skia.Paint();
      layer.setAlphaf(foilIn.current);
      c.saveLayer(layer);
      if (img) c.drawImageRect(img, Skia.XYWHRect(0, 0, img.width(), img.height()), Skia.XYWHRect(0, 0, width, height), Skia.Paint());
      if (F.polys.length) {
        c.save();
        c.clipPath(poly(F.win), ClipOp.Intersect, true);
        rims(c, F.polys);
        c.restore();
      }
      if (F.front) {
        c.save();
        c.clipPath(poly(F.front), ClipOp.Intersect, true);
        rims(c, [F.win]);
        c.restore();
      }
      quads(c, F.stuck);
      c.restore();
      top.value = rec.finishRecordingAsPicture();

      const rec2 = Skia.PictureRecorder();
      const c2 = rec2.beginRecording(Skia.XYWHRect(0, 0, width + 80, height + FALL));
      c2.translate(40, 40);
      quads(c2, F.flakes);
      fall.value = rec2.finishRecordingAsPicture();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [defaultFoil, fall, foil, height, onReveal, palette, rx, ry, sc, top, width]);

  const pan = Gesture.Pan()
    .runOnJS(true)
    .minDistance(0)
    .onBegin((e) => Core.pointer(sim.current, 'down', e.x, e.y))
    .onUpdate((e) => Core.pointer(sim.current, 'move', e.x, e.y))
    .onFinalize((e) => Core.pointer(sim.current, 'up', e.x, e.y));

  const tilt = useAnimatedStyle(() => ({
    transform: [{ perspective: 900 }, { rotateX: `${rx.value}rad` }, { rotateY: `${ry.value}rad` }, { scale: sc.value }],
  }));

  // collapsable={false}: this host must stay a real (flat) view. If it is flattened away, the tilting card is
  // composited straight into an ancestor with a background on iOS (new arch), and the half that tips away
  // from the viewer disappears behind that background while scratching.
  return (
    <View collapsable={false} style={[{ width, height }, style]}>
      <GestureDetector gesture={pan}>
        <Animated.View style={[{ width, height, borderRadius: radius }, styles.card, tilt]}>
          <View style={[styles.win, { left: inset, top: inset, width: width - inset * 2, height: height - inset * 2 }]}>{children}</View>
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            <Picture picture={top} />
          </Canvas>
        </Animated.View>
      </GestureDetector>
      <Canvas style={[styles.fall, { width: width + 80, height: height + FALL }]} pointerEvents="none">
        <Picture picture={fall} />
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    shadowColor: '#28241e',
    shadowOpacity: 0.16,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 16 },
    elevation: 5,
  },
  win: { position: 'absolute', borderRadius: 12, overflow: 'hidden' },
  fall: { position: 'absolute', left: -40, top: -40 },
});
