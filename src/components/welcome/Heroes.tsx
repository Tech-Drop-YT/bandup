import { Image, StyleSheet, Text, View, type ViewStyle } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { KiloHead } from "@/components/mascot/KiloHead";
import { FlagCA, FlagUK, FlagUS } from "@/components/flags/Flags";
import { colors, fonts, shadows } from "@/theme/tokens";

/** Hero art is laid out on the Figma 390 x 397 canvas, then scaled to fit. */
export const HERO_W = 390;
export const HERO_H = 397;

/**
 * Student photos. These are placeholders; drop the real photos from the Figma
 * frames into assets/images/ with the same file names to replace them.
 */
const photos = {
  aiFeedback: require("../../../assets/images/welcome-ai-feedback.jpg"),
  listening: require("../../../assets/images/welcome-listening.jpg"),
  visaBand: require("../../../assets/images/welcome-visa-band.jpg"),
};

export function HeroCanvas({ scale, children }: { scale: number; children: React.ReactNode }) {
  return (
    <View style={{ width: HERO_W * scale, height: HERO_H * scale }}>
      <View
        style={{
          position: "absolute",
          width: HERO_W,
          height: HERO_H,
          left: (HERO_W * scale - HERO_W) / 2,
          top: (HERO_H * scale - HERO_H) / 2,
          transform: [{ scale }],
        }}
      >
        {children}
      </View>
    </View>
  );
}

function abs<T extends object = object>(left: number, top: number, extra?: T) {
  return { position: "absolute" as const, left, top, ...(extra as T) };
}

function Glass({ style, children }: { style: ViewStyle; children: React.ReactNode }) {
  return <View style={[styles.glass, style]}>{children}</View>;
}

/* ---------------------------------------------------------------- Slide 1 */

export function AiFeedbackHero() {
  return (
    <>
      {/* Ghost circle on the right, with Kilo peeking out */}
      <View style={[abs(290, 135), styles.circle(230), { backgroundColor: "#E3EBFD" }]} />
      {/* Halo + round student photo */}
      <View style={[abs(-67, 48), styles.circle(349), { backgroundColor: "#E6EDFC" }]} />
      <Image source={photos.aiFeedback} style={[abs(-52, 59), styles.circle(324)]} resizeMode="cover" accessibilityIgnoresInvertColors />

      {/* Voice bubble with waveform */}
      <View style={[abs(256 - 74, 309 - 74), styles.circle(148), { backgroundColor: "rgba(255,255,255,0.55)" }]} />
      <View style={[abs(256 - 52, 309 - 52), styles.circle(104), styles.centered, { backgroundColor: colors.white }, shadows.soft]}>
        <View style={styles.waveRow}>
          {[12, 25, 39, 25, 12].map((h, i) => (
            <View key={i} style={{ width: 7.4, height: h, borderRadius: 3.7, backgroundColor: colors.primary }} />
          ))}
        </View>
      </View>

      {/* Live transcript pill */}
      <Glass style={abs(166, 22, { width: 195, paddingHorizontal: 14, paddingVertical: 12, gap: 6 })}>
        <View style={styles.row}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.live }} />
          <Text style={styles.liveLabel}>LIVE · Part 2</Text>
        </View>
        <Text style={styles.quote}>{"“I want to study in Toronto because…”"}</Text>
      </Glass>
      <FlagCA size={40} rotate={-10} style={abs(331, 3)} />

      <View style={abs(310, 210)}>
        <KiloHead width={103} />
      </View>
    </>
  );
}

/* ---------------------------------------------------------------- Slide 2 */

const WAVE = [8, 14, 20, 12, 22, 16, 10, 18, 12, 8, 14, 10, 6];

export function ListeningHero() {
  return (
    <>
      <Image source={photos.listening} style={[abs(42, 0), { width: 326, height: 403, borderRadius: 36 }]} resizeMode="cover" accessibilityIgnoresInvertColors />

      <Glass style={abs(12, 287, { width: 237, paddingHorizontal: 15, paddingTop: 13, paddingBottom: 13, gap: 12 })}>
        <View style={[styles.row, { gap: 8 }]}>
          <FlagUK size={20} border={0} />
          <Text style={styles.accentLabel}>British accent</Text>
        </View>
        <View style={[styles.row, { justifyContent: "space-between" }]}>
          <View style={[styles.row, { gap: 14 }]}>
            <View style={[styles.circle(34), styles.centered, { backgroundColor: colors.primary }]}>
              <Svg width={14} height={14} viewBox="0 0 14 14">
                <Path d="M3.5 1.8v10.4c0 .6.7 1 1.2.6l8-5.2c.5-.3.5-1 0-1.3l-8-5.2c-.5-.3-1.2 0-1.2.7z" fill="#FFFFFF" />
              </Svg>
            </View>
            <View style={[styles.row, { gap: 3 }]}>
              {WAVE.map((h, i) => (
                <View key={i} style={{ width: 3, height: h, borderRadius: 1.5, backgroundColor: colors.primary, opacity: i < 7 ? 1 : 0.25 }} />
              ))}
            </View>
          </View>
          <Text style={styles.time}>01:24</Text>
        </View>
      </Glass>
    </>
  );
}

