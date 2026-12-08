# Text scramble

Text that re-rolls letter by letter into the new string.

<img src="../../previews/components/text-scramble.gif" alt="Text scramble" width="240" />

Slots scramble left to right through glyphs of the same kind and width, then lock in and settle with a short slice glitch. Good for order status, live counters and labels that should feel like they just updated.

Category: Text · Tags: scramble, glitch, status

Live demo and docs: [nowincode.com/components/text-scramble](https://nowincode.com/components/text-scramble?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project, then add the libraries it uses:

```sh
npx expo install @shopify/react-native-skia react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, @shopify/react-native-skia 2.2, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import TextScramble from './text-scramble/TextScramble';

const font = useFont(require('./assets/Newsreader_400Regular.ttf'), 40);
<TextScramble font={font} text={['Being packed', 'On its way', 'Delivered'][step]} width={289} height={56} />
// a second line that follows 140 ms later:
<TextScramble font={small} text={eta} width={289} height={28} delay={0.14} seed={7} />
```

Fonts are not included. The example uses [Newsreader](https://fonts.google.com/specimen/Newsreader) (SIL Open Font License); load it with `@expo-google-fonts` or swap in your own font and point `require('./assets/Newsreader_400Regular.ttf')` at it.

## Files

| File | What it is |
|---|---|
| `TextScramble.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `scramble-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
