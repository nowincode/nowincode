# Holographic tilt card

A card that tilts toward your finger with a holographic foil.

<img src="../../previews/components/holographic-tilt-card.gif" alt="Holographic tilt card" width="240" />

Press and move to tip the card up to 16 degrees while rainbow bands, a sheen and small glints follow the angle; release and it settles flat. Use it for membership cards, rewards, tickets or collectibles.

Category: Cards & carousels · Tags: shader, 3d, gesture, tilt

Live demo and docs: [nowincode.com/components/holographic-tilt-card](https://nowincode.com/components/holographic-tilt-card?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project (the `assets/` images are only needed for the example below), then add the libraries it uses:

```sh
npx expo install @shopify/react-native-skia react-native-gesture-handler react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, @shopify/react-native-skia 2.2, react-native-gesture-handler 2.28, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import HolographicTiltCard from './holographic-tilt-card/HolographicTiltCard';

const face = useImage(require('./assets/edition-card.png'));
<HolographicTiltCard image={face} width={260} height={364} />
```

## Files

| File | What it is |
|---|---|
| `HolographicTiltCard.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `holo-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |
| `assets/` | Sample images from the demo (1 PNG), made for Now In Code. Optional. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
