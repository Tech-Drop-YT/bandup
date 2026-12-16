import { useState } from "react";
import { Alert, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SvgXml } from "react-native-svg";
import { Button } from "@/components/Button";
import { HOME_ICONS, PRACTICE_ICONS } from "@/components/tabs/tabIcons";
import { deleteAccount } from "@/lib/backend";
import { pickExamDate } from "@/lib/examDate";
import { PlanEditSheet, type PlanField } from "@/components/profile/PlanEditSheet";
import type { ReplanResult } from "@/lib/studyPlan";
import { BadgeGrid } from "@/components/badges/BadgeGrid";
import { useBadges } from "@/lib/useBadges";
import { useDashboard } from "@/lib/dashboard";
import { useDiagnosticStore } from "@/store/useDiagnosticStore";
import { useProAccess } from "@/lib/revenuecat";
import { PAYWALL_ENABLED } from "@/config/flags";
import { useAuthStore } from "@/store/useAuthStore";
import { daysUntil, formatExamDate, useOnboardingStore } from "@/store/useOnboardingStore";
import { colors, fonts } from "@/theme/tokens";

const SUBSCRIPTIONS_URL = "https://play.google.com/store/account/subscriptions";

/**
 * Profile tab. No Figma frame exists yet, so it reuses the Progress / Practice styles:
 * 28px Nunito title, white 20px cards with the #D6E1F5 lip, Home's stat chips.
 */
export default function ProfileTab() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const profile = useAuthStore((s) => s.profile);
  const signOut = useAuthStore((s) => s.signOut);
  const onboarding = useOnboardingStore();
  const { status } = useProAccess();
  const [busy, setBusy] = useState<"signout" | "delete" | null>(null);
  const [editing, setEditing] = useState<PlanField | null>(null);
  const [planNote, setPlanNote] = useState<string | null>(null);
  const onPlanSaved = (r: ReplanResult) =>
    setPlanNote(r === "now" ? "Saved. Today's plan on Home is rebuilt around it." : "Saved. You've already started today's plan, so the change starts tomorrow.");

  const name = profile?.full_name ?? (user?.user_metadata?.full_name as string | undefined) ?? "BandUp learner";
  const email = profile?.email ?? user?.email ?? "";
  const target = profile?.target_band != null ? Number(profile.target_band) : onboarding.targetBand;
  const examDate = profile?.exam_date ?? onboarding.examDate;
  const minutes = profile?.daily_minutes ?? onboarding.dailyMinutes;
  const testType = (profile?.test_type ?? onboarding.module) === "general" ? "General Training" : "Academic";
  const streak = profile?.streak_count ?? 0;
  const credits = profile?.speaking_credits ?? 0;
  const { attempts, mocks } = useDashboard();
  const localScores = useDiagnosticStore((s) => s.scores);
  const diagnosticDone = localScores != null || profile?.diagnostic_completed_at != null || attempts.some((a) => a.mode === "diagnostic");
  // Read-only here (ready=false): Home records new badges so it can celebrate them.
  const badges = useBadges(user?.id ?? null, { attempts, mocks, streak, diagnosticDone, target }, false);
  const earnedCount = badges.rows.filter((r) => r.earned).length;

  const expires = profile?.plan_expires_at ? new Date(profile.plan_expires_at) : null;
  const daysLeft = expires ? Math.max(0, Math.ceil((expires.getTime() - Date.now()) / 86400000)) : null;
  const planLabel =
    status === "pro" ? "BandUp Pro" : status === "trial" ? `Free trial${daysLeft != null ? ` · ${daysLeft} ${daysLeft === 1 ? "day" : "days"} left` : ""}` : "No active plan";

  const onSignOut = async () => {
    setBusy("signout");
    try {
      await signOut();
      router.replace("/welcome");
    } finally {
      setBusy(null);
    }
  };

  const onDelete = () => {
    Alert.alert(
      "Delete your account?",
      "This permanently deletes your BandUp account, scores, recordings and Mistake Vault. Cancel any Google Play subscription separately.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setBusy("delete");
            try {
              await deleteAccount();
              await signOut();
              router.replace("/welcome");
            } catch (e) {
              Alert.alert("Couldn't delete your account", (e as Error).message);
            } finally {
              setBusy(null);
            }
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            Profile
          </Text>
        </View>

        {/* Identity */}
        <Card>
          <View style={styles.identity}>
            {profile?.avatar_url ? (
              <Image source={{ uri: profile.avatar_url }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarFallback]}>
                <Text style={styles.avatarInitial}>{(name.trim()[0] ?? "B").toUpperCase()}</Text>
              </View>
            )}
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.name} numberOfLines={1}>
                {name}
              </Text>
              {email ? (
                <Text style={styles.email} numberOfLines={1}>
                  {email}
                </Text>
              ) : null}
              <View style={[styles.planPill, status === "expired" && { backgroundColor: colors.chip }]}>
                <SvgXml xml={PRACTICE_ICONS.credit} width={13} height={13} />
                <Text style={[styles.planText, status === "expired" && { color: colors.chipInk }]}>{planLabel}</Text>
              </View>
            </View>
          </View>
        </Card>

        {/* Stats */}
        <View style={styles.stats}>
          <Stat icon={HOME_ICONS.flag} value={target.toFixed(1)} label="Target band" />
          <Stat icon={HOME_ICONS.flame} value={`${streak}`} label="Day streak" />
          <Stat icon={HOME_ICONS.bolt} value={`${credits}`} label="AI credits" />
        </View>

        {/* Study plan */}
        <Text style={styles.section}>Study plan</Text>
        <Card padded={false}>
          <Row label="Test type" value={testType} />
          <Row label="Target band" value={`Band ${target.toFixed(1)}`} onPress={() => setEditing("target")} />
          <Row label="Exam date" value={examDate ? `${formatExamDate(examDate)} · ${Math.max(0, daysUntil(examDate))} days` : "Set a date"} onPress={() => pickExamDate(examDate ?? null)} />
          <Row label="Daily goal" value={`${minutes} min a day`} onPress={() => setEditing("minutes")} last />
        </Card>
        {planNote ? (
          <Text style={styles.planNote} accessibilityLiveRegion="polite">
            {planNote}
          </Text>
        ) : null}

        {/* Badges */}
        <Text style={styles.section}>{`Badges · ${earnedCount} of ${badges.rows.length}`}</Text>
        <Card>
          <BadgeGrid rows={badges.rows} stats={badges.stats} />
        </Card>

        {/* Account */}
        <Text style={styles.section}>Account</Text>
        <Card padded={false}>
          <Row label="Notifications" value="Phone settings" onPress={() => void Linking.openSettings()} />
          <Row label="Manage subscription" value="Google Play" onPress={() => void Linking.openURL(SUBSCRIPTIONS_URL)} last={status === "expired" || !PAYWALL_ENABLED} />
          {status === "expired" || !PAYWALL_ENABLED ? null : <Row label="See plans" value="BandUp Pro" onPress={() => router.push("/paywall")} last />}
        </Card>

        <View style={{ gap: 12, marginTop: 4 }}>
          <Button label={busy === "signout" ? "Signing out…" : "Sign out"} variant="secondary" disabled={busy != null} onPress={onSignOut} testID="profile-signout" />
          <Pressable onPress={onDelete} disabled={busy != null} accessibilityRole="button" style={styles.deleteBtn} hitSlop={6}>
            <Text style={styles.deleteText}>{busy === "delete" ? "Deleting…" : "Delete account"}</Text>
          </Pressable>
        </View>
      </ScrollView>
      <PlanEditSheet field={editing} target={target} minutes={Number(minutes)} onClose={() => setEditing(null)} onSaved={onPlanSaved} />
    </View>
  );
}

