/**
 * Human-voice (Microsoft Azure) Listening recordings, kept on the phone so Play starts at once.
 *
 * The listening-audio Edge Function voices every Listening script and uploads it to the public
 * "listening-audio" bucket. File names end in "-<fingerprint>.mp3", a hash of the script's words,
 * so the app only ever plays a recording made from the exact script the questions come from.
 *
 * Each script is voiced in several accents ("<key>", "<key>~1", "<key>~2"... in the manifest);
 * every attempt plays the next one, so a retake doesn't hear the same voice again.
 *
 * prefetchListeningAudio() runs when the app opens: it reads bundled/manifest.json and downloads
 * the version each test will play next into the app's documents folder. Each file downloads
 * once; after that it plays offline.
 */
import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import { listeningFingerprint, listeningScriptFor } from "@/content/listening/audio";
import { LISTENING_SETS } from "@/content/diagnostic";
import { planDiagnostic } from "@/lib/freshContent";
import { useSeenStore } from "@/store/useSeenStore";

const isDiagnosticSet = (key: string) => LISTENING_SETS.some((s) => s.id === key);

type ManifestEntry = { file: string; url: string; fingerprint: string; seconds?: number; accent?: string };

const BASE = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
const native = Platform.OS !== "web";

function dir(): Directory | null {
  if (!native) return null;
  try {
    const d = new Directory(Paths.document, "listening-audio");
    if (!d.exists) d.create({ intermediates: true, idempotent: true });
    return d;
  } catch (e) {
    console.warn("[listening] cache folder unavailable", e);
    return null;
  }
}

const nameOf = (url: string) => decodeURIComponent(url.split("?")[0].split("/").pop() ?? "");
const fpOf = (url: string) => url.split("?")[0].match(/-az\d+-([0-9a-f]{8})\.mp3$/)?.[1] ?? null;

/** In memory: bundled key -> manifest entry (filled by prefetch, or from the copy saved last time). */
let manifest: Record<string, ManifestEntry> = {};
let loadedSaved = false;

function loadSavedManifest() {
  if (loadedSaved) return;
  loadedSaved = true;
  const d = dir();
  if (!d) return;
  try {
    const f = new File(d, "manifest.json");
    if (f.exists) manifest = JSON.parse(f.textSync()) as Record<string, ManifestEntry>;
  } catch {
    manifest = {};
  }
}

/**
 * True when a remote recording may be played with this script: Azure files carry the script's
 * fingerprint in their name; other URLs (uploaded by hand) are trusted as before.
 */
export function recordingMatches(url: string, script: string | undefined | null): boolean {
  const fp = fpOf(url);
  if (!fp || !script) return true;
  const ok = fp === listeningFingerprint(script);
  if (!ok) console.warn("[listening] recording was made from a different script; not using it:", nameOf(url));
  return ok;
}

/** A downloaded copy of this URL, if there is one. */
function localCopy(url: string): string | null {
  const d = dir();
  if (!d) return null;
  try {
    const f = new File(d, nameOf(url));
    return f.exists && (f.size ?? 0) > 1000 ? f.uri : null;
  } catch {
    return null;
  }
}

const inFlight = new Map<string, Promise<string | null>>();

/** Downloads a recording into the cache (once). Resolves to the local file URI, or null. */
export function cacheRecording(url: string): Promise<string | null> {
  const have = localCopy(url);
  if (have) return Promise.resolve(have);
  const d = dir();
  if (!d) return Promise.resolve(null);
  const running = inFlight.get(url);
  if (running) return running;
  const job = (async () => {
    const target = new File(d, nameOf(url));
    const part = new File(d, `${nameOf(url)}.part`);
    try {
      if (part.exists) part.delete();
      await File.downloadFileAsync(url, part);
      if (target.exists) target.delete();
      part.move(target);
      return target.uri;
    } catch (e) {
      console.warn("[listening] download failed", nameOf(url), e);
      try {
        if (part.exists) part.delete();
      } catch {}
      return null;
    } finally {
      inFlight.delete(url);
    }
  })();
  inFlight.set(url, job);
  return job;
}

