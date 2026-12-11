import Svg, { Circle, Defs, G, Mask, Path, RadialGradient, Stop } from "react-native-svg";
import { colors } from "@/theme/tokens";

type Props = {
  /** Rendered width in px. Height follows the artwork's aspect ratio. */
  width?: number;
};

const VIEW_W = 100;
const VIEW_H = 86;

/**
 * Kilo, the BandUp mascot (happy head, blue headband).
 * Vector paths come from the Figma component "Kilo / Blue / Happy head".
 * A static copy lives in assets/mascot/kilo-head.svg.
 */
export function KiloHead({ width = 103 }: Props) {
  const height = (width * VIEW_H) / VIEW_W;
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} fill="none">
      <Defs>
        <RadialGradient id="kiloEarL" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(25.67 15.75) scale(21.12 28.78)">
          <Stop offset="0" stopColor="#4A4A4A" />
          <Stop offset="0.45" stopColor="#252525" />
          <Stop offset="1" stopColor="#141414" />
        </RadialGradient>
        <RadialGradient id="kiloEarR" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(61.8 15.75) scale(21.12 28.78)">
          <Stop offset="0" stopColor="#4A4A4A" />
          <Stop offset="0.45" stopColor="#252525" />
          <Stop offset="1" stopColor="#141414" />
        </RadialGradient>
        <RadialGradient id="kiloFace" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(36.68 35.09) scale(63.96 50.37)">
          <Stop offset="0" stopColor="#4A4A4A" />
          <Stop offset="0.45" stopColor="#252525" />
          <Stop offset="1" stopColor="#141414" />
        </RadialGradient>
        <Mask id="kiloFaceMask" maskUnits="userSpaceOnUse" x="9" y="18" width="76" height="60">
          <Path d="M47.2167 18.4994C74.4955 18.4994 84.8426 32.6091 84.8426 50.4814C84.8426 68.3537 70.7329 77.7602 47.2167 77.7602C23.7005 77.7602 9.59082 68.3537 9.59082 50.4814C9.59082 32.6091 19.9379 18.4994 47.2167 18.4994Z" fill="white" />
        </Mask>
      </Defs>
      {/* Ears */}
      <Path d="M18.0568 40.1343C15.2349 26.9652 17.1162 13.7962 21.8194 6.27098C29.3446 10.0336 36.8698 16.6181 41.573 24.1433L18.0568 40.1343Z" fill="url(#kiloEarL)" />
      <Path d="M76.377 40.1343C79.199 26.9652 77.3177 13.7962 72.6144 6.27098C65.0893 10.0336 57.5641 16.6181 52.8608 24.1433L76.377 40.1343Z" fill="url(#kiloEarR)" />
      {/* Face */}
      <Path d="M47.2167 18.4994C74.4955 18.4994 84.8426 32.6091 84.8426 50.4814C84.8426 68.3537 70.7329 77.7602 47.2167 77.7602C23.7005 77.7602 9.59082 68.3537 9.59082 50.4814C9.59082 32.6091 19.9379 18.4994 47.2167 18.4994Z" fill="url(#kiloFace)" />
      <Path d="M15.2349 44.8375C17.1162 32.6091 26.5226 24.1433 40.6324 21.3214" strokeWidth={2.57} strokeLinecap="round" stroke="white" strokeOpacity={0.16} />
      {/* Cheeks */}
      <Path d="M22.76 71.1757C25.6173 71.1757 27.9336 69.9123 27.9336 68.3537C27.9336 66.7952 25.6173 65.5318 22.76 65.5318C19.9027 65.5318 17.5864 66.7952 17.5864 68.3537C17.5864 69.9123 19.9027 71.1757 22.76 71.1757Z" fill="#FF6F6A" fillOpacity={0.35} />
      <Path d="M71.6736 71.1757C74.5308 71.1757 76.8471 69.9123 76.8471 68.3537C76.8471 66.7952 74.5308 65.5318 71.6736 65.5318C68.8163 65.5318 66.5 66.7952 66.5 68.3537C66.5 69.9123 68.8163 71.1757 71.6736 71.1757Z" fill="#FF6F6A" fillOpacity={0.35} />
      {/* Eyes */}
      <Circle cx={34.05} cy={56.13} r={10.35} fill="white" />
      <Circle cx={34.05} cy={57.07} r={4.94} fill="#141414" />
      <Circle cx={36.16} cy={54.71} r={1.79} fill="white" />
      <Circle cx={60.39} cy={56.13} r={10.35} fill="white" />
      <Circle cx={60.39} cy={57.07} r={4.94} fill="#141414" />
      <Circle cx={62.5} cy={54.71} r={1.79} fill="white" />
      {/* Nose + open happy mouth */}
      <Path d="M44.395 64.1208C46.2763 63.1802 48.1576 63.1802 50.0389 64.1208C48.7847 66.3157 47.8441 67.4131 47.217 67.4131C46.5899 67.4131 45.6492 66.3157 44.395 64.1208Z" fill="#7A7A7A" />
      <Path d="M38.3638 67.3209C44.3212 68.5751 50.2786 68.5751 56.2361 67.3209C55.609 77.0409 52.6303 81.9009 47.2999 81.9009C41.9696 81.9009 38.9909 77.0409 38.3638 67.3209Z" fill="#4A1F28" strokeWidth={2.06} strokeLinejoin="round" stroke="#7A7A7A" />
      <Path d="M47.2904 81.0617C49.3684 81.0617 51.053 80.0088 51.053 78.7101C51.053 77.4113 49.3684 76.3585 47.2904 76.3585C45.2124 76.3585 43.5278 77.4113 43.5278 78.7101C43.5278 80.0088 45.2124 81.0617 47.2904 81.0617Z" fill="#FF7A86" />
      {/* Headband */}
      <G mask="url(#kiloFaceMask)">
        <Path d="M6.76904 36.3717C28.4039 27.9059 66.0299 27.9059 87.6647 36.3717V46.7188C66.0299 38.253 28.4039 38.253 6.76904 46.7188V36.3717Z" fill={colors.primary} />
        <Path d="M8.65039 36.3717C28.404 28.8465 66.0299 28.8465 85.7835 36.3717" strokeWidth={1.54} strokeLinecap="round" stroke="white" strokeOpacity={0.45} />
      </G>
      {/* Headband knot + tails */}
      <Path d="M84.5 40.5C89.5 38.5 94.5 39 98.5 41.5L95.5 44.5L98 47.5C93.5 47.5 89 46.5 84.5 43.5Z" fill={colors.primary} />
      <Path d="M83.5 43C86.5 46.5 88 51 87.5 56L84.5 53.5L81.5 55.5C81 51.5 81.5 47 83.5 43Z" fill={colors.primaryDark} />
      <Circle cx={83.9} cy={41.55} r={3.53} fill={colors.primary} />
    </Svg>
  );
}
