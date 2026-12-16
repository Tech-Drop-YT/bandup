/**
 * BandUp's original cast. Everyone shares Kilo's flat 2D style (big white eyes,
 * soft radial shading, rosy cheeks) so they read as one family.
 * - Kilo: charcoal cat, Royal Blue headband. Host and coach.
 * - Mira: coral fox with a teal scarf. Takes female voices in Listening.
 * - Theo: cocoa bear in a mint sweater. Takes male voices in Listening.
 */
import { colors } from "@/theme/tokens";

export type CastId = "kilo" | "mira" | "theo";
export type Species = "cat" | "fox" | "bear";

export type CastMember = {
  id: CastId;
  name: string;
  species: Species;
  /** Head radial gradient: light, mid, dark. */
  fur: [string, string, string];
  /** Shoulders / clothes. */
  body: string;
  bodyShade: string;
  /** Ear lining, muzzle, belly. */
  inner: string;
  brow: string;
  /** Closed "^ ^" eyes and outlines that sit on the fur. */
  line: string;
  nose: string;
  accent: string;
  accentDark: string;
};

export const CAST: Record<CastId, CastMember> = {
  kilo: {
    id: "kilo",
    name: "Kilo",
    species: "cat",
    fur: ["#4A4A4A", "#252525", "#141414"],
    body: "#1F1F1F",
    bodyShade: "#3A3A3A",
    inner: "#3A3A3A",
    brow: "rgba(255,255,255,0.55)",
    line: "#FFFFFF",
    nose: "#7A7A7A",
    accent: colors.primary,
    accentDark: colors.primaryDark,
  },
  mira: {
    id: "mira",
    name: "Mira",
    species: "fox",
    fur: ["#FFA05C", "#F57C2C", "#D9601A"],
    body: "#14B8A6",
    bodyShade: "#0F9488",
    inner: "#FFF1E3",
    brow: "#9A3D0C",
    line: "#5A240A",
    nose: "#3B1A0B",
    accent: "#14B8A6",
    accentDark: "#0F766E",
  },
  theo: {
    id: "theo",
    name: "Theo",
    species: "bear",
    fur: ["#B98560", "#9A6B47", "#7A5236"],
    body: "#34C38F",
    bodyShade: "#22A274",
    inner: "#EBD3B8",
    brow: "#4A2F1E",
    line: "#3B2414",
    nose: "#3B2414",
    accent: "#FACC15",
    accentDark: "#D9A800",
  },
};

export type Mood = "happy" | "calm" | "listen" | "think" | "sad" | "wow" | "cheer";
export type Gesture = "none" | "wave" | "cheer" | "explain" | "point";
