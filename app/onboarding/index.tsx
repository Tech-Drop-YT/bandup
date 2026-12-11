import { Image, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { BriefcaseIcon, CapIcon, StarsIcon } from "@/components/icons";
import { OnboardingLayout } from "@/components/onboarding/OnboardingLayout";
import { Radio, Selectable } from "@/components/onboarding/Selectable";
import { useOnboardingStore, type IeltsModule } from "@/store/useOnboardingStore";
import { colors, fonts } from "@/theme/tokens";

type ModuleOption = {
  id: IeltsModule;
  title: string;
  badge: string;
  Icon: typeof CapIcon;
  subtitle: string;
  photo: number;
};

const OPTIONS: ModuleOption[] = [
  {
    id: "academic",
    title: "IELTS Academic",
    badge: "Study & Uni",
    Icon: CapIcon,
    subtitle: "For university admissions, student visas, and medical or engineering registration.",
    photo: require("../../assets/images/onboarding-academic.jpg"),
  },
  {
    id: "general",
    title: "IELTS General Training",
    badge: "Work & PR",
    Icon: BriefcaseIcon,
    subtitle: "For Express Entry (Canada), PR migration (Australia/NZ), and work visas.",
    photo: require("../../assets/images/onboarding-general.jpg"),
  },
];

export default function ModuleStep() {
  const selected = useOnboardingStore((s) => s.module);
  const setModule = useOnboardingStore((s) => s.setModule);

  return (
    <OnboardingLayout step={1} question="Which IELTS module are you preparing for?" onContinue={() => router.push("/onboarding/target-band")}>
      <View style={{ gap: 18 }}>
        {OPTIONS.map((o) => {
          const isSelected = selected === o.id;
          return (
            <Selectable key={o.id} selected={isSelected} onPress={() => setModule(o.id)} accessibilityLabel={`${o.title}. ${o.subtitle}`} style={styles.card}>
              <View style={styles.photo}>
                <Image source={o.photo} style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} resizeMode="cover" />
              </View>
              <View style={styles.content}>
                <View style={styles.topRow}>
                  <View style={styles.badge}>
                    <View style={styles.badgeIcon}>
                      <o.Icon size={11} color="#FFFFFF" />
                    </View>
                    <Text style={styles.badgeText}>{o.badge}</Text>
                  </View>
                  <Radio selected={isSelected} />
                </View>
                <Text style={styles.title}>{o.title}</Text>
                <Text style={styles.subtitle}>{o.subtitle}</Text>
              </View>
            </Selectable>
          );
        })}

        <View style={styles.note}>
          <View style={styles.noteIcon}>
            <StarsIcon size={16} color={colors.primary} />
          </View>
          <Text style={styles.noteText}>Not sure yet? You can switch between Academic & General anytime in Profile.</Text>
        </View>
      </View>
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", gap: 12, overflow: "hidden", minHeight: 156, paddingRight: 12 },
  photo: { width: 121, alignSelf: "stretch", borderTopLeftRadius: 22, borderBottomLeftRadius: 22, backgroundColor: colors.chip, overflow: "hidden" },
  content: { flex: 1, paddingTop: 14, paddingBottom: 16, gap: 4 },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  badge: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.chip, borderRadius: 999, paddingVertical: 2, paddingLeft: 2, paddingRight: 10 },
  badgeIcon: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.textBody, alignItems: "center", justifyContent: "center" },
  badgeText: { fontFamily: fonts.heading, fontSize: 12, color: colors.textBody },
  title: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, color: colors.textPrimary },
  subtitle: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  note: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.surface, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border },
  noteIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: colors.primaryTint, alignItems: "center", justifyContent: "center" },
  noteText: { flex: 1, fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.textBody },
});
