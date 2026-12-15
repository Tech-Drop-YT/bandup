/**
 * Bundled Listening recordings (Kokoro neural voices, made by scripts/listening-audio/generate.py
 * from scripts.json). They ship inside the app, so Play starts instantly with no download, and
 * each one says exactly the script its questions are written from.
 */
import data from "./scripts.json";
import manifest from "../../../assets/audio/listening/manifest.json";

type Entry = { file?: string; script: string };
const TESTS = data.tests as Record<string, Entry>;

/** Metro needs a literal require per file. Keep in step with scripts.json ("file"). */
const FILES: Record<string, number> = {
  "diagnostic-library.mp3": require("../../../assets/audio/listening/diagnostic-library.mp3"),
  "sample-listening-riverside.mp3": require("../../../assets/audio/listening/sample-listening-riverside.mp3"),
  "sample-listening-sports.mp3": require("../../../assets/audio/listening/sample-listening-sports.mp3"),
  "library-orientation-tour.mp3": require("../../../assets/audio/listening/library-orientation-tour.mp3"),
};

/** The script for a bundled test id ("sample-listening-riverside", a tests_bank uuid...). */
export function listeningScriptFor(id: string): string | undefined {
  return TESTS[id]?.script;
}

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * The bundled recording for a test, or null. When the test brings its own script (a tests_bank
 * row someone edited), the recording is used only if it says that same script, so the audio
 * and the questions can never drift apart.
 */
export function bundledListeningAudio(id: string, transcript?: string | null): number | null {
  const entry = TESTS[id];
  if (!entry) return null;
  const file = entry.file ? FILES[entry.file] : undefined;
  if (file == null) return null;
  if (transcript && words(transcript) !== words(entry.script)) {
    console.warn(`[listening] ${id}: script changed since its recording was made; not using the bundled audio`);
    return null;
  }
  return file;
}

/** Length of a bundled recording in seconds (from the generator's manifest). */
export function listeningSecondsFor(id: string): number | undefined {
  return (manifest as Record<string, { seconds?: number }>)[id]?.seconds;
}

/** FNV-1a of the script's words. Same as supabase/functions/listening-audio/ssml.ts fingerprint(). */
export function listeningFingerprint(script: string): string {
  const s = script.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}
