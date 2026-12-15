/**
 * Human-voice (Microsoft Azure) Listening recordings, kept on the phone so Play starts at once.
 *
 * The listening-audio Edge Function voices every Listening script and uploads it to the public
 * "listening-audio" bucket. File names end in "-<fingerprint>.mp3", a hash of the script's words,
 * so the app only ever plays a recording made from the exact script the questions come from.
 *
 * prefetchListeningAudio() runs when the app opens: it reads bundled/manifest.json (tests that
 * ship in the app) and downloads any new recordings into the app's documents folder. Each file
 * downloads once; after that it plays offline.
 */
import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import { listeningFingerprint, listeningScriptFor } from "@/content/listening/audio";

type ManifestEntry = { file: string; url: string; fingerprint: string; seconds?: number };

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

/**
 * The human-voice recording for a test: { uri, local } where local means it plays from the
 * phone. null when there's none (yet) or it doesn't match the script.
 *   - tests that ship in the app: from the manifest, by test id
 *   - tests_bank rows: their audio_url
 */
export function humanRecordingFor(testId: string, script: string | undefined | null, audioUrl?: string | null): { uri: string; local: boolean } | null {
  loadSavedManifest();
  const entry = manifest[testId];
  const bundledScript = listeningScriptFor(testId);
  const url =
    audioUrl && recordingMatches(audioUrl, script)
      ? audioUrl
      : entry && (script ?? bundledScript) && entry.fingerprint === listeningFingerprint(script ?? bundledScript ?? "")
        ? entry.url
        : null;
  if (!url) return null;
  const local = localCopy(url);
  return local ? { uri: local, local: true } : { uri: url, local: false };
}

let prefetching: Promise<void> | null = null;

/** Fetches the manifest and downloads new recordings in the background. Safe to call often. */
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
    for (const [key, entry] of Object.entries(manifest)) {
      const script = listeningScriptFor(key);
      if (script && entry.fingerprint === listeningFingerprint(script)) await cacheRecording(entry.url);
    }
  })().finally(() => {
    // Allow a later retry (e.g. the next app open) without blocking this one.
    setTimeout(() => (prefetching = null), 60_000);
  });
  return prefetching;
}
