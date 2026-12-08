# Morphing tray sheet

A floating bottom tray that morphs its height between pages.

<img src="../../previews/components/morphing-tray-sheet.gif" alt="Morphing tray sheet" width="240" />

The bottom edge stays pinned while the top edge springs to each page height, and the contents cross-fade slightly out of step. Use it for buy panels, quick settings or a short flow that should stay on the same screen.

Category: Sheets & toasts · Tags: bottom-sheet, spring, morph

Live demo and docs: [nowincode.com/components/morphing-tray-sheet](https://nowincode.com/components/morphing-tray-sheet?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project, then add the libraries it uses:

```sh
npx expo install react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import MorphingTraySheet from './morphing-tray-sheet/MorphingTraySheet';

const [page, setPage] = useState<'buy' | 'details' | 'added'>('buy');
<View style={{ flex: 1 }}>
  <ProductPage />
  <MorphingTraySheet
    page={page}
    pages={[
      { key: 'buy', content: <BuyPanel onDetails={() => setPage('details')} onAdd={() => setPage('added')} /> },
      { key: 'details', dim: 1, content: <DetailsPanel onDone={() => setPage('buy')} /> },
      { key: 'added', content: <AddedPanel /> },
    ]}
  />
</View>
```

## Files

| File | What it is |
|---|---|
| `MorphingTraySheet.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `tray-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
