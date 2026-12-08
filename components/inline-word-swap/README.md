# Inline word swap

One word in a sentence swaps in place, thumbnail and all.

<img src="../../previews/components/inline-word-swap.gif" alt="Inline word swap" width="240" />

A slot inside a sentence changes its word and small image while the words around it spring aside or close up. Use it for rotating taglines, category pickers or a headline that tracks the item on screen.

Category: Text · Tags: spring, headline

Live demo and docs: [nowincode.com/components/inline-word-swap](https://nowincode.com/components/inline-word-swap?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project (the `assets/` images are sample art from the demo and are optional), then add the libraries it uses:

```sh
npx expo install react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import InlineWordSwap from './inline-word-swap/InlineWordSwap';

<InlineWordSwap
  prefix="the" suffix="you love."
  items={[{ label: 'lamp', thumb: require('./lamp.png') }, { label: 'armchair', thumb: require('./chair.png') }]}
  index={i}
  fontFamily="Newsreader_400Regular" italicFontFamily="Newsreader_400Regular_Italic"
  fontSize={32} capHeight={0.676}
/>
```

Fonts are not included. The example uses [Newsreader](https://fonts.google.com/specimen/Newsreader) (SIL Open Font License); load it with `@expo-google-fonts` or swap in your own font.

## Files

| File | What it is |
|---|---|
| `InlineWordSwap.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `swap-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |
| `assets/` | Sample images from the demo (6 PNGs), made for Now In Code. Optional. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
