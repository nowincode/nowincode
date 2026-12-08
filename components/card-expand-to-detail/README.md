# Card expand to detail

A card lifts out of the list and grows into the detail screen.

<img src="../../previews/components/card-expand-to-detail.gif" alt="Card expand to detail" width="240" />

The tapped card becomes a shared element: it moves, then resizes into the header while its image travels to a new spot and the detail body rises in three steps. Back plays the same motion in reverse. Use it for product, article or recipe lists.

Category: Transitions · Tags: shared-element, spring, navigation

Live demo and docs: [nowincode.com/components/card-expand-to-detail](https://nowincode.com/components/card-expand-to-detail?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project (the `assets/` images are only needed for the example below), then add the libraries it uses:

```sh
npx expo install react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import CardExpandToDetail from './card-expand-to-detail/CardExpandToDetail';

<CardExpandToDetail
  width={337} height={340} radius={26} color="#c9d4ea"
  hero={<Image source={require('./assets/object-chair.png')} style={{ flex: 1 }} resizeMode="contain" />}
  heroRect={{ x: 58.5, y: 36, w: 220, h: 220 }}           // inside the card, at rest
  openHeroRect={{ x: 51.5, y: 118, w: 290, h: 290 }}      // on the detail screen
  renderCard={() => <CardCopy />}                         // fades out as the card opens
  renderDetail={(close) => (
    <>
      <CardExpandToDetail.Reveal step={1}><Title /></CardExpandToDetail.Reveal>
      <CardExpandToDetail.Reveal step={2}><Description /></CardExpandToDetail.Reveal>
      <CardExpandToDetail.Reveal step={3}><AddToBag /></CardExpandToDetail.Reveal>
    </>
  )}
/>
```

## Files

| File | What it is |
|---|---|
| `CardExpandToDetail.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `expand-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |
| `assets/` | Sample images from the demo (3 PNGs), made for Now In Code. Optional. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