function Card({ children, padded = true }: { children: React.ReactNode; padded?: boolean }) {
  return (
    <View style={styles.cardLip}>
      <View style={[styles.card, padded && { padding: 16 }]}>{children}</View>
    </View>
  );
}

function Stat({ icon, value, label }: { icon: string; value: string; label: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <SvgXml xml={icon} width={16} height={16} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Row({ label, value, onPress, last }: { label: string; value: string; onPress?: () => void; last?: boolean }) {
  const body = (
    <View style={[styles.row, !last && styles.rowDivider]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.rowRight}>
        <Text style={styles.rowValue} numberOfLines={1}>
          {value}
        </Text>
        {onPress ? <SvgXml xml={PRACTICE_ICONS.chevron} width={16} height={16} /> : null}
      </View>
    </View>
  );
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.sheet },
  content: { paddingHorizontal: 20, paddingBottom: 120, gap: 14 },
  header: { height: 34, justifyContent: "center" },
  title: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.28, color: colors.ink },

  cardLip: { borderRadius: 20, backgroundColor: colors.track, paddingBottom: 3 },
  card: { borderRadius: 20, borderWidth: 1, borderColor: colors.track, backgroundColor: colors.surface, overflow: "hidden" },

  identity: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatar: { width: 64, height: 64, borderRadius: 32 },
  avatarFallback: { backgroundColor: colors.primaryTint, alignItems: "center", justifyContent: "center" },
  avatarInitial: { fontFamily: fonts.heading, fontSize: 26, color: colors.primary },
  name: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 24, letterSpacing: -0.5, color: colors.ink },
  email: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, letterSpacing: -0.28, color: colors.textSecondary },
  planPill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: colors.primaryTint },
  planText: { fontFamily: fonts.headingMedium, fontSize: 12, lineHeight: 14, letterSpacing: -0.24, color: colors.primary },

  stats: { flexDirection: "row", gap: 12 },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, gap: 4 },
  statValue: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 24, color: colors.ink, marginTop: 2 },
  statLabel: { fontFamily: fonts.headingMedium, fontSize: 12, lineHeight: 13, letterSpacing: -0.24, color: colors.textSubtle },

  section: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 24, letterSpacing: -0.5, color: colors.inkDeep, marginTop: 4 },
  row: { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.chip },
  rowLabel: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: colors.ink },
  rowRight: { flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 6 },
  rowValue: { flexShrink: 1, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, letterSpacing: -0.28, color: colors.textSecondary },

  planNote: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18, color: colors.successDeep, marginTop: -4, paddingHorizontal: 4 },
  deleteBtn: { alignSelf: "center", paddingVertical: 8 },
  deleteText: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, color: "#DC2626" },
});
