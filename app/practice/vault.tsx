import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { Button } from "@/components/Button";
import { ChevronLeft } from "@/components/icons";
import { KiloHead } from "@/components/mascot/KiloHead";
import { ProGate } from "@/components/ProGate";
import { Tap } from "@/components/Tap";
import { humanizeTag } from "@/lib/dashboard";
import { getSupabase } from "@/lib/supabase";
import { useAuthStore } from "@/store/useAuthStore";
import { todayKey } from "@/store/useRoadmapStore";
import { colors, fonts } from "@/theme/tokens";

type Card = {
  id: string;
  module: string;
  item_type: string;
  original_text: string;
  corrected_text: string;
  explanation: string | null;
  skill_tag: string | null;
  repetitions: number;
  sample?: boolean;
};

/** Shown until the student has real mistakes saved, so the deck can be tried straight away. */
const SAMPLE_CARDS: Card[] = [
  { id: "sample-1", module: "writing", item_type: "grammar", original_text: "People who lives in cities has more stress.", corrected_text: "People who live in cities experience more stress.", explanation: "'People' is plural, so the verbs are 'live' and 'experience', not 'lives' and 'has'.", skill_tag: "subject_verb_agreement", repetitions: 0, sample: true },
  { id: "sample-2", module: "writing", item_type: "vocabulary", original_text: "This is a very big problem in nowadays society.", corrected_text: "This is a pressing problem in modern society.", explanation: "'Nowadays' is an adverb and can't describe a noun. 'Pressing' is a stronger word than 'very big'.", skill_tag: "word_choice", repetitions: 1, sample: true },
  { id: "sample-3", module: "speaking", item_type: "fluency", original_text: "Um, I think, like, the city is, uh, good.", corrected_text: "I'd say the city is a great place to live, mainly because…", explanation: "Replace fillers with a short pause, then give a reason straight away.", skill_tag: "filler_words", repetitions: 0, sample: true },
  { id: "sample-4", module: "reading", item_type: "vocabulary", original_text: "Narrow streets stay cool all day.\nYour answer: True", corrected_text: "False", explanation: "The passage says they are cool in the morning but trap heat in the evening. 'All day' contradicts it.", skill_tag: "true_false_not_given", repetitions: 2, sample: true },
];

export default function VaultScreen() {
  return (
    <ProGate>
      <Vault />
    </ProGate>
  );
}

