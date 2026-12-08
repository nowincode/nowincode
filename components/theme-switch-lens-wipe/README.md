# Theme switch lens wipe

A light and dark switch revealed by a lens sweeping up the screen.

<img src="../../previews/components/theme-switch-lens-wipe.gif" alt="Theme switch lens wipe" width="240" />

The new theme is uncovered behind a curved lens band with a slight stretch and colour fringe at its edge, in under a second. Use it for the theme toggle in settings or a header button when you want the switch to feel deliberate.

Category: Transitions · Tags: shader, dark-mode, snapshot

Live demo and docs: [nowincode.com/components/theme-switch-lens-wipe](https://nowincode.com/components/theme-switch-lens-wipe?utm_source=github&utm_medium=component_readme)

## Install

Copy this folder into your project, then add the libraries it uses:

```sh
npx expo install @shopify/react-native-skia react-native-reanimated react-native-worklets
```

Written for **Expo SDK 54** (React Native 0.81, @shopify/react-native-skia 2.2, react-native-reanimated 4.1, react-native-worklets 0.5). It runs in Expo Go 54. In an SDK 54 project `npx expo install` picks matching versions; newer SDKs have not been checked yet.

## Usage

```tsx
import ThemeLensWipe from './theme-switch-lens-wipe/ThemeLensWipe';

// The component plays the wipe between two snapshots and then gets out of the way. Typical use:

  const screenRef = useRef<View>(null);
  const [snap, setSnap] = useState<{ from: SkImage; to: SkImage | null; key: number } | null>(null);
  const toggle = async () => {
    const from = await makeImageFromView(screenRef);          // old theme
    if (!from) return setDark((d) => !d);
    setSnap({ from, to: null, key: Date.now() });              // freeze the screen on the old snapshot
    setDark((d) => !d);                                        // re-render in the new theme underneath
    requestAnimationFrame(async () => {
      const to = await makeImageFromView(screenRef);
      setSnap((s) => (s && to ? { ...s, to } : null));
    });
  };
  <View style={{ flex: 1 }}>
    <View ref={screenRef} collapsable={false} style={{ flex: 1 }}>{page}</View>
    {snap ? (
      <ThemeLensWipe from={snap.from} to={snap.to} playKey={snap.key} glow={dark ? '#fadba8' : '#ffeed1'}
        style={StyleSheet.absoluteFill} onDone={() => setSnap(null)} />
    ) : null}
  </View>
```

## Files

| File | What it is |
|---|---|
| `ThemeLensWipe.tsx` | The React Native component (TypeScript). Props and a usage example are in the comment at the top. |
| `lens-core.js` | Timing, easing and layout constants plus the pure motion math, shared with the web demo on the site. Change the feel here. |

## License

MIT, like everything in this repository. See [LICENSE](../../LICENSE).
