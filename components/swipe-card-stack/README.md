# Swipe card stack

A peeking stack you swipe left or right, cards return to the back.

<img src="../../previews/components/swipe-card-stack.gif" alt="Swipe card stack" width="240" />

The front card follows the finger and tilts, the cards behind move forward with the drag, and a throw sends the card to the bottom of the stack. Use it for picks, flashcards or quick yes and no decisions.

Category: Cards & carousels · Tags: gesture, spring, swipe

Live demo and docs: [nowincode.com/components/swipe-card-stack](https://nowincode.com/components/swipe-card-stack?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project (the `assets/` images are sample art from the demo and are optional), then add the libraries it uses:

```sh
npx expo install react-native-gesture-handler react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, react-native-gesture-handler 2.28, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import SwipeCardStack from './swipe-card-stack/SwipeCardStack';

<SwipeCardStack
  data={items}
  renderCard={(item) => <MyCard item={item} />}
  onSwipe={(index, dir) => {}}
/>
```

## Files

| File | What it is |
|---|---|
| `SwipeCardStack.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `stack-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |
| `assets/` | Sample images from the demo (6 PNGs), made for Now In Code. Optional. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