/** Mistake & Vocab Vault: spaced-repetition flashcards from public.mistake_vault (SM-2 via review_vault_item). */
function Vault() {
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const [queue, setQueue] = useState<Card[] | null>(null);
  const [totalSaved, setTotalSaved] = useState(0);
  const [stats, setStats] = useState({ gotIt: 0, again: 0 });
  const [showAll, setShowAll] = useState(false);
  const flip = useSharedValue(0);
  const [flipped, setFlipped] = useState(false);

  const load = useCallback(async () => {
    setQueue(null);
    const sb = getSupabase();
    if (!sb || !userId) {
      setQueue(SAMPLE_CARDS);
      return;
    }
    let q = sb
      .from("mistake_vault")
      .select("id, module, item_type, original_text, corrected_text, explanation, skill_tag, repetitions", { count: "exact" })
      .eq("user_id", userId)
      .eq("is_archived", false)
      .order("due_date", { ascending: true })
      .limit(50);
    if (!showAll) q = q.lte("due_date", todayKey());
    const [{ data, error }, all] = await Promise.all([q, sb.from("mistake_vault").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("is_archived", false)]);
    if (error) console.warn("[vault]", error.message);
    const total = all.count ?? 0;
    setTotalSaved(total);
    setQueue(total === 0 ? SAMPLE_CARDS : ((data ?? []) as Card[]));
  }, [userId, showAll]);

  useEffect(() => {
    void load();
  }, [load]);

  const card = queue?.[0];
  const doFlip = () => {
    const to = flipped ? 0 : 1;
    flip.value = withTiming(to, { duration: 380 });
    setFlipped(!flipped);
  };

  const answer = (gotIt: boolean) => {
    if (!card || !queue) return;
    if (!card.sample) {
      const sb = getSupabase();
      void sb
        ?.rpc("review_vault_item", { p_id: card.id, p_quality: gotIt ? 5 : 1 })
        .then(({ error }) => error && console.warn("[vault] review", error.message));
    }
    setStats((s) => ({ gotIt: s.gotIt + (gotIt ? 1 : 0), again: s.again + (gotIt ? 0 : 1) }));
    // "Review again" puts the card back at the end of this session.
    const rest = queue.slice(1);
    setQueue(gotIt ? rest : [...rest, { ...card, repetitions: 0 }]);
    flip.value = 0;
    setFlipped(false);
  };

  const front = useAnimatedStyle(() => ({ transform: [{ perspective: 1000 }, { rotateY: `${interpolate(flip.value, [0, 1], [0, 180])}deg` }] }));
  const back = useAnimatedStyle(() => ({ transform: [{ perspective: 1000 }, { rotateY: `${interpolate(flip.value, [0, 1], [180, 360])}deg` }] }));

  const sampleMode = queue != null && totalSaved === 0;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/practice"))} accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8} style={styles.back}>
          <ChevronLeft size={20} color={colors.ink} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} accessibilityRole="header">
            Mistake & Vocab Vault
          </Text>
          <Text style={styles.small}>{sampleMode ? "Sample cards · your own mistakes appear after a test" : `${queue?.length ?? 0} due now · ${totalSaved} saved`}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        {queue == null ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 80 }} />
        ) : !card ? (
          <View style={styles.done}>
            <KiloHead width={110} />
            <Text style={styles.doneTitle}>{stats.gotIt + stats.again > 0 ? "Session complete!" : "All caught up"}</Text>
            <Text style={[styles.small, { textAlign: "center" }]}>
              {stats.gotIt + stats.again > 0
                ? `${stats.gotIt} mastered · ${stats.again} to see again soon. Cards come back on the day they're due.`
                : "No cards are due today. New mistakes from your tests land here automatically."}
            </Text>
            <View style={{ alignSelf: "stretch", gap: 10, marginTop: 12 }}>
              {totalSaved > 0 && !showAll ? <Button label="Review all saved cards" onPress={() => setShowAll(true)} /> : null}
              <Button label="Back to Practice" variant="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace("/practice"))} />
            </View>
          </View>
        ) : (
          <>
            <View style={styles.meta}>
              <View style={styles.tag}>
                <Text style={styles.tagText}>
                  {humanizeTag(card.module)} · {humanizeTag(card.skill_tag ?? card.item_type)}
                </Text>
              </View>
              <View style={styles.mastery} accessibilityLabel={`Mastery ${Math.min(4, card.repetitions)} of 4`}>
                {[0, 1, 2, 3].map((k) => (
                  <View key={k} style={[styles.masteryDot, k < card.repetitions && { backgroundColor: colors.success }]} />
                ))}
              </View>
            </View>

            <Tap onPress={doFlip} accessibilityRole="button" accessibilityLabel={flipped ? "Show the mistake" : "Flip to see the Band 8.0 fix"} accessibilityHint="Flips the card">
              <View style={styles.cardBox}>
                <Animated.View style={[styles.face, styles.frontFace, front]} pointerEvents={flipped ? "none" : "auto"}>
                  <Text style={[styles.kicker, { color: colors.error }]}>ORIGINAL MISTAKE</Text>
                  <Text style={styles.cardText}>{card.original_text}</Text>
                  <Text style={styles.hint}>Tap to see the Band 8.0 fix</Text>
                </Animated.View>
                <Animated.View style={[styles.face, styles.backFace, back]} pointerEvents={flipped ? "auto" : "none"}>
                  <Text style={[styles.kicker, { color: "#047857" }]}>BAND 8.0 FIX</Text>
                  <Text style={[styles.cardText, { color: "#065F46" }]}>{card.corrected_text}</Text>
                  {card.explanation ? <Text style={styles.explain}>{card.explanation}</Text> : null}
                </Animated.View>
              </View>
            </Tap>

            <View style={styles.actions}>
              <View style={{ flex: 1 }}>
                <Button label="Review again" variant="secondary" onPress={() => answer(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button label="Got it" onPress={() => answer(true)} />
              </View>
            </View>
            <Text style={[styles.small, { textAlign: "center" }]}>
              {queue.length} card{queue.length === 1 ? "" : "s"} left in this session
            </Text>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.sheet },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingVertical: 10 },
  back: { width: 37, height: 37, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 18, color: colors.textSecondary },
  body: { paddingHorizontal: 20, gap: 16, paddingTop: 8 },
  meta: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  tag: { borderRadius: 999, backgroundColor: "#E0E7FF", paddingVertical: 5, paddingHorizontal: 10 },
  tagText: { fontFamily: fonts.heading, fontSize: 12, color: "#3730A3" },
  mastery: { flexDirection: "row", gap: 4 },
  masteryDot: { width: 18, height: 6, borderRadius: 3, backgroundColor: colors.track },
  cardBox: { height: 340 },
  face: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: 24, padding: 22, gap: 14, justifyContent: "center", backfaceVisibility: "hidden", borderWidth: 1 },
  frontFace: { backgroundColor: colors.surface, borderColor: colors.border },
  backFace: { backgroundColor: "#ECFDF5", borderColor: "#A7F3D0" },
  kicker: { fontFamily: fonts.heading, fontSize: 12, letterSpacing: 0.8 },
  cardText: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 28, color: colors.ink },
  hint: { fontFamily: fonts.body, fontSize: 13, color: colors.textSubtle, marginTop: 8 },
  explain: { fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.textBody },
  actions: { flexDirection: "row", gap: 12 },
  done: { alignItems: "center", gap: 8, paddingTop: 48 },
  doneTitle: { fontFamily: fonts.heading, fontSize: 22, color: colors.ink },
});
