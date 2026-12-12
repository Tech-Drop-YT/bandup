import Svg, { Path } from "react-native-svg";

/** Icons exported from the Figma Band Check frames (1:417, 1:1079). */

export function OnceInfoIcon() {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
      <Path
        d="M14.667 8A6.667 6.667 0 1 1 1.333 8a6.667 6.667 0 0 1 13.334 0ZM8 5.333V8M8 10.667h.007"
        stroke="#0B1B4D"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function HeadphonesIcon() {
  const d =
    "M1.75 8.167H3.5a1.167 1.167 0 0 1 1.167 1.166v1.75A1.167 1.167 0 0 1 3.5 12.25h-.583a1.167 1.167 0 0 1-1.167-1.167V8.167Zm0 0V7a5.25 5.25 0 0 1 10.5 0v1.167m0 0v2.916a1.167 1.167 0 0 1-1.167 1.167H10.5a1.167 1.167 0 0 1-1.167-1.167v-1.75A1.167 1.167 0 0 1 10.5 8.167h1.75Z";
  return (
    <Svg width={14} height={14} viewBox="0 0 14 14" fill="none">
      <Path d={d} stroke="#FFFFFF" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M1.75 8.167H3.5a1.167 1.167 0 0 1 1.167 1.166v1.75A1.167 1.167 0 0 1 3.5 12.25h-.583a1.167 1.167 0 0 1-1.167-1.167V8.167ZM12.25 8.167v2.916a1.167 1.167 0 0 1-1.167 1.167H10.5a1.167 1.167 0 0 1-1.167-1.167v-1.75A1.167 1.167 0 0 1 10.5 8.167h1.75Z" fill="#FFFFFF" />
    </Svg>
  );
}

export function PlayIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 22 22" fill="none">
      <Path
        d="M7.334 4.767v12.466a.917.917 0 0 0 1.375.788l10.083-6.233a.917.917 0 0 0 0-1.576L8.709 3.978a.917.917 0 0 0-1.375.789Z"
        fill="#050C26"
      />
    </Svg>
  );
}

export function LockIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
      <Path
        d="M2.25 11.85c0-1.26 0-1.89.245-2.371a2.25 2.25 0 0 1 .984-.984C3.96 8.25 4.59 8.25 5.85 8.25h6.3c1.26 0 1.89 0 2.372.245.423.216.767.56.983.984.245.481.245 1.111.245 2.371v.3c0 1.26 0 1.89-.245 2.372a2.25 2.25 0 0 1-.983.983c-.482.245-1.112.245-2.372.245h-6.3c-1.26 0-1.89 0-2.371-.245a2.25 2.25 0 0 1-.984-.983c-.245-.482-.245-1.112-.245-2.372v-.3Z"
        fill="#050C26"
      />
      <Path d="M12.75 8.25V6a3.75 3.75 0 1 0-7.5 0v2.25" stroke="#050C26" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function TimerIcon() {
  return (
    <Svg width={14} height={14} viewBox="0 0 14 14" fill="none">
      <Path
        d="M8.75.583h-3.5V1.75h3.5V.583ZM6.417 8.167h1.166v-3.5H6.417v3.5Zm4.684-3.856.828-.828a6.446 6.446 0 0 0-.822-.823l-.829.828A5.222 5.222 0 0 0 7 2.333a5.25 5.25 0 1 0 5.25 5.25 5.21 5.21 0 0 0-1.149-3.272ZM7 11.667a4.083 4.083 0 1 1 0-8.167 4.083 4.083 0 0 1 0 8.167Z"
        fill="#242424"
      />
    </Svg>
  );
}

export function MicIcon() {
  return (
    <Svg width={36} height={36} viewBox="0 0 36 36" fill="none">
      <Path
        d="M18 3a4.5 4.5 0 0 0-4.5 4.5V18a4.5 4.5 0 0 0 9 0V7.5A4.5 4.5 0 0 0 18 3ZM28.5 15v3a10.5 10.5 0 0 1-21 0v-3M18 28.5V33"
        stroke="#FFFFFF"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
