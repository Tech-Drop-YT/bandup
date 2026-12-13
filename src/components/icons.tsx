import Svg, { Circle, Path, Rect } from "react-native-svg";

type IconProps = { size?: number; color?: string };

export function ChevronLeft({ size = 20, color = "#0F172A" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20" fill="none">
      <Path d="M12.5 15L7.5 10L12.5 5" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function CalendarIcon({ size = 22, color = "#FFFFFF" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="3" y="5" width="18" height="16" rx="3" stroke={color} strokeWidth={2} />
      <Path d="M3 10H21M8 3V7M16 3V7" stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Rect x="7" y="13" width="4" height="4" rx="1" fill={color} />
    </Svg>
  );
}

export function BellIcon({ size = 24, color = "#FFFFFF" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z" fill={color} />
      <Path d="M10 20.5a2 2 0 0 0 4 0" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

/** Figma "stars-03" (16 x 16). */
export function StarsIcon({ size = 16, color = "#2F6BFF" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <Path
        d="M4.333 1.333l.523 1.046c.177.354.266.531.384.685.105.136.227.258.363.363.153.118.33.207.684.384l1.046.522-1.046.523c-.354.177-.531.266-.684.384a2.002 2.002 0 00-.363.363c-.118.153-.207.33-.384.684l-.523 1.046-.523-1.046c-.177-.354-.265-.531-.384-.684a2.002 2.002 0 00-.363-.363c-.153-.118-.33-.207-.684-.384L1.333 4.333l1.046-.522c.354-.177.531-.266.684-.384.136-.105.258-.227.363-.363.119-.154.207-.331.384-.685l.523-1.046zM11.333 8l.634 1.268c.177.354.266.531.384.685.105.136.227.258.363.363.154.118.331.207.685.384l1.268.633-1.268.634c-.354.177-.531.266-.685.384a2.002 2.002 0 00-.363.363c-.118.154-.207.331-.384.685l-.634 1.268-.634-1.268c-.177-.354-.265-.531-.384-.685a2.002 2.002 0 00-.363-.363c-.153-.118-.33-.207-.684-.384L8 11.333l1.268-.633c.354-.177.531-.266.684-.384.136-.105.258-.227.363-.363.119-.154.207-.331.384-.685L11.333 8z"
        fill={color}
      />
      <Path
        d="M12.333 5.333V2M3.667 14v-3.333M10.667 3.667H14M2 12.333h3.333M4.333 1.333l-.523 1.046c-.177.354-.265.531-.384.685a2.002 2.002 0 01-.363.363c-.153.118-.33.207-.684.384l-1.046.522 1.046.523c.354.177.531.266.684.384.136.105.258.227.363.363.119.153.207.33.384.684l.523 1.046.523-1.046c.177-.354.266-.531.384-.684.105-.136.227-.258.363-.363.153-.118.33-.207.684-.384l1.046-.523-1.046-.522c-.354-.177-.531-.266-.684-.384a2.002 2.002 0 01-.363-.363c-.118-.154-.207-.331-.384-.685l-.523-1.046zM11.333 8l-.634 1.268c-.177.354-.265.531-.384.685a2.002 2.002 0 01-.363.363c-.153.118-.33.207-.684.384L8 11.333l1.268.634c.354.177.531.266.684.384.136.105.258.227.363.363.119.154.207.331.384.685l.634 1.268.634-1.268c.177-.354.266-.531.384-.685.105-.136.227-.258.363-.363.154-.118.331-.207.685-.384l1.268-.634-1.268-.633c-.354-.177-.531-.266-.685-.384a2.002 2.002 0 01-.363-.363c-.118-.154-.207-.331-.384-.685L11.333 8z"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function BookIcon({ size = 12, color = "#FFFFFF" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 6.5C10.3 5 7.8 4.5 4 4.5v13c3.8 0 6.3.5 8 2 1.7-1.5 4.2-2 8-2v-13c-3.8 0-6.3.5-8 2Zm0 0v13" stroke={color} strokeWidth={2} strokeLinejoin="round" />
    </Svg>
  );
}

export function GlobeIcon({ size = 12, color = "#FFFFFF" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={2} />
      <Path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3Z" stroke={color} strokeWidth={2} />
    </Svg>
  );
}

export function CapIcon({ size = 12, color = "#FFFFFF" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M2 9.5 12 5l10 4.5-10 4.5L2 9.5Z" fill={color} />
      <Path d="M6 11.5V16c1.7 1.5 3.7 2.2 6 2.2s4.3-.7 6-2.2v-4.5" stroke={color} strokeWidth={2} />
    </Svg>
  );
}

export function BriefcaseIcon({ size = 12, color = "#FFFFFF" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="3" y="7" width="18" height="13" rx="2.5" stroke={color} strokeWidth={2} />
      <Path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18" stroke={color} strokeWidth={2} />
    </Svg>
  );
}

export function AwardIcon({ size = 12, color = "#FFFFFF" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="9" r="6" stroke={color} strokeWidth={2} />
      <Path d="M8.5 14 7 21l5-2.5 5 2.5-1.5-7" stroke={color} strokeWidth={2} strokeLinejoin="round" />
    </Svg>
  );
}

export function SparkIcon({ size = 12, color = "#FFFFFF" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 2c.9 5.4 3.6 8.1 9 9-5.4.9-8.1 3.6-9 9-.9-5.4-3.6-8.1-9-9 5.4-.9 8.1-3.6 9-9Z" fill={color} />
    </Svg>
  );
}

export function PlaneSmallIcon({ size = 12, color = "#FFFFFF" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M21 15.5v-1.9l-8-5V3.5a1.5 1.5 0 0 0-3 0v5.1l-8 5v1.9l8-2.5v5.4l-2 1.5V21l3.5-1 3.5 1v-1.6l-2-1.5V13l8 2.5z" fill={color} />
    </Svg>
  );
}

export function MinusIcon({ size = 18, color = "#0F172A" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M5 12h14" stroke={color} strokeWidth={2.5} strokeLinecap="round" />
    </Svg>
  );
}

export function PlusIcon({ size = 18, color = "#FFFFFF" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 5v14M5 12h14" stroke={color} strokeWidth={2.5} strokeLinecap="round" />
    </Svg>
  );
}

export function MailIcon({ size = 20, color = "#7685A6" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="3" y="5" width="18" height="14" rx="3" stroke={color} strokeWidth={1.8} />
      <Path d="m4 7 8 6 8-6" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function LockIcon({ size = 20, color = "#7685A6" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="4.5" y="10.5" width="15" height="10" rx="2.5" stroke={color} strokeWidth={1.8} />
      <Path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

export function UserIcon({ size = 20, color = "#7685A6" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="8.5" r="4" stroke={color} strokeWidth={1.8} />
      <Path d="M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

export function EyeIcon({ size = 20, color = "#7685A6", off = false }: IconProps & { off?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
      <Circle cx="12" cy="12" r="3" stroke={color} strokeWidth={1.8} />
      {off ? <Path d="M4 4l16 16" stroke={color} strokeWidth={1.8} strokeLinecap="round" /> : null}
    </Svg>
  );
}

export function CloseIcon({ size = 18, color = "#0F172A" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M6 6l12 12M18 6 6 18" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
    </Svg>
  );
}

export function MicIcon({ size = 18, color = "#2F6BFF" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="8.5" y="3" width="7" height="12" rx="3.5" fill={color} />
      <Path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

export function TestsIcon({ size = 18, color = "#2F6BFF" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="3" y="4" width="14" height="17" rx="2.5" stroke={color} strokeWidth={2} />
      <Path d="M7 9h6M7 13h6M7 17h3.5M20 7v12.5A1.5 1.5 0 0 1 18.5 21" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

export function BoltIcon({ size = 18, color = "#2F6BFF" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={2} />
      <Path d="M12.8 6.5 8.5 13h3.4l-.7 4.5 4.3-6.5h-3.4l.7-4.5Z" fill={color} />
    </Svg>
  );
}

/** Google "G" in its four brand colours (brand asset, not themeable). */
export function GoogleLogo({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

export function HeartIcon({ size = 18, color = "#DC2626", off = false }: IconProps & { off?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 20.5s-7.5-4.6-9.2-9.4C1.6 7.6 3.8 4.5 7.1 4.5c2 0 3.5 1.1 4.9 2.9 1.4-1.8 2.9-2.9 4.9-2.9 3.3 0 5.5 3.1 4.3 6.6-1.7 4.8-9.2 9.4-9.2 9.4Z"
        fill={off ? "none" : color}
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function SpeakerIcon({ size = 20, color = "#2F6BFF" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4v-5Z" fill={color} stroke={color} strokeWidth={1.6} strokeLinejoin="round" />
      <Path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

export function CheckIcon({ size = 18, color = "#FFFFFF" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="m5 12.5 4.5 4.5L19 7.5" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
