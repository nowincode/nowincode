# Morphing pull to refresh

Pull to refresh with a ring that morphs, spins and ends in a tick.

<img src="../../previews/components/morphing-pull-to-refresh.gif" alt="Morphing pull to refresh" width="240" />

The ring draws in with the pull, the arrow flips past the trigger, the arc spins while loading and turns into a tick when your promise resolves. Use it on any list or feed that refreshes.

Category: Loading & status · Tags: gesture, pull-to-refresh, morph

Live demo and docs: [nowincode.com/components/morphing-pull-to-refresh](https://nowincode.com/components/morphing-pull-to-refresh?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project, then add the libraries it uses:

```sh
npx expo install @shopify/react-native-skia react-native-gesture-handler react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, @shopify/react-native-skia 2.2, react-native-gesture-handler 2.28, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import MorphingPullToRefresh from './morphing-pull-to-refresh/MorphingPullToRefresh';

<MorphingPullToRefresh onRefresh={() => api.reload()}>   // promise → tick when it resolves
  <RestockList />
</MorphingPullToRefresh>
```

## Files

| File | What it is |
|---|---|
| `MorphingPullToRefresh.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `refresh-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
