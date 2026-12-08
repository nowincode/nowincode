# Blur text reveal

A headline that arrives word by word, rising out of a blur.

<img src="../../previews/components/blur-text-reveal.gif" alt="Blur text reveal" width="240" />

Each word fades up from a soft blur a beat after the one before, and changing the text blurs the old line away first. Use it for onboarding titles, empty states or a hero line that changes with a selection.

Category: Text · Tags: blur, stagger, headline

Live demo and docs: [nowincode.com/components/blur-text-reveal](https://nowincode.com/components/blur-text-reveal?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project, then add the libraries it uses:

```sh
npx expo install @shopify/react-native-skia react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, @shopify/react-native-skia 2.2, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import BlurTextReveal from './blur-text-reveal/BlurTextReveal';

const font = useFont(require('./assets/Newsreader_400Regular.ttf'), 36);
const [i, setI] = useState(0);
<BlurTextReveal font={font} text={HEADLINES[i]} width={337} lineHeight={42} color="#1b1a17" />
<Button title="Next" onPress={() => setI((i + 1) % HEADLINES.length)} />

// glow on a dark surface:
<BlurTextReveal font={font} text="Light that waits up." width={300} color="#f4f1ec" glow="#ffe3a8" />
```

Fonts are not included. The example uses [Newsreader](https://fonts.google.com/specimen/Newsreader) (SIL Open Font License); load it with `@expo-google-fonts` or swap in your own font and point `require('./assets/Newsreader_400Regular.ttf')` at it.

## Files

| File | What it is |
|---|---|
| `BlurTextReveal.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `blur-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
