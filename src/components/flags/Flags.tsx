import { View, type ViewStyle } from "react-native";
import Svg, { ClipPath, Defs, G, Path, Rect } from "react-native-svg";

type FlagProps = {
  size: number;
  /** White ring around the circular badge. */
  border?: number;
  rotate?: number;
  style?: ViewStyle;
};

function Badge({ size, border = 3, rotate = 0, style, children }: FlagProps & { children: React.ReactNode }) {
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: border,
          borderColor: "#FFFFFF",
          overflow: "hidden",
          backgroundColor: "#FFFFFF",
          transform: [{ rotate: `${rotate}deg` }],
          shadowColor: "#1A3A8F",
          shadowOpacity: 0.18,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 8 },
          elevation: 4,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Canada: red / white / red with a simplified maple leaf. */
export function FlagCA(props: FlagProps) {
  const inner = props.size - (props.border ?? 3) * 2;
  return (
    <Badge {...props}>
      <Svg width={inner} height={inner} viewBox="0 0 40 40">
        <Rect width="40" height="40" fill="#FFFFFF" />
        <Rect width="10" height="40" fill="#D52B1E" />
        <Rect x="30" width="10" height="40" fill="#D52B1E" />
        <Path
          d="M20 9l1.8 3.6 2-1-0.6 5.4 3-3 0.8 2 3.2-0.6-1 3.4 1.4 0.8-5.2 4.4 0.6 2-5-0.6V31h-1.2v-5.6l-5 0.6 0.6-2-5.2-4.4 1.4-0.8-1-3.4 3.2 0.6 0.8-2 3 3-0.6-5.4 2 1z"
          fill="#D52B1E"
        />
      </Svg>
    </Badge>
  );
}

/** United Kingdom: simplified Union Jack. */
export function FlagUK(props: FlagProps) {
  const inner = props.size - (props.border ?? 3) * 2;
  return (
    <Badge {...props}>
      <Svg width={inner} height={inner} viewBox="0 0 40 40">
        <Defs>
          <ClipPath id="ukClip">
            <Rect width="40" height="40" />
          </ClipPath>
        </Defs>
        <G clipPath="url(#ukClip)">
          <Rect width="40" height="40" fill="#012169" />
          <Path d="M0 0L40 40M40 0L0 40" stroke="#FFFFFF" strokeWidth="8" />
          <Path d="M0 0L40 40M40 0L0 40" stroke="#C8102E" strokeWidth="3" />
          <Path d="M20 0V40M0 20H40" stroke="#FFFFFF" strokeWidth="12" />
          <Path d="M20 0V40M0 20H40" stroke="#C8102E" strokeWidth="7" />
        </G>
      </Svg>
    </Badge>
  );
}

/** United States: stripes and canton. */
export function FlagUS(props: FlagProps) {
  const inner = props.size - (props.border ?? 3) * 2;
  const stripe = 40 / 13;
  return (
    <Badge {...props}>
      <Svg width={inner} height={inner} viewBox="0 0 40 40">
        <Rect width="40" height="40" fill="#FFFFFF" />
        {Array.from({ length: 7 }).map((_, i) => (
          <Rect key={i} y={i * 2 * stripe} width="40" height={stripe} fill="#B22234" />
        ))}
        <Rect width="20" height={stripe * 7} fill="#3C3B6E" />
      </Svg>
    </Badge>
  );
}
