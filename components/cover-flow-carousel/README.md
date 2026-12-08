# Cover flow carousel

An endless carousel where each card turns in its own 3D space.

<img src="../../previews/components/cover-flow-carousel.gif" alt="Cover flow carousel" width="240" />

Side cards rotate to show their outer edge, shrink and fade, and the strip settles on a spring after a drag or flick. Use it for covers, featured products or a picker where the neighbours should stay visible.

Category: Cards & carousels · Tags: 3d, gesture, spring, carousel

Live demo and docs: [nowincode.com/components/cover-flow-carousel](https://nowincode.com/components/cover-flow-carousel?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project (the `assets/` images are only needed for the example below), then add the libraries it uses:

```sh
npx expo install react-native-gesture-handler react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, react-native-gesture-handler 2.28, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import CoverFlowCarousel from './cover-flow-carousel/CoverFlowCarousel';

const products = [{ image: require('./assets/card-01-vase.png') }, { image: require('./assets/card-02-citrus.png') }, ...];
<CoverFlowCarousel
  data={products}
  itemWidth={248} itemHeight={330}
  renderItem={(p) => <Image source={p.image} style={{ width: '100%', height: '100%' }} />}
  onIndexChange={(i) => setActive(i)}
/>
```

## Files

| File | What it is |
|---|---|
| `CoverFlowCarousel.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `flow-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |
| `assets/` | Sample images from the demo (6 PNGs), made for Now In Code. Optional. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
