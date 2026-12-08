# Line chart draw

A two-line chart that draws itself in, with a dot riding the line.

<img src="../../previews/components/line-chart-draw.gif" alt="Line chart draw" width="240" />

Both lines trace in from the left, a hollow dot follows the main line and catches up at the end, and the area and axis labels come in behind them. Use it for stats cards, weekly summaries and dashboards.

Category: Charts & progress · Tags: chart, path, draw

Live demo and docs: [nowincode.com/components/line-chart-draw](https://nowincode.com/components/line-chart-draw?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project, then add the libraries it uses:

```sh
npx expo install @shopify/react-native-skia react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, @shopify/react-native-skia 2.2, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import LineChartDraw from './line-chart-draw/LineChartDraw';

<LineChartDraw
  width={293} height={170}
  series={[{ values: [142, 168, 190, 236, 254, 294] }, { values: [120, 131, 150, 149, 170, 182], color: '#c9b8a2' }]}
  xLabels={['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']}
  ticks={[100, 200, 300]} min={40} max={336}
  fontFamily="InterTight_500Medium"
  playKey={productId}            // change it to redraw
/>
```

Fonts are not included. The example uses [Inter Tight](https://fonts.google.com/specimen/Inter+Tight) (SIL Open Font License); load it with `@expo-google-fonts` or swap in your own font.

## Files

| File | What it is |
|---|---|
| `LineChartDraw.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `chart-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
