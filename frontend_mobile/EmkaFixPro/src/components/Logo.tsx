import Svg, { Path, Polygon } from "react-native-svg";
import shapes from "../logo.json";

// The web app's logo (frontend-web/.../components/logo.tsx).
export default function Logo({ width, color }: { width: number; color: string }) {
  return (
    <Svg width={width} height={(width * 42) / 98.9} viewBox="0 0 98.9 42" accessibilityLabel="Emka FixPro">
      {shapes.map((s, i) => (s.d ? <Path key={i} d={s.d} fill={color} /> : <Polygon key={i} points={s.points} fill={color} />))}
    </Svg>
  );
}
