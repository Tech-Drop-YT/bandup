import { Image, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { AwardIcon, BookIcon, BriefcaseIcon, CapIcon, GlobeIcon, PlaneSmallIcon, SparkIcon } from "@/components/icons";
import { OnboardingLayout } from "@/components/onboarding/OnboardingLayout";
import { FeatureChip, Pill, Radio, Selectable, type ChipTone } from "@/components/onboarding/Selectable";
import { useOnboardingStore, type TargetBand } from "@/store/useOnboardingStore";
import { colors, fonts } from "@/theme/tokens";

type Feature = { label: string; Icon: typeof BookIcon };
type BandOption = {
  band: TargetBand;
  tag: string;
  tone: ChipTone;
  TagIcon: typeof BookIcon;
  features: Feature[];
  photo: number;
};

const BANDS: BandOption[] = [
  {
    band: 6.0,
    tag: "Foundation",
    tone: "orange",
    TagIcon: BookIcon,
    features: [
      { label: "Colleges", Icon: BookIcon },
      { label: "Core skills", Icon: GlobeIcon },
    ],
    photo: require("../../assets/images/band-6-0.jpg"),
  },
  {
    band: 6.5,
    tag: "Uni Standard",
    tone: "green",
    TagIcon: CapIcon,
    features: [{ label: "Undergrad & Master’s", Icon: CapIcon }],
    photo: require("../../assets/images/band-6-5.jpg"),
  },
  {
    band: 7.0,
    tag: "Popular",
    tone: "indigo",
    TagIcon: SparkIcon,
    features: [
      { label: "Top Unis", Icon: CapIcon },
      { label: "Skilled Visas", Icon: BriefcaseIcon },
    ],
    photo: require("../../assets/images/band-7-0.jpg"),
  },
  {
    band: 7.5,
    tag: "Honors",
    tone: "sky",
    TagIcon: AwardIcon,
    features: [
      { label: "Medicine", Icon: BookIcon },
      { label: "Law & Grants", Icon: AwardIcon },
    ],
    photo: require("../../assets/images/band-7-5.jpg"),
  },
  {
    band: 8.0,
    tag: "Immigration",
    tone: "indigo",
    TagIcon: PlaneSmallIcon,
    features: [{ label: "Max Express Entry & PR", Icon: PlaneSmallIcon }],
    photo: require("../../assets/images/band-8-0.jpg"),
  },
];

export default function TargetBandStep() {
  const selected = useOnboardingStore((s) => s.targetBand);
  const setTargetBand = useOnboardingStore((s) => s.setTargetBand);

  return (
    <OnboardingLayout step={2} question="What is your target IELTS band?" onContinue={() => router.push("/onboarding/exam-date")} gutter={20}>
      {/* Figma 1:1400: 350-wide cards, 18px apart, 34px below the question. */}
      <View style={{ gap: 18, marginTop: 10 }}>
        {BANDS.map((b) => {
          const isSelected = selected === b.band;
          const label = `Band ${b.band.toFixed(1)}`;
          return (
            <Selectable
              key={b.band}
              selected={isSelected}
              onPress={() => setTargetBand(b.band)}
              accessibilityLabel={`${label}, ${b.tag}: ${b.features.map((f) => f.label).join(", ")}`}
              style={styles.card}
              cardRadius={20}
              borderWidth={2}
              idleBorderColor={colors.surface}
            >
              <View style={styles.photo}>
                <Image source={b.photo} style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} resizeMode="cover" />
              </View>
              <View style={styles.content}>
                <View style={styles.topRow}>
                  <View style={styles.titleRow}>
                    <Text style={styles.title}>{label}</Text>
                    <Pill label={b.tag} tone={b.tone} icon={<b.TagIcon size={11} color={TAG_ICON[b.tone]} />} />
                  </View>
                  <Radio selected={isSelected} />
                </View>
                <View style={styles.features}>
                  {b.features.map((f) => (
                    <FeatureChip key={f.label} label={f.label} icon={<f.Icon size={12} color="#FFFFFF" />} />
                  ))}
                </View>
              </View>
            </Selectable>
          );
        })}
      </View>
    </OnboardingLayout>
  );
}

const TAG_ICON: Record<ChipTone, string> = {
  orange: "#0C0500",
  green: "#047857",
  indigo: "#041078",
  sky: "#075985",
  yellow: "#92400E",
  blue: "#1A47CC",
  gray: "#45506D",
};

const styles = StyleSheet.create({
  card: { flexDirection: "row", gap: 12, overflow: "hidden", minHeight: 96, paddingRight: 12 },
  photo: { width: 89, alignSelf: "stretch", backgroundColor: colors.chip, overflow: "hidden", borderWidth: 1, borderColor: colors.track },
  content: { flex: 1, paddingTop: 14, paddingBottom: 16, gap: 16 },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 9, flexShrink: 1, flexWrap: "wrap" },
  title: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.1, color: colors.inkDeep },
  features: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
});
