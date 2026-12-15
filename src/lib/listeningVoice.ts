import * as Speech from "expo-speech";

/**
 * The AI voice used when a Listening test has no recording yet. Instead of one flat
 * Speech.speak() over the whole script, it:
 * - picks the best English voice on the phone (network / enhanced en-GB first),
 * - reads one sentence at a time with short pauses (350-600 ms),
 * - gives a second speaker a different voice or a slightly higher pitch.
 * A recorded MP3 (tests_bank.audio_url) always wins over this.
 */

export type Segment = { speaker: number; text: string; pauseAfterMs: number };
type VoicePair = { a: string | undefined; b: string | undefined; language: string };
type VoiceSet = VoicePair & { ranked: Speech.Voice[] };

const RATE = 0.94;
const PITCH = [1.0, 1.08];
const PAUSE_SENTENCE = 350;
const PAUSE_PARAGRAPH = 450;
const PAUSE_SPEAKER = 600;

let voicesPromise: Promise<VoiceSet> | null = null;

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
export function preloadVoices(): Promise<VoiceSet> {
  if (!voicesPromise) {
    voicesPromise = Speech.getAvailableVoicesAsync()
      .then((all) => {
        const ranked = all.filter((v) => scoreVoice(v) > 0).sort((x, y) => scoreVoice(y) - scoreVoice(x));
        const a = ranked[0];
        // Second speaker: a different voice in the same accent if there is one.
        const b = ranked.find((v) => v.identifier !== a?.identifier && v.language === a?.language) ?? ranked.find((v) => v.identifier !== a?.identifier);
        console.log("[voice] using", a?.identifier ?? "system default", "/", b?.identifier ?? "same voice");
        return { a: a?.identifier, b: b?.identifier, language: a?.language ?? "en-GB", ranked };
      })
      .catch((error) => {
        console.warn("[voice] could not list voices", error);
        return { a: undefined, b: undefined, language: "en-GB", ranked: [] };
      });
  }
  return voicesPromise;
}

/**
 * The voice pair for the n-th reading: rotates through the phone's best voices (those within a
 * point of the top score, at most four), keeping a different voice for the second speaker.
 */
function rotate(set: VoiceSet, n: number): VoicePair {
  const top = set.ranked[0] ? scoreVoice(set.ranked[0]) : 0;
  const good = set.ranked.filter((v) => scoreVoice(v) >= top - 1).slice(0, 4);
  if (good.length < 2) return set;
  const a = good[n % good.length];
  const b = good.find((v) => v.identifier !== a.identifier && v.language === a.language) ?? good.find((v) => v.identifier !== a.identifier);
  return { a: a.identifier, b: b?.identifier, language: a.language };
}

const LABEL = /^\s*([A-Z][A-Za-z.' ]{0,24}|Speaker [A-Z0-9]|Man|Woman|Narrator)\s*:\s*/;

/**
 * Splits a script into sentences. Lines that start with "Name:" are speaker turns:
 * the label is not read out, and the 2nd, 4th... different speaker gets the second voice.
 */
export function splitScript(script: string): Segment[] {
  const speakers: string[] = [];
  const out: Segment[] = [];
  let current = 0;
  const paragraphs = script.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  for (const para of paragraphs) {
    let body = para;
    const m = para.match(LABEL);
    let changed = false;
    if (m) {
      const name = m[1].trim().toLowerCase();
      let idx = speakers.indexOf(name);
      if (idx < 0) idx = speakers.push(name) - 1;
      changed = out.length > 0 && idx % 2 !== current;
      current = idx % 2;
      body = para.slice(m[0].length);
    }
    if (changed && out.length) out[out.length - 1].pauseAfterMs = PAUSE_SPEAKER;
    const sentences = body.match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) ?? [body];
    for (const s of sentences) {
      const text = s.trim();
      if (text) out.push({ speaker: current, text, pauseAfterMs: PAUSE_SENTENCE });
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
export function speakScript(script: string, opts: { onStart?: () => void; onDone: () => void; voiceTurn?: number }): SpeechHandle {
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
    // Listening passes its saved attempt count, so a retake (even after a restart) gets another voice.
    const all = await preloadVoices();
    const voices = opts.voiceTurn != null ? rotate(all, opts.voiceTurn) : all;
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
        onStart: i === 0 ? opts.onStart : undefined,
        onDone: () => {
          if (stopped) return;
          // A sentence that "finished" instantly means the chosen voice isn't installed: use the default.
          if (!fallback && voice && Date.now() - began < 150 && seg.text.length > 20) return say(i, true);
          timer = setTimeout(() => say(i + 1, fallback), seg.pauseAfterMs);
        },
        onError: (e) => {
          console.warn("[voice] sentence failed", e);
          if (!fallback) return say(i, true);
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
      void Speech.stop();
    },
  };
}
