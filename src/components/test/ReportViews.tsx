import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ScoringHero } from "@/components/diagnostic/ScoringHero";
import { KiloSays } from "@/components/cast/KiloSays";
import type { Gesture, Mood } from "@/components/cast/cast";
import { useAuthStore } from "@/store/useAuthStore";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import { Tap } from "@/components/Tap";
import { humanizeTag } from "@/lib/dashboard";
import type { SpeakingReport, WritingReport } from "@/lib/backend";
import type { Report } from "@/store/useReportStore";
import { colors, fonts } from "@/theme/tokens";
import { fmtClock } from "./TestShell";

const MODULE_LABEL = { listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking" } as const;
const MODULE_COLOR = { listening: "#2F6BFF", reading: "#12B886", writing: "#FF8A00", speaking: "#7C5CFF" } as const;
const GOOD = "#047857";
const GOOD_BG = "#ECFDF5";
const BAD = "#B91C1C";
const BAD_BG = "#FEF2F2";

export function Hero({ band, label, sub }: { band: number; label: string; sub?: string }) {
  return (
    <View style={styles.hero}>
      <ScoringHero band={null} progress={band / 9} />
      <Text style={styles.heroBand} accessibilityLabel={`Band ${band.toFixed(1)}`}>
        Band {band.toFixed(1)}
      </Text>
      <Text style={styles.heroLabel}>{label}</Text>
      {sub ? <Text style={styles.heroSub}>{sub}</Text> : null}
      <KiloReaction band={band} />
    </View>
  );
}

/** Kilo reacts to the band against the student's own target. */
function KiloReaction({ band }: { band: number }) {
  const profileTarget = useAuthStore((s) => s.profile?.target_band);
  const localTarget = useOnboardingStore((s) => s.targetBand);
  const target = profileTarget != null ? Number(profileTarget) : localTarget;
  const gap = target - band;
  const r: { mood: Mood; gesture: Gesture; text: string } =
    band <= 0
      ? { mood: "calm", gesture: "none", text: "Tough one, and that's fine. Every mistake below turns into a drill, so this is exactly how you climb." }
      : gap <= 0
        ? { mood: "cheer", gesture: "cheer", text: `Band ${band.toFixed(1)}! That's your target level. Now let's make it happen every time.` }
        : gap <= 0.5
          ? { mood: "happy", gesture: "wave", text: `So close! Just ${gap.toFixed(1)} off your Band ${target.toFixed(1)} target.` }
          : gap <= 1.5
            ? { mood: "think", gesture: "none", text: `${gap.toFixed(1)} to go for Band ${target.toFixed(1)}. The fixes below are your fastest wins.` }
            : { mood: "calm", gesture: "none", text: `A real starting point. Work through the fixes below and we'll close the ${gap.toFixed(1)} band gap together.` };
  return <KiloSays text={r.text} mood={r.mood} gesture={r.gesture} size={80} style={{ alignSelf: "stretch", marginTop: 12 }} />;
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Section({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Text style={styles.cardTitle}>{title}</Text>
        {right}
      </View>
      {children}
    </View>
  );
}

function Notice({ text, tone = "bad" }: { text: string; tone?: "bad" | "info" }) {
  return (
    <View style={[styles.notice, tone === "info" && { backgroundColor: colors.primaryTint, borderColor: colors.accentSky }]}>
      <Text style={[styles.body, { color: tone === "bad" ? BAD : colors.textBody }]}>{text}</Text>
    </View>
  );
}

function CriteriaCard({ items }: { items: { label: string; band: number; feedback?: string }[] }) {
  return (
    <Section title="Band breakdown">
      {items.map((c) => (
        <View key={c.label} style={{ gap: 6 }}>
          <View style={styles.critRow}>
            <Text style={styles.critLabel}>{c.label}</Text>
            <Text style={styles.critBand}>{c.band.toFixed(1)}</Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${(c.band / 9) * 100}%` }]} />
          </View>
          {c.feedback ? <Text style={styles.small}>{c.feedback}</Text> : null}
        </View>
      ))}
    </Section>
  );
}

// ---------------------------------------------------------------------------

export function ObjectiveReportView({ report }: { report: Extract<Report, { kind: "objective" }> }) {
  const { result } = report;
  const [show, setShow] = useState<"all" | "wrong">("all");
  const items = show === "wrong" ? result.review.filter((r) => !r.isCorrect) : result.review;
  return (
    <>
      <Hero band={result.band} label={`${MODULE_LABEL[report.module]} · ${report.title}`} sub={result.correct === 0 ? "No correct answers, so this scores 0.0." : undefined} />
      <View style={styles.stats}>
        <Stat value={`${result.accuracy}%`} label="Accuracy" />
        <Stat value={`${result.correct}/${result.total}`} label="Correct" />
        <Stat value={report.timeSpent ? fmtClock(report.timeSpent) : "–"} label="Time" />
      </View>
      {!report.saved ? <Notice tone="info" text="Saved on this phone only. Sign in with an active trial to keep it in your Progress." /> : null}
      <Section
        title="Answer review"
        right={
          <View style={styles.seg}>
            {(["all", "wrong"] as const).map((k) => (
              <Tap key={k} onPress={() => setShow(k)} accessibilityRole="tab" accessibilityState={{ selected: show === k }} style={[styles.segItem, show === k && styles.segOn]}>
                <Text style={[styles.segText, show === k && { color: colors.white }]}>{k === "all" ? "All" : "Mistakes"}</Text>
              </Tap>
            ))}
          </View>
        }
      >
        {items.length === 0 ? <Text style={styles.small}>No mistakes. Brilliant work!</Text> : null}
        {items.map((r) => {
          const n = result.review.indexOf(r) + 1;
          return (
            <View key={r.id} style={[styles.review, { borderColor: r.isCorrect ? "#A7F3D0" : "#FECACA" }]}>
              <View style={styles.reviewTop}>
                <View style={[styles.mark, { backgroundColor: r.isCorrect ? GOOD : BAD }]}>
                  <Text style={styles.markText}>{r.isCorrect ? "✓" : "✕"}</Text>
                </View>
                <Text style={[styles.body, { flex: 1 }]}>
                  {n}. {r.prompt}
                </Text>
              </View>
              <View style={styles.answerRow}>
                <View style={[styles.answerBox, { backgroundColor: r.isCorrect ? GOOD_BG : BAD_BG }]}>
                  <Text style={styles.answerLabel}>Your answer</Text>
                  <Text style={[styles.answerText, { color: r.isCorrect ? GOOD : BAD }]}>{r.given || "(blank)"}</Text>
                </View>
                <View style={[styles.answerBox, { backgroundColor: GOOD_BG }]}>
                  <Text style={styles.answerLabel}>Correct answer</Text>
                  <Text style={[styles.answerText, { color: GOOD }]}>{r.correct}</Text>
                </View>
              </View>
              {r.explanation && !r.isCorrect ? <Text style={styles.small}>{r.explanation}</Text> : null}
            </View>
          );
        })}
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------

const WRITING_CRITERIA: { key: keyof WritingReport["criteria_scores"]; label: string }[] = [
  { key: "task_response", label: "Task Response" },
  { key: "coherence_cohesion", label: "Coherence & Cohesion" },
  { key: "lexical_resource", label: "Lexical Resource" },
  { key: "grammar_accuracy", label: "Grammatical Range & Accuracy" },
];

export function WritingReportView({ report }: { report: Extract<Report, { kind: "writing" }> }) {
  const d = report.data;
  const rewrites = (d.inline_rewrites ?? []).filter((r) => r.original_sentence && r.band8_sentence);
  return (
    <>
      <Hero band={d.overall_band} label={`Writing · ${report.title}`} sub={`${d.word_count ?? 0} words`} />
      {!d.is_valid_attempt ? <Notice text={d.message ?? "This answer couldn't be scored."} /> : null}
      {d.word_count_below_minimum ? <Notice tone="info" text="Your answer is under the minimum word count, which lowers Task Response." /> : null}
      <CriteriaCard items={WRITING_CRITERIA.map((c) => ({ label: c.label, band: Number(d.criteria_scores?.[c.key] ?? 0), feedback: d.criteria_feedback?.[c.key] }))} />
      {rewrites.length ? <InlineRewriter items={rewrites} /> : null}
      {d.line_by_line_errors?.length ? (
        <Section title="Mistakes to fix">
          {d.line_by_line_errors.slice(0, 8).map((e, i) => (
            <View key={i} style={{ gap: 4 }}>
              <Text style={[styles.body, styles.strike]}>{e.original_segment}</Text>
              <Text style={[styles.body, { color: GOOD, fontFamily: fonts.heading }]}>{e.corrected_segment}</Text>
              <Text style={styles.small}>
                {humanizeTag(e.error_category)} · {e.explanation}
              </Text>
            </View>
          ))}
        </Section>
      ) : null}
      {d.actionable_next_step ? (
        <Section title="Your next step">
          <Text style={styles.body}>{d.actionable_next_step}</Text>
        </Section>
      ) : null}
      {d.vault_items?.length ? <Notice tone="info" text={`${d.vault_items.length} fixes were added to your Mistake Vault for review.`} /> : null}
    </>
  );
}

/** Band 8.0 Inline Rewriter: the student's weak sentence beside its Band 8.0 upgrade, one at a time. */
export function InlineRewriter({ items }: { items: WritingReport["inline_rewrites"] }) {
  const [i, setI] = useState(0);
  const [view, setView] = useState<"side" | "band8">("side");
  const item = items[Math.min(i, items.length - 1)];
  return (
    <View style={[styles.card, { borderColor: colors.accentSky }]}>
      <View style={styles.cardHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>BAND 8.0 INLINE REWRITER</Text>
          <Text style={styles.cardTitle}>
            Sentence {i + 1} of {items.length}
          </Text>
        </View>
        <View style={styles.seg}>
          {(["side", "band8"] as const).map((k) => (
            <Tap key={k} onPress={() => setView(k)} accessibilityRole="tab" accessibilityState={{ selected: view === k }} style={[styles.segItem, view === k && styles.segOn]}>
              <Text style={[styles.segText, view === k && { color: colors.white }]}>{k === "side" ? "Compare" : "Band 8"}</Text>
            </Tap>
          ))}
        </View>
      </View>
      {view === "side" ? (
        <View style={styles.answerRow}>
          <View style={[styles.answerBox, { backgroundColor: BAD_BG }]}>
            <Text style={styles.answerLabel}>Your sentence</Text>
            <Text style={[styles.body, { color: colors.textBody }]}>{item.original_sentence}</Text>
          </View>
          <View style={[styles.answerBox, { backgroundColor: GOOD_BG }]}>
            <Text style={styles.answerLabel}>Band 8.0</Text>
            <Text style={[styles.body, { color: GOOD, fontFamily: fonts.bodyMedium }]}>{item.band8_sentence}</Text>
          </View>
        </View>
      ) : (
        <View style={[styles.answerBox, { backgroundColor: GOOD_BG }]}>
          <Text style={[styles.body, { color: GOOD, fontFamily: fonts.bodyMedium, fontSize: 16, lineHeight: 24 }]}>{item.band8_sentence}</Text>
        </View>
      )}
      {item.reason ? (
        <Text style={styles.small}>
          <Text style={{ fontFamily: fonts.heading, color: colors.ink }}>Why it's better: </Text>
          {item.reason}
        </Text>
      ) : null}
      {items.length > 1 ? (
        <View style={styles.pager}>
          <Tap onPress={() => setI((x) => Math.max(0, x - 1))} disabled={i === 0} accessibilityRole="button" accessibilityLabel="Previous sentence" style={[styles.pageBtn, i === 0 && { opacity: 0.4 }]}>
            <Text style={styles.pageText}>‹ Previous</Text>
          </Tap>
          <View style={styles.dots}>
            {items.map((_, k) => (
              <View key={k} style={[styles.dot, k === i && { backgroundColor: colors.primary, width: 16 }]} />
            ))}
          </View>
          <Tap
            onPress={() => setI((x) => Math.min(items.length - 1, x + 1))}
            disabled={i >= items.length - 1}
            accessibilityRole="button"
            accessibilityLabel="Next sentence"
            style={[styles.pageBtn, i >= items.length - 1 && { opacity: 0.4 }]}
          >
            <Text style={styles.pageText}>Next ›</Text>
          </Tap>
        </View>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------

const SPEAKING_CRITERIA: { key: keyof SpeakingReport["criteria_scores"]; label: string }[] = [
  { key: "fluency_coherence", label: "Fluency & Coherence" },
  { key: "lexical_resource", label: "Lexical Resource" },
  { key: "grammar_accuracy", label: "Grammatical Range & Accuracy" },
  { key: "pronunciation", label: "Pronunciation" },
];

const DEFAULT_FILLERS = ["um", "uh", "er", "erm", "ah", "like", "you know", "basically", "actually", "i mean", "sort of", "kind of"];

/** Splits a transcript into plain and filler-word pieces so fillers can be highlighted. */
function highlightFillers(text: string, fillers: string[]): { t: string; filler: boolean }[] {
  const words = [...new Set(fillers.map((f) => f.toLowerCase().trim()).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!words.length) return [{ t: text, filler: false }];
  const re = new RegExp(`\\b(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "gi");
  const out: { t: string; filler: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push({ t: text.slice(last, m.index), filler: false });
    out.push({ t: m[0], filler: true });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ t: text.slice(last), filler: false });
  return out;
}

export function SpeakingReportView({ report }: { report: Extract<Report, { kind: "speaking" }> }) {
  const d = report.data;
  const fillers = d.filler_word_analysis;
  const fillerWords = fillers?.words_detected?.length ? fillers.words_detected : Object.keys(fillers?.per_word ?? {}).length ? Object.keys(fillers!.per_word) : DEFAULT_FILLERS;
  const transcripts = d.part_transcripts ?? [];
  return (
    <>
      <Hero band={d.overall_band} label={`Speaking · ${report.title}`} sub={d.words_per_minute ? `${Math.round(d.words_per_minute)} words per minute` : undefined} />
      {!d.is_valid_attempt ? <Notice text={d.message ?? "We couldn't hear enough speech to score this. Your credit was given back."} /> : null}
      <CriteriaCard items={SPEAKING_CRITERIA.map((c) => ({ label: c.label, band: Number(d.criteria_scores?.[c.key] ?? 0), feedback: d.criteria_feedback?.[c.key] }))} />

      {fillers ? (
        <Section title="Filler words" right={<Text style={styles.bigCount}>{fillers.count}</Text>}>
          <View style={styles.chips}>
            {Object.entries(fillers.per_word ?? {}).map(([w, n]) => (
              <View key={w} style={styles.fillerChip}>
                <Text style={styles.fillerText}>
                  “{w}” × {n}
                </Text>
              </View>
            ))}
          </View>
          <Text style={styles.small}>{fillers.count <= 3 ? "Great control. Hardly any fillers." : "Try a short pause instead of a filler word. Silence sounds more confident."}</Text>
        </Section>
      ) : null}

      {transcripts.some((t) => t.transcript) ? (
        <Section title="What you said">
          {transcripts.map((t, i) => (
            <View key={i} style={{ gap: 4 }}>
              <Text style={styles.kicker}>
                PART {t.part} · {t.question}
              </Text>
              <Text style={styles.body}>
                {highlightFillers(t.transcript || "(no speech heard)", fillerWords).map((p, k) =>
                  p.filler ? (
                    <Text key={k} style={styles.fillerMark}>
                      {p.t}
                    </Text>
                  ) : (
                    <Text key={k}>{p.t}</Text>
                  ),
                )}
              </Text>
            </View>
          ))}
        </Section>
      ) : null}

      {d.pronunciation_drill_words?.length ? (
        <Section title="Pronunciation drill">
          {d.pronunciation_drill_words.map((w) => (
            <View key={w.word} style={styles.drill}>
              <Text style={styles.drillWord}>{w.word}</Text>
              <Text style={[styles.small, { flex: 1 }]}>{w.phonetic_tip}</Text>
            </View>
          ))}
        </Section>
      ) : null}

      {d.grammar_and_vocab_fixes?.length ? (
        <Section title="Say it more naturally">
          {d.grammar_and_vocab_fixes.slice(0, 6).map((f, i) => (
            <View key={i} style={styles.answerRow}>
              <View style={[styles.answerBox, { backgroundColor: BAD_BG }]}>
                <Text style={styles.answerLabel}>You said</Text>
                <Text style={styles.body}>{f.spoken_phrase}</Text>
              </View>
              <View style={[styles.answerBox, { backgroundColor: GOOD_BG }]}>
                <Text style={styles.answerLabel}>Band 8.0</Text>
                <Text style={[styles.body, { color: GOOD }]}>{f.natural_upgrade}</Text>
              </View>
            </View>
          ))}
        </Section>
      ) : null}

      {d.actionable_next_step ? (
        <Section title="Your next step">
          <Text style={styles.body}>{d.actionable_next_step}</Text>
        </Section>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------

export function MockReportView({ report }: { report: Extract<Report, { kind: "mock" }> }) {
  const weakest = useMemo(() => [...report.sections].sort((a, b) => a.band - b.band)[0], [report.sections]);
  return (
    <>
      <Hero band={report.overall} label="Full Mock Exam · Overall band" sub="Average of the four skills, rounded the official IELTS way" />
      <Section title="Skill bands">
        <View style={styles.mockGrid}>
          {report.sections.map((s) => (
            <View key={s.module} style={[styles.mockCell, { borderColor: MODULE_COLOR[s.module] }]}>
              <Text style={[styles.kicker, { color: MODULE_COLOR[s.module] }]}>{MODULE_LABEL[s.module].toUpperCase()}</Text>
              <Text style={styles.mockBand}>{s.band.toFixed(1)}</Text>
              {s.note ? <Text style={styles.small}>{s.note}</Text> : null}
            </View>
          ))}
        </View>
      </Section>
      {weakest ? (
        <Section title="Focus next">
          <Text style={styles.body}>
            {MODULE_LABEL[weakest.module]} is your lowest skill at {weakest.band.toFixed(1)}. Raising it by half a band lifts your overall score the most.
          </Text>
        </Section>
      ) : null}
      {!report.saved ? <Notice tone="info" text="Saved on this phone only. Sign in with an active trial to keep it in your Progress." /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", gap: 4, paddingTop: 8 },
  heroBand: { fontFamily: fonts.brand, fontSize: 34, lineHeight: 40, color: colors.ink, marginTop: 10 },
  heroLabel: { fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, color: colors.textBody, textAlign: "center" },
  heroSub: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.textSecondary, textAlign: "center" },
  stats: { flexDirection: "row", gap: 10 },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: 18, paddingVertical: 12, alignItems: "center", gap: 2, borderWidth: 1, borderColor: colors.chip },
  statValue: { fontFamily: fonts.brand, fontSize: 20, color: colors.ink },
  statLabel: { fontFamily: fonts.body, fontSize: 12, color: colors.textSecondary },
  card: { backgroundColor: colors.surface, borderRadius: 24, padding: 16, gap: 12, borderWidth: 1, borderColor: colors.border },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  cardTitle: { fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, color: colors.ink },
  kicker: { fontFamily: fonts.heading, fontSize: 11, lineHeight: 14, letterSpacing: 0.6, color: colors.primary },
  body: { fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.textBody },
  small: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 18, color: colors.textSecondary },
  strike: { color: BAD, textDecorationLine: "line-through" },
  notice: { borderRadius: 16, borderWidth: 1, borderColor: "#FECACA", backgroundColor: BAD_BG, padding: 12 },
  critRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  critLabel: { fontFamily: fonts.heading, fontSize: 14, color: colors.ink, flex: 1 },
  critBand: { fontFamily: fonts.brand, fontSize: 16, color: colors.primary },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.chip, overflow: "hidden" },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
  seg: { flexDirection: "row", backgroundColor: colors.chip, borderRadius: 999, padding: 3 },
  segItem: { borderRadius: 999, paddingVertical: 5, paddingHorizontal: 11 },
  segOn: { backgroundColor: colors.inkDeep },
  segText: { fontFamily: fonts.heading, fontSize: 12, color: colors.chipInk },
  review: { borderRadius: 18, borderWidth: 1, padding: 12, gap: 10 },
  reviewTop: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  mark: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", marginTop: 1 },
  markText: { color: colors.white, fontSize: 12, fontFamily: fonts.heading },
  answerRow: { flexDirection: "row", gap: 8 },
  answerBox: { flex: 1, borderRadius: 12, padding: 10, gap: 3 },
  answerLabel: { fontFamily: fonts.heading, fontSize: 10.5, letterSpacing: 0.4, color: colors.textSecondary, textTransform: "uppercase" },
  answerText: { fontFamily: fonts.heading, fontSize: 14, lineHeight: 19 },
  pager: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  pageBtn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: colors.chip },
  pageText: { fontFamily: fonts.heading, fontSize: 13, color: colors.ink },
  dots: { flexDirection: "row", gap: 5, alignItems: "center" },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.track },
  bigCount: { fontFamily: fonts.brand, fontSize: 24, color: colors.ink },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  fillerChip: { borderRadius: 999, backgroundColor: "#FEF3C7", paddingVertical: 5, paddingHorizontal: 10 },
  fillerText: { fontFamily: fonts.heading, fontSize: 12, color: "#92400E" },
  fillerMark: { backgroundColor: "#FDE68A", color: "#92400E", fontFamily: fonts.bodySemibold },
  drill: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.chip },
  drillWord: { fontFamily: fonts.heading, fontSize: 16, color: "#6D28D9", minWidth: 90 },
  mockGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  mockCell: { width: "47%", flexGrow: 1, borderRadius: 18, borderWidth: 1.5, padding: 12, gap: 4, backgroundColor: colors.surface },
  mockBand: { fontFamily: fonts.brand, fontSize: 28, color: colors.ink },
});
