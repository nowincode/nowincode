# Hold to confirm

Press and hold: light fills the button, then it confirms.

<img src="../../previews/components/hold-to-confirm.gif" alt="Hold to confirm" width="240" />

A warm light floods the pill over two seconds, drains back if you let go early, and ends in a check with a burst of particles. A danger variant skips the burst. Use it for payments, deletes and other steps where one tap is too easy.

Category: Buttons & controls · Tags: shader, long-press, particles

Live demo and docs: [nowincode.com/components/hold-to-confirm](https://nowincode.com/components/hold-to-confirm?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project, then add the libraries it uses:

```sh
npx expo install @shopify/react-native-skia react-native-svg
```

Written for **Expo SDK 54** (React Native 0.81, @shopify/react-native-skia 2.2, react-native-svg 15.12). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import HoldToConfirm from './hold-to-confirm/HoldToConfirm';

<HoldToConfirm
  width={337}
  labels={{ idle: 'Hold to place order', keep: 'Keep holding', done: 'Order placed' }}
  onComplete={placeOrder}
  onStage={(s) => Haptics.impactAsync(s === 'complete' ? 'heavy' : 'light')}   // optional
  fontFamily="InterTight_500Medium"
/>
<HoldToConfirm kind="danger" width={337} labels={{ idle: 'Hold to cancel order', keep: 'Keep holding', done: 'Cancelled' }} />
```

Fonts are not included. The example uses [Inter Tight](https://fonts.google.com/specimen/Inter+Tight) (SIL Open Font License); load it with `@expo-google-fonts` or swap in your own font.

## Files

| File | What it is |
|---|---|
| `HoldToConfirm.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `hold-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
