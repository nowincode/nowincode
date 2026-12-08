# Liquid glass tab bar

A floating tab bar whose selection turns into a moving glass lens.

<img src="../../previews/components/liquid-glass-tab-bar.gif" alt="Liquid glass tab bar" width="240" />

On a tab change the pill lifts into a clear lens that springs to the new tab, magnifies the icons under it and bulges the bar at the ends. Use it as the main tab bar in a consumer app.

Category: Buttons & controls · Tags: glass, lens, spring, navigation

Live demo and docs: [nowincode.com/components/liquid-glass-tab-bar](https://nowincode.com/components/liquid-glass-tab-bar?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project, then add the libraries it uses:

```sh
npx expo install @shopify/react-native-skia react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, @shopify/react-native-skia 2.2, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import LiquidGlassTabBar from './liquid-glass-tab-bar/LiquidGlassTabBar';

  const labelFont = useFont(require('./assets/InterTight_500Medium.ttf'), 10.5);
  const [tab, setTab] = useState(0);
  <LiquidGlassTabBar
    tabs={[
      { label: 'Discover', icon: DISCOVER_PATH },   // SVG path, ~20 pt, centred on 0,0
      { label: 'Rooms', icon: ROOMS_PATH },
      { label: 'Saved', icon: SAVED_PATH },
      { label: 'Bag', icon: BAG_PATH },
    ]}
    index={tab}
    onChange={setTab}
    labelFont={labelFont}
    width={345}
  />
// Icon paths used in the demo are exported below as DEMO_ICONS.
```

Fonts are not included. The example uses [Inter Tight](https://fonts.google.com/specimen/Inter+Tight) (SIL Open Font License); load it with `@expo-google-fonts` or swap in your own font and point `require('./assets/InterTight_500Medium.ttf')` at it.

## Files

| File | What it is |
|---|---|
| `LiquidGlassTabBar.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `tab-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
