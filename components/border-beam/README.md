# Border beam

A beam of light traces the card outline, then the content appears.

<img src="../../previews/components/border-beam.gif" alt="Border beam" width="240" />

A white stroke runs once around the rounded edge, sheds small sparks and closes, and the card content fades in. Use it to introduce a new item, an unlocked reward or a card that just loaded.

Category: Effects · Tags: glow, outline, particles

Live demo and docs: [nowincode.com/components/border-beam](https://nowincode.com/components/border-beam?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project, then add the libraries it uses:

```sh
npx expo install @shopify/react-native-skia react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, @shopify/react-native-skia 2.2, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import BorderBeam from './border-beam/BorderBeam';

<BorderBeam width={264} height={352} radius={22} playKey={item.id}
  sealed={<Text style={styles.caps}>New arrival</Text>}>
  <Image source={item.image} style={{ width: 264, height: 352 }} />
</BorderBeam>
```

## Files

| File | What it is |
|---|---|
| `BorderBeam.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `beam-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
