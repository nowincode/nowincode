# Morphing code input

One pill that handles the whole one-time code flow.

<img src="../../previews/components/morphing-code-input.gif" alt="Morphing code input" width="240" />

It opens into six slots with a focus ring, submits on the last digit, shakes and clears on a wrong code, and fills with a check on the right one. Use it for sign-in codes, two-factor and payment confirmation.

Category: Buttons & controls · Tags: otp, spring, form

Live demo and docs: [nowincode.com/components/morphing-code-input](https://nowincode.com/components/morphing-code-input?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project, then add the libraries it uses:

```sh
npx expo install react-native-svg
```

Written for **Expo SDK 54** (React Native 0.81, react-native-svg 15.12). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import MorphingCodeInput from './morphing-code-input/MorphingCodeInput';

  const ref = useRef<MorphingCodeInputHandle>(null);
  <MorphingCodeInput
    ref={ref}
    onVerify={async (code) => (await api.check(code)).ok}
    onVerified={() => router.push('/receipt')}
    fontFamily="InterTight_600SemiBold" digitFontFamily="InterTight_500Medium"
  />

Note: sizes and label widths live in the core's shared layout object, so all instances on screen
use the same labels and sizes.
```

Fonts are not included. The example uses [Inter Tight](https://fonts.google.com/specimen/Inter+Tight) (SIL Open Font License); load it with `@expo-google-fonts` or swap in your own font.

## Files

| File | What it is |
|---|---|
| `MorphingCodeInput.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `morph-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