/* ---------------------------------------------------------------- Slide 3 */

const BAND = 7.5;
const RING_R = 38;
const RING_C = 2 * Math.PI * RING_R;

export function VisaBandHero() {
  return (
    <>
      {/* Dotted flight path arcing over the arch */}
      <Svg width={HERO_W} height={HERO_H} style={StyleSheet.absoluteFill}>
        <Path d="M66 34 C 120 -30, 260 -20, 318 70" stroke={colors.primary} strokeOpacity={0.35} strokeWidth={1.6} strokeDasharray="3 5" strokeLinecap="round" fill="none" />
      </Svg>

      {/* Arch photo frame */}
      <View style={[abs(50, 0), { width: 290, height: 399, borderTopLeftRadius: 145, borderTopRightRadius: 145, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, backgroundColor: "#E4ECFF" }]} />
      <Image
        source={photos.visaBand}
        style={[abs(63, 5), { width: 264, height: 382, borderTopLeftRadius: 132, borderTopRightRadius: 132, borderBottomLeftRadius: 26, borderBottomRightRadius: 26 }]}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />

      {/* Airplane sticker */}
      <View style={[abs(41, 18), styles.circle(44), styles.centered, { backgroundColor: "#7685A6", borderWidth: 3, borderColor: colors.white }]}>
        <PlaneIcon size={20} color="#FFFFFF" />
      </View>

      <FlagUS size={48} rotate={8} style={abs(304, 62)} />
      <FlagUK size={34} rotate={-8} style={abs(339, 135)} />

      {/* Flight badge */}
      <Glass style={abs(13, 296, { width: 184, paddingHorizontal: 13, paddingVertical: 12, gap: 8 })}>
        <View style={[styles.row, { justifyContent: "space-between" }]}>
          <Text style={styles.airport}>LHE</Text>
          <PlaneIcon size={16} color={colors.primary} />
          <Text style={styles.airport}>JFK</Text>
        </View>
        <View style={[styles.row, { gap: 6 }]}>
          <View style={[styles.circle(14), styles.centered, { backgroundColor: "#18B26B" }]}>
            <Svg width={9} height={9} viewBox="0 0 10 10">
              <Path d="M2 5.2l2 2 4-4.4" stroke="#FFFFFF" strokeWidth={1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </View>
          <Text style={styles.visaLabel}>Student Visa · Fall Intake</Text>
        </View>
      </Glass>

      {/* Band 7.5 ring */}
      <View style={[abs(244, 271), styles.circle(102), styles.centered, { backgroundColor: colors.white }, shadows.soft]}>
        <Svg width={84} height={84} viewBox="0 0 84 84" style={{ position: "absolute", left: 9, top: 9 }}>
          <Circle cx={42} cy={42} r={RING_R} stroke={colors.primary} strokeOpacity={0.18} strokeWidth={6} fill="none" />
          <Circle
            cx={42}
            cy={42}
            r={RING_R}
            stroke={colors.primary}
            strokeWidth={6}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${RING_C * (BAND / 9)} ${RING_C}`}
            transform="rotate(-90 42 42)"
          />
        </Svg>
        <Text style={styles.bandLabel}>Band</Text>
        <Text style={styles.bandScore}>{BAND.toFixed(1)}</Text>
      </View>
    </>
  );
}

function PlaneIcon({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M21 15.5v-1.9l-8-5V3.5a1.5 1.5 0 0 0-3 0v5.1l-8 5v1.9l8-2.5v5.4l-2 1.5V21l3.5-1 3.5 1v-1.6l-2-1.5V13l8 2.5z"
        fill={color}
        transform="rotate(90 12 12)"
      />
    </Svg>
  );
}

const styles = {
  ...StyleSheet.create({
    centered: { alignItems: "center", justifyContent: "center" },
    row: { flexDirection: "row", alignItems: "center", gap: 6 },
    waveRow: { flexDirection: "row", alignItems: "center", gap: 5.2 },
    glass: {
      backgroundColor: "rgba(255,255,255,0.72)",
      borderWidth: 1,
      borderColor: "rgba(255,255,255,0.9)",
      borderRadius: 20,
      ...shadows.card,
    },
    liveLabel: { fontFamily: fonts.heading, fontSize: 11, color: "rgba(11,27,77,0.7)" },
    quote: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 19, color: colors.textPrimary },
    accentLabel: { fontFamily: fonts.heading, fontSize: 15, color: colors.textPrimary },
    time: { fontFamily: fonts.body, fontSize: 14, color: "#5B6785" },
    airport: { fontFamily: fonts.brand, fontSize: 19, color: colors.textPrimary },
    visaLabel: { fontFamily: fonts.heading, fontSize: 11, color: "#45506D" },
    bandLabel: { fontFamily: fonts.heading, fontSize: 11, color: "#45506D", marginBottom: -4 },
    bandScore: { fontFamily: fonts.brand, fontSize: 30, color: colors.textPrimary },
  }),
  circle: (size: number) => ({ width: size, height: size, borderRadius: size / 2 }),
};
