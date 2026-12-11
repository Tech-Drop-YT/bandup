import { StyleSheet, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { KiloHead } from "@/components/mascot/KiloHead";
import { Sparkle } from "@/components/Sparkle";
import { colors } from "@/theme/tokens";

const SIZE = 168;
const STROKE = 8;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;

/** Kilo in a white circular badge with sparkles; optional progress arc (0-1). */
export function KiloBadge({ progress }: { progress?: number }) {
  return (
    <View style={styles.wrap}>
      <View style={[styles.sparkle, { left: 6, top: 18 }]}>
        <Sparkle size={20} color={colors.accentYellow} />
      </View>
      <View style={[styles.sparkle, { right: 22, top: 10 }]}>
        <Sparkle size={12} color={colors.accentYellow} />
      </View>
      <View style={[styles.sparkle, { right: 8, top: 52 }]}>
        <Sparkle size={14} color={colors.primary} />
      </View>
      <View style={styles.ring}>
        {progress != null ? (
          <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
            <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke={colors.track} strokeWidth={STROKE} fill="none" />
            <Circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              stroke={colors.textPrimary}
              strokeWidth={STROKE}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${C * Math.max(0, Math.min(1, progress))} ${C}`}
              transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
            />
          </Svg>
        ) : null}
        <View style={styles.inner}>
          <KiloHead width={104} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: SIZE + 60, height: SIZE + 10, alignItems: "center", justifyContent: "center", alignSelf: "center" },
  sparkle: { position: "absolute" },
  ring: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: "rgba(255,255,255,0.6)", alignItems: "center", justifyContent: "center" },
  inner: { width: SIZE - 34, height: SIZE - 34, borderRadius: (SIZE - 34) / 2, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
});
