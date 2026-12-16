import * as Speech from "expo-speech";

/**
 * The AI voice used when a Listening test has no recording yet. Instead of one flat
 * Speech.speak() over the whole script, it:
 * - picks the best English voice on the phone (network / enhanced en-GB first),
 * - reads one sentence at a time with short pauses (350-600 ms),
 * - gives a second speaker a different voice or a slightly higher pitch.
 * A recorded MP3 (tests_bank.audio_url) always wins over this.
 */

/** speaker: 0/1 voice slot; name: the script label (lower case), "narrator" before any label. */
export type Segment = { speaker: number; name: string; text: string; pauseAfterMs: number };
type VoicePair = { a: string | undefined; b: string | undefined; language: string };

const RATE = 0.94;
const PITCH = [1.0, 1.08];
const PAUSE_SENTENCE = 350;
const PAUSE_PARAGRAPH = 450;
const PAUSE_SPEAKER = 600;

let voicesPromise: Promise<VoicePair> | null = null;

function scoreVoice(v: Speech.Voice): number {
  const id = `${v.identifier} ${v.name}`.toLowerCase();
  const lang = v.language.toLowerCase().replace("_", "-");
  let s = 0;
  if (lang.startsWith("en-gb")) s += 4;
  else if (lang.startsWith("en-us")) s += 3;
  else if (lang.startsWith("en-au") || lang.startsWith("en-ie")) s += 2;
  else if (lang.startsWith("en")) s += 1;
  else return -100;
  if (v.quality === Speech.VoiceQuality.Enhanced) s += 3;
  // Android neural voices are named like "en-gb-x-gbb-network"; "local" ones are the robotic offline set.
  if (id.includes("network")) s += 3;
  if (id.includes("local")) s -= 1;
  if (id.includes("legacy") || id.includes("compact")) s -= 2;
  return s;
}

/** Finds the two best English voices once and caches them. Call it when the screen opens. */
export function preloadVoices(): Promise<VoicePair> {
  if (!voicesPromise) {
    voicesPromise = Speech.getAvailableVoicesAsync()
      .then((all) => {
        const ranked = all.filter((v) => scoreVoice(v) > 0).sort((x, y) => scoreVoice(y) - scoreVoice(x));
        const a = ranked[0];
        // Second speaker: a different voice in the same accent if there is one.
        const b = ranked.find((v) => v.identifier !== a?.identifier && v.language === a?.language) ?? ranked.find((v) => v.identifier !== a?.identifier);
        console.log("[voice] using", a?.identifier ?? "system default", "/", b?.identifier ?? "same voice");
        return { a: a?.identifier, b: b?.identifier, language: a?.language ?? "en-GB" };
      })
      .catch((error) => {
        console.warn("[voice] could not list voices", error);
        return { a: undefined, b: undefined, language: "en-GB" };
      });
  }
  return voicesPromise;
}

/** "Name:" at the start of a line: "Clara:", "Student 1:", "Sarah-Jane:", "Speaker A:". Shared with scriptTimeline. */
export const SPEAKER_LABEL = /^\s*([A-Z][A-Za-z0-9.'\- ]{0,24})\s*:\s*/;

/**
 * Splits a script into sentences. Lines that start with "Name:" are speaker turns:
 * the label is not read out, and the 2nd, 4th... different speaker gets the second voice.
 */
export function splitScript(script: string): Segment[] {
  const speakers: string[] = [];
  const out: Segment[] = [];
  let current = 0;
  let currentName = "narrator";
  const paragraphs = script.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  for (const para of paragraphs) {
    let body = para;
    const m = para.match(SPEAKER_LABEL);
    let changed = false;
    if (m) {
      const name = m[1].trim().toLowerCase();
      let idx = speakers.indexOf(name);
      if (idx < 0) idx = speakers.push(name) - 1;
      changed = out.length > 0 && idx % 2 !== current;
      current = idx % 2;
      currentName = name;
      body = para.slice(m[0].length);
    }
    if (changed && out.length) out[out.length - 1].pauseAfterMs = PAUSE_SPEAKER;
    const sentences = body.match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) ?? [body];
    for (const s of sentences) {
      const text = s.trim();
      if (text) out.push({ speaker: current, name: currentName, text, pauseAfterMs: PAUSE_SENTENCE });
    }
    if (out.length) out[out.length - 1].pauseAfterMs = Math.max(out[out.length - 1].pauseAfterMs, PAUSE_PARAGRAPH);
  }
  return out;
}

/** Rough reading time in seconds, pauses included. */
export function estimateSeconds(script: string): number {
  const segs = splitScript(script);
  const words = script.split(/\s+/).filter(Boolean).length;
  return Math.max(15, Math.round(words / (2.5 * RATE) + segs.reduce((n, s) => n + s.pauseAfterMs, 0) / 1000));
}

export type SpeechHandle = { stop: () => void };

/**
 * Reads the script sentence by sentence. onDone fires once, after the last sentence
 * (or after a failure, so the test never hangs).
 */
export function speakScript(
  script: string,
  opts: { onStart?: () => void; onDone: () => void; /** A sentence starts (its speaker's label, see Segment.name), or null in the pause after it. */ onSpeaker?: (name: string | null) => void },
): SpeechHandle {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    opts.onDone();
  };
  const segments = splitScript(script);

  void (async () => {
    const voices = await preloadVoices();
    await Speech.stop();
    const say = (i: number, fallback: boolean) => {
      if (stopped) return;
      if (i >= segments.length) return done();
      const seg = segments[i];
      const voice = fallback ? undefined : seg.speaker === 1 ? (voices.b ?? voices.a) : voices.a;
      // Same voice for both speakers: tell them apart by pitch.
      const pitch = seg.speaker === 1 && voices.b == null ? PITCH[1] : seg.speaker === 1 ? 1.02 : PITCH[0];
      const began = Date.now();
      Speech.speak(seg.text, {
        voice,
        language: voice ? undefined : "en-GB",
        rate: RATE,
        pitch,
        volume: 1.0,
        onStart: () => {
          if (i === 0) opts.onStart?.();
          opts.onSpeaker?.(seg.name);
        },
        onDone: () => {
          if (stopped) return;
          // A sentence that "finished" instantly means the chosen voice isn't installed: use the default.
          if (!fallback && voice && Date.now() - began < 150 && seg.text.length > 20) return say(i, true);
          opts.onSpeaker?.(null);
          timer = setTimeout(() => say(i + 1, fallback), seg.pauseAfterMs);
        },
        onError: (e) => {
          console.warn("[voice] sentence failed", e);
          if (!fallback) return say(i, true);
          opts.onSpeaker?.(null);
          timer = setTimeout(() => say(i + 1, true), seg.pauseAfterMs);
        },
      });
    };
    say(0, false);
  })().catch((error) => {
    console.warn("[voice] AI voice failed", error);
    done();
  });

  return {
    stop: () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      opts.onSpeaker?.(null);
      void Speech.stop();
    },
  };
}
