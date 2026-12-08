# Island drip toast

A toast that drips out of a capsule at the top of the screen.

<img src="../../previews/components/island-drip-toast.gif" alt="Island drip toast" width="240" />

A drop stretches off the capsule, falls and opens into a pill or a card, then shrinks and is pulled back up when it hides. Use it for added to bag, saved and other short confirmations.

Category: Sheets & toasts · Tags: metaball, toast, morph

Live demo and docs: [nowincode.com/components/island-drip-toast](https://nowincode.com/components/island-drip-toast?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project, then add the libraries it uses:

```sh
npx expo install @shopify/react-native-skia react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, @shopify/react-native-skia 2.2, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import IslandDripToast from './island-drip-toast/IslandDripToast';

const [toast, setToast] = useState<null | 'pill' | 'card'>(null);
<View style={{ flex: 1 }}>
  <ProductPage onAdd={() => { setToast('pill'); setTimeout(() => setToast(null), 2000); }} />
  <IslandDripToast
    visible={toast != null}
    kind={toast ?? 'pill'}
    capsuleContent={<BagGlyph />}
    onCapsulePress={() => setToast('card')}
    content={toast === 'card' ? <BagCard onClose={() => setToast(null)} /> : <AddedPill />}
  />
</View>
```

## Files

| File | What it is |
|---|---|
| `IslandDripToast.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `drip-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
