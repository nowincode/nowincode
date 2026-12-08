# Mesh gradient background

A slowly flowing four-colour gradient with paper grain.

<img src="../../previews/components/mesh-gradient-background.gif" alt="Mesh gradient background" width="240" />

A warped colour field drifts and loops seamlessly, and changing the colours blends the palette instead of cutting. Use it behind a product card, a paywall header or a now playing screen.

Category: Effects · Tags: shader, gradient, background

Live demo and docs: [nowincode.com/components/mesh-gradient-background](https://nowincode.com/components/mesh-gradient-background?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project, then add the libraries it uses:

```sh
npx expo install @shopify/react-native-skia react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, @shopify/react-native-skia 2.2, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import MeshGradientBackground from './mesh-gradient-background/MeshGradientBackground';

<MeshGradientBackground width={264} height={352} radius={22}
  colors={['#253127', '#4c6844', '#a9a058', '#eadc9c']}>
  {...your product card content...}
</MeshGradientBackground>
```

## Files

| File | What it is |
|---|---|
| `MeshGradientBackground.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `mesh-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
