import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Button } from "@/components/Button";
import { KiloHead } from "@/components/mascot/KiloHead";
import { humanizeTag, type Module } from "@/lib/dashboard";
import type { DrillSource } from "@/lib/drills/types";
import type { Report } from "@/store/useReportStore";
import { colors, fonts, radius } from "@/theme/tokens";

export type DrillParams = { tag?: string | null; module?: Module | null; attempt?: string | null; source: DrillSource; roadmap?: number };

/** Opens a Fix-it lesson. */
export function openDrill(p: DrillParams) {
  const params: Record<string, string> = { source: p.source };
  if (p.tag) params.tag = p.tag;
  if (p.module) params.module = p.module;
  if (p.attempt) params.attempt = p.attempt;
  if (p.roadmap != null) params.roadmap = String(p.roadmap);
  router.push({ pathname: "/drill", params });
}

function mostCommon(list: string[]): string | null {
  const counts = new Map<string, number>();
  for (const v of list) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** What a report's Fix-it lesson should practise, or null when there's nothing to fix. */
export function drillForReport(report: Report): { module: Module; tag: string | null; count: number } | null {
  if (report.kind === "objective") {
    const wrong = report.result.review.filter((r) => !r.isCorrect);
    return wrong.length ? { module: report.module, tag: mostCommon(wrong.map((r) => r.skill_tag).filter(Boolean)), count: wrong.length } : null;
  }
  if (report.kind === "writing" || report.kind === "speaking") {
    const d = report.data;
    if (!d.is_valid_attempt) return null;
    const count = Math.max(d.vault_items?.length ?? 0, report.kind === "writing" ? (report.data.line_by_line_errors?.length ?? 0) : (report.data.grammar_and_vocab_fixes?.length ?? 0));
    return count ? { module: report.kind, tag: d.top_weakness_tag ?? null, count } : null;
  }
  return null;
}

/** Label of the report's Fix-it button. */
export function fixItLabel(count: number): string {
  return count === 1 ? "Fix this mistake with a drill" : `Fix my ${count} mistakes with a drill`;
}

/** "Fix these mistakes" call to action at the end of a report. */
export function FixItCard({ report, attemptId }: { report: Report; attemptId: string }) {
  const plan = drillForReport(report);
  if (!plan) return null;
  const focus = plan.tag ? humanizeTag(plan.tag.replace(/^(writing|speaking|reading|listening)_/, "")) : "your mistakes";
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <KiloHead width={58} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={styles.kicker}>FIX-IT DRILL · 4 MIN</Text>
          <Text style={styles.title}>Fix {plan.count === 1 ? "this mistake" : `these ${plan.count} mistakes`} now</Text>
          <Text style={styles.body}>Bite-size exercises on {focus}, while it's fresh.</Text>
        </View>
      </View>
      <Button
        label="Start Fix-it drill"
        onPress={() => openDrill({ source: "report", module: plan.module, tag: plan.tag, attempt: report.saved && !attemptId.startsWith("local-") ? attemptId : null })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.primaryTint, borderRadius: radius.card, borderWidth: 1, borderColor: colors.accentSky, padding: 16, gap: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  kicker: { fontFamily: fonts.heading, fontSize: 11, letterSpacing: 0.8, color: colors.primary },
  title: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 23, color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.textBody },
});
