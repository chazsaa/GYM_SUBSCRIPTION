import { StyleSheet, View } from 'react-native';

// Vertical linear gradient built from thin strips of plain React Native
// views, so it renders everywhere (Expo Go, dev builds, web) without the
// expo-linear-gradient native module.
//
// stops: [{ at: 0..1 (0 = top), color: [r, g, b, alpha] }, ...]
export const WELCOME_STOPS = [
  { at: 0, color: [90, 90, 90, 0.6] },
  { at: 0.35, color: [50, 50, 50, 0.25] },
  { at: 0.6, color: [20, 20, 20, 0.55] },
  { at: 0.8, color: [0, 0, 0, 0.85] },
  { at: 1, color: [0, 0, 0, 1] }
];

function colorAt(stops, t) {
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i].at) {
      const a = stops[i - 1];
      const b = stops[i];
      const k = (t - a.at) / (b.at - a.at);
      const c = a.color.map((v, j) => v + (b.color[j] - v) * k);
      return `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${c[3].toFixed(3)})`;
    }
  }
  const last = stops[stops.length - 1].color;
  return `rgba(${last[0]},${last[1]},${last[2]},${last[3]})`;
}

const cache = new Map();
function getStrips(stops, strips) {
  const key = JSON.stringify(stops) + strips;
  if (!cache.has(key)) {
    cache.set(
      key,
      Array.from({ length: strips }, (_, i) =>
        colorAt(stops, (i + 0.5) / strips)
      )
    );
  }
  return cache.get(key);
}

export default function GradientOverlay({
  stops = WELCOME_STOPS,
  strips = 80
}) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {getStrips(stops, strips).map((color, i) => (
        <View key={i} style={{ flex: 1, backgroundColor: color }} />
      ))}
    </View>
  );
}
