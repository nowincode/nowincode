# Scratch to reveal

Scratch a foil layer off with your finger to uncover the prize.

<img src="../../previews/components/scratch-to-reveal.gif" alt="Scratch to reveal" width="240" />

The brush cuts ragged ribbons with curled edges and falling flakes; once enough is scratched, the rest tears away on its own. Use it for rewards, promo codes or a playful reveal in onboarding.

Category: Gestures · Tags: gesture, canvas, particles, reveal

Live demo and docs: [nowincode.com/components/scratch-to-reveal](https://nowincode.com/components/scratch-to-reveal?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project (the `assets/` images are only needed for the example below), then add the libraries it uses:

```sh
npx expo install @shopify/react-native-skia react-native-gesture-handler react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, @shopify/react-native-skia 2.2, react-native-gesture-handler 2.28, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import ScratchToReveal from './scratch-to-reveal/ScratchToReveal';

<ScratchToReveal width={288} height={372} foil={useImage(require('./assets/foil.png'))} onReveal={() => {}}>
  <Prize />   // laid out in the window (16 pt inset)
</ScratchToReveal>
```

## Files

| File | What it is |
|---|---|
| `ScratchToReveal.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `scratch-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |
| `assets/` | Sample images from the demo (1 PNG), made for Now In Code. Optional. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
