import Svg, { Path } from "react-native-svg";

type Props = { size: number; color: string };

/** Four-point sparkle star. */
export function Sparkle({ size, color }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 0C12.9 6.6 17.4 11.1 24 12C17.4 12.9 12.9 17.4 12 24C11.1 17.4 6.6 12.9 0 12C6.6 11.1 11.1 6.6 12 0Z" fill={color} />
    </Svg>
  );
}
