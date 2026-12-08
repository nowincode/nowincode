# Button to loader to success

A button that turns into a progress ring, then a check.

<img src="../../previews/components/button-to-loader-to-success.gif" alt="Button to loader to success" width="240" />

On press the pill narrows into a circle with a progress ring, swaps to a check when your promise resolves, then springs back out with a confirmation label. Use it for add to bag, save, upload or submit.

Category: Buttons & controls · Tags: spring, progress, async

Live demo and docs: [nowincode.com/components/button-to-loader-to-success](https://nowincode.com/components/button-to-loader-to-success?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project, then add the libraries it uses:

```sh
npx expo install react-native-reanimated react-native-svg react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, react-native-reanimated 4.1, react-native-svg 15.12, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import ButtonLoaderSuccess from './button-to-loader-to-success/ButtonLoaderSuccess';

<ButtonLoaderSuccess
  label="Add to bag" doneLabel="Added to bag" width={337}
  onPress={() => api.addToBag(id)}            // a promise: the ring finishes when it resolves
  // progress={uploadProgress}                // optional 0–1; omitted = an easing placeholder
  fontFamily="InterTight_500Medium"
/>
```

Fonts are not included. The example uses [Inter Tight](https://fonts.google.com/specimen/Inter+Tight) (SIL Open Font License); load it with `@expo-google-fonts` or swap in your own font.

## Files

| File | What it is |
|---|---|
| `ButtonLoaderSuccess.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `loader-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
