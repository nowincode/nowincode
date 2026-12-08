# Light sweep reveal

A band of light sweeps down a card and leaves the next image behind.

<img src="../../previews/components/light-sweep-reveal.gif" alt="Light sweep reveal" width="240" />

The card lifts, a soft light wakes at its top edge and bows into a band that wipes the new image in. Use it to step through a featured collection, a lookbook or a reveal after a purchase.

Category: Transitions · Tags: shader, image, reveal

Live demo and docs: [nowincode.com/components/light-sweep-reveal](https://nowincode.com/components/light-sweep-reveal?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project (the `assets/` images are only needed for the example below), then add the libraries it uses:

```sh
npx expo install @shopify/react-native-skia react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, @shopify/react-native-skia 2.2, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import LightSweepReveal from './light-sweep-reveal/LightSweepReveal';

const images = [useImage(require('./assets/scene-0-chair.png')), useImage(require('./assets/scene-1-lamp.png'))];
const [i, setI] = useState(0);
<LightSweepReveal images={images} index={i} width={264} height={352} />
<Button title="Next" onPress={() => setI((i + 1) % images.length)} />
```

## Files

| File | What it is |
|---|---|
| `LightSweepReveal.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `sweep-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |
| `assets/` | Sample images from the demo (3 PNGs), made for Now In Code. Optional. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
