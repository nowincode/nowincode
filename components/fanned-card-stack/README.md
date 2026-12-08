# Fanned card stack

A fanned picker that springs the next card to the front.

<img src="../../previews/components/fanned-card-stack.gif" alt="Fanned card stack" width="240" />

The chosen card sits in front with its neighbours tucked behind at an angle; tap or drag and every card springs to its new place. Use it for gift card amounts, plans or any short list of options worth showing off.

Category: Cards & carousels · Tags: gesture, spring, picker

Live demo and docs: [nowincode.com/components/fanned-card-stack](https://nowincode.com/components/fanned-card-stack?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project (the `assets/` images are only needed for the example below), then add the libraries it uses:

```sh
npx expo install react-native-gesture-handler react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, react-native-gesture-handler 2.28, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import FannedCardStack from './fanned-card-stack/FannedCardStack';

const giftCards = [{ amount: 25, art: require('./assets/gift-25.png') }, { amount: 50, art: require('./assets/gift-50.png') }, ...];
<FannedCardStack
  data={giftCards}
  width={232} height={146}
  renderCard={(c) => <Image source={c.art} style={{ width: '100%', height: '100%' }} />}
  onChange={(i) => setAmount(giftCards[i].amount)}
/>
```

## Files

| File | What it is |
|---|---|
| `FannedCardStack.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `fan-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |
| `assets/` | Sample images from the demo (4 PNGs), made for Now In Code. Optional. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
