/**
 * Who is talking when, for the animated Listening scene.
 * A script's "Name:" lines are speaker turns. Each turn gets a slice of the recording in
 * proportion to its length (plus a short gap at each speaker change), which is close
 * enough for the right character to be talking on screen.
 */
import data from "@/content/listening/scripts.json";
import type { CastId } from "@/components/cast/cast";
import { SPEAKER_LABEL } from "@/lib/listeningVoice";

type ScriptEntry = { script: string; voices?: Record<string, string> };
const TESTS = data.tests as Record<string, ScriptEntry>;


export type Turn = { speaker: string; text: string; start: number; end: number };
export type Timeline = { speakers: string[]; turns: Turn[]; cast: Record<string, CastId> };

const FEMALE = new Set(
  "woman receptionist girl mother mum lady she clara helen emma sarah anna maria sophie lucy emily olivia jane kate amy julia laura rachel hannah grace chloe mia zoe ella ruth alice nina leila priya fatima aisha mary linda susan karen lisa amanda jessica megan beth".split(" "),
);
const MALE = new Set(
  "man boy father dad sir he daniel tom james john david michael peter paul mark simon adam ben jack harry oliver sam alex chris tony mike steve robert richard ahmed omar ali raj ravi tomas carlos luke ryan kevin brian matt".split(" "),
);

function genderOfName(name: string): "f" | "m" | null {
  const first = name.toLowerCase().split(/\s+/)[0];
  if (FEMALE.has(first)) return "f";
  if (MALE.has(first)) return "m";
  return null;
}

function genderOfVoice(voice: string | undefined): "f" | "m" | null {
  if (!voice) return null;
  if (/^[ab]f_/.test(voice)) return "f";
  if (/^[ab]m_/.test(voice)) return "m";
  return null;
}

/** A narrator who introduces themselves ("My name is Clara", "I'm Helen Marsh"). */
function introducedName(script: string): string | null {
  const m = script.match(/\b(?:[Mm]y name is|I'm|I am)\s+([A-Z][a-z]+)/);
  return m ? m[1] : null;
}

export function buildTimeline(testId: string, script: string): Timeline {
  const entry = TESTS[testId];
  const turns: { speaker: string; text: string }[] = [];
  // Unlabelled lines continue the last speaker (as the phone voice reads them); before any label it's the narrator.
  let current = "narrator";
  for (const raw of script.split(/\n+/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(SPEAKER_LABEL);
    if (m) current = m[1].trim().toLowerCase();
    const speaker = current;
    const text = m ? line.slice(m[0].length) : line;
    const last = turns[turns.length - 1];
    if (last && last.speaker === speaker) last.text += ` ${text}`;
    else turns.push({ speaker, text });
  }
  const found = [...new Set(turns.map((t) => t.speaker))];
  // No script (audio-only test): one narrator still stands on the stage.
  const speakers = found.length ? found : ["narrator"];

  // Cast: speakers whose voice or name tells us who they are pick first, the rest fill in.
  const cast: Record<string, CastId> = {};
  const used = new Set<CastId>();
  const gender = (s: string) => genderOfVoice(entry?.voices?.[s]) ?? genderOfName(s === "narrator" ? (introducedName(script) ?? "") : s);
  const take = (s: string, wanted: CastId | null) => {
    const pick = wanted && !used.has(wanted) ? wanted : ((["mira", "theo", "kilo"] as CastId[]).find((c) => !used.has(c)) ?? "kilo");
    used.add(pick);
    cast[s] = pick;
  };
  // Only the first three stand on the stage (TalkingScene); any others borrow Kilo.
  const onStage = speakers.slice(0, 3);
  for (const s of onStage) {
    const g = gender(s);
    if (g) take(s, g === "m" ? "theo" : "mira");
  }
  for (const s of onStage) if (!cast[s]) take(s, null);
  for (const s of speakers.slice(3)) cast[s] = "kilo";

  // Time slices by length; a speaker change costs about half a second of silence.
  const GAP = 12;
  const weights = turns.map((t, i) => t.text.length + (i > 0 ? GAP : 0));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  let at = 0;
  const timed: Turn[] = turns.map((t, i) => {
    const start = (at + (i > 0 ? GAP : 0)) / total;
    at += weights[i];
    return { ...t, start, end: at / total };
  });
  return { speakers, turns: timed, cast };
}

/** The speaker at a point of the recording (0..1), or null in a gap between turns. */
export function speakerAt(timeline: Timeline, progress: number): string | null {
  for (const t of timeline.turns) if (progress >= t.start && progress < t.end) return t.speaker;
  return null;
}

/** A readable label: "receptionist" -> "Receptionist". */
export function speakerLabel(speaker: string): string {
  return speaker.replace(/\b\w/g, (c) => c.toUpperCase());
}
