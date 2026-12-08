# Tick gauge fill

A half ring of ticks that lights up to a value as the number counts.

<img src="../../previews/components/tick-gauge-fill.gif" alt="Tick gauge fill" width="240" />

Round-capped ticks light one by one up to the value while the figure in the middle counts in step. Use it for scores, progress toward a goal, credit or reward points.

Category: Charts & progress · Tags: gauge, counter, progress

Live demo and docs: [nowincode.com/components/tick-gauge-fill](https://nowincode.com/components/tick-gauge-fill?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project, then add the libraries it uses:

```sh
npx expo install @shopify/react-native-skia react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, @shopify/react-native-skia 2.2, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import TickGaugeFill from './tick-gauge-fill/TickGaugeFill';

<TickGaugeFill
  value={820} max={1000}
  label="Points" caption="of 1,000 this season"
  size={293}
  numberFontFamily="Newsreader_400Regular" fontFamily="InterTight_500Medium"
/>
```

Fonts are not included. The example uses [Newsreader](https://fonts.google.com/specimen/Newsreader) and [Inter Tight](https://fonts.google.com/specimen/Inter+Tight) (SIL Open Font License); load them with `@expo-google-fonts` or swap in your own font.

## Files

| File | What it is |
|---|---|
| `TickGaugeFill.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `gauge-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