/** Accent versions of a recording: "<key>" is the first, "<key>~1", "<key>~2"... the others. */
const MAX_VERSIONS = 8;
const baseKey = (key: string) => key.split("~")[0];

/**
 * Every human-voice recording made from this exact script, first version first:
 *   - tests that ship in the app: the manifest, by test id
 *   - tests_bank rows: their audio_url, then the manifest's other accents
 */
function recordingsFor(testId: string, script: string | undefined | null, audioUrl?: string | null): ManifestEntry[] {
  loadSavedManifest();
  const want = script ?? listeningScriptFor(testId);
  const fp = want ? listeningFingerprint(want) : null;
  const out: ManifestEntry[] = [];
  if (audioUrl && recordingMatches(audioUrl, script)) out.push({ file: nameOf(audioUrl), url: audioUrl, fingerprint: fpOf(audioUrl) ?? "" });
  else if (manifest[testId] && fp && manifest[testId].fingerprint === fp) out.push(manifest[testId]);
  for (let v = 1; v <= MAX_VERSIONS; v++) {
    const e = manifest[`${testId}~${v}`];
    if (e && fp && e.fingerprint === fp) out.push(e);
  }
  return out;
}

/** How many times this test's recording has been played (picks the accent for the next attempt). */
export function listeningTurn(testId: string): number {
  return useSeenStore.getState().turns[testId] ?? 0;
}

/** Call when Play is pressed: the next attempt gets the next accent (downloaded now, for offline retakes). */
export function advanceListeningTurn(testId: string, script?: string | null, audioUrl?: string | null) {
  useSeenStore.getState().nextTurn(testId);
  const next = humanRecordingFor(testId, script ?? listeningScriptFor(testId), audioUrl);
  if (next && !next.local) void cacheRecording(next.uri);
}

/**
 * The human-voice recording for this attempt: { uri, local, accent } where local means it plays
 * from the phone. Each attempt rotates to the next accent version (UK, US, Australian...).
 * null when there's none yet or none matches the script.
 */
export function humanRecordingFor(
  testId: string,
  script: string | undefined | null,
  audioUrl?: string | null,
): { uri: string; local: boolean; accent?: string } | null {
  const list = recordingsFor(testId, script, audioUrl);
  if (!list.length) return null;
  const pick = list[listeningTurn(testId) % list.length];
  const local = localCopy(pick.url);
  return { uri: local ?? pick.url, local: local != null, accent: pick.accent };
}

function hydrated(): Promise<void> {
  if (useSeenStore.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const off = useSeenStore.persist.onFinishHydration(() => {
      off();
      resolve();
    });
  });
}

let prefetching: Promise<void> | null = null;

/**
 * Fetches the manifest and, in the background, downloads the recording each test will play
 * next (only that accent, to save data). Quick Band Check sets: only the one planned next.
 * Safe to call often.
 */
export function prefetchListeningAudio(): Promise<void> {
  if (!native || !BASE) return Promise.resolve();
  if (prefetching) return prefetching;
  prefetching = (async () => {
    loadSavedManifest();
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 10000);
      const res = await fetch(`${BASE}/storage/v1/object/public/listening-audio/bundled/manifest.json?t=${Date.now()}`, { signal: ctrl.signal });
      clearTimeout(t);
      if (res.ok) {
        const fresh = (await res.json()) as Record<string, ManifestEntry>;
        manifest = fresh;
        const d = dir();
        if (d) void new File(d, "manifest.json").write(JSON.stringify(fresh));
      }
    } catch {
      // Offline or not generated yet: keep the saved copy.
    }
    await hydrated();
    const planned = planDiagnostic().listening;
    const keys = [...new Set(Object.keys(manifest).map(baseKey))].filter((k) => !isDiagnosticSet(k) || k === planned);
    for (const key of keys) {
      const next = humanRecordingFor(key, listeningScriptFor(key));
      if (next && !next.local) await cacheRecording(next.uri);
    }
  })().finally(() => {
    // Allow a later retry (e.g. the next app open) without blocking this one.
    setTimeout(() => (prefetching = null), 60_000);
  });
  return prefetching;
}
